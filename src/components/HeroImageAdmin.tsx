import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { getHeroSlides, heroWriteUrl, loadHeroEdits, newHeroSlideId, type HeroEdits } from '../data/heroSlides'

export default function HeroImageAdmin({ csrf }: { csrf: string }) {
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<string | null>(null)
  const [edits, setEdits] = useState<HeroEdits | null>(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const request = new AbortController()
    setLoading(true)
    setError('')
    void loadHeroEdits(request.signal).then(setEdits).catch(() => {
      if (!request.signal.aborted) setError('Không tải được danh sách ảnh. Hãy đóng và mở lại mục này.')
    }).finally(() => { if (!request.signal.aborted) setLoading(false) })
    return () => request.abort()
  }, [open])

  function chooseImage(id: string | null) {
    target.current = id
    input.current?.click()
  }

  async function saveImage(file: File) {
    if (!edits || busy) return
    const id = target.current
    setMessage('')
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024) {
      setError('Chọn ảnh JPG, PNG hoặc WebP tối đa 6 MB.')
      return
    }
    setBusy(true)
    try {
      const form = new FormData()
      form.append('image', file)
      const upload = await fetch(import.meta.env.DEV ? '/api/admin/upload' : '/api/admin.php?action=upload', {
        method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form,
      })
      const uploaded = await upload.json()
      if (!upload.ok || !uploaded.ok || typeof uploaded.image !== 'string') {
        throw new Error(uploaded.error || 'Không tải được ảnh.')
      }
      const response = await fetch(heroWriteUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ id: id ?? newHeroSlideId(uploaded.image), image: uploaded.image, version: edits.version }),
      })
      const saved = await response.json()
      if (response.status === 409) {
        setEdits(await loadHeroEdits())
        throw new Error('Danh sách ảnh vừa được cập nhật. Hãy chọn lại ảnh cần thay đổi.')
      }
      if (!response.ok || !saved.ok) throw new Error(saved.error || 'Không lưu được ảnh trang chủ.')
      setEdits(saved)
      setMessage(id ? 'Đã thay ảnh trang chủ.' : 'Đã thêm ảnh trang chủ.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không lưu được ảnh trang chủ.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer rounded font-semibold focus-visible:ring-2 focus-visible:ring-brand-400">Ảnh trình chiếu trang chủ</summary>
      <div className="mt-4 space-y-3">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void saveImage(file)
        }} />
        {loading ? <p role="status" className="text-sm text-slate-300">Đang tải danh sách ảnh…</p> : edits && (
          <>
            <button type="button" disabled={busy} className="btn-primary disabled:opacity-50" onClick={() => chooseImage(null)}>
              <ImagePlus className="h-4 w-4" />Thêm ảnh
            </button>
            <p className="text-xs text-slate-300">Ảnh được lưu ngay sau khi tải lên.</p>
            {busy && <p role="status" className="text-sm text-slate-300">Đang tải và lưu ảnh…</p>}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {getHeroSlides(edits).map((slide, index) => (
                <li key={slide.id} className="overflow-hidden rounded-xl border border-white/10">
                  <img src={slide.image} alt="" loading="lazy" className="aspect-[4/5] w-full bg-black/20 object-contain" />
                  <div className="space-y-2 p-2">
                    <p className="truncate text-xs text-slate-200" title={slide.title}>{index + 1}. {slide.title}</p>
                    <button type="button" disabled={busy} onClick={() => chooseImage(slide.id)} aria-label={'Thay ảnh ' + (index + 1) + ': ' + slide.title} className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-50">Thay ảnh</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {message && <p role="status" className="text-sm text-slate-200">{message}</p>}
        {error && <p role="alert" className="text-sm text-brand-300">{error}</p>}
      </div>
    </details>
  )
}
