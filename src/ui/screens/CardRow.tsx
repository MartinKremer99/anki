import { useNavigate } from 'react-router'
import type { Card } from '../../domain/types'
import { formatWork } from '../../domain/works'
import { plural, useApp } from '../app-state'
import { TYPE_NAMES } from './Learn'

export function useCardTitle() {
  const { works } = useApp()
  return (card: Card) => {
    const work = works.find((w) => w.id === card.workId)
    if (card.type === 'zitat') return `„${card.front.split('\n')[0]}“`
    return card.type === 'werk' ? card.question || (work ? formatWork(work, false) : 'Werk ohne Titel') : card.front
  }
}

export function CardRow({ card, active }: { card: Card; active?: boolean }) {
  const { stats, works } = useApp()
  const navigate = useNavigate()
  const title = useCardTitle()
  const { count, status } = stats.get(card.id)!
  const work = works.find((w) => w.id === card.workId)
  const detail = [TYPE_NAMES[card.type], work && (card.type === 'zitat' || card.question) ? formatWork(work, false) : card.points.length > 1 ? plural(card.points.length, 'Punkt', 'Punkte') : '', status].filter(Boolean).join(', ')
  return (
    <button type="button" aria-current={active || undefined} onClick={() => navigate(`/karte/${card.id}`)} className={`flex min-h-[70px] wrap-anywhere w-full shrink-0 items-center justify-between gap-3.5 rounded-2xl border-2 bg-white px-4 py-2.5 text-left ${active ? 'border-ink' : 'border-transparent'}`}>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="line-clamp-2 leading-[22px] font-bold">{title(card)}</span>
        <span className="line-clamp-1 text-[15px] leading-5 text-soft">{detail}</span>
      </span>
      <span className="count text-[26px]">{count}×</span>
    </button>
  )
}
