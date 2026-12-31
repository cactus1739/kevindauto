import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

const output = path.resolve(process.argv[2] || '.admin-build')
await mkdir(output, { recursive: true })
const bundle = await build({ entryPoints: ['src/data/products.ts'], bundle: true, platform: 'node', format: 'cjs', write: false })
const module = { exports: {} }
new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(module, module.exports, createRequire(import.meta.url))
const { allProducts, products, categories } = module.exports
if (allProducts.length < 4000 || products.length < 3000 || new Set(allProducts.map(p => Number(p.code))).size !== allProducts.length) throw new Error('Unexpected catalogue; export aborted.')
await writeFile(path.join(output, 'catalog-base.json'), JSON.stringify({ products: allProducts, visibleCodes: products.map(p => Number(p.code)), categories: categories.map(c => c.id), exportedAt: new Date().toISOString() }))
console.log(`Exported ${allProducts.length} products (${products.length} visible).`)
