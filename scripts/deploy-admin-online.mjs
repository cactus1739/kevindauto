// Manual deployment: preserve runtime edits and authentication outside public_html.
import { Client } from 'basic-ftp'
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { Readable, Writable } from 'node:stream'
import { setTimeout } from 'node:timers/promises'

const root = '/domains/kevindauto.com'
const web = root + '/public_html'
const privateRoot = root + '/.kevindauto-admin'
const { FTP_SERVER: host, FTP_USERNAME: user, FTP_PASSWORD: password, ADMIN_SETUP_HASH: setupHash } = process.env
if (!host || !user || !password) throw new Error('Missing configured FTP deployment credentials.')
if (!/^[a-f0-9]{64}$/.test(setupHash || '')) throw new Error('Missing valid setup-code digest.')
const ftp = new Client(60000)
const audit = { deployedAt: new Date().toISOString(), commit: process.env.GITHUB_SHA, backedUp: [], uploaded: [] }
const backup = privateRoot + '/deployment-backups/' + new Date().toISOString().replace(/[:.]/g, '-')
let oldIndex
let indexPublished = false

async function connect() {
  ftp.close()
  await ftp.access({ host, user, password, secure: true, secureOptions: { servername: 'hstgr.io', rejectUnauthorized: true } })
}
async function download(remote) {
  const chunks = []
  await ftp.downloadTo(new Writable({ write(chunk, _encoding, done) { chunks.push(chunk); done() } }), remote)
  return Buffer.concat(chunks)
}
async function retry(task) {
  for (let attempt = 0; ; attempt++) {
    try { return await task() } catch (error) {
      if (attempt >= 3) throw error
      await setTimeout(1000 * (attempt + 1)); await connect()
    }
  }
}
async function put(bytes, remote) {
  await retry(async () => {
    await ftp.uploadFrom(Readable.from([bytes]), remote)
    if (!(await download(remote)).equals(bytes)) throw new Error('Hosting verification failed: ' + remote)
  })
  audit.uploaded.push(remote)
}
async function putAtomic(bytes, remote) {
  const staged = remote + '.deploy-tmp'
  await put(bytes, staged)
  await retry(() => ftp.rename(staged, remote))
}
async function publicMatches(url, bytes) {
  for (let i = 0; i < 6; i++) {
    try {
      const response = await fetch(url + (url.includes('?') ? '&' : '?') + 'verify=' + Date.now(), { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) })
      if (response.ok && Buffer.from(await response.arrayBuffer()).equals(bytes)) return true
    } catch {}
    await setTimeout(2500)
  }
  return false
}
try {
  await retry(() => connect())
  oldIndex = await download(web + '/index.html')
  if (!oldIndex.toString().includes('<div id="root">')) throw new Error('The hosting directory does not contain the expected website.')
  await ftp.ensureDir(backup)
  await put(oldIndex, backup + '/index.html')
  audit.backedUp.push('index.html')
  await ftp.ensureDir(web + '/api')
  const existingApi = new Set((await ftp.list(web + '/api')).map(entry => entry.name))
  for (const name of ['admin-core.php','admin-media.php','admin.php','catalog.php']) {
    if (existingApi.has(name)) { await put(await download(web + '/api/' + name), backup + '/' + name); audit.backedUp.push(name) }
  }
  const privateFiles = new Set((await ftp.list(privateRoot)).map(entry => entry.name))
  if (privateFiles.has('catalog-base.json')) { await put(await download(privateRoot + '/catalog-base.json'), backup + '/catalog-base.json'); audit.backedUp.push('catalog-base.json') }
  const base = await readFile('.admin-build/catalog-base.json')
  const catalog = JSON.parse(base)
  if (catalog.products.length < 4000 || catalog.visibleCodes.length < 3000) throw new Error('Invalid catalogue export.')
  await putAtomic(base, privateRoot + '/catalog-base.json')
  if (!privateFiles.has('credentials.json')) {
    await putAtomic(Buffer.from(JSON.stringify({ tokenHash: setupHash, expiresAt: Math.floor(Date.now() / 1000) + 86400 })), privateRoot + '/setup.json')
    console.log('One-time administrator setup is ready (24-hour validity).')
  } else { console.log('Existing administrator credentials preserved.') }
  // These files are never overwritten: credentials.json, overrides.json, history and sessions.
  for (const name of ['admin-core.php','admin-media.php','admin.php','catalog.php']) await putAtomic(await readFile('dist/api/' + name), web + '/api/' + name)
  await ftp.ensureDir(web + '/products/uploads')
  await put(await readFile('dist/products/uploads/.htaccess'), web + '/products/uploads/.htaccess')
  for (const entry of await readdir('dist/products/uploads', { withFileTypes: true })) {
    if (entry.isFile() && /^[a-f0-9]{32}\.webp$/.test(entry.name)) await put(await readFile('dist/products/uploads/' + entry.name), web + '/products/uploads/' + entry.name)
  }
  const statusResponse = await fetch('https://kevindauto.com/api/admin.php?action=status&verify=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(20000) })
  const status = await statusResponse.json()
  if (!statusResponse.ok || !status.ok || typeof status.setupRequired !== 'boolean' || status.uploadReady !== true) throw new Error('Live admin API is not ready; index was not published.')
  const publicCatalog = await fetch('https://kevindauto.com/api/catalog.php?verify=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (!publicCatalog.ok || !(await publicCatalog.json()).ok) throw new Error('Live catalogue API is not ready; index was not published.')
  await ftp.ensureDir(web + '/assets')
  const assets = (await readdir('dist/assets', { withFileTypes: true })).filter(entry => entry.isFile())
  for (const entry of assets) await put(await readFile('dist/assets/' + entry.name), web + '/assets/' + entry.name)
  for (const entry of assets) {
    if (!(await publicMatches('https://kevindauto.com/assets/' + entry.name, await readFile('dist/assets/' + entry.name)))) throw new Error('Public asset not ready; index was not published: ' + entry.name)
  }
  const newIndex = await readFile('dist/index.html')
  await putAtomic(newIndex, web + '/index.html')
  indexPublished = true
  if (!(await publicMatches('https://kevindauto.com/index.html', newIndex))) throw new Error('Published HTML did not match the verified build.')
  console.log('Online product admin is deployed. Existing images, analytics and domain configuration were preserved.')
  console.log(JSON.stringify({ products: catalog.products.length, visible: catalog.visibleCodes.length, setupRequired: status.setupRequired, backup }))
} catch (error) {
  if (indexPublished && oldIndex) {
    try { await connect(); await putAtomic(oldIndex, web + '/index.html'); console.log('Restored the previous public index after verification failed.') }
    catch { console.error('Automatic index restore failed; use the private deployment backup.') }
  }
  throw error
} finally {
  ftp.close()
  await mkdir('.admin-build', { recursive: true })
  await writeFile('.admin-build/deployment-report.json', JSON.stringify(audit, null, 2))
}
