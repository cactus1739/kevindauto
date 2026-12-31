import { allProducts, categories, type Category } from '../data/products'

export async function loadOnlineCatalog(): Promise<void> {
  if (import.meta.env.DEV) return
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 3500)
  try {
    const response = await fetch('/api/catalog.php', { cache: 'no-store', signal: controller.signal })
    if (!response.ok) return
    const data = await response.json()
    if (!data.ok || !data.overrides || typeof data.overrides !== 'object') return
    const allowedCategories = new Set(categories.map((category) => category.id))
    const accents = { nam: 'cyan', nu: 'brand', giadinh: 'gold', treem: 'brand', caotuoi: 'violet', thethao: 'cyan', dongvat: 'brand', xe: 'gold', phukien: 'violet', duongpho: 'cyan', movie: 'violet', famous: 'gold', cartoon: 'brand' } as const
    for (const product of allProducts) {
      const override = data.overrides[String(Number(product.code))]
      if (!override || typeof override !== 'object') continue
      if (typeof override.name === 'string' && override.name.trim()) {
        const changed = product.name !== override.name
        product.name = override.name
        if (changed) product.description = `Mô hình ${override.name.charAt(0).toLocaleLowerCase('vi') + override.name.slice(1)} với tạo hình rõ nét, phù hợp trưng bày và dựng diorama.`
      }
      if (allowedCategories.has(override.category)) {
        product.category = override.category as Category
        product.accent = accents[product.category]
      }
      if (Array.isArray(override.tags) && override.tags.every((tag: unknown) => typeof tag === 'string')) product.tags = override.tags
      if (typeof override.price === 'number' && Number.isFinite(override.price) && override.price > 0) product.price = override.price
    }
  } catch {
    // Keep the built catalogue available if the hosting API is temporarily unavailable.
  } finally { window.clearTimeout(timeout) }
}
