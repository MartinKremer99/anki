import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Session } from '../../domain/session'
import { BASICS } from '../../domain/types'
import { repo, useApp } from '../app-state'
import { BigNumber, IconButton, LineButton, MainButton } from '../parts'
import { useLearn } from '../useLearn'

export function Result() {
  const { area, rounds, suggestion } = useApp()
  const navigate = useNavigate()
  const learn = useLearn()
  const [session, setSession] = useState<Session | null>(null)
  useEffect(() => {
    void repo.loadSession().then((s) => {
      if (!s || s.finished.length === 0) navigate('/', { replace: true })
      else if (s.queue.length) navigate('/lernen', { replace: true })
      else setSession(s)
    })
  }, [navigate])
  if (!session) return <main className="min-h-dvh bg-sun" />

  const undo = async () => { if (await repo.undoLast(session)) navigate('/lernen', { replace: true }) }
  const place = session.areaId ? area(session.areaId) : null
  const done = rounds.filter((r) => r.areaId === session.areaId && r.completedAt !== null).sort((a, b) => a.completedAt! - b.completedAt!)
  const index = done.findIndex((r) => r.id === session.roundId)
  const now = done[index]
  const before = done[index - 1]
  const better = now && before && before.total > 0 && now.firstGo / now.total > before.firstGo / before.total
  const firstGo = session.finished.length - session.missed.length
  const isRound = session.kind === 'round' && place !== null
  const text = session.kind === 'repeat' ? 'Wiederholen zählt nicht als neue Runde.'
    : isRound && now ? `${now.firstGo} von ${now.total} auf Anhieb gewusst.${better ? ` Letztes Mal waren es ${before.firstGo} von ${before.total}.` : ''}`
    : `${firstGo} davon auf Anhieb gewusst.`
  const wobbly = session.kind === 'repeat' ? [] : session.missed
  const nextArea = suggestion && area(suggestion.areaId)

  return (
    <main className="page flex flex-col bg-sun wide:px-12 wide:py-10">
      <div className="flex min-h-12 items-center justify-between font-semibold">
        <span>{isRound ? 'Runde geschafft' : session.kind === 'repeat' ? 'Wacklige wiederholt' : 'Gemischt gelernt'}</span>
        <IconButton icon="undo" label="Letzte Bewertung zurücknehmen" className="-mr-3" onClick={() => void undo()} />
      </div>
      <h1 className="mt-7 flex flex-col wide:mt-12">
        <BigNumber>{place ? `${place.times}×` : `${session.finished.length}`}</BigNumber>
        <span className="tight mt-7 text-[40px] leading-[43px] font-extrabold hyphens-auto wide:text-[52px] wide:leading-14">{place ? `${place.name} gelernt` : session.finished.length === 1 ? 'Karte gelernt' : 'Karten gelernt'}</span>
      </h1>
      <p className="mt-2.5 text-[18px] leading-[26px] wide:text-[20px]">{text}</p>
      <div className="mt-auto flex flex-col gap-3 pt-6">
        {wobbly.length ? <MainButton sun onClick={() => void learn.repeat(wobbly, session.areaId)}>{wobbly.length === 1 ? '1 wacklige wiederholen' : `${wobbly.length} wacklige wiederholen`}</MainButton>
          : nextArea ? <MainButton sun onClick={() => void learn.round(nextArea.id)}>Weiter mit {nextArea.name}</MainButton>
          : <MainButton sun onClick={() => navigate('/')}>Zum Start</MainButton>}
        <div className="grid grid-cols-3 gap-2.5">
          {place ? <LineButton small onClick={() => void learn.round(session.areaId ?? BASICS)}>Runde {place.times + 1}</LineButton> : <LineButton small onClick={() => navigate('/themen')}>Themen</LineButton>}
          <LineButton small onClick={() => navigate('/ueberblick')}>Überblick</LineButton>
          <LineButton small onClick={() => navigate('/')}>Fertig</LineButton>
        </div>
      </div>
    </main>
  )
}
