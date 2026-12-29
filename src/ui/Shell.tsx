import { Outlet, useLocation, useNavigate } from 'react-router'
import { BASICS } from '../domain/types'
import { useApp, useMedia } from './app-state'
import { Icon } from './icons'
import { useLearn } from './useLearn'

/** From 900 px a column with everything important stays on the left. While learning it is hidden. */
export function Shell() {
  const wide = useMedia('(min-width: 900px)')
  const { pathname } = useLocation()
  // The same tree at every width, so nothing half-typed is lost when the iPad is turned.
  const column = wide && pathname !== '/lernen'
  return (
    <div className={column ? 'grid grid-cols-[316px_minmax(0,1fr)]' : ''}>
      {column && <Column />}
      <div key="screen" className="min-w-0"><Outlet /></div>
    </div>
  )
}

function Column() {
  const { areas, suggestion, area } = useApp()
  const navigate = useNavigate()
  const learn = useLearn()
  const { pathname } = useLocation()
  const s = suggestion
  const foot = 'h-13 rounded-[14px] border-2 border-night-line text-[16px] font-bold'
  return (
    <nav aria-label="Übersicht" className="night sticky top-0 flex h-dvh flex-col bg-ink px-5 pt-7 pb-6 text-[#eef1fb]">
      <button type="button" aria-label="Start" onClick={() => navigate('/')} className="flex h-21 shrink-0 items-center gap-3.5 rounded-2xl bg-sun px-4.5 text-left text-ink">
        {s ? (
          <>
            <span className="text-[46px] leading-none font-black tracking-[-0.05em] [font-stretch:80%]">{s.times ? `${s.times}×` : 'Neu'}</span>
            <span className="flex min-w-0 flex-col"><span className="truncate text-[17px] leading-6 font-extrabold">{area(s.areaId).name}</span><span className="text-[15px] leading-5 font-medium">{s.started ? `Noch ${s.left} von ${s.total}` : `Runde ${s.times + 1}`}</span></span>
          </>
        ) : <span className="text-[18px] font-extrabold">Start</span>}
      </button>
      <button type="button" onClick={() => navigate('/suche')} className="mt-3.5 flex h-12 shrink-0 items-center gap-2.5 rounded-xl bg-night-field px-3.5 text-night-text"><Icon name="search" size={20} /> Suchen</button>
      <ul className="mt-3 mb-3.5 min-h-0 flex-1 overflow-y-auto">
        {areas.map((a) => {
          const on = pathname === `/epoche/${a.id}`
          return (
            <li key={a.id}>
              <button type="button" aria-current={on || undefined} onClick={() => navigate(`/epoche/${a.id}`)} className={`flex h-11.5 w-full items-center gap-3 rounded-[10px] px-3 text-left ${on ? 'bg-night-on' : ''}`}>
                {a.id !== BASICS && <><span className="w-9 shrink-0 text-[14px] text-night-soft tabular-nums">{a.year}</span><span className="size-3.5 shrink-0 rounded-full border-[3px]" style={{ borderColor: a.color, background: a.times ? a.color : 'transparent' }} /></>}
                <span className="min-w-0 flex-1 truncate font-bold">{a.name}</span>
                <span className="count text-[20px]">{a.times}×</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="grid shrink-0 grid-cols-2 gap-2.5">
        <button type="button" className={foot} onClick={() => void learn.mixed()}>Gemischt</button>
        <button type="button" className={foot} onClick={() => void learn.wobbly()}>Wacklige</button>
        <button type="button" className={foot} onClick={() => navigate('/themen')}>Themen</button>
        <button type="button" className={foot} onClick={() => navigate('/einstellungen')}>Einstellungen</button>
      </div>
    </nav>
  )
}
