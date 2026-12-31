import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

test('live visibility updates both customer catalogue and product lookup', async () => {
  const bundle = await build({
    stdin: { contents: "export { applyOnlineCatalog } from './src/lib/onlineCatalog'; export { allProducts, products, productsById } from './src/data/products'", resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, platform: 'node', format: 'cjs', write: false, define: { 'import.meta.env.DEV': 'true' },
  })
  const module = { exports: {} }
  new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports)
  const { applyOnlineCatalog, allProducts, products, productsById } = module.exports
  const baseline = products.map(product => Number(product.code))
  assert.equal(baseline.includes(4450), false)
  assert.ok(allProducts.some(product => Number(product.code) === 4450))
  applyOnlineCatalog({ overrides: { 4450: { name: 'Thuyền thử hiển thị', price: 55000 } }, visibleCodes: [...baseline, 4450] })
  assert.equal(products.find(product => Number(product.code) === 4450).name, 'Thuyền thử hiển thị')
  assert.equal(productsById['sp-4450'].price, 55000)
  applyOnlineCatalog({ overrides: {}, visibleCodes: baseline.filter(code => code !== 4433) })
  assert.equal(products.some(product => Number(product.code) === 4450), false)
  assert.equal(products.some(product => Number(product.code) === 4433), false)
  assert.equal(productsById['sp-4450'], undefined)
  assert.equal(productsById['sp-4433'], undefined)
})
