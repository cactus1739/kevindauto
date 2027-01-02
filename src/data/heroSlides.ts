import savedEdits from './heroSlideEdits.json'

export interface HeroEdits {
  version: number
  images: Record<string, string>
  titles?: Record<string, string>
  removed?: string[]
}

interface HeroSlide {
  id: string
  image: string
  label: string
  title: string
}

const defaultSlides: HeroSlide[] = [
  { id: 'b1', image: '/banners/slide-1.webp', label: 'Phong cách', title: 'Lịch lãm với blazer xanh navy' },
  { id: 'b2', image: '/banners/slide-2.webp', label: 'Streetwear', title: 'Bụi bặm phong cách oversize' },
  { id: 'b3', image: '/banners/slide-3.webp', label: 'Cá tính', title: 'Năng động sắc màu đường phố' },
  { id: 'b4', image: '/banners/slide-4.webp', label: 'Đời thường', title: 'Giản dị mà cuốn hút' },
  { id: 'b5', image: '/banners/slide-5.webp', label: 'Năng động', title: 'Trẻ trung tràn đầy sức sống' },
  { id: 'b6', image: '/banners/slide-6.webp', label: 'Cổ điển', title: 'Da nâu phong trần lịch lãm' },
  { id: 'b7', image: '/banners/slide-7.webp', label: 'Gợi cảm', title: 'Quyến rũ trong từng dáng đứng' },
  { id: 'b8', image: '/banners/slide-8.webp', label: 'Cá tính', title: 'Graffiti đậm chất nổi loạn' },
]

export const builtInHeroEdits: HeroEdits = savedEdits
export const heroWriteUrl = import.meta.env.DEV ? '/api/admin/hero' : '/api/admin.php?action=hero'
const uploadedImage = /^\/products\/uploads\/([a-f0-9]{32})\.webp$/

export function newHeroSlideId(image: string) {
  const filename = uploadedImage.exec(image)?.[1]
  if (!filename) throw new Error('Đường dẫn ảnh không hợp lệ.')
  return 's-' + filename
}

export function getHeroSlides(edits: HeroEdits): HeroSlide[] {
  const images = import.meta.env.DEV ? edits.images : { ...builtInHeroEdits.images, ...edits.images }
  const titles = import.meta.env.DEV ? edits.titles : { ...builtInHeroEdits.titles, ...edits.titles }
  const removed = new Set(import.meta.env.DEV ? edits.removed : [
    ...(builtInHeroEdits.removed ?? []), ...(edits.removed ?? []),
  ])
  const slides = defaultSlides.map(slide => ({
    ...slide,
    image: uploadedImage.test(images[slide.id]) ? images[slide.id] : slide.image,
  }))
  for (const [id, image] of Object.entries(images)) {
    if (/^s-[a-f0-9]{32}$/.test(id) && uploadedImage.test(image)) {
      slides.push({ id, image, label: 'Bộ sưu tập', title: 'Ảnh nổi bật' })
    }
  }
  return slides.filter(slide => !removed.has(slide.id)).map(slide => ({
    ...slide,
    title: titles?.[slide.id] ?? slide.title,
  }))
}

export async function loadHeroEdits(signal?: AbortSignal): Promise<HeroEdits> {
  const url = import.meta.env.DEV ? heroWriteUrl : '/api/catalog.php?section=hero'
  const response = await fetch(url, { cache: 'no-store', signal })
  const data = await response.json()
  if (!response.ok || !data.ok || !Number.isInteger(data.version) || !data.images || typeof data.images !== 'object') {
    throw new Error('Không tải được danh sách ảnh trang chủ.')
  }
  return data
}
