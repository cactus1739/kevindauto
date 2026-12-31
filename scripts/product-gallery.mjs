import fs from 'node:fs'
import path from 'node:path'

export function productGallery(body, current) {
  const original = [...new Set([current?.image, ...(current?.images ?? [])].filter(value => typeof value === 'string' && value))]
  const explicit = Object.hasOwn(body, 'images')
  if (explicit && (!Array.isArray(body.images) || !body.images.length || body.images.length > 12 || body.images.some(image => typeof image !== 'string' || !image))) return null
  const image = body.image ?? current?.image ?? body.images?.[0]
  if (typeof image !== 'string' || !image) return null
  const images = [...new Set(explicit ? body.images : [image, ...original.filter(url => url !== current?.image)])]
  if (!images.includes(image) || images.length > 12) return null
  for (const url of images) {
    if (original.includes(url)) continue
    if (!/^\/products\/uploads\/[a-f0-9]{32}\.webp$/.test(url) || !fs.existsSync(path.join(process.cwd(), 'public/products/uploads', path.basename(url)))) return null
  }
  return { image, images: [image, ...images.filter(url => url !== image)] }
}
