import { useState, type FormEvent } from 'react'

interface Props {
  setupRequired: boolean
  csrf: string
  onAuthenticated: (csrf: string, username: string) => void
}

export default function AdminAccess({ setupRequired, csrf, onAuthenticated }: Props) {
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (setupRequired && password !== confirmation) { setError('Hai mật khẩu chưa khớp.'); return }
    setBusy(true); setError('')
    try {
      const response = await fetch(`/api/admin.php?action=${setupRequired ? 'setup' : 'login'}`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ username, password, ...(setupRequired ? { setupCode } : {}) }),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Không thể đăng nhập.')
      setPassword(''); setConfirmation(''); setSetupCode('')
      onAuthenticated(data.csrf, data.username)
    } catch (err) { setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ.') }
    finally { setBusy(false) }
  }
  const inputClass = 'mt-2 h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm outline-none focus:border-brand-400'
  return (
    <form onSubmit={submit} className="mx-auto my-8 max-w-md space-y-5 rounded-2xl border border-white/10 p-6">
      <h2 className="text-lg font-bold">{setupRequired ? 'Thiết lập tài khoản quản trị' : 'Đăng nhập quản trị'}</h2>
      {setupRequired && <p className="text-sm text-slate-300">Nhập mã thiết lập đã được cung cấp và tự đặt mật khẩu. Bạn chỉ cần làm bước này một lần.</p>}
      {setupRequired && <label className="block text-sm">Mã thiết lập<input className={inputClass} type="password" autoComplete="off" value={setupCode} onChange={e => setSetupCode(e.target.value)} required /></label>}
      <label className="block text-sm">Tên đăng nhập<input className={inputClass} autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} pattern="[a-zA-Z0-9_.-]{3,40}" required /></label>
      <label className="block text-sm">Mật khẩu<input className={inputClass} type="password" autoComplete={setupRequired ? 'new-password' : 'current-password'} minLength={setupRequired ? 12 : undefined} maxLength={72} value={password} onChange={e => setPassword(e.target.value)} required /></label>
      {setupRequired && <label className="block text-sm">Nhập lại mật khẩu<input className={inputClass} type="password" autoComplete="new-password" minLength={12} maxLength={72} value={confirmation} onChange={e => setConfirmation(e.target.value)} required /></label>}
      {setupRequired && <p className="text-xs text-slate-400">Dùng mật khẩu riêng dài ít nhất 12 ký tự.</p>}
      {error && <p role="alert" className="text-sm text-brand-300">{error}</p>}
      <button disabled={busy} className="btn-primary w-full justify-center disabled:opacity-60">{busy ? 'Đang xử lý…' : setupRequired ? 'Tạo tài khoản quản trị' : 'Đăng nhập'}</button>
    </form>
  )
}
