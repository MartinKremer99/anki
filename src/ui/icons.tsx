const PATHS = {
  close: 'M5 5 L19 19 M19 5 L5 19',
  back: 'M15 5 L8 12 L15 19',
  undo: 'M8 5 L4 9 L8 13 M4 9 H14 a5 5 0 0 1 0 10 H9',
  search: 'M10.5 4 a6.5 6.5 0 1 0 0 13 a6.5 6.5 0 1 0 0 -13 M15.5 15.5 L20.5 20.5',
  edit: 'M15 4 L20 9 L8.5 20.5 H3.5 V15.5 Z',
  plus: 'M12 4 V20 M4 12 H20',
  settings: 'M4 7 H12 M18 7 H20 M4 17 H6 M12 17 H20 M15 4.4 a2.6 2.6 0 1 0 0 5.2 a2.6 2.6 0 1 0 0 -5.2 M9 14.4 a2.6 2.6 0 1 0 0 5.2 a2.6 2.6 0 1 0 0 -5.2',
  check: 'M4 12.5 L10 18.5 L20 6.5',
  up: 'M5 15 L12 8 L19 15',
  down: 'M5 9 L12 16 L19 9',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 24, stroke = 2.4 }: { name: IconName; size?: number; stroke?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}
