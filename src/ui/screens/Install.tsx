import { LineButton } from '../parts'

const LATER = 'install-later'

/** Safari on iPhone and iPad can only be told by the user to install an app. */
export function shouldAskToInstall(): boolean {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  return apple && !installed && localStorage.getItem(LATER) === null
}

// Where Safari keeps "Teilen" depends on its version: next to the address, or in the menu beside it.
const STEPS = [
  'Tippe auf „Teilen“, das Quadrat mit dem Pfeil. Siehst du es nicht, öffne erst das Menü neben der Adresse.',
  'Wähle „Zum Home-Bildschirm“. Fehlt das, tippe erst auf den Pfeil nach unten.',
  'Öffne die App dort und melde dich an.',
]

export function Install({ onLater }: { onLater: () => void }) {
  return (
    <main className="page flex flex-col bg-sun">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <h1 className="tight mt-12 text-[40px] leading-[43px] font-extrabold">Auf den Home-Bildschirm</h1>
        <p className="mt-3 text-[18px] leading-[26px]">So öffnet sich die App wie jede andere und geht auch ohne Internet.</p>
        <ol className="mt-8 flex flex-col gap-5">
          {STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-4 text-[18px] leading-[26px] font-semibold">
              <span aria-hidden="true" className="count w-9 shrink-0 text-[44px] leading-none">{i + 1}</span>{step}
            </li>
          ))}
        </ol>
        <LineButton className="mt-auto w-full" onClick={() => { localStorage.setItem(LATER, '1'); onLater() }}>Später</LineButton>
      </div>
    </main>
  )
}
