// DEV ONLY, loaded by the /preview gallery. Answers every Supabase REST, RPC, Auth and Edge
// Function request with fake rows, so real pages (Room, Stories, Wizard, the community board)
// render with data and nothing a reviewer clicks can write to the real project.
// Writes are kept in memory, so forms behave believably until the page reloads.

type Row = Record<string, unknown>
export type MockTables = Record<string, object[]>

/** Room codes that simulate network states instead of returning data. */
export const SLOW_CODE = 'SLOW'
export const FAIL_CODE = 'FAIL'

const STORY_AUTH_KEY = 'hwm.stories.auth.v1'
const FAR_FUTURE = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365

const fakeUser = { id: '00000000-0000-4000-8000-00000000a11c', aud: 'authenticated', role: 'authenticated', is_anonymous: true }
const fakeSession = {
  access_token: 'preview',
  refresh_token: 'preview',
  token_type: 'bearer',
  expires_in: 60 * 60 * 24 * 365,
  expires_at: FAR_FUTURE,
  user: fakeUser,
}

let installed = false

export function installMockSupabase(tables: MockTables, rpc: Record<string, unknown>, opts: { storyAuthor: () => boolean }) {
  if (installed) return
  installed = true

  // Stories keep their author session in localStorage. Serve a fake one (only when a screen asks
  // for it) and never let the preview overwrite the real one used by `npm run dev`.
  const getItem = Storage.prototype.getItem
  const setItem = Storage.prototype.setItem
  const removeItem = Storage.prototype.removeItem
  Storage.prototype.getItem = function (key: string) {
    if (this === window.localStorage && key === STORY_AUTH_KEY)
      return opts.storyAuthor() ? JSON.stringify(fakeSession) : null
    return getItem.call(this, key)
  }
  Storage.prototype.setItem = function (key: string, value: string) {
    if (this === window.localStorage && key === STORY_AUTH_KEY) return
    setItem.call(this, key, value)
  }
  Storage.prototype.removeItem = function (key: string) {
    if (this === window.localStorage && key === STORY_AUTH_KEY) return
    removeItem.call(this, key)
  }

  const realFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const url = new URL(href, window.location.href)
    const match = url.pathname.match(/\/(rest|auth|functions|storage)\/v1\/(.*)$/)
    if (!match) return realFetch(input, init)

    const [, service, rest] = match
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
    const body = typeof init?.body === 'string' && init.body ? (JSON.parse(init.body) as unknown) : undefined

    if (service === 'auth') return json(rest.startsWith('user') ? fakeUser : fakeSession)
    if (service === 'functions') return json({ ok: true, source: 'backup', note: 'preview mode' })
    if (service === 'storage') return json([])

    if (rest.startsWith('rpc/')) {
      const name = rest.slice(4)
      return name in rpc ? json(rpc[name]) : new Response(null, { status: 204 })
    }

    const table = rest.split('/')[0]
    const rows = (tables[table] ??= []) as Row[]

    // Network-state codes for the room screens.
    const code = url.searchParams.get('code')
    if (table === 'rooms' && code === `eq.${SLOW_CODE}`) return new Promise<Response>(() => {})
    if (table === 'rooms' && code === `eq.${FAIL_CODE}`)
      return json({ message: 'Preview: simulated server error', code: 'PREVIEW' }, 500)

    const matches = rows.filter((row) => matchesFilters(row, url.searchParams))
    let result: Row[] = matches

    if (method === 'POST') {
      const incoming = (Array.isArray(body) ? body : [body]) as Row[]
      result = incoming.map((item) => {
        const existing = 'id' in item ? rows.find((row) => row.id === item.id) : undefined
        if (existing) return Object.assign(existing, item)
        const created = { created_at: new Date().toISOString(), ...item }
        rows.unshift(created)
        return created
      })
    } else if (method === 'PATCH') {
      for (const row of matches) Object.assign(row, body, 'rev' in row ? { rev: Number(row.rev) + 1 } : {})
    } else if (method === 'DELETE') {
      tables[table] = rows.filter((row) => !matches.includes(row))
    }

    if (method !== 'GET' && !headers.get('Prefer')?.includes('return=representation'))
      return new Response(null, { status: 204 })
    if (headers.get('Accept')?.includes('vnd.pgrst.object')) {
      if (result.length !== 1)
        return json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }, 406)
      return json(result[0])
    }
    return json(result)
  }
}

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
}

/** Understands the eq./in./is. filters the app uses. Ordering, paging and or= are ignored. */
function matchesFilters(row: Row, params: URLSearchParams) {
  for (const [key, raw] of params) {
    if (['select', 'order', 'limit', 'offset', 'or', 'on_conflict', 'columns'].includes(key)) continue
    const value = row[key]
    if (raw.startsWith('eq.')) {
      if (String(value) !== raw.slice(3)) return false
    } else if (raw.startsWith('in.(')) {
      const list = raw.slice(4, -1).split(',').map((item) => item.replace(/^"|"$/g, ''))
      if (!list.includes(String(value))) return false
    } else if (raw === 'is.null') {
      if (value !== null && value !== undefined) return false
    }
  }
  return true
}
