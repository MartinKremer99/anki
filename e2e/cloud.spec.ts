import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { BAROCK, importCards, learnAll } from './helpers'

/** Stands in for Supabase: one user, one table, the newest version of a row wins. */
class FakeSupabase {
  rows = new Map<string, { kind: string; id: string; updated_at: number; data: unknown; seq: number }>()
  seq = 0
  down = false
  paused = false
  lifetime = 86400
  refuse = ''
  user = { id: '00000000-0000-0000-0000-000000000001', email: 'a@example.test', aud: 'authenticated', role: 'authenticated' }

  async attach(context: BrowserContext) {
    await context.route('https://example.supabase.co/**', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
      const json = (body: unknown, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) })
      if (this.down) return route.abort()
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      if (this.paused) return json({ message: 'Project paused' }, 540)
      if (url.pathname.startsWith('/auth/v1/token')) {
        const { password, refresh_token } = request.postDataJSON()
        if (password !== 'richtig' && refresh_token !== 'refresh') return json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400)
        return json({ access_token: 'token', token_type: 'bearer', expires_in: this.lifetime, expires_at: Math.floor(Date.now() / 1000) + this.lifetime, refresh_token: 'refresh', user: this.user })
      }
      if (url.pathname.startsWith('/auth/v1/logout')) return route.fulfill({ status: 204, headers: cors })
      expect(url.pathname).toBe('/rest/v1/app_rows')
      expect(request.headers().authorization).toBe('Bearer token')
      if (request.method() === 'POST') {
        if (this.refuse && request.postData()!.includes(this.refuse)) return json({ code: '23514', message: 'violates check constraint' }, 400)
        for (const r of request.postDataJSON()) {
          const key = `${r.kind}/${r.id}`
          if ((this.rows.get(key)?.updated_at ?? -1) < r.updated_at) this.rows.set(key, { ...r, seq: ++this.seq })
        }
        return json([], 201)
      }
      const after = Number(url.searchParams.get('seq')!.replace('gt.', ''))
      return json([...this.rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, Number(url.searchParams.get('limit'))))
    })
  }
}

async function signIn(page: Page, password = 'richtig') {
  await page.getByLabel('E-Mail').fill('a@example.test')
  await page.getByLabel('Passwort').fill(password)
  await page.getByRole('button', { name: 'Anmelden' }).click()
}

test('stays signed in while the server is paused, and names what it refuses', async ({ browser, baseURL, storageState }) => {
  const server = new FakeSupabase()
  server.lifetime = 1 // the sign-in has to be renewed at once
  const context = await browser.newContext({ baseURL, storageState, serviceWorkers: 'block' })
  await server.attach(context)
  const page = await context.newPage()
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Deine erste Karte' })).toBeVisible()
  server.paused = true
  await importCards(page, BAROCK)
  await page.goto('/einstellungen')
  await expect(page.getByText(/Gerade keine Verbindung/)).toBeVisible({ timeout: 10_000 })
  await expect(page.getByLabel('Passwort')).toHaveCount(0)
  await page.goto('/')
  await expect(page.getByText(/noch nicht gesichert/)).toBeVisible({ timeout: 10_000 })

  server.paused = false
  server.lifetime = 86400
  server.refuse = 'Alexandriner'
  await page.goto('/einstellungen')
  await page.getByRole('button', { name: 'Jetzt abgleichen' }).click()
  await expect(page.getByText(/Etwas ließ sich nicht sichern/)).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Alexandriner' })).toBeVisible()
  expect([...server.rows.values()].filter((r) => r.kind === 'cards')).toHaveLength(2)
})

test('signs in, learns on one device and finds it on the other', async ({ browser, baseURL, storageState }) => {
  const server = new FakeSupabase()
  const device = async () => {
    const context = await browser.newContext({ baseURL, storageState, serviceWorkers: 'block' })
    await server.attach(context)
    const page = await context.newPage()
    await page.goto('/')
    return page
  }
  const phone = await device()
  await signIn(phone, 'falsch')
  await expect(phone.getByRole('alert')).toHaveText('E-Mail oder Passwort stimmt nicht.')
  await signIn(phone)
  await expect(phone.getByRole('heading', { name: 'Deine erste Karte' })).toBeVisible()
  await importCards(phone, BAROCK)
  await phone.goto('/')
  await phone.getByRole('main').getByRole('button', { name: 'Lernen', exact: true }).click()
  await learnAll(phone)
  await phone.goto('/einstellungen')
  await expect(phone.getByText('Alles gesichert.')).toBeVisible()

  const ipad = await device()
  await signIn(ipad)
  await expect(ipad.getByRole('heading', { level: 1 })).toHaveText(/1×\s*Barock gelernt/)

  // Without a connection she just goes on. Signing out is refused until everything is safe.
  server.down = true
  await ipad.reload()
  await expect(ipad.getByRole('heading', { level: 1 })).toHaveText(/1×\s*Barock gelernt/)
  await ipad.getByRole('main').getByRole('button', { name: 'Lernen', exact: true }).click()
  await learnAll(ipad)
  await ipad.goto('/einstellungen')
  await expect(ipad.getByText(/Änderungen warten.*Gerade keine Verbindung/)).toBeVisible()
  await ipad.getByRole('button', { name: 'Abmelden' }).click()
  await expect(ipad.getByText(/Abmelden geht erst, wenn alles gesichert ist/)).toBeVisible()

  server.down = false
  await ipad.getByRole('button', { name: 'Jetzt abgleichen' }).click()
  await expect(ipad.getByText('Alles gesichert.')).toBeVisible()
  await phone.goto('/')
  await expect(phone.getByRole('heading', { level: 1 })).toHaveText(/2×\s*Barock gelernt/)
  await ipad.getByRole('button', { name: 'Abmelden' }).click()
  await expect(ipad.getByRole('button', { name: 'Anmelden' })).toBeVisible()
})

test('says what is wrong when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => { for (const name of ['indexedDB', 'webkitIndexedDB']) Object.defineProperty(window, name, { value: undefined }) })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Da ist etwas schiefgegangen' })).toBeVisible()
})
