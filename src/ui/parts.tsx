import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { Icon, type IconName } from './icons'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>
/** Safari takes the focus away from a field before a tap on a suggestion arrives. This keeps the list open. */
export const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()

const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ')

/** The one main action of a screen. */
export function MainButton({ className, sun, ...p }: ButtonProps & { sun?: boolean }) {
  return <button type="button" {...p} className={join('w-full shrink-0 rounded-2xl bg-ink px-3 font-extrabold disabled:opacity-50', sun ? 'h-19 text-[23px] tight text-sun' : 'h-17 text-[19px] text-white', className)} />
}

export function LineButton({ className, small, ...p }: ButtonProps & { small?: boolean }) {
  return <button type="button" {...p} className={join('rounded-2xl border-2 border-current bg-transparent px-1 font-bold', small ? 'h-15 text-[clamp(14px,4.2vw,16px)]' : 'h-17 text-[18px] font-extrabold', className)} />
}

export function IconButton({ icon, label, className, ...p }: ButtonProps & { icon: IconName; label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...p} className={join('flex size-12 shrink-0 items-center justify-center rounded-xl disabled:opacity-35', className)}>
      <Icon name={icon} />
    </button>
  )
}

/** "2×", "12×" or "Neu", as large as fits. */
export function BigNumber({ children }: { children: string }) {
  const size = children === 'Neu' ? 160 : children.length < 3 ? 232 : children.length === 3 ? 168 : 126
  return <span className="big" style={{ ['--big' as string]: size }}>{children}</span>
}

export function TopBar({ title, onBack, close, children }: { title?: string; onBack: () => void; close?: boolean; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center gap-1">
      <IconButton icon={close ? 'close' : 'back'} label={close ? 'Schließen' : 'Zurück'} onClick={onBack} className="-ml-3" />
      {title && <h1 className="tight min-w-0 text-[29px] leading-9 font-extrabold">{title}</h1>}
      <div className="ml-auto flex items-center">{children}</div>
    </div>
  )
}

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <span className="flex justify-between gap-2 text-[15px] leading-5 font-bold text-soft">
      <span>{children}</span>
      {hint && <span className="font-medium">{hint}</span>}
    </span>
  )
}

export function LineField({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId()
  return (
    <div className="flex flex-col px-5 pt-2">
      <label htmlFor={id}><Label>{label}</Label></label>
      <input id={id} type="text" autoComplete="off" {...p} className="h-11 w-full bg-transparent text-[17px] outline-offset-0" />
    </div>
  )
}

export function AreaField({ label, hint, serif, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string; serif?: boolean }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1 px-5 pt-3 pb-1.5">
      <label htmlFor={id}><Label hint={hint}>{label}</Label></label>
      <textarea id={id} autoComplete="off" {...p} className={join('field-sizing-content max-h-72 min-h-16 w-full resize-none bg-transparent', serif ? 'font-serif text-[19px] leading-7' : 'text-[17px] leading-7')} />
    </div>
  )
}

export function Chip({ color, on, children, ...p }: ButtonProps & { color?: string; on?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      {...p}
      style={color ? { background: color, borderColor: on ? undefined : color } : undefined}
      className={join('h-11.5 shrink-0 rounded-xl border-2 px-3.5 text-[15px] font-bold whitespace-nowrap', on ? 'border-ink' : !color && 'border-transparent', !color && (on ? 'bg-ink text-white' : 'bg-white'))}
    >
      {children}
    </button>
  )
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex h-11 items-center gap-2 rounded-lg text-[15px] font-semibold">
      {label}
      <span className={join('flex h-6.5 w-11 rounded-full p-[3px]', on ? 'justify-end bg-ink' : 'bg-[#76829a]')}><span className="size-5 rounded-full bg-white" /></span>
    </button>
  )
}

export function Bar({ share, color, night }: { share: number; color: string; night?: boolean }) {
  return (
    <span className={join('block h-[5px] overflow-hidden rounded-full', night ? 'bg-night-bar' : 'bg-[#c0cbd6]')}>
      <span className="block h-full rounded-full" style={{ width: `${Math.round(share * 100)}%`, background: color }} />
    </span>
  )
}
