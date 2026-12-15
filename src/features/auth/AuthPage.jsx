import { useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useSelector } from 'react-redux'
import { useLoginMutation, useSignupMutation } from './authApi'
import { errorMessage } from '../../app/api'
import GateIcon from '../../components/GateIcon'
import { useT } from '../../i18n'

export default function AuthPage({ mode }) {
  const isSignup = mode === 'signup'
  const status = useSelector((s) => s.auth.status)
  const [login, loginState] = useLoginMutation()
  const [signup, signupState] = useSignupMutation()
  const { isLoading, error } = isSignup ? signupState : loginState
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const t = useT()

  if (status === 'in') return <Navigate to="/" replace />

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const submit = (e) => {
    e.preventDefault()
    if (isSignup) signup(form)
    else login({ email: form.email, password: form.password })
  }

  return (
    <main className="auth">
      <form className="card auth-card" onSubmit={submit}>
        <div className="brand">
          <span className="brand-mark"><GateIcon size={20} strokeWidth={1.8} /></span>
          <span className="brand-name">{t('Gate Control')}</span>
        </div>
        <h1>{isSignup ? t('Create account') : t('Sign in')}</h1>
        {isSignup && (
          <label className="field">{t('Full name')}
            <input value={form.name} onChange={set('name')} required autoComplete="name" />
          </label>
        )}
        <label className="field">{t('Email')}
          <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
        </label>
        <label className="field">{t('Password')}
          <input type="password" value={form.password} onChange={set('password')} required minLength={isSignup ? 8 : 1}
            autoComplete={isSignup ? 'new-password' : 'current-password'} />
          {isSignup && <span className="hint">{t('At least 8 characters')}</span>}
        </label>
        {error && <p className="error" role="alert">{t(errorMessage(error))}</p>}
        <button className="btn btn-primary btn-lg" disabled={isLoading}>
          {isLoading ? t('Please wait…') : isSignup ? t('Create account') : t('Sign in')}
        </button>
        <p className="muted center">
          {isSignup ? <>{t('Have an account?')} <Link to="/login">{t('Sign in')}</Link></> : <>{t('New here?')} <Link to="/signup">{t('Create an account')}</Link></>}
        </p>
      </form>
    </main>
  )
}
