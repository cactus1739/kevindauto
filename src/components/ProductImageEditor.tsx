import { useEffect, useRef, useState } from 'react'
import { Loader2, Upload, X } from 'lucide-react'

interface Props {
  image?: string
  originalImage?: string
  csrf: string
  isLocal: boolean
  disabled: boolean
  onChange: (image: string) => void
  onUploadingChange: (uploading: boolean) => void
}

export default function ProductImageEditor({ image, originalImage, csrf, isLocal, disabled, onChange, onUploadingChange }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [preview, setPreview] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => { controller.current?.abort() }, [])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const upload = async (file?: File) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024) {
      setError('Chọn ảnh JPG, PNG hoặc WebP tối đa 6 MB.'); return
    }
    const request = new AbortController()
    controller.current = request
    setPreview(URL.createObjectURL(file)); setError(''); setUploading(true); onUploadingChange(true)
    try {
      const form = new FormData(); form.append('image', file)
      const response = await fetch(isLocal ? '/api/admin/upload' : '/api/admin.php?action=upload', { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form, signal: request.signal })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Không tải được ảnh.')
      if (!request.signal.aborted) { onChange(data.image); setPreview('') }
    } catch (err) {
      if (!request.signal.aborted) { setError(err instanceof Error ? err.message : 'Không tải được ảnh.'); setPreview('') }
    } finally {
      if (!request.signal.aborted) { setUploading(false); onUploadingChange(false) }
      if (input.current) input.current.value = ''
    }
  }
  const changed = image !== originalImage
  return (
    <div className="space-y-3">
      <span className="mx-auto block aspect-[3/4] max-h-[294px] w-full max-w-[224px] overflow-hidden rounded-2xl bg-white/10">
        {(preview || image) && <img src={preview || image} alt={changed ? 'Xem trước ảnh mới' : 'Ảnh sản phẩm hiện tại'} className="h-full w-full object-contain" />}
      </span>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={disabled || uploading} onChange={event => void upload(event.target.files?.[0])} />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" disabled={disabled || uploading} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/15 disabled:opacity-50">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{uploading ? 'Đang tải ảnh…' : 'Thay ảnh'}
        </button>
        {changed && !uploading && <button type="button" disabled={disabled} onClick={() => { onChange(originalImage || ''); setPreview(''); setError('') }} className="flex items-center gap-1 rounded-xl px-3 py-2 text-xs text-slate-300 hover:bg-white/5"><X className="h-3.5 w-3.5" />Hủy đổi ảnh</button>}
      </div>
      <p className="text-center text-xs text-slate-400">JPG, PNG hoặc WebP, tối đa 6 MB. Ảnh mới chỉ áp dụng khi bấm Lưu thay đổi.</p>
      {changed && !uploading && <p className="text-center text-xs text-cyan2-400">Đã tải ảnh mới. Bấm Lưu thay đổi để cập nhật website.</p>}
      {error && <p role="alert" className="text-center text-sm text-brand-300">{error}</p>}
    </div>
  )
}
