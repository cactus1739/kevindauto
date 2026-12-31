import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { productGallery } from './product-gallery.mjs'

test('live visibility updates both customer catalogue and product lookup', async () => {
  const bundle = await build({
    stdin: { contents: "export { applyOnlineCatalog } from './src/lib/onlineCatalog'; export { allProducts, products, productsById } from './src/data/products'; export const loadSearch = () => import('./src/lib/search')", resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, platform: 'node', format: 'cjs', write: false, define: { 'import.meta.env.DEV': 'true' },
  })
  const module = { exports: {} }
  new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
  const { applyOnlineCatalog, allProducts, products, productsById, loadSearch } = module.exports
  const baseline = products.map(product => Number(product.code))
  assert.equal(baseline.includes(4450), false)
  assert.ok(allProducts.some(product => Number(product.code) === 4450))
  applyOnlineCatalog({ overrides: { 4450: { name: 'Thuyền thử hiển thị', price: 55000 } }, visibleCodes: [...baseline, 4450] })
  assert.equal(products.find(product => Number(product.code) === 4450).name, 'Thuyền thử hiển thị')
  assert.equal(productsById['sp-4450'].price, 55000)
  const galleryProduct = allProducts.find(product => product.code === '4433')
  const oldCover = galleryProduct.image
  const extraImage = './products/extra-gallery.webp'
  galleryProduct.images = [oldCover, extraImage]
  const replacement = '/products/uploads/' + 'b'.repeat(32) + '.webp'
  applyOnlineCatalog({ overrides: { 4433: { image: replacement } } })
  assert.equal(productsById['sp-4433'].image, replacement)
  assert.deepEqual(productsById['sp-4433'].images, [replacement, extraImage])
  applyOnlineCatalog({ overrides: { 4433: { image: 'https://untrusted.example/image.jpg' } } })
  assert.equal(productsById['sp-4433'].image, replacement)
  applyOnlineCatalog({ overrides: { 4433: { image: extraImage, images: [replacement, extraImage] } } })
  assert.equal(productsById['sp-4433'].image, extraImage)
  assert.deepEqual(productsById['sp-4433'].images, [replacement, extraImage])
  applyOnlineCatalog({ overrides: { 4433: { image: extraImage, images: [extraImage, replacement] } } })
  assert.equal(productsById['sp-4433'].image, extraImage)
  assert.deepEqual(productsById['sp-4433'].images, [extraImage, replacement])
  const localProduct = { image: extraImage, images: [extraImage, replacement] }
  assert.deepEqual(productGallery({ image: extraImage, images: [replacement, extraImage] }, localProduct), { image: extraImage, images: [replacement, extraImage] })
  applyOnlineCatalog({ overrides: { 4433: { image: extraImage, images: [extraImage] } } })
  assert.deepEqual(productsById['sp-4433'].images, [extraImage])
  applyOnlineCatalog({ overrides: { 4433: { image: replacement, images: [] } } })
  assert.equal(productsById['sp-4433'].image, extraImage)
  applyOnlineCatalog({ overrides: {}, visibleCodes: baseline.filter(code => code !== 4433) })
  assert.equal(products.some(product => Number(product.code) === 4450), false)
  assert.equal(products.some(product => Number(product.code) === 4433), false)
  assert.equal(productsById['sp-4450'], undefined)
  assert.equal(productsById['sp-4433'], undefined)
  const created = { code: '5000', id: 'sp-5000', name: 'Sản phẩm upload mới', category: 'nu', price: 88000, image: '/products/uploads/' + 'a'.repeat(32) + '.webp', tags: ['mới'], description: 'Mới tạo', rating: 0, reviews: 0 }
  applyOnlineCatalog({ overrides: {}, visibleCodes: [...baseline, 5000], customProducts: [created] })
  assert.equal(productsById['sp-5000'].price, 88000)
  const { searchProducts } = await loadSearch()
  assert.equal(searchProducts('5000')[0].code, '5000')
  assert.equal(products.find(p => p.code === '5000').name, created.name)
  applyOnlineCatalog({ overrides: {}, visibleCodes: [...baseline, 5000], customProducts: [created] })
  assert.equal(allProducts.filter(p => p.code === '5000').length, 1)
  applyOnlineCatalog({ overrides: {}, visibleCodes: baseline, customProducts: [] })
  assert.equal(productsById['sp-5000'], undefined)
})
