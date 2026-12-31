import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

test('online admin authentication, validation, persistence and conflict protection', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'kevin-admin-test-'))
  const token = 'test-setup-token-not-for-production'
  const fixture = (code) => ({ id: 'sp-' + code, code: String(code), name: 'Mô hình ' + code, category: 'nam', tags: ['nam'], price: 30000, image: './products/sp-' + code + '.webp' })
  await writeFile(path.join(directory, 'catalog-base.json'), JSON.stringify({ products: [fixture(3400), fixture(3401)], visibleCodes: [3400], categories: ['nam', 'nu'] }))
  await writeFile(path.join(directory, 'setup.json'), JSON.stringify({ tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: Math.floor(Date.now() / 1000) + 60 }))
  let server
  let stderr = ''
  let cookie = ''
  let csrf = ''
  const base = 'http://127.0.0.1:8787'
  const start = async () => {
    server = spawn(process.env.PHP_BINARY || 'php', ['-S', '127.0.0.1:8787', '-t', 'public'], { env: { ...process.env, KEVIN_ADMIN_DATA_DIR: directory }, windowsHide: true, stdio: ['ignore','ignore','pipe'] })
    server.stderr.on('data', chunk => { stderr += chunk.toString() })
    server.on('error', error => { stderr += error.message })
    for (let i = 0; i < 40; i++) { try { const response = await fetch(base + '/api/admin.php?action=status'); if (response.ok) return } catch {} await setTimeout(100) }
    throw new Error('PHP test server did not start: ' + stderr)
  }
  const request = async (action, body, headers = {}) => {
    const response = await fetch(base + '/api/admin.php?action=' + action, { method: body ? 'POST' : 'GET', headers: { Cookie: cookie, ...(body ? { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, Origin: base } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) })
    const setCookie = response.headers.get('set-cookie')
    if (setCookie) cookie = setCookie.split(';')[0]
    const data = await response.json()
    if (data.csrf) csrf = data.csrf
    return { status: response.status, data, setCookie }
  }
  const stop = async () => { if (server && server.exitCode === null) { const exit = new Promise(resolve => server.once('exit', resolve)); server.kill(); await exit } }
  try {
    await start()
    let result = await request('status')
    assert.equal(result.data.setupRequired, true)
    assert.match(result.setCookie, /HttpOnly/i)
    assert.match(result.setCookie, /SameSite=Strict/i)
    assert.equal((await request('search&q=3400')).status, 401)
    assert.equal((await request('save', { code: '3400' })).status, 401)
    assert.equal((await request('setup', { username: 'admin', password: 'test-password-123', setupCode: token }, { 'X-CSRF-Token': '' })).status, 403)
    assert.equal((await request('setup', { username: 'admin', password: 'test-password-123', setupCode: token }, { Origin: 'https://untrusted.example' })).status, 403)
    result = await request('setup', { username: 'admin', password: 'test-password-123', setupCode: token })
    assert.equal(result.status, 200)
    assert.equal((await request('setup', { username: 'admin', password: 'test-password-123', setupCode: token })).status, 409)
    result = await request('search&q=3400')
    assert.equal(result.data.results.length, 1)
    const product = result.data.results[0]
    assert.equal(product.visible, true)
    assert.equal((await request('save', { ...product, visible: 'true' })).status, 400)
    assert.equal((await request('save', { ...product, category: 'invalid' })).status, 400)
    assert.equal((await request('save', { ...product, price: -1 })).status, 400)
    result = await request('save', { ...product, name: 'Sản phẩm đã cập nhật', tags: ['F1'], price: 45000 })
    assert.equal(result.status, 200)
    assert.equal(result.data.product.name, 'Sản phẩm đã cập nhật')
    assert.equal((await request('save', { ...product, name: 'Stale edit' })).status, 409)
    let publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.equal(publicData.overrides['3400'].price, 45000)
    assert.equal(publicData.overrides['3400'].name, 'Sản phẩm đã cập nhật')
    const hidden = (await request('search&q=3401')).data.results[0]
    assert.equal((await request('save', { ...hidden, name: 'Sản phẩm đang ẩn' })).status, 200)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.equal(publicData.overrides['3401'], undefined)
    assert.deepEqual(publicData.visibleCodes, [3400])
    let hiddenCurrent = (await request('search&q=3401')).data.results[0]
    assert.equal(hiddenCurrent.visible, false)
    result = await request('save', { ...hiddenCurrent, visible: true })
    assert.equal(result.status, 200)
    assert.equal(result.data.product.visible, true)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.deepEqual(publicData.visibleCodes, [3400, 3401])
    assert.equal(publicData.overrides['3401'].name, 'Sản phẩm đang ẩn')
    const current = (await request('search&q=3400')).data.results[0]
    result = await request('save', { ...current, visible: false })
    assert.equal(result.status, 200)
    assert.equal(result.data.product.visible, false)
    // An older client saving fields without visibility must retain the hidden state.
    const { visible: _visible, ...oldClient } = result.data.product
    assert.equal((await request('save', { ...oldClient, name: 'Tên sau khi ẩn' })).status, 200)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.deepEqual(publicData.visibleCodes, [3401])
    assert.equal(publicData.overrides['3400'], undefined)
    assert.equal((await request('logout', {})).status, 200)
    assert.equal((await request('search&q=3400')).status, 401)
    await stop(); await start(); cookie = ''; csrf = ''
    await request('status')
    assert.equal((await request('login', { username: 'admin', password: 'test-password-123' })).status, 200)
    const persisted = (await request('search&q=3400')).data.results[0]
    assert.equal(persisted.price, 45000)
    assert.equal(persisted.visible, false)
    assert.equal(JSON.parse(await readFile(path.join(directory, 'overrides.json'), 'utf8')).history.length, 5)
    await request('logout', {})
    for (let i = 0; i < 5; i++) assert.equal((await request('login', { username: 'admin', password: 'wrong-password' })).status, 401)
    assert.equal((await request('login', { username: 'admin', password: 'wrong-password' })).status, 429)
  } finally { await stop(); await rm(directory, { recursive: true, force: true }) }
})
