// Các đợt rà soát chỉ đổi danh sách hiển thị, không đổi ảnh sản phẩm.
// Tải assets trước, index sau; giữ nguyên ảnh và cấu hình trên hosting.
import { readFile, readdir } from 'node:fs/promises'
import { setTimeout } from 'node:timers/promises'
import { Client } from 'basic-ftp'
import { Writable } from 'node:stream'

const directory = '/domains/kevindauto.com/public_html'
const { FTP_SERVER: host, FTP_USERNAME: user, FTP_PASSWORD: password } = process.env
if (!host || !user || !password) throw new Error('Missing FTP deployment credentials.')
let client

async function connect() {
  client?.close()
  client = new Client(30000)
  await client.access({
    host, user, password, secure: true,
    // The configured FTP endpoint is an IP; Hostinger's certificate covers hstgr.io.
    // Validate the certificate chain and provider hostname without requiring a PTR record.
    secureOptions: { servername: 'hstgr.io', rejectUnauthorized: true },
  })
}

async function upload(local, remote) {
  const expected = await readFile(local)
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      if (!client || client.closed) await connect()
      await client.uploadFrom(local, remote)
      const chunks = []
      await client.downloadTo(new Writable({
        write(chunk, _encoding, done) { chunks.push(chunk); done() },
      }), remote)
      if (!Buffer.concat(chunks).equals(expected)) throw new Error(`Remote file verification failed: ${local}`)
      console.log(`Uploaded ${local}`)
      return
    } catch (error) {
      client?.close()
      client = undefined
      if (attempt === 4) throw error
      console.log(`Retrying ${local} after a hosting connection error (${attempt}/4).`)
      await setTimeout(1000 * attempt)
    }
  }
}

try {
  await connect()
  await client.ensureDir(`${directory}/assets`)
  const assets = (await readdir('dist/assets', { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of assets) {
    if (!entry.isFile()) throw new Error('Unexpected nested asset directory; use the full deployment.')
    await upload(`dist/assets/${entry.name}`, `${directory}/assets/${entry.name}`)
  }
  // Confirm that hosting serves the files as uploaded before publishing HTML that uses them.
  await setTimeout(10000)
  for (const entry of assets) {
    const expected = await readFile(`dist/assets/${entry.name}`)
    let available = false
    for (let attempt = 1; attempt <= 8; attempt++) {
      const response = await fetch(`https://kevindauto.com/assets/${entry.name}?verify=${Date.now()}`, {
        headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000),
      })
      if (response.ok && Buffer.from(await response.arrayBuffer()).equals(expected)) {
        available = true
        break
      }
      console.log(`Waiting for public asset ${entry.name} (${attempt}/8).`)
      await setTimeout(5000)
    }
    if (!available) throw new Error(`Public asset not ready; index was not published: ${entry.name}`)
  }
  await upload('dist/index.html', `${directory}/index.html`)
} finally {
  client?.close()
}

const expectedIndex = await readFile('dist/index.html')
const scriptPath = expectedIndex.toString('utf8').match(/src="([^"\s]*assets\/index-[^"\s]+\.js)"/)?.[1]
if (!scriptPath) throw new Error('No application script in the built index.')
let verified = false
for (let attempt = 1; attempt <= 5; attempt++) {
  const response = await fetch(`https://kevindauto.com/index.html?review=${Date.now()}`, {
    headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000),
  })
  if (response.ok && Buffer.from(await response.arrayBuffer()).equals(expectedIndex)) {
    const asset = await fetch(new URL(scriptPath, 'https://kevindauto.com/'), { signal: AbortSignal.timeout(20000) })
    const expectedAsset = await readFile(`dist/${scriptPath.replace(/^\.\//, '')}`)
    if (asset.ok && Buffer.from(await asset.arrayBuffer()).equals(expectedAsset)) {
      verified = true
      break
    }
  }
  await setTimeout(2000)
}
if (!verified) throw new Error('The public website has not yet matched the verified review build.')
console.log('The manual review build is live and verified.')
