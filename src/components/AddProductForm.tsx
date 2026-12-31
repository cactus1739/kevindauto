import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Upload, X } from 'lucide-react'
import { categories, type Category } from '../data/products'

interface CreatedProduct {
  id: string; code: string; name: string; category: Category; tags: string[]; price: number
  image?: string; visible: boolean; version?: string
}
interface Props {
  csrf: string
  suggestedCode: number
  isLocal: boolean
  onClose: () => void
  onCreated: (product: CreatedProduct) => void
}

export default function AddProductForm({ csrf, suggestedCode, isLocal, onClose, onCreated }: Props) {
  const [code, setCode] = useState(suggestedCode <= 99999 ? String(suggestedCode) : '')
  const [name, setName] = useState('')
  const [category, setCategory] = useState<Category>('nam')
  const [price, setPrice] = useState('30000')
  const [tags, setTags] = useState('')
  const [description, setDescription] = useState('')
  const [visible, setVisible] = useState(true)
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [uploadedPath, setUploadedPath] = useState('')
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState('')
  const [error, setError] = useState('')
  const api = (action: string) => isLocal ? '/api/admin/' + action : '/api/admin.php?action=' + action

  useEffect(() => {
    if (!image) { setPreview(''); return }
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!image) { setError('Chọn ảnh sản phẩm trước khi lưu.'); return }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 6 * 1024 * 1024) {
      setError('Chọn ảnh JPG, PNG hoặc WebP tối đa 6 MB.'); return
    }
    setBusy(true); setError('')
    try {
      let path = uploadedPath
      if (!path) {
        setStage('Đang tải ảnh…')
        const form = new FormData(); form.append('image', image)
        const response = await fetch(api('upload'), { method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: form })
        const data = await response.json()
        if (!response.ok || !data.ok) throw new Error(data.error || 'Không tải được ảnh.')
        path = data.image; setUploadedPath(path)
      }
      setStage('Đang tạo sản phẩm…')
      const response = await fetch(api('create'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ code: code.trim(), name: name.trim(), category, price: Number(price), tags: tags.split(',').map(tag => tag.trim()).filter(Boolean), description: description.trim(), visible, image: path }),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Không tạo được sản phẩm.')
      onCreated(data.product)
    } catch (err) { setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ.') }
    finally { setBusy(false); setStage('') }
  }
  const input = 'mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm outline-none focus:border-brand-400'
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="add-product-title" className="mx-auto my-4 max-w-2xl rounded-2xl border border-white/10 bg-ink-950 p-5 shadow-2xl">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id="add-product-title" className="text-lg font-bold">Thêm sản phẩm mới</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Đóng form thêm sản phẩm" className="rounded-full p-2 hover:bg-white/10 disabled:opacity-40"><X className="h-5 w-5" /></button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-sm">Mã sản phẩm<input autoFocus type="number" min={1} max={99999} step={1} required className={input} value={code} onChange={event => setCode(event.target.value)} /><span className="mt-1 block text-xs text-slate-400">Mã mới từ 1–99999, không trùng sản phẩm cũ.</span></label>
            <label className="block text-sm">Giá (₫)<input type="number" min={1} max={1000000000} step={1} required className={input} value={price} onChange={event => setPrice(event.target.value)} /></label>
          </div>
          <label className="block text-sm">Tên sản phẩm<input required maxLength={150} className={input} value={name} onChange={event => setName(event.target.value)} /></label>
          <label className="block text-sm">Danh mục<select className={input} value={category} onChange={event => setCategory(event.target.value as Category)}>{categories.map(item => <option key={item.id} value={item.id} className="bg-ink-900">{item.label}</option>)}</select></label>
          <label className="block text-sm">Tag (cách nhau bằng dấu phẩy)<input className={input} maxLength={1500} value={tags} onChange={event => setTags(event.target.value)} placeholder="vd: nam, streetwear, đứng" /></label>
          <label className="block text-sm">Mô tả (không bắt buộc)<textarea rows={3} maxLength={1000} className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/5 p-3 text-sm outline-none focus:border-brand-400" value={description} onChange={event => setDescription(event.target.value)} /></label>
          <label className="block rounded-xl border border-dashed border-white/20 p-4 text-sm">
            <span className="mb-2 flex items-center gap-2 font-semibold"><Upload className="h-4 w-4" />Ảnh sản phẩm</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} onChange={event => { setImage(event.target.files?.[0] ?? null); setUploadedPath(''); setError('') }} className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-white" />
            <span className="mt-2 block text-xs text-slate-400">JPG, PNG hoặc WebP; tối đa 6 MB, 12 megapixel.</span>
            {preview && <img src={preview} alt="Xem trước ảnh sản phẩm mới" className="mx-auto mt-3 max-h-52 rounded-lg object-contain" />}
          </label>
          <label className="flex items-center gap-3 rounded-xl bg-white/5 p-3 text-sm"><input type="checkbox" checked={visible} onChange={event => setVisible(event.target.checked)} className="h-4 w-4" />Hiển thị sản phẩm trên website sau khi lưu</label>
          {error && <p role="alert" className="text-sm text-brand-300">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full justify-center disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? stage : 'Tạo sản phẩm'}</button>
        </form>
      </section>
    </div>
  )
}
