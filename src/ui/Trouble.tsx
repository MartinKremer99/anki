import { Component, type ReactNode } from 'react'

/** Shown instead of an empty page if something breaks. What she learned is stored and stays. */
export class Trouble extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main className="page flex flex-col bg-sun">
        <h1 className="tight mt-16 text-[40px] leading-[43px] font-extrabold">Da ist etwas schiefgegangen</h1>
        <p className="mt-3 text-[18px] leading-[26px]">Deine Karten und alles Gelernte sind gespeichert. Falls das öfter kommt: Im privaten Modus des Browsers kann die App nichts speichern.</p>
        <button type="button" className="mt-auto h-19 w-full rounded-2xl bg-ink text-[23px] font-extrabold text-sun" onClick={() => location.assign('/')}>Neu starten</button>
      </main>
    )
  }
}
