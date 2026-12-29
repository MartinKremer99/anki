import { useState } from 'react'
import { cloud } from '../app-state'
import { MainButton } from '../parts'

const ERRORS = { wrong: 'E-Mail oder Passwort stimmt nicht.', offline: 'Gerade keine Verbindung. Versuch es gleich noch einmal.', unsent: 'Auf diesem Gerät liegt noch Ungesichertes aus einem anderen Konto. Melde dich erst dort an.' }

export function SignInForm({ onDone }: { onDone?: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async () => {
    setBusy(true)
    setError('')
    const result = await cloud.signIn(email.trim(), password).catch(() => 'offline' as const)
    setBusy(false)
    if (result === 'ok') onDone?.()
    else setError(ERRORS[result])
  }
  const field = 'h-14 w-full rounded-2xl border-2 border-ink bg-white px-4 text-[18px]'
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <label className="flex flex-col gap-1 font-bold">E-Mail<input type="email" name="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} /></label>
      <label className="flex flex-col gap-1 font-bold">Passwort<input type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={field} /></label>
      {error && <p role="alert" className="font-bold">{error}</p>}
      <MainButton type="submit" sun disabled={busy}>{busy ? 'Einen Moment' : 'Anmelden'}</MainButton>
    </form>
  )
}

export function SignIn({ onDone }: { onDone: () => void }) {
  return (
    <main className="page flex flex-col bg-sun">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <h1 className="tight mt-16 mb-8 text-[44px] leading-[46px] font-extrabold">Karteikarten</h1>
        <SignInForm onDone={onDone} />
      </div>
    </main>
  )
}
