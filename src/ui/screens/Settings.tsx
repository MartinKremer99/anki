import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { exportAll, importAll, type ImportResult } from '../../data/backup'
import { EPOCHS } from '../../data/seed'
import type { Epoch } from '../../domain/types'
import { cardsText, repo, useApp, useToast } from '../app-state'
import { IconButton, Label, LineButton, TopBar } from '../parts'
import { SyncStatus } from './SyncStatus'

export function Settings() {
  const { settings, epochs } = useApp()
  const navigate = useNavigate()
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [gone, setGone] = useState<ImportResult | null>(null)

  const download = async () => {
    const blob = new Blob([JSON.stringify(await exportAll(repo.db), null, 1)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `karteikarten-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }
  const upload = async (f: File | undefined) => {
    if (!f) return
    try {
      const result = await importAll(repo, JSON.parse(await f.text()))
      setGone(result.deletedHere.some((r) => r.table === 'cards') ? result : null)
      toast({ text: result.changed ? 'Sicherung eingelesen' : 'Es war schon alles da' })
    } catch {
      toast({ text: 'Das ist keine Sicherung dieser App.' })
    }
  }
  const box = 'flex flex-col gap-3 rounded-2xl bg-white p-5'
  return (
    <main className="page mx-auto flex max-w-[720px] flex-col gap-4">
      <TopBar title="Einstellungen" onBack={() => navigate('/')} />
      <section className={box}>
        <label className="flex flex-col gap-1.5">
          <Label>Datum des Aufsatzes</Label>
          <input type="date" value={settings?.examDate ?? ''} onChange={(e) => void repo.put('settings', { examDate: e.target.value || null }, 'settings')} className="h-12 rounded-xl border-2 border-edge bg-white px-3 text-[17px]" />
        </label>
        <p className="text-[16px] leading-6 text-soft">Nur zur Anzeige auf der Startseite. Am Lernen ändert es nichts.</p>
      </section>
      <section className={box}>
        <h2 className="text-[18px] font-extrabold">Deine Karten</h2>
        <LineButton small onClick={() => navigate('/import')}>Mehrere Karten einfügen</LineButton>
        <div className="grid grid-cols-2 gap-2.5">
          <LineButton small onClick={() => void download()}>Sichern</LineButton>
          <LineButton small onClick={() => file.current?.click()}>Einlesen</LineButton>
        </div>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Sicherung wählen" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
        {gone && (
          <div className="flex flex-col gap-2 rounded-xl bg-mark p-4">
            <p>In der Sicherung {gone.deletedHere.filter((r) => r.table === 'cards').length === 1 ? 'ist eine Karte, die' : `sind ${cardsText(gone.deletedHere.filter((r) => r.table === 'cards').length)}, die`} du später gelöscht hast.</p>
            <LineButton small onClick={() => void gone.bringBack().then(() => { setGone(null); toast({ text: 'Wieder da' }) })}>Zurückholen</LineButton>
          </div>
        )}
        <p className="text-[16px] leading-6 text-soft">Die Sicherung ist eine Datei mit allen Karten und allem, was du gelernt hast.</p>
      </section>
      <SyncStatus className={box} />
      <section className={box}>
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-extrabold">Epochen</h2>
          <button type="button" className="h-11 rounded-xl px-2 font-bold" onClick={() => setEditing(!editing)}>{editing ? 'Fertig' : 'Bearbeiten'}</button>
        </div>
        {editing && (
          <>
            <ul className="flex flex-col divide-y divide-line">{epochs.map((e, i) => <EpochRow key={e.id} epoch={e} above={epochs[i - 1]} below={epochs[i + 1]} />)}</ul>
            <LineButton small onClick={() => void repo.put('epochs', { name: 'Neue Epoche', year: null, color: '#dfe4ec', position: (epochs.at(-1)?.position ?? 0) + 1 })}>Epoche hinzufügen</LineButton>
          </>
        )}
      </section>
    </main>
  )
}

function EpochRow({ epoch, above, below }: { epoch: Epoch; above?: Epoch; below?: Epoch }) {
  const toast = useToast()
  const [name, setName] = useState(epoch.name)
  const [year, setYear] = useState(epoch.year === null ? '' : String(epoch.year))
  const [asking, setAsking] = useState(false)
  const swap = async (other: Epoch) => {
    await repo.patch('epochs', epoch.id, { position: other.position })
    await repo.patch('epochs', other.id, { position: epoch.position })
  }
  const remove = async () => {
    await repo.deleteEpoch(epoch.id)
    toast({ text: `${epoch.name} entfernt, Karten liegen bei Grundbegriffe` })
  }
  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex items-center gap-1.5">
        <label className="relative size-11 shrink-0 rounded-xl border-2 border-edge" style={{ background: epoch.color }}>
          <span className="sr-only">Farbe von {epoch.name}</span>
          <select value={epoch.color} onChange={(e) => void repo.patch('epochs', epoch.id, { color: e.target.value })} className="absolute inset-0 size-full cursor-pointer opacity-0">
            {!EPOCHS.some((x) => x.color === epoch.color) && <option value={epoch.color}>Jetzige Farbe</option>}
            {EPOCHS.map((x) => <option key={x.id} value={x.color}>Farbe von {x.name}</option>)}
          </select>
        </label>
        <input aria-label="Name der Epoche" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => (name.trim() ? void repo.patch('epochs', epoch.id, { name: name.trim() }) : setName(epoch.name))} className="h-11 min-w-0 flex-1 rounded-lg px-2 text-[17px] font-semibold" />
        <input aria-label="Beginn, Jahr" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} onBlur={() => void repo.patch('epochs', epoch.id, { year: year ? Number(year) : null })} className="h-11 w-15 rounded-lg px-1 text-right text-[17px] tabular-nums" />
      </div>
      <div className="flex justify-end">
        <IconButton icon="up" label={`${epoch.name} nach oben`} disabled={!above} onClick={() => above && void swap(above)} />
        <IconButton icon="down" label={`${epoch.name} nach unten`} disabled={!below} onClick={() => below && void swap(below)} />
        <button type="button" className="h-12 rounded-xl px-3 text-[16px] font-bold text-[#b3262d]" onClick={() => (asking ? void remove() : setAsking(true))} onBlur={() => setAsking(false)}>{asking ? 'Wirklich entfernen' : 'Entfernen'}</button>
      </div>
    </li>
  )
}
