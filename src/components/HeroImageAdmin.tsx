import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { getHeroSlides, heroWriteUrl, loadHeroEdits, newHeroSlideId, type HeroEdits } from '../data/heroSlides'

type SlideChange = { id: string } & ({ image: string } | { title: string } | { remove: true })
type SlideEditor = { id: string; mode: 'title'; title: string } | { id: string; mode: 'remove' }

export default function HeroImageAdmin({ csrf }: { csrf: string }) {
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<string | null>(null)
  const [edits, setEdits] = useState<HeroEdits | null>(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [editor, setEditor] = useState<SlideEditor | null>(null)
  const slides = edits ? getHeroSlides(edits) : []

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

  async function saveChange(prepare: () => SlideChange | Promise<SlideChange>, success: string) {
    if (!edits || busy) return
    setMessage('')
    setError('')
    setBusy(true)
    try {
      const change = await prepare()
      const response = await fetch(heroWriteUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ ...change, version: edits.version }),
      })
      const saved = await response.json()
      if (response.status === 409) {
        setEdits(await loadHeroEdits())
        throw new Error('Danh sách ảnh vừa được cập nhật. Hãy kiểm tra lại rồi lưu thay đổi.')
      }
      if (!response.ok || !saved.ok) throw new Error(saved.error || 'Không lưu được ảnh trang chủ.')
      setEdits(saved)
      setEditor(null)
      setMessage(success)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Không lưu được ảnh trang chủ.')
    } finally {
      setBusy(false)
    }
  }

  function saveImage(file: File) {
    const id = target.current
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024) {
      setMessage('')
      setError('Chọn ảnh JPG, PNG hoặc WebP tối đa 6 MB.')
      return
    }
    void saveChange(async () => {
      const form = new FormData()
      form.append('image', file)
      const upload = await fetch(import.meta.env.DEV ? '/api/admin/upload' : '/api/admin.php?action=upload', {
        method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form,
      })
      const uploaded = await upload.json()
      if (!upload.ok || !uploaded.ok || typeof uploaded.image !== 'string') {
        throw new Error(uploaded.error || 'Không tải được ảnh.')
      }
      return { id: id ?? newHeroSlideId(uploaded.image), image: uploaded.image }
    }, id ? 'Đã thay ảnh trang chủ.' : 'Đã thêm ảnh trang chủ.')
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
            {busy && <p role="status" className="text-sm text-slate-300">Đang lưu thay đổi…</p>}
            {!slides.length && <p className="text-sm text-slate-300">Chưa có ảnh trình chiếu.</p>}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {slides.map((slide, index) => (
                <li key={slide.id} className="overflow-hidden rounded-xl border border-white/10">
                  <img src={slide.image} alt="" loading="lazy" className="aspect-[4/5] w-full bg-black/20 object-contain" />
                  <div className="space-y-2 p-2">
                    <p className="break-words text-xs text-slate-200">{index + 1}. {slide.title}</p>
                    {editor?.id === slide.id ? (
                      editor.mode === 'title' ? (
                        <form className="space-y-2" onSubmit={event => {
                          event.preventDefault()
                          const title = editor.title.trim()
                          if (title) void saveChange(() => ({ id: slide.id, title }), 'Đã cập nhật mô tả ảnh.')
                        }}>
                          <label className="block text-xs text-slate-300">
                            Mô tả ảnh
                            <input value={editor.title} required maxLength={120} disabled={busy}
                              onChange={event => setEditor({ ...editor, title: event.target.value })}
                              className="mt-1 w-full rounded-lg border border-white/20 bg-black/20 px-2 py-1.5 text-sm" />
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <button type="submit" disabled={busy || !editor.title.trim()} className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-50">Lưu mô tả</button>
                            <button type="button" disabled={busy} onClick={() => setEditor(null)} className="px-1 text-xs text-slate-300">Hủy</button>
                          </div>
                        </form>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-xs text-slate-300">Xóa ảnh này khỏi trình chiếu?</p>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={busy} onClick={() => void saveChange(() => ({ id: slide.id, remove: true }), 'Đã xóa ảnh khỏi trình chiếu.')} className="rounded-lg bg-red-500/20 px-2 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/30 disabled:opacity-50">Xác nhận xóa</button>
                            <button type="button" disabled={busy} onClick={() => setEditor(null)} className="px-1 text-xs text-slate-300">Hủy</button>
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={busy} onClick={() => chooseImage(slide.id)} aria-label={'Thay ảnh ' + (index + 1) + ': ' + slide.title} className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-50">Thay ảnh</button>
                        <button type="button" disabled={busy} onClick={() => setEditor({ id: slide.id, mode: 'title', title: slide.title })} aria-label={'Sửa mô tả ảnh ' + (index + 1)} className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-50">Sửa mô tả</button>
                        <button type="button" disabled={busy} onClick={() => setEditor({ id: slide.id, mode: 'remove' })} aria-label={'Xóa ảnh ' + (index + 1)} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-50">Xóa ảnh</button>
                      </div>
                    )}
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
