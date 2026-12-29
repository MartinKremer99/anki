import { useNavigate } from 'react-router'
import { BASICS } from '../../domain/types'
import { cardsText, useApp } from '../app-state'
import { Bar, IconButton, TopBar } from '../parts'
import { useLearn } from '../useLearn'

export function Overview() {
  const { areas, stats } = useApp()
  const navigate = useNavigate()
  const learn = useLearn()
  const all = [...stats.values()]
  const wobbly = all.filter((s) => s.status === 'wackelt').length
  const askable = all.filter((s) => s.status !== 'unfertig').length
  return (
    <main className="night flex h-dvh flex-col bg-ink pt-[calc(env(safe-area-inset-top)+16px)] text-[#eef1fb]">
      <div className="mx-auto w-full max-w-[720px] shrink-0 px-6 pb-3">
        <TopBar title="Überblick" onBack={() => navigate('/')}><IconButton icon="search" label="Karten suchen" className="-mr-3" onClick={() => navigate('/suche')} /></TopBar>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <button type="button" disabled={askable === 0} className="h-13 rounded-[14px] bg-[#eef1fb] text-[16px] font-bold text-ink disabled:opacity-50" onClick={() => void learn.mixed()}>Alles gemischt</button>
          <button type="button" disabled={wobbly === 0} className="h-13 rounded-[14px] border-2 border-[#7485bf] text-[16px] font-bold disabled:opacity-50" onClick={() => void learn.wobbly()}>Nur was wackelt</button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ul className="relative mx-auto max-w-[720px] px-6 pb-[calc(env(safe-area-inset-bottom)+28px)]">
          <li aria-hidden="true" className="absolute top-5 left-[82px] w-0.5 bg-[#41507f]" style={{ height: Math.max(0, areas.length - 2) * 68 }} />
          {areas.map((a) => a.id === BASICS ? (
            <li key={a.id} className="pt-2">
              <button type="button" onClick={() => navigate(`/epoche/${a.id}`)} className="flex h-15 w-full items-center justify-between rounded-[14px] border-2 border-[#41507f] px-4 text-left">
                <span className="text-[18px] font-bold">{a.name}</span>
                <span className="count text-[28px]">{a.times}×</span>
              </button>
            </li>
          ) : (
            <li key={a.id}>
              <button type="button" onClick={() => navigate(`/epoche/${a.id}`)} className="flex h-[68px] w-full items-start rounded-lg text-left">
                <span className="w-11 shrink-0 pt-2 text-[15px] leading-5 text-night-soft tabular-nums">{a.year}</span>
                <span className="relative mt-2.5 ml-[7px] size-4 shrink-0 rounded-full border-[3px]" style={{ borderColor: a.color, background: a.times ? a.color : 'var(--color-ink)' }} />
                <span className="flex min-w-0 flex-1 flex-col pt-1.5 pl-4">
                  <span className="truncate text-[18px] leading-6 font-bold">{a.name}</span>
                  <span className="mb-1 text-[15px] leading-[19px] text-night-soft">{a.cards.length ? cardsText(a.cards.length) : 'Noch keine Karten'}</span>
                  <Bar share={a.solid} color={a.color} night />
                </span>
                <span className="count w-15 shrink-0 pt-2 text-right text-[30px] leading-9">{a.times}×</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
