import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { allProducts } from '../src/data/products.ts'

const outputDir = path.resolve(process.argv[2] || '../outputs/tick-review-3000')
await mkdir(outputDir, { recursive: true })
const reviewed = allProducts.filter((p) => Number(p.code) >= 3000).sort((a, b) => Number(a.code) - Number(b.code))
const records = []
const crops = new Map()

for (const product of reviewed) {
  const image = path.resolve('public', product.image.replace(/^\.?\//, ''))
  const crop = await sharp(image).resize(320, 438, { fit: 'fill' })
    .extract({ left: 0, top: 306, width: 128, height: 132 }).removeAlpha().raw().toBuffer()
  let greenPixels = 0
  let minX = 128, minY = 132, maxX = -1, maxY = -1
  for (let y = 0; y < 96; y++) {
    for (let x = 5; x < 90; x++) {
      const i = (y * 128 + x) * 3
      const [r, g, b] = crop.subarray(i, i + 3)
      if (g >= 85 && g > r * 1.3 && g > b * 1.25 && g - Math.min(r, b) > 35) {
        greenPixels++
        minX = Math.min(minX, x); maxX = Math.max(maxX, x)
        minY = Math.min(minY, y); maxY = Math.max(maxY, y)
      }
    }
  }
  const hasTickCandidate = greenPixels >= 35
  const record = { code: Number(product.code), name: product.name, image: product.image, greenPixels, hasTickCandidate,
    bounds: maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } }
  records.push(record)
  crops.set(record.code, await sharp(crop, { raw: { width: 128, height: 132, channels: 3 } }).png().toBuffer())
}

for (let hundred = 3000; hundred < 5000; hundred += 100) {
  const group = records.filter((r) => r.code >= hundred && r.code < hundred + 100)
  const width = 1280, height = Math.ceil(group.length / 10) * 156
  const layers = []
  for (let i = 0; i < group.length; i++) {
    const record = group[i], left = (i % 10) * 128, top = Math.floor(i / 10) * 156
    layers.push({ input: crops.get(record.code), left, top })
    const fill = record.hasTickCandidate ? '#14532d' : '#333333'
    const label = `<svg width="128" height="24"><rect width="128" height="24" fill="${fill}"/><text x="64" y="17" text-anchor="middle" fill="white" font-family="Arial" font-size="14">${record.code} · ${record.greenPixels}</text></svg>`
    layers.push({ input: Buffer.from(label), left, top: top + 132 })
  }
  await sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).composite(layers).png().toFile(path.join(outputDir, `review-${hundred}.png`))
}
await writeFile(path.join(outputDir, 'audit.json'), JSON.stringify(records, null, 2))
console.log(JSON.stringify({ reviewed: records.length, tickCandidates: records.filter((r) => r.hasTickCandidate).length,
  noTickCandidates: records.filter((r) => !r.hasTickCandidate).length,
  byHundred: Object.fromEntries(Array.from({length:20}, (_, i) => 3000+i*100).map((start) => [start, {
    keep: records.filter((r) => r.code>=start && r.code<start+100 && r.hasTickCandidate).length,
    remove: records.filter((r) => r.code>=start && r.code<start+100 && !r.hasTickCandidate).length,
  }])) }))
