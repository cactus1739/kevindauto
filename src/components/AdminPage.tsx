import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Plus, Save, Search } from 'lucide-react'
import { categories, categoryLabel, type Category } from '../data/products'
import AdminAccess from './AdminAccess'
import HeroImageAdmin from './HeroImageAdmin'
import AddProductForm from './AddProductForm'
import ProductImageEditor from './ProductImageEditor'

interface AdminResult {
  id: string
  code: string
  name: string
  category: Category
  tags: string[]
  price: number
  image?: string
  images?: string[]
  visible: boolean
  version?: string
}

const BLOCK_SIZE = 100

export default function AdminPage() {
  const isDev = import.meta.env.DEV
  const [auth, setAuth] = useState({ ready: isDev, authenticated: isDev, setupRequired: false, csrf: '', username: '' })
  const [authError, setAuthError] = useState('')
  const [addingProduct, setAddingProduct] = useState(false)
  const [maxCode, setMaxCode] = useState(4999)
  const blocks = Array.from({ length: Math.ceil((maxCode + 1) / BLOCK_SIZE) }, (_, i) => i * BLOCK_SIZE)
  const apiUrl = (action: string) => isDev ? '/api/admin/' + action : '/api/admin.php?action=' + action
  useEffect(() => {
    if (isDev) return
    fetch('/api/admin.php?action=status', { cache: 'no-store', credentials: 'same-origin' })
      .then(async response => { const data = await response.json(); if (!response.ok || !data.ok) throw new Error(data.error || 'Không kết nối được máy chủ.'); setAuth({ ...data, ready: true }) })
      .catch(() => setAuthError('Không kết nối được trang quản trị. Vui lòng tải lại trang.'))
  }, [isDev])
  const logout = async () => {
    try {
      const response = await fetch(apiUrl('logout'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': auth.csrf }, body: '{}' })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error()
      setAuth({ ready: true, authenticated: false, setupRequired: false, csrf: data.csrf, username: '' })
      setSelected(null); setResults([])
    } catch { setAuthError('Chưa đăng xuất được. Vui lòng thử lại.') }
  }
  const [query, setQuery] = useState('')
  const [rangeStart, setRangeStart] = useState<number | null>(null)
  const [filterCategory, setFilterCategory] = useState<Category | 'all'>('all')
  const [results, setResults] = useState<AdminResult[]>([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<AdminResult | null>(null)
  const [editName, setEditName] = useState('')
  const [editCategory, setEditCategory] = useState<Category>('nam')
  const [editTags, setEditTags] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editVisible, setEditVisible] = useState(true)
  const [editImage, setEditImage] = useState('')
  const [editImages, setEditImages] = useState<string[]>([])
  const [imageUploading, setImageUploading] = useState(false)
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!auth.authenticated) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params =
          rangeStart !== null
            ? `from=${rangeStart}&to=${rangeStart + BLOCK_SIZE - 1}`
            : `q=${encodeURIComponent(query)}`
        const categoryParam = filterCategory !== 'all' ? `&category=${filterCategory}` : ''
        const res = await fetch(`${apiUrl('search')}${isDev ? '?' : '&'}${params}${categoryParam}`, { cache: 'no-store' })
        const data = await res.json()
        if (!res.ok || !data.ok) throw new Error(data.error || 'Không tìm được sản phẩm.')
        setResults(data.results ?? [])
        if (Number.isInteger(data.maxCode)) setMaxCode(Math.max(4999, data.maxCode))
      } catch {
        setResults([])
      } finally {
        setLoading(false)
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [query, rangeStart, filterCategory, auth.authenticated])

  const selectBlock = (start: number) => {
    setQuery('')
    setRangeStart(start)
  }

  const selectProduct = (product: AdminResult) => {
    setSelected(product)
    setEditName(product.name)
    setEditCategory(product.category)
    setEditTags(product.tags.join(', '))
    setEditPrice(String(product.price))
    setEditVisible(product.visible)
    setEditImage(product.image || '')
    setEditImages([...new Set([...(product.images ?? []), product.image].filter((image): image is string => Boolean(image)))])
    setImageUploading(false)
    setSaving('idle')
    setErrorMsg('')
  }

  const save = async () => {
    if (!selected || !editName.trim() || imageUploading || !editImage || !editImages.length) return
    const price = Number(editPrice)
    if (!Number.isFinite(price) || price <= 0) {
      setSaving('error')
      setErrorMsg('Giá không hợp lệ')
      return
    }
    setSaving('saving')
    setErrorMsg('')
    const tags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    try {
      const res = await fetch(apiUrl('save'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': auth.csrf },
        body: JSON.stringify({ code: selected.code, name: editName.trim(), category: editCategory, tags, price, visible: editVisible, version: selected.version, ...(editImage !== selected.image || JSON.stringify(editImages) !== JSON.stringify([...new Set([...(selected.images ?? []), selected.image].filter(Boolean))]) ? { image: editImage, images: editImages } : {}) }),
      })
      const data = await res.json()
      if (data.ok) {
        setSaving('saved')
        const updated: AdminResult = data.product ?? { ...selected, name: editName.trim(), category: editCategory, tags, price, visible: editVisible, image: editImage || selected.image, images: editImages }
        setSelected(updated)
        setEditImage(updated.image || '')
        setEditImages([...new Set([...(updated.images ?? []), updated.image].filter((image): image is string => Boolean(image)))])
        setResults((prev) => prev.map((r) => (r.id === selected.id ? updated : r)))
      } else {
        setSaving('error')
        setErrorMsg(data.error || 'Có lỗi xảy ra')
      }
    } catch (err) {
      setSaving('error')
      setErrorMsg(String(err))
    }
  }

  return (
    <main className="min-h-screen bg-ink-950 text-white">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-ink-950/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[108rem] items-center gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <a
            href="/"
            className="grid h-10 w-10 place-items-center rounded-full bg-white/5 hover:bg-white/10"
            aria-label="Về trang chủ"
          >
            <ArrowLeft className="h-5 w-5" />
          </a>
          <div>
            <h1 className="font-display text-lg font-bold">Quản trị sản phẩm</h1>
            <p className="text-xs text-slate-400">
              {isDev ? 'Chỉnh sửa trên máy — cần deploy để cập nhật website.' : 'Lưu thay đổi để cập nhật website trên mọi máy.'}
            </p>
          </div>
          {!isDev && auth.authenticated && <button type="button" onClick={logout} className="ml-auto rounded-xl bg-white/10 px-3 py-2 text-sm">Đăng xuất</button>}
        </div>
      </header>

      {authError && <p role="alert" className="mx-auto max-w-md p-4 text-brand-300">{authError}</p>}
      {!auth.ready ? <p className="p-8 text-center text-slate-400">Đang kết nối…</p> : !auth.authenticated ? (
        <AdminAccess setupRequired={auth.setupRequired} csrf={auth.csrf} onAuthenticated={(csrf, username) => { setAuth({ ready: true, authenticated: true, setupRequired: false, csrf, username }); setAuthError('') }} />
      ) : (
      <div className="mx-auto max-w-[108rem] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-4 flex flex-col items-start justify-between gap-x-4 sm:flex-row">
          <div className="w-full min-w-0 max-w-4xl">
            <HeroImageAdmin csrf={auth.csrf} />
          </div>
          <button type="button" onClick={() => setAddingProduct(true)} className="btn-primary shrink-0"><Plus className="h-4 w-4" />Thêm sản phẩm</button>
        </div>
        {addingProduct && <AddProductForm csrf={auth.csrf} suggestedCode={maxCode + 1} isLocal={isDev} onClose={() => setAddingProduct(false)} onCreated={product => {
          setAddingProduct(false); setRangeStart(null); setFilterCategory('all'); setQuery(product.code)
          setMaxCode(current => Math.max(current, Number(product.code))); selectProduct(product); setSaving('saved')
        }} />}
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(16rem,0.78fr)_minmax(0,3.15fr)]">
          <aside aria-label="Tìm kiếm và lọc sản phẩm" className="min-w-0 rounded-2xl border border-white/10 p-4 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                aria-label="Tìm theo mã hoặc tên sản phẩm"
                value={query}
                onChange={(e) => {
                  setRangeStart(null)
                  setQuery(e.target.value)
                }}
                placeholder="Tìm theo mã hoặc tên sản phẩm..."
                className="h-12 w-full rounded-2xl border border-white/10 bg-white/5 pl-12 pr-4 text-sm font-medium outline-none focus:border-brand-400"
              />
            </label>

            <div className="mt-3">
              <span className="mb-1.5 block text-xs font-semibold text-slate-400">Lọc theo danh mục:</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterCategory('all')}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    filterCategory === 'all' ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Tất cả
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilterCategory(c.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      filterCategory === c.id ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3">
              <span className="mb-1.5 block text-xs font-semibold text-slate-400">Duyệt theo nhóm mã:</span>
              <div className="flex flex-wrap gap-1.5">
                {blocks.map((start) => (
                  <button
                    key={start}
                    type="button"
                    onClick={() => selectBlock(start)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold tabular transition ${
                      rangeStart === start ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {String(start).padStart(4, '0')}
                  </button>
                ))}
              </div>
            </div>

            {rangeStart !== null && (
              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => selectBlock(Math.max(0, rangeStart - BLOCK_SIZE))}
                  disabled={rangeStart === 0}
                  className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" /> Nhóm trước
                </button>
                <span className="text-xs text-slate-500">
                  Đang xem {String(rangeStart).padStart(4, '0')} - {String(rangeStart + BLOCK_SIZE - 1).padStart(4, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => selectBlock(rangeStart + BLOCK_SIZE)}
                  className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Nhóm sau <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </aside>

          <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)]">
            <section aria-label="Danh sách sản phẩm" className="max-h-[48dvh] min-w-0 overflow-y-auto rounded-2xl border border-white/10 md:sticky md:top-24 md:max-h-[calc(100dvh-7rem)]">
              {loading && <p className="p-4 text-sm text-slate-400">Đang tìm...</p>}
              {!loading && results.length === 0 && (
                <p className="p-4 text-sm text-slate-400">Tìm theo mã hoặc tên, hoặc chọn một nhóm mã để xem sản phẩm.</p>
              )}
              <ul>
                {results.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => selectProduct(r)}
                      className={`flex w-full items-center gap-3 border-b border-white/5 px-4 py-3 text-left transition hover:bg-white/5 ${
                        selected?.id === r.id ? 'bg-brand-500/10' : ''
                      }`}
                    >
                      <span className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-white/10">
                        {r.image && <img src={r.image} alt="" className="h-full w-full object-cover" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{r.name}</span>
                        <span className="block text-xs text-slate-400">
                          #{r.code} · {categoryLabel[r.category]} · {r.visible ? 'Đang hiện' : 'Đang ẩn'}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-label="Chỉnh sửa sản phẩm" className="min-w-0 rounded-2xl border border-white/10 p-4 sm:p-5">
              {!selected ? (
                <p className="text-sm text-slate-400">Chọn một sản phẩm trong danh sách để chỉnh sửa.</p>
              ) : (
                <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] 2xl:items-start">
                  <div className="min-w-0">
                    <ProductImageEditor key={selected.id} image={editImage || undefined} images={editImages} originalImage={selected.image} originalImages={selected.images} csrf={auth.csrf} isLocal={isDev} disabled={saving === 'saving'} onUploadingChange={setImageUploading} onChange={(image, images) => { setEditImage(image); setEditImages(images); setSaving('idle') }} />
                    <p className="mt-2 text-center text-xs text-slate-400">Mã {selected.code}</p>
                  </div>

                  <div className="flex min-w-0 flex-col gap-4">
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <p className="mb-2 text-xs font-semibold text-slate-300">Hiển thị trên website</p>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={editVisible}
                        aria-label="Hiển thị trên website"
                        onClick={() => { setEditVisible(value => !value); setSaving('idle') }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-bold transition ${editVisible ? 'bg-cyan2-400/15 text-cyan2-400' : 'bg-white/10 text-slate-300'}`}
                      >
                        <span>{editVisible ? 'Đang hiện trên website' : 'Đang ẩn trên website'}</span>
                        <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${editVisible ? 'bg-cyan2-400' : 'bg-slate-600'}`}>
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${editVisible ? 'left-5' : 'left-0.5'}`} />
                        </span>
                      </button>
                      <p className="mt-2 text-xs text-slate-400">Trạng thái được áp dụng khi bấm Lưu thay đổi. Sản phẩm ẩn vẫn còn trong trang quản trị.</p>
                    </div>

                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-300">Tên sản phẩm</span>
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-brand-400"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-300">Danh mục</span>
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as Category)}
                        className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-brand-400"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id} className="bg-ink-900">
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                        Tag (cách nhau bằng dấu phẩy)
                      </span>
                      <input
                        value={editTags}
                        onChange={(e) => setEditTags(e.target.value)}
                        placeholder="vd: nữ, streetwear, cô gái đội mũ"
                        className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-brand-400"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-300">Giá (₫)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm outline-none focus:border-brand-400"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={save}
                      disabled={saving === 'saving' || imageUploading || !editName.trim() || !editImage || !editImages.length}
                      className="btn-primary justify-center disabled:opacity-60"
                    >
                      {saving === 'saving' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      Lưu thay đổi
                    </button>

                    {saving === 'saved' && (
                      <p className="text-sm text-cyan2-400">{isDev ? 'Đã lưu vào dữ liệu local.' : 'Đã lưu lên website. Khách xem trang sẽ nhận dữ liệu mới khi tải lại.'}</p>
                    )}
                    {saving === 'error' && <p className="text-sm text-brand-300">Lỗi: {errorMsg}</p>}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
      )}
    </main>
  )
}
