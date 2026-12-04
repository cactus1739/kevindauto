import { readFile } from 'node:fs/promises'
import { Readable, Writable } from 'node:stream'
import { Client } from 'basic-ftp'

const url = 'https://kevindauto.com/index.html'
const domainDirectory = '/domains/kevindauto.com/public_html'
const marker = '# Temporary maintenance. Remove this block to restore public access.'
const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) })

if (response.status === 503) {
  console.log('The public website is already returning HTTP 503.')
} else {
  if (!response.ok) throw new Error(`Could not verify public index (HTTP ${response.status}).`)
  const publicIndex = Buffer.from(await response.arrayBuffer())
  const configuration = await readFile('public/.htaccess', 'utf8')
  const maintenance = configuration.slice(0, configuration.indexOf('<IfModule mod_rewrite.c>'))
  if (!maintenance.startsWith(marker)) throw new Error('Maintenance configuration missing.')

  const ftp = new Client(30000)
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
    await ftp.access({
      host: process.env.FTP_SERVER,
      user: process.env.FTP_USERNAME,
      password: process.env.FTP_PASSWORD,
      secure: true,
    })
    const remoteIndex = await download(`${domainDirectory}/index.html`)
    if (!remoteIndex.equals(publicIndex)) {
      throw new Error('The domain directory index differs from the live index. No configuration was uploaded there.')
    }

    const path = `${domainDirectory}/.htaccess`
    const previous = await download(path)
    if (!previous.toString('utf8').startsWith(marker)) {
      const staged = `${path}.maintenance-tmp`
      await ftp.uploadFrom(Readable.from([Buffer.from(maintenance), previous]), staged)
      await ftp.rename(staged, path)
    }
  } finally {
    ftp.close()
  }

  const check = await fetch(`${url}?maintenance-check=verified`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  if (check.status !== 503) throw new Error(`Expected HTTP 503, received ${check.status}.`)
}
