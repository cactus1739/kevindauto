import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import sharp from 'sharp'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

test('online admin authentication, validation, persistence and conflict protection', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'kevin-admin-test-'))
  const uploadDirectory = path.join(directory, 'uploads')
  await mkdir(uploadDirectory)
  const png = await sharp({ create: { width: 10, height: 8, channels: 4, background: '#00aaff' } }).png().toBuffer()
  const token = 'test-setup-token-not-for-production'
  const fixture = (code) => ({ id: 'sp-' + code, code: String(code), name: 'Mô hình ' + code, category: 'nam', tags: ['nam'], price: 30000, image: './products/sp-' + code + '.webp', images: ['./products/sp-' + code + '.webp', './products/sp-' + code + '-detail.webp'] })
  await writeFile(path.join(directory, 'catalog-base.json'), JSON.stringify({ products: [fixture(3400), fixture(3401)], visibleCodes: [3400], categories: ['nam', 'nu'] }))
  await writeFile(path.join(directory, 'setup.json'), JSON.stringify({ tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: Math.floor(Date.now() / 1000) + 60 }))
  let server
  let stderr = ''
  let cookie = ''
  let csrf = ''
  const base = 'http://127.0.0.1:8787'
  const start = async () => {
    server = spawn(process.env.PHP_BINARY || 'php', ['-S', '127.0.0.1:8787', '-t', 'public'], { env: { ...process.env, KEVIN_ADMIN_DATA_DIR: directory, KEVIN_ADMIN_UPLOAD_DIR: uploadDirectory }, windowsHide: true, stdio: ['ignore','ignore','pipe'] })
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
  const upload = async (bytes, headers = {}) => {
    const form = new FormData()
    form.append('image', new Blob([bytes], { type: 'image/png' }), 'untrusted-name.php')
    const response = await fetch(base + '/api/admin.php?action=upload', { method: 'POST', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, Origin: base, ...headers }, body: form })
    return { status: response.status, data: await response.json() }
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
    assert.equal((await request('create', { code: '5000' })).status, 401)
    assert.equal((await upload(png)).status, 401)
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
    assert.equal((await upload(png, { 'X-CSRF-Token': '' })).status, 403)
    assert.equal((await upload(Buffer.from('<?php echo 1; ?>'))).status, 400)
    assert.equal((await upload(Buffer.alloc(6 * 1024 * 1024 + 1))).status, 400)
    const imageUpload = await upload(Buffer.concat([png, Buffer.from('<?php echo "unsafe trailing bytes"; ?>')]))
    assert.equal(imageUpload.status, 200)
    assert.match(imageUpload.data.image, /^\/products\/uploads\/[a-f0-9]{32}\.webp$/)
    const storedImage = await readFile(path.join(uploadDirectory, path.basename(imageUpload.data.image)))
    assert.equal(storedImage.subarray(8, 12).toString(), 'WEBP')
    assert.equal(storedImage.includes(Buffer.from('<?php')), false)
    const createBody = { code: '5000', name: 'Sản phẩm mới từ admin', category: 'nu', tags: ['mới'], price: 65000, description: 'Mô tả sản phẩm mới', image: imageUpload.data.image, visible: true }
    assert.equal((await request('create', { ...createBody, code: '3400' })).status, 409)
    assert.equal((await request('create', { ...createBody, code: '0' })).status, 400)
    assert.equal((await request('create', { ...createBody, image: 'https://untrusted.example/evil.webp' })).status, 400)
    result = await request('create', createBody)
    assert.equal(result.status, 201)
    assert.equal(result.data.product.visible, true)
    assert.equal(result.data.product.name, createBody.name)
    assert.equal((await request('create', { ...createBody, name: 'Không được ghi đè' })).status, 409)
    assert.equal((await request('create', { ...createBody, code: '5001', visible: false })).status, 201)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.ok(publicData.visibleCodes.includes(5000))
    assert.equal(publicData.visibleCodes.includes(5001), false)
    assert.equal(publicData.customProducts.find(p => p.code === '5000').image, createBody.image)
    assert.equal(publicData.customProducts.some(p => p.code === '5001'), false)
    const newProduct = (await request('search&q=5000')).data.results[0]
    assert.equal((await request('save', { ...newProduct, name: 'Sản phẩm mới đã sửa', price: 99000 })).status, 200)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.equal(publicData.customProducts.find(p => p.code === '5000').name, 'Sản phẩm mới đã sửa')
    assert.equal(publicData.customProducts.find(p => p.code === '5000').price, 99000)
    assert.equal((await request('search&q=5000')).data.maxCode, 5001)
    let originalPhoto = (await request('search&q=3401')).data.results[0]
    const originalCover = originalPhoto.image
    result = await request('save', { ...originalPhoto, image: originalPhoto.images[1], images: originalPhoto.images })
    assert.equal(result.status, 200)
    result = await request('save', { ...result.data.product, image: originalCover, images: result.data.product.images })
    assert.equal(result.status, 200)
    originalPhoto = result.data.product
    const { images: _originalImages, ...legacyOriginalPhoto } = originalPhoto
    result = await request('save', { ...legacyOriginalPhoto, image: imageUpload.data.image })
    assert.equal(result.status, 200)
    assert.equal(result.data.product.image, imageUpload.data.image)
    let history = JSON.parse(await readFile(path.join(directory, 'overrides.json'), 'utf8')).history
    assert.equal(history.at(-1).beforeImage, originalPhoto.image)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.equal(publicData.overrides['3401'].image, imageUpload.data.image)
    const secondImage = await upload(png)
    const firstVersion = result.data.product
    const { images: _firstImages, ...legacyFirstVersion } = firstVersion
    result = await request('save', { ...legacyFirstVersion, image: secondImage.data.image })
    assert.equal(result.status, 200)
    assert.equal((await request('save', { ...firstVersion, image: imageUpload.data.image })).status, 409)
    const { image: _oldImage, images: _oldImages, ...textOnly } = result.data.product
    result = await request('save', { ...textOnly, name: 'Đổi tên và giữ ảnh mới' })
    assert.equal(result.data.product.image, secondImage.data.image)
    assert.equal((await request('save', { ...result.data.product, image: 'https://untrusted.example/new.jpg' })).status, 400)
    assert.equal((await request('save', { ...result.data.product, image: '/products/uploads/' + '0'.repeat(32) + '.webp' })).status, 400)
    assert.equal((await readFile(path.join(uploadDirectory, path.basename(imageUpload.data.image)))).subarray(8, 12).toString(), 'WEBP')
    const customBeforePhoto = (await request('search&q=5000')).data.results[0]
    const { images: _customImages, ...legacyCustom } = customBeforePhoto
    assert.equal((await request('save', { ...legacyCustom, image: secondImage.data.image })).status, 200)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.equal(publicData.customProducts.find(p => p.code === '5000').image, secondImage.data.image)
    assert.equal(publicData.overrides['3401'].image, secondImage.data.image)
    let galleryProduct = (await request('search&q=3401')).data.results[0]
    const paths = [imageUpload.data.image, secondImage.data.image]
    result = await request('save', { ...galleryProduct, image: paths[1], images: paths })
    assert.equal(result.status, 200)
    assert.deepEqual(result.data.product.images, paths)
    result = await request('save', { ...result.data.product, image: paths[0], images: paths })
    assert.equal(result.status, 200)
    assert.deepEqual(result.data.product.images, paths)
    const { image: _cover, images: _gallery, ...legacyText } = result.data.product
    result = await request('save', { ...legacyText, name: 'Đổi tên, giữ nguyên cả bộ ảnh' })
    assert.deepEqual(result.data.product.images, paths)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.equal(publicData.overrides['3401'].image, paths[0])
    assert.deepEqual(publicData.overrides['3401'].images, paths)
    assert.equal((await request('save', { ...result.data.product, images: [] })).status, 400)
    assert.equal((await request('save', { ...result.data.product, image: '/products/uploads/' + '0'.repeat(32) + '.webp', images: paths })).status, 400)
    assert.equal((await request('save', { ...result.data.product, images: Array(13).fill(paths[0]) })).status, 400)
    result = await request('save', { ...result.data.product, image: paths[1], images: [paths[1]] })
    assert.equal(result.status, 200)
    assert.deepEqual(result.data.product.images, [paths[1]])
    assert.equal((await readFile(path.join(uploadDirectory, path.basename(paths[0])))).subarray(8, 12).toString(), 'WEBP')
    assert.equal((await request('create', { ...createBody, code: '5002', image: paths[1], images: paths })).status, 201)
    assert.equal((await request('create', { ...createBody, code: '5003', image: paths[1], images: [paths[0]] })).status, 400)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.deepEqual(publicData.customProducts.find(p => p.code === '5002').images, paths)
    const reorderProduct = (await request('search&q=5002')).data.results[0]
    const reordered = [...paths].reverse()
    const reorderResult = await request('save', { ...reorderProduct, images: reordered })
    assert.equal(reorderResult.status, 200)
    assert.equal(reorderResult.data.product.image, paths[1])
    assert.deepEqual(reorderResult.data.product.images, reordered)
    assert.equal((await request('save', { ...reorderProduct, images: paths })).status, 409)
    publicData = await (await fetch(base + '/api/catalog.php')).json()
    assert.deepEqual(publicData.customProducts.find(p => p.code === '5002').images, reordered)
    assert.equal((await request('logout', {})).status, 200)
    assert.equal((await request('search&q=3400')).status, 401)
    await stop(); await start(); cookie = ''; csrf = ''
    await request('status')
    assert.equal((await request('login', { username: 'admin', password: 'test-password-123' })).status, 200)
    const persisted = (await request('search&q=3400')).data.results[0]
    assert.equal(persisted.price, 45000)
    assert.equal(persisted.visible, false)
    assert.equal(JSON.parse(await readFile(path.join(directory, 'overrides.json'), 'utf8')).history.length, 17)
    assert.equal((await request('search&q=3401')).data.results[0].image, secondImage.data.image)
    assert.equal((await request('search&q=5000')).data.results[0].price, 99000)
    const persistedGallery = (await request('search&q=5002')).data.results[0]
    assert.equal(persistedGallery.image, paths[1])
    assert.deepEqual(persistedGallery.images, reordered)
    assert.equal(Object.keys(JSON.parse(await readFile(path.join(directory, 'custom-products.json'), 'utf8')).products).length, 3)
    await request('logout', {})
    for (let i = 0; i < 5; i++) assert.equal((await request('login', { username: 'admin', password: 'wrong-password' })).status, 401)
    assert.equal((await request('login', { username: 'admin', password: 'wrong-password' })).status, 429)
  } finally { await stop(); await rm(directory, { recursive: true, force: true }) }
})
