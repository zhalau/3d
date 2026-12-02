import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'

// Разрешаем возвращаться только на свои страницы, чтобы ?next= нельзя было
// использовать для редиректа на чужой сайт (open redirect).
function safeNext(raw) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/'
  return raw
}

export default function LoginPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))

  const [tab, setTab] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [fields, setFields] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={next} replace />

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFields({})
    try {
      if (tab === 'login') await api.login(form.email.trim(), form.password)
      else await api.register(form.name.trim(), form.email.trim(), form.password)
      navigate(next, { replace: true })
    } catch (err) {
      if (err.fields) setFields(err.fields)
      if (!err.fields || err.message !== 'validation failed') setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page narrow">
      <div className="auth-card">
        <div className="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === 'login'}
            className={tab === 'login' ? 'active' : ''}
            onClick={() => setTab('login')}
          >
            Вход
          </button>
          <button
            role="tab"
            aria-selected={tab === 'register'}
            className={tab === 'register' ? 'active' : ''}
            onClick={() => setTab('register')}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={submit} noValidate>
          {tab === 'register' && (
            <label className="field">
              Имя
              <input value={form.name} onChange={set('name')} autoComplete="name" maxLength={100} required />
              {fields.name && <span className="field-error">{fields.name}</span>}
            </label>
          )}
          <label className="field">
            Почта
            <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
            {fields.email && <span className="field-error">{fields.email}</span>}
          </label>
          <label className="field">
            Пароль
            <input
              type="password"
              value={form.password}
              onChange={set('password')}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              minLength={8}
              required
            />
            {fields.password && <span className="field-error">{fields.password}</span>}
            {tab === 'register' && !fields.password && <span className="hint">Минимум 8 символов</span>}
          </label>

          {error && <p className="error">{error}</p>}

          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Секунду…' : tab === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>
        </form>
      </div>
    </div>
  )
}
