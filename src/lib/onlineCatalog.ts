import { allProducts, products, productsById, categories, type Category, type Product } from '../data/products'

export async function loadOnlineCatalog(): Promise<void> {
  if (import.meta.env.DEV) return
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 3500)
  try {
    const response = await fetch('/api/catalog.php', { cache: 'no-store', signal: controller.signal })
    if (!response.ok) return
    const data = await response.json()
    if (!data.ok || !data.overrides || typeof data.overrides !== 'object') return
    applyOnlineCatalog(data)
  } catch {
    // Keep the built catalogue available if the hosting API is temporarily unavailable.
  } finally { window.clearTimeout(timeout) }
}

// Apply before loading App so search indexes and category counts use the same live visibility.
export function applyOnlineCatalog(data: { overrides: Record<string, { name?: string; category?: Category; tags?: string[]; price?: number; image?: string; images?: string[] }>; visibleCodes?: number[]; customProducts?: unknown[] }): void {
    const validImage = (value: unknown): value is string => typeof value === 'string' && /^(?:\.\/|\/)products\/[a-zA-Z0-9_./-]+\.(?:webp|png|jpe?g)$/.test(value) && !value.includes('..')
    const allowedCategories = new Set(categories.map((category) => category.id))
    const accents = { nam: 'cyan', nu: 'brand', giadinh: 'gold', treem: 'brand', caotuoi: 'violet', thethao: 'cyan', dongvat: 'brand', xe: 'gold', phukien: 'violet', duongpho: 'cyan', movie: 'violet', famous: 'gold', cartoon: 'brand' } as const
    for (const raw of Array.isArray(data.customProducts) ? data.customProducts : []) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Record<string, unknown>
      const code = Number(item.code), category = item.category as Category
      if (!Number.isInteger(code) || code < 1 || code > 99999 || typeof item.name !== 'string' || !item.name.trim() || !allowedCategories.has(category)
        || typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price <= 0
        || typeof item.image !== 'string' || !/^\/products\/uploads\/[a-f0-9]{32}\.webp$/.test(item.image)) continue
      const product: Product = {
        id: 'sp-' + code, code: String(code), name: item.name, category,
        series: typeof item.series === 'string' ? item.series : 'Sản phẩm mới', price: item.price,
        material: typeof item.material === 'string' ? item.material : 'Resin 3D cao cấp',
        rating: typeof item.rating === 'number' && item.rating >= 0 && item.rating <= 5 ? item.rating : 0,
        reviews: typeof item.reviews === 'number' && item.reviews >= 0 ? item.reviews : 0,
        badge: 'Mới', inStock: item.inStock !== false, accent: accents[category], image: item.image,
        images: Array.isArray(item.images) ? item.images.filter((value): value is string => typeof value === 'string' && /^(?:\.\/|\/)products\//.test(value)) : undefined,
        tags: Array.isArray(item.tags) ? item.tags.filter((tag): tag is string => typeof tag === 'string') : [],
        description: typeof item.description === 'string' ? item.description : '',
        highlights: Array.isArray(item.highlights) ? item.highlights.filter((value): value is string => typeof value === 'string') : [],
      }
      const existing = allProducts.find(product => Number(product.code) === code)
      if (existing) Object.assign(existing, product)
      else allProducts.push(product)
    }
    for (const product of allProducts) {
      const override = data.overrides[String(Number(product.code))]
      if (!override || typeof override !== 'object') continue
      if (typeof override.name === 'string' && override.name.trim()) {
        const changed = product.name !== override.name
        product.name = override.name
        if (changed) product.description = `Mô hình ${override.name.charAt(0).toLocaleLowerCase('vi') + override.name.slice(1)} với tạo hình rõ nét, phù hợp trưng bày và dựng diorama.`
      }
      if (override.category && allowedCategories.has(override.category)) {
        product.category = override.category as Category
        product.accent = accents[product.category]
      }
      if (Array.isArray(override.tags) && override.tags.every((tag: unknown) => typeof tag === 'string')) product.tags = override.tags
      const cover = override.image ?? product.image
      if (Array.isArray(override.images)) {
        if (override.images.length >= 1 && override.images.length <= 12 && override.images.every(validImage) && validImage(cover) && override.images.includes(cover)) {
          product.image = cover
          product.images = [cover, ...override.images.filter(image => image !== cover)]
        }
      } else if (validImage(override.image) && override.image !== product.image) {
        product.images = [override.image, ...(product.images ?? []).filter(image => image !== product.image && image !== override.image)]
        product.image = override.image
      }
      if (typeof override.price === 'number' && Number.isFinite(override.price) && override.price > 0) product.price = override.price
    }
    if (Array.isArray(data.visibleCodes) && data.visibleCodes.every((code: unknown) => typeof code === 'number' && Number.isInteger(code))) {
      const visibleCodes = new Set<number>(data.visibleCodes)
      products.splice(0, products.length, ...allProducts.filter(product => visibleCodes.has(Number(product.code))))
      for (const id of Object.keys(productsById)) delete productsById[id]
      for (const product of products) productsById[product.id] = product
    }
}
