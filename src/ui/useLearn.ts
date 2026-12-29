import { useNavigate } from 'react-router'
import type { Id } from '../domain/types'
import { repo } from './app-state'

/** Ways to begin learning. All of them lead to the learning screen. */
export function useLearn() {
  const navigate = useNavigate()
  const go = async (start: Promise<unknown>) => {
    await start
    navigate('/lernen')
  }
  return {
    round: (areaId: Id) => go(repo.startRound(areaId)),
    mixed: () => go(repo.startMixed(false)),
    wobbly: () => go(repo.startMixed(true)),
    repeat: (ids: Id[], areaId: Id | null) => go(repo.startRepeat(ids, areaId)),
  }
}
