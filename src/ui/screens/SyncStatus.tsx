import { useLiveQuery } from 'dexie-react-hooks'
import { useState, useSyncExternalStore } from 'react'
import { cloud, plural, repo } from '../app-state'
import { LineButton } from '../parts'
import { SignInForm } from './SignIn'

const nameOf = (row: object) => { const r = row as { front?: string; title?: string; name?: string }; return (r.front || r.title || r.name || 'Eintrag ohne Titel').slice(0, 60) }

export function SyncStatus({ className }: { className: string }) {
  const state = useSyncExternalStore(cloud.subscribe, cloud.getState)
  const waiting = useLiveQuery(async () => new Set((await repo.db.outbox.toArray()).map((e) => `${e.table}/${e.rowId}`)).size, []) ?? 0
  const [refused, setRefused] = useState(false)
  if (state === 'off') return (
    <section className={className}>
      <h2 className="text-[18px] font-extrabold">Speicherort</h2>
      <p className="text-[16px] leading-6 text-soft">Alles liegt auf diesem Gerät.</p>
    </section>
  )
  const text = state === 'signin' ? 'Melde dich noch einmal an, damit deine Geräte sich wieder abgleichen.'
    : state === 'refused' ? 'Etwas ließ sich nicht sichern, wahrscheinlich ist es zu lang. Kürze es, dann klappt es:'
    : waiting === 0 && state !== 'offline' ? 'Alles gesichert.'
    : `${waiting ? `${plural(waiting, 'Änderung wartet', 'Änderungen warten')}. ` : ''}${state === 'offline' ? 'Gerade keine Verbindung. Du kannst einfach weiterlernen.' : 'Wird gerade gesichert.'}`
  return (
    <section className={className}>
      <h2 className="text-[18px] font-extrabold">Abgleich</h2>
      <p role="status">{text}</p>
      {state === 'signin' && <SignInForm />}
      {state === 'refused' && <ul className="list-disc pl-5">{cloud.refused.map((r) => <li key={r.id}>{nameOf(r.data)}</li>)}</ul>}
      <div className="grid grid-cols-2 gap-2.5">
        <LineButton small disabled={state === 'working'} onClick={() => void cloud.run()}>Jetzt abgleichen</LineButton>
        <LineButton small onClick={() => void cloud.signOut().then((ok) => setRefused(!ok))}>Abmelden</LineButton>
      </div>
      {refused && <p className="rounded-xl bg-mark px-4 py-3 text-[16px] leading-6">Abmelden geht erst, wenn alles gesichert ist. Sonst ginge etwas verloren.</p>}
    </section>
  )
}
