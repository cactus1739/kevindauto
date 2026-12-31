import { useState, type FormEvent } from 'react'
import { Loader2, X } from 'lucide-react'
import { categories, type Category } from '../data/products'
import ProductImageEditor from './ProductImageEditor'

interface CreatedProduct {
  id: string; code: string; name: string; category: Category; tags: string[]; price: number
  image?: string; images?: string[]; visible: boolean; version?: string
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
  const [image, setImage] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [imageUploading, setImageUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState('')
  const [error, setError] = useState('')
  const api = (action: string) => isLocal ? '/api/admin/' + action : '/api/admin.php?action=' + action

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (imageUploading) return
    if (!image || !images.length) { setError('Chọn ít nhất một ảnh sản phẩm trước khi lưu.'); return }
    setBusy(true); setError('')
    try {
      setStage('Đang tạo sản phẩm…')
      const response = await fetch(api('create'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ code: code.trim(), name: name.trim(), category, price: Number(price), tags: tags.split(',').map(tag => tag.trim()).filter(Boolean), description: description.trim(), visible, image, images }),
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
          <button type="button" onClick={onClose} disabled={busy || imageUploading} aria-label="Đóng form thêm sản phẩm" className="rounded-full p-2 hover:bg-white/10 disabled:opacity-40"><X className="h-5 w-5" /></button>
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
          <ProductImageEditor image={image || undefined} images={images} csrf={csrf} isLocal={isLocal} disabled={busy || imageUploading} onUploadingChange={setImageUploading} onChange={(image, images) => { setImage(image); setImages(images); setError('') }} />
          <label className="flex items-center gap-3 rounded-xl bg-white/5 p-3 text-sm"><input type="checkbox" checked={visible} onChange={event => setVisible(event.target.checked)} className="h-4 w-4" />Hiển thị sản phẩm trên website sau khi lưu</label>
          {error && <p role="alert" className="text-sm text-brand-300">{error}</p>}
          <button type="submit" disabled={busy || imageUploading} className="btn-primary w-full justify-center disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{imageUploading ? 'Đang tải bộ ảnh…' : busy ? stage : 'Tạo sản phẩm'}</button>
        </form>
      </section>
    </div>
  )
}
