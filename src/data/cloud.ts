import { createClient, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js'
import { liveQuery } from 'dexie'
import type { Repo } from './repo'
import { adoptOwner, clearDevice, ownerOf, RowRefused, sync, UnsentWork, type Remote, type RemoteRow } from './sync'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
const PAGE = 500
const PATIENCE = 5000

export type CloudState = 'off' | 'idle' | 'working' | 'offline' | 'signin' | 'refused'

/** A paused or failing server counts as "no connection". Otherwise its answer could end the sign-in on this device. */
const steadyFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init)
  if (response.status >= 500) throw new TypeError(`Server unavailable (${response.status})`)
  return response
}
class NotSignedIn extends Error {}

/** Sign-in and syncing. Without settings for a server the app simply stays on this device. */
export class Cloud {
  readonly client: SupabaseClient | null = url && key ? createClient(url, key, { auth: { storageKey: 'karteikarten-auth', detectSessionInUrl: false }, global: { fetch: steadyFetch } }) : null
  state: CloudState = this.client ? 'idle' : 'off'
  /** Rows the server didn't accept, by kind and id. */
  refused: RemoteRow[] = []
  private listeners = new Set<() => void>()
  private running: Promise<void> | null = null
  private again = false
  private timer = 0

  constructor(private readonly repo: Repo) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  getState = () => this.state
  private set(state: CloudState) {
    this.state = state
    this.listeners.forEach((l) => l())
  }

  /** On this device someone has signed in before. That is enough to learn, also without internet. */
  knownHere = async () => this.client === null || (await ownerOf(this.repo)) !== undefined

  async signIn(email: string, password: string): Promise<'ok' | 'wrong' | 'offline' | 'unsent'> {
    const { data, error } = await this.client!.auth.signInWithPassword({ email, password })
    if (error) return error.status === 400 ? 'wrong' : 'offline'
    try {
      await adoptOwner(this.repo, data.user.id)
    } catch (e) {
      if (!(e instanceof UnsentWork)) throw e
      await this.client!.auth.signOut({ scope: 'local' })
      return 'unsent'
    }
    void navigator.storage?.persist?.()
    await this.run()
    return 'ok'
  }

  /** Signs out and removes the data from this device. Refuses while something hasn't been sent yet. */
  async signOut(): Promise<boolean> {
    await this.run()
    if (await this.repo.db.outbox.count()) return false
    await this.client!.auth.signOut({ scope: 'local' })
    await clearDevice(this.repo)
    location.assign('/')
    return true
  }

  /** Syncs on opening, on coming back, on reconnecting and shortly after each change. */
  start(): () => void {
    if (!this.client) return () => {}
    const now = () => void this.run()
    const visible = () => { if (document.visibilityState === 'visible') now() }
    const outbox = liveQuery(() => this.repo.db.outbox.count()).subscribe((waiting) => {
      clearTimeout(this.timer)
      if (waiting) this.timer = window.setTimeout(now, 2000)
    })
    addEventListener('online', now)
    document.addEventListener('visibilitychange', visible)
    now()
    return () => {
      outbox.unsubscribe()
      clearTimeout(this.timer)
      removeEventListener('online', now)
      document.removeEventListener('visibilitychange', visible)
    }
  }

  /** One sync at a time. A call during a running one makes it run once more. */
  run(): Promise<void> {
    if (!this.client) return Promise.resolve()
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = (async () => {
      do {
        this.again = false
        await this.once()
        // Without a connection a second try right away is pointless; the next change or return tries again.
      } while (this.again && this.getState() !== 'offline')
    })().finally(() => { this.running = null })
    return this.running
  }

  private async once() {
    const owner = await ownerOf(this.repo)
    if (!owner) return
    if (!navigator.onLine) return this.set('offline')
    this.set('working')
    try {
      // Renewing a sign-in is retried for half a minute when the server is away. She shouldn't have to wait for that.
      const answer = await Promise.race([this.client!.auth.getSession(), new Promise<null>((done) => setTimeout(done, PATIENCE, null))])
      if (!answer || (answer.error && isAuthRetryableFetchError(answer.error))) return this.set('offline')
      const { data } = answer
      // Never send the data of one account with the sign-in of another.
      if (data.session?.user.id !== owner) return this.set('signin')
      this.refused = (await sync(this.repo, this.remote)).refused
      this.set(this.refused.length ? 'refused' : 'idle')
    } catch (e) {
      this.set(e instanceof NotSignedIn ? 'signin' : 'offline')
    }
  }

  private readonly remote: Remote = {
    push: async (rows) => {
      const { error, status } = await this.client!.from('app_rows').upsert(rows, { onConflict: 'user_id,kind,id', defaultToNull: false })
      if ([400, 409, 413, 422].includes(status)) throw new RowRefused(error?.message)
      if (status === 401) throw new NotSignedIn()
      if (error) throw error
    },
    pull: async (after) => {
      const { data, error, status } = await this.client!.from('app_rows').select('kind, id, updated_at, data, seq').gt('seq', after).order('seq').limit(PAGE)
      if (status === 401) throw new NotSignedIn()
      if (error) throw error
      const rows = data as (RemoteRow & { seq: number })[]
      return { rows, cursor: rows.at(-1)?.seq ?? after, more: rows.length === PAGE }
    },
  }
}
