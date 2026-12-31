import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, GripVertical, Loader2, Star, Upload, X } from 'lucide-react'

interface Props {
  image?: string
  images?: string[]
  originalImage?: string
  originalImages?: string[]
  csrf: string
  isLocal: boolean
  disabled: boolean
  onChange: (image: string, images: string[]) => void
  onUploadingChange: (uploading: boolean) => void
}
const uniqueImages = (image?: string, images: string[] = []) => [...new Set([...images, image].filter((value): value is string => Boolean(value)))]
const MAX_IMAGES = 12

export default function ProductImageEditor({ image, images = [], originalImage, originalImages = [], csrf, isLocal, disabled, onChange, onUploadingChange }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const dragTarget = useRef<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const pictures = uniqueImages(image, images)
  const original = uniqueImages(originalImage, originalImages)
  const changed = image !== originalImage || JSON.stringify(pictures) !== JSON.stringify(original)
  useEffect(() => () => { controller.current?.abort() }, [])

  const move = (source: string, target: string) => {
    if (disabled || uploading || source === target) return
    const from = pictures.indexOf(source), to = pictures.indexOf(target)
    if (from < 0 || to < 0) return
    const next = [...pictures]
    next.splice(from, 1)
    next.splice(to, 0, source)
    onChange(image || next[0], next)
    setAnnouncement(`Đã chuyển ảnh ${from + 1} đến vị trí ${to + 1}. Bấm lưu để áp dụng.`)
  }
  const resetDrag = () => { setDragging(null); setDropTarget(null); dragTarget.current = null }

  const upload = async (files: File[]) => {
    if (!files.length) return
    if (pictures.length + files.length > MAX_IMAGES) { setError('Mỗi sản phẩm tối đa 12 ảnh. Hãy chọn ít ảnh hơn hoặc gỡ bớt ảnh.'); if (input.current) input.current.value = ''; return }
    const invalid = files.find(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024)
    if (invalid) { setError(`${invalid.name}: cần ảnh JPG, PNG hoặc WebP tối đa 6 MB.`); if (input.current) input.current.value = ''; return }
    const request = new AbortController(); controller.current = request
    setError(''); setUploading(true); onUploadingChange(true)
    const next = [...pictures]
    let completed = 0
    try {
      for (const [index, file] of files.entries()) {
        setProgress(`Đang tải ảnh ${index + 1}/${files.length}…`)
        const form = new FormData(); form.append('image', file)
        const response = await fetch(isLocal ? '/api/admin/upload' : '/api/admin.php?action=upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form, signal: request.signal })
        const data = await response.json()
        if (!response.ok || !data.ok) throw new Error(`${file.name}: ${data.error || 'Không tải được ảnh.'}`)
        if (request.signal.aborted) return
        next.push(data.image); completed++
        onChange(image || next[0], [...next])
      }
    } catch (err) {
      if (!request.signal.aborted) setError(`Đã tải ${completed}/${files.length} ảnh. ${err instanceof Error ? err.message : 'Không tải được ảnh.'} Các ảnh đã tải vẫn được giữ để bạn lưu.`)
    } finally {
      if (!request.signal.aborted) { setUploading(false); onUploadingChange(false); setProgress('') }
      if (input.current) input.current.value = ''
    }
  }
  const remove = (url: string) => {
    const next = pictures.filter(item => item !== url)
    onChange(url === image ? next[0] || '' : image || next[0] || '', next)
    setError('')
  }
  return (
    <div className="space-y-3 rounded-xl border border-white/10 p-3">
      <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold">Bộ ảnh sản phẩm</p><span className="text-xs text-slate-400">{pictures.length}/{MAX_IMAGES} ảnh</span></div>
      {image && <img src={image} alt="Ảnh đại diện đang chọn" className="mx-auto max-h-56 w-full rounded-xl bg-white/5 object-contain" />}
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" disabled={disabled || uploading} onChange={event => void upload(Array.from(event.target.files ?? []))} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {pictures.map((url, index) => (
          <div key={url} data-gallery-image={url} className={`overflow-hidden rounded-xl border ${dropTarget === url && dragging !== url ? 'ring-2 ring-brand-400 border-brand-400' : url === image ? 'border-cyan2-400' : 'border-white/15'} ${dragging === url ? 'opacity-50' : ''}`}>
            <div className="flex items-center justify-between gap-1 border-b border-white/10 px-1 py-1">
              <button type="button" disabled={disabled || uploading || pictures.length < 2}
                aria-label={`Kéo để sắp xếp ảnh ${index + 1}`} title="Kéo thả để đổi vị trí; hoặc dùng phím mũi tên"
                className="flex touch-none select-none items-center gap-1 rounded p-2 text-xs text-slate-300 cursor-grab active:cursor-grabbing disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-brand-400"
                onPointerDown={event => {
                  if (event.button !== 0 || disabled || uploading) return
                  event.currentTarget.setPointerCapture(event.pointerId)
                  setDragging(url); setDropTarget(url); dragTarget.current = url
                }}
                onPointerMove={event => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
                  const card = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-gallery-image]')
                  const target = card?.getAttribute('data-gallery-image') ?? null
                  dragTarget.current = target && pictures.includes(target) ? target : null
                  setDropTarget(dragTarget.current)
                }}
                onPointerUp={event => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
                  const target = dragTarget.current
                  resetDrag()
                  event.currentTarget.releasePointerCapture(event.pointerId)
                  if (target) move(url, target)
                }}
                onPointerCancel={resetDrag} onLostPointerCapture={resetDrag}
                onKeyDown={event => {
                  const step = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : 0
                  if (!step) return
                  event.preventDefault()
                  if (pictures[index + step]) move(url, pictures[index + step])
                }}><GripVertical className="h-4 w-4" />{index + 1}</button>
              <div className="flex">
                <button type="button" disabled={disabled || uploading || index === 0} aria-label={`Chuyển ảnh ${index + 1} lên trước`} onClick={() => move(url, pictures[index - 1])} className="rounded p-2 hover:bg-white/10 disabled:opacity-25"><ArrowLeft className="h-3.5 w-3.5" /></button>
                <button type="button" disabled={disabled || uploading || index === pictures.length - 1} aria-label={`Chuyển ảnh ${index + 1} ra sau`} onClick={() => move(url, pictures[index + 1])} className="rounded p-2 hover:bg-white/10 disabled:opacity-25"><ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <img src={url} alt={`Ảnh sản phẩm ${index + 1}`} draggable={false} className="aspect-square w-full bg-white/5 object-contain" />
            <button type="button" disabled={disabled || uploading || url === image} aria-pressed={url === image} onClick={() => onChange(url, pictures)} className="flex w-full items-center justify-center gap-1 px-1 py-2 text-xs font-semibold disabled:opacity-70">
              <Star className={`h-3.5 w-3.5 ${url === image ? 'fill-cyan2-400 text-cyan2-400' : ''}`} />{url === image ? 'Ảnh đại diện' : 'Chọn đại diện'}
            </button>
            <button type="button" disabled={disabled || uploading} onClick={() => remove(url)} aria-label={`Gỡ ảnh ${index + 1} khỏi bộ ảnh`} className="flex w-full items-center justify-center gap-1 border-t border-white/10 px-2 py-1.5 text-xs text-slate-400 disabled:opacity-40"><X className="h-3 w-3" />Gỡ ảnh</button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled || uploading || pictures.length >= MAX_IMAGES} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20 disabled:opacity-50">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{uploading ? progress : 'Tải thêm ảnh'}</button>
        {changed && !uploading && <button type="button" disabled={disabled} onClick={() => { onChange(originalImage || original[0] || '', original); setError('') }} className="rounded-xl px-3 py-2 text-xs text-slate-300 hover:bg-white/5">Hủy thay đổi bộ ảnh</button>}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <details className="text-xs text-slate-400">
        <summary className="w-fit cursor-pointer rounded py-1 font-medium text-slate-300 hover:text-white focus-visible:ring-2 focus-visible:ring-brand-400">
          Hướng dẫn bộ ảnh
        </summary>
        <div className="mt-2 space-y-2">
          <p>Kéo biểu tượng cạnh số thứ tự để sắp xếp ảnh, hoặc dùng nút mũi tên. Thứ tự ảnh không làm đổi ảnh đại diện. Bấm lưu sản phẩm để áp dụng.</p>
          <p>Chọn nhiều ảnh cùng lúc. JPG/PNG/WebP, tối đa 6 MB mỗi ảnh. Chọn ảnh đại diện rồi lưu sản phẩm để áp dụng.</p>
          <p>Gỡ ảnh chỉ loại khỏi bộ ảnh; file ảnh cũ vẫn được giữ trên máy chủ.</p>
        </div>
      </details>
      {!pictures.length && <p className="text-xs text-brand-300">Cần ít nhất một ảnh trước khi lưu sản phẩm.</p>}
      {error && <p role="alert" className="text-sm text-brand-300">{error}</p>}
    </div>
  )
}
