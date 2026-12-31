import fs from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'

const maxBytes = 7 * 1024 * 1024
async function body(req) {
  const chunks = []; let size = 0
  for await (const chunk of req) { size += chunk.length; if (size > maxBytes) throw new Error('Dữ liệu quá lớn.'); chunks.push(chunk) }
  return Buffer.concat(chunks)
}
function reply(res, value, status = 200) { res.statusCode = status; res.end(JSON.stringify(value)) }
export async function localProductCreate(req, res, server) {
  const root = process.cwd()
  const customPath = path.join(root, 'src/data/customProducts.json')
  const imageDirectory = path.join(root, 'public/products/uploads')
  if (req.method !== 'POST') { reply(res, { ok: false, error: 'Cần POST.' }, 405); return }
  const origin = req.headers.origin
  if (origin && origin !== 'http://' + req.headers.host) { reply(res, { ok: false, error: 'Nguồn yêu cầu không hợp lệ.' }, 403); return }
  if (req.url === '/api/admin/upload') {
    const form = await new Response(await body(req), { headers: { 'content-type': req.headers['content-type'] ?? '' } }).formData()
    const image = form.get('image')
    if (!image || typeof image === 'string' || image.size > 6 * 1024 * 1024) { reply(res, { ok: false, error: 'Chọn ảnh JPG, PNG hoặc WebP tối đa 6 MB.' }, 400); return }
    const bytes = Buffer.from(await image.arrayBuffer())
    const metadata = await sharp(bytes, { limitInputPixels: 12000000 }).metadata()
    if (!['jpeg', 'png', 'webp'].includes(metadata.format) || metadata.width > 6000 || metadata.height > 6000) { reply(res, { ok: false, error: 'Ảnh không hợp lệ.' }, 400); return }
    fs.mkdirSync(imageDirectory, { recursive: true })
    const filename = randomBytes(16).toString('hex') + '.webp'
    await sharp(bytes, { limitInputPixels: 12000000 }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toFile(path.join(imageDirectory, filename))
    reply(res, { ok: true, image: '/products/uploads/' + filename }); return
  }
  const data = JSON.parse((await body(req)).toString('utf8'))
  const mod = await server.ssrLoadModule('/src/data/products.ts?t=' + Date.now())
  const code = String(Number(data.code)), name = String(data.name || '').trim(), price = Number(data.price)
  if (!/^\d{1,5}$/.test(String(data.code)) || Number(code) < 1 || !name || name.length > 150 || !mod.categories.some(c => c.id === data.category) || !Number.isFinite(price) || price <= 0 || price > 1000000000 || !Array.isArray(data.tags) || data.tags.length > 40 || data.tags.some(tag => typeof tag !== 'string' || tag.length > 100) || typeof data.visible !== 'boolean') {
    reply(res, { ok: false, error: 'Kiểm tra mã, tên, danh mục, giá và tag.' }, 400); return
  }
  const custom = JSON.parse(fs.readFileSync(customPath, 'utf8'))
  if (mod.allProducts.some(p => Number(p.code) === Number(code)) || custom.some(p => Number(p.code) === Number(code))) { reply(res, { ok: false, error: 'Mã sản phẩm đã tồn tại. Hãy chọn mã khác.' }, 409); return }
  if (typeof data.image !== 'string' || !/^\/products\/uploads\/[a-f0-9]{32}\.webp$/.test(data.image) || !fs.existsSync(path.join(imageDirectory, path.basename(data.image)))) { reply(res, { ok: false, error: 'Vui lòng tải ảnh lên trước.' }, 400); return }
  const accents = { nam: 'cyan', nu: 'brand', giadinh: 'gold', treem: 'brand', caotuoi: 'violet', thethao: 'cyan', dongvat: 'brand', xe: 'gold', phukien: 'violet', duongpho: 'cyan', movie: 'violet', famous: 'gold', cartoon: 'brand' }
  const product = { id: 'sp-' + code, code, name, category: data.category, series: 'Sản phẩm mới', price, material: 'Resin 3D cao cấp', rating: 0, reviews: 0, badge: 'Mới', inStock: true, accent: accents[data.category], image: data.image, tags: data.tags.map(tag => tag.trim()).filter(Boolean), description: String(data.description || '').trim().slice(0, 1000) || 'Mô hình ' + name + ', phù hợp trưng bày và dựng diorama.', highlights: ['Chi tiết sắc nét', 'Phù hợp trưng bày và dựng diorama'], visible: data.visible }
  const staged = customPath + '.tmp'
  fs.writeFileSync(staged, JSON.stringify([...custom, product], null, 2) + '\n')
  fs.renameSync(staged, customPath)
  const changed = await server.moduleGraph.getModuleByUrl('/src/data/customProducts.json')
  if (changed) server.moduleGraph.invalidateModule(changed)
  reply(res, { ok: true, product }, 201)
}
