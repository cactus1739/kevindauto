import { Readable, Writable } from 'node:stream'
import { isIP } from 'node:net'
import { lookup, reverse } from 'node:dns/promises'
import { Client } from 'basic-ftp'

const domainDirectory = '/domains/kevindauto.com/public_html'
const marker = '# Temporary maintenance. Remove this block to restore public access.'
const maintenanceBlock = /^# Temporary maintenance\. Remove this block to restore public access\.\r?\n[\s\S]*?\r?\nRewriteRule \^ - \[R=503,L\]\r?\n(?:\r?\n)?/
const ftp = new Client(30000)
let remoteIndex

async function download(path) {
  const chunks = []
  await ftp.downloadTo(new Writable({
    write(chunk, _encoding, done) {
      chunks.push(chunk)
      done()
    },
  }), path)
  return Buffer.concat(chunks)
}

try {
  const host = process.env.FTP_SERVER
  let servername = host
  if (isIP(host ?? '')) {
    const names = await reverse(host)
    servername = names.find((name) => /^[a-z0-9-]+\.hstgr\.io$/i.test(name))
    if (!servername) throw new Error('No verified Hostinger TLS hostname was found for the FTP server.')
    const addresses = await lookup(servername, { all: true })
    if (!addresses.some(({ address }) => address === host)) throw new Error('The FTP TLS hostname does not resolve to the configured server.')
  }
  await ftp.access({
    host,
    user: process.env.FTP_USERNAME,
    password: process.env.FTP_PASSWORD,
    secure: true,
    secureOptions: { servername },
  })
  remoteIndex = await download(`${domainDirectory}/index.html`)
  if (!remoteIndex.toString('utf8').includes('<div id="root">')) {
    throw new Error('The domain directory does not contain the expected website. No changes made.')
  }

  const path = `${domainDirectory}/.htaccess`
  const previous = await download(path)
  const configuration = previous.toString('utf8')
  if (configuration.startsWith(marker)) {
    if (!maintenanceBlock.test(configuration)) throw new Error('Unrecognized maintenance configuration. No changes made.')
    const restored = Buffer.from(configuration.replace(maintenanceBlock, ''), 'utf8')
    if (!restored.length || restored.includes(Buffer.from(marker))) throw new Error('Invalid restored configuration.')
    const staged = `${path}.resume-tmp`
    await ftp.uploadFrom(Readable.from([restored]), staged)
    if (!(await download(staged)).equals(restored)) throw new Error('Staged configuration verification failed.')
    await ftp.rename(staged, path)
    console.log('Removed the temporary maintenance block, preserving existing domain settings.')
  } else {
    console.log('The domain directory has no temporary maintenance block.')
  }
} finally {
  ftp.close()
}

const response = await fetch(`https://kevindauto.com/index.html?resume-check=${Date.now()}`, {
  headers: { 'Cache-Control': 'no-cache' },
  cache: 'no-store',
  signal: AbortSignal.timeout(20000),
})
if (response.status !== 200) throw new Error(`Expected HTTP 200, received ${response.status}.`)
const publicIndex = Buffer.from(await response.arrayBuffer())
if (!publicIndex.equals(remoteIndex)) throw new Error('The live website differs from the verified domain directory.')
const asset = publicIndex.toString('utf8').match(/src="([^"\s]*assets\/index-[^"\s]+\.js)"/)
if (!asset) throw new Error('The restored website has no application script.')
const assetResponse = await fetch(new URL(asset[1], 'https://kevindauto.com/'), {
  signal: AbortSignal.timeout(20000),
})
if (!assetResponse.ok) throw new Error(`Application script returned HTTP ${assetResponse.status}.`)
console.log('Public website and application script are available over HTTPS.')
