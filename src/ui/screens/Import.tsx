import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { askFor, parseCards } from '../../domain/cardText'
import { cardsText, plural, repo, useApp, useToast } from '../app-state'
import { LineButton, MainButton, TopBar } from '../parts'
import { TYPE_NAMES } from './Learn'

const EXAMPLE = `Zitat: Und meine Seele spannte
Weit ihre Flügel aus,
Woher: Eichendorff, Mondnacht (1837)
Passt zu: Sehnsucht, Natur
Epoche: Romantik
---
Begriff: Alexandriner
Wissen: Sechshebiger Jambus
Zäsur in der Mitte
Epoche: Barock`

export function Import() {
  const { epochs } = useApp()
  const navigate = useNavigate()
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [left, setLeft] = useState<Set<number>>(new Set())
  const { cards, topics, problems } = useMemo(() => parseCards(text, epochs.map((e) => e.name)), [text, epochs])
  const chosen = cards.filter((_, i) => !left.has(i))
  const corrected = cards.filter((c) => c.note).length

  const save = async () => {
    const r = await repo.importDrafts(chosen, topics)
    toast({ text: r.skipped ? `${cardsText(r.added)} gespeichert, ${r.skipped} gab es schon` : `${cardsText(r.added)} gespeichert` })
    navigate('/ueberblick')
  }
  const read = async (files: FileList | null) => {
    const parts = await Promise.all([...(files ?? [])].sort((a, b) => a.name.localeCompare(b.name)).map((f) => f.text()))
    setText([text, ...parts].filter(Boolean).join('\n---\n'))
    setLeft(new Set())
  }

  return (
    <main className="page mx-auto flex max-w-[820px] flex-col gap-4">
      <TopBar title="Mehrere einfügen" onBack={() => navigate(-1)} />
      <p>Karten mit einer Zeile <b>---</b> trennen. Ohne Beschriftung wird die erste Zeile der Begriff, der Rest die Antwort.</p>
      <textarea aria-label="Karten als Text" value={text} placeholder={EXAMPLE} onChange={(e) => { setText(e.target.value); setLeft(new Set()) }} className="h-64 w-full rounded-2xl bg-white p-5 text-[17px] leading-7" />
      <LineButton small onClick={() => file.current?.click()}>Textdateien wählen</LineButton>
      <input ref={file} type="file" accept=".txt,text/plain" multiple className="hidden" aria-label="Textdateien wählen" onChange={(e) => { void read(e.target.files); e.target.value = '' }} />
      {problems.length > 0 && (
        <ul className="rounded-2xl bg-mark px-5 py-4">{problems.map((p, i) => <li key={i}><b>Karte {p.block}:</b> {p.text}</li>)}</ul>
      )}
      {cards.length > 0 && (
        <>
          <h2 className="tight mt-2 text-[24px] font-extrabold">{cardsText(cards.length)}{topics.length > 0 && ` und ${plural(topics.length, 'Thema', 'Themen')}`}</h2>
          {corrected > 0 && <p>Bei {corrected} {corrected === 1 ? 'Karte wurde' : 'Karten wurde'} etwas gegenüber den Notizen berichtigt. Die Stelle ist gelb markiert.</p>}
          <ul className="flex flex-col gap-2.5">
            {cards.map((c, i) => (
              <li key={i} className={`rounded-2xl bg-white p-4 ${left.has(i) ? 'opacity-45' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[15px] font-bold text-soft">{[TYPE_NAMES[c.type], c.epoch || 'Grundbegriffe'].join(', ')}</span>
                  <button type="button" className="-mt-2.5 -mr-2 h-11 shrink-0 rounded-xl px-2 text-[15px] font-bold" onClick={() => setLeft((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n })}>{left.has(i) ? 'Doch nehmen' : 'Weglassen'}</button>
                </div>
                <div className="font-serif text-[19px] leading-7 font-semibold whitespace-pre-line">{c.type === 'zitat' ? `„${c.front}“` : c.front || c.work}</div>
                {c.type !== 'zitat' && c.question && <div className="font-bold">{askFor(c, 'main')}</div>}
                {c.type === 'zitat' && <div>{c.work}</div>}
                {c.observation && <div>{c.observation}</div>}
                {c.points.length > 0 && <ul className="mt-1 list-disc pl-5">{c.points.map((p, j) => <li key={j}>{p}</li>)}</ul>}
                {c.motifs.length > 0 && <div className="mt-1 text-[15px] text-soft">Passt zu: {c.motifs.join(', ')}</div>}
                {c.note && <div className="mt-2 rounded-lg bg-mark px-3 py-2 text-[16px] leading-6">{c.note}</div>}
              </li>
            ))}
          </ul>
          {topics.map((t) => (
            <section key={t.title} className="rounded-2xl bg-white p-4">
              <span className="text-[15px] font-bold text-soft">Thema</span>
              <h3 className="font-serif text-[19px] font-semibold">{t.title}</h3>
              <ul className="mt-1 list-disc pl-5">{t.theses.map((x) => <li key={x.work}><b>{x.work}:</b> {x.text}</li>)}</ul>
            </section>
          ))}
          <div className="sticky bottom-4 pt-2"><MainButton className="shadow-xl" disabled={!chosen.length && !topics.length} onClick={() => void save()}>{cardsText(chosen.length)} speichern</MainButton></div>
        </>
      )}
    </main>
  )
}
