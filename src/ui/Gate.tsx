import { useEffect, useState, type ReactNode } from 'react'
import { cloud } from './app-state'
import { Install, shouldAskToInstall } from './screens/Install'
import { SignIn } from './screens/SignIn'

/** Install first, then sign in: the installed app doesn't share its sign-in with Safari. */
export function Gate({ children }: { children: ReactNode }) {
  const [install, setInstall] = useState(shouldAskToInstall)
  const [known, setKnown] = useState<boolean | null>(null)
  const [failed, setFailed] = useState<unknown>(null)
  useEffect(() => { cloud.knownHere().then(setKnown, setFailed) }, [])
  useEffect(() => (known ? cloud.start() : undefined), [known])
  if (failed) throw failed
  if (install) return <Install onLater={() => setInstall(false)} />
  if (known === null) return <div className="min-h-dvh bg-sun" />
  return known ? children : <SignIn onDone={() => setKnown(true)} />
}
