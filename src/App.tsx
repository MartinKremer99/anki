import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { AppProvider } from './ui/app-state'
import { CardPage } from './ui/screens/CardForm'
import { EpochPage } from './ui/screens/Epoch'
import { Import } from './ui/screens/Import'
import { Learn } from './ui/screens/Learn'
import { Overview } from './ui/screens/Overview'
import { Result } from './ui/screens/Result'
import { Search } from './ui/screens/Search'
import { Settings } from './ui/screens/Settings'
import { Start } from './ui/screens/Start'
import { Topics } from './ui/screens/Topics'
import { Training } from './ui/screens/Training'
import { WorkPage } from './ui/screens/WorkPage'
import { Gate } from './ui/Gate'
import { Shell } from './ui/Shell'
import { Trouble } from './ui/Trouble'

/** The bar around the page (status bar on the phone) follows the ground of the screen. */
const GROUNDS: [RegExp, string][] = [[/^\/(ergebnis)?$/, '#ffd91a'], [/^\/ueberblick/, '#16203d']]

function Ground() {
  const { pathname } = useLocation()
  useEffect(() => {
    const color = GROUNDS.find(([path]) => path.test(pathname))?.[1] ?? '#e3e9ee'
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', color)
    document.documentElement.style.background = color
    scrollTo(0, 0)
  }, [pathname])
  return null
}

export function App() {
  return (
    <Trouble>
    <BrowserRouter>
      <Gate>
      <AppProvider>
        <Ground />
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Start />} />
            <Route path="lernen" element={<Learn />} />
            <Route path="ergebnis" element={<Result />} />
            <Route path="karte/neu" element={<CardPage />} />
            <Route path="karte/:id" element={<CardPage />} />
            <Route path="ueberblick" element={<Overview />} />
            <Route path="epoche/:id" element={<EpochPage />} />
            <Route path="werk/:id" element={<WorkPage />} />
            <Route path="suche" element={<Search />} />
            <Route path="themen" element={<Topics />} />
            <Route path="thema/:key" element={<Training />} />
            <Route path="einstellungen" element={<Settings />} />
            <Route path="import" element={<Import />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AppProvider>
      </Gate>
    </BrowserRouter>
    </Trouble>
  )
}
