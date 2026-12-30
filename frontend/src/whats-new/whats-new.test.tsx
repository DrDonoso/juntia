import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cache, signedOut } from '../api/client'
import type { VersionStatusOut, WhatsNewOut, WhatsNewSeenIn } from '../api/schema.gen'
import { LoginNoticeProvider } from '../auth'
import { I18nRoot, setLanguage } from '../i18n'
import { Shell as AppShell } from '../main'
import type { Note } from './notes'
import { NEWS_SHOWN, NewsDialog, WhatsNew } from './whats-new'

const { FIXTURES, note } = vi.hoisted(() => {
  const note = (id: string, kind: Note['kind'], extra: Partial<Note> = {}): Note => ({
    id,
    date: id.slice(0, 10),
    kind,
    audience: 'everyone',
    en: { title: `Title ${id}`, body: `Text ${id}` },
    es: { title: `Título ${id}`, body: `Texto ${id}` },
    ...extra,
  })
  // Newest first, as the real NOTES.
  const FIXTURES: Note[] = [
    note('2026-12-20-folders', 'new', { link: '/documents' }),
    note('2026-12-10-storage', 'new', { audience: 'admins', icon: 'dashboard', link: '/admin/storage' }),
    note('2026-12-05-search', 'improved'),
    note('2026-11-30-uploads', 'fixed'),
    note('2026-11-17-whats-new', 'new'),
  ]
  return { FIXTURES, note }
})

vi.mock('./notes', async importOriginal => ({ ...(await importOriginal<typeof import('./notes')>()), NOTES: FIXTURES }))

const ALL_IDS = FIXTURES.map(item => item.id)
const except = (...ids: string[]) => ALL_IDS.filter(id => !ids.includes(id))
const defaults = cache.getDefaultOptions()
const { showModal, close } = HTMLDialogElement.prototype

/** The notes read so far, as answered by the API (or a pending answer); what each save sent. */
let seen: WhatsNewOut | (() => Promise<Response>)
let release: VersionStatusOut | (() => Promise<Response>)
let saved: string[][]
let saveFails: boolean

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
})
afterAll(() => {
  Object.assign(HTMLDialogElement.prototype, { showModal, close })
  cache.setDefaultOptions(defaults)
})
beforeEach(() => {
  cache.clear()
  cache.setDefaultOptions({ queries: { retry: false } })
  seen = { seen: [] }
  release = { version: '20261212', latest: '20261212', status: 'current' }
  saved = []
  saveFails = false
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    if (input === '/api/version') return Response.json({ version: '20261212', build_date: '' })
    if (input === '/api/version/status') return typeof release === 'function' ? release() : Response.json(release)
    if (input === '/api/whats-new' && (init?.method ?? 'GET') === 'GET') {
      return typeof seen === 'function' ? seen() : Response.json(seen)
    }
    if (input === '/api/whats-new/seen' && init?.method === 'POST') {
      const { ids } = JSON.parse(String(init.body)) as WhatsNewSeenIn
      saved.push(ids)
      return saveFails ? Response.json({ code: 'internal_error' }, { status: 500 }) : Response.json({ seen: ids })
    }
    throw new Error(`Unexpected request ${input}`)
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); cache.clear() })

function Page() {
  return <p>Page {useLocation().pathname}</p>
}

function renderWhatsNew({ administrator = false } = {}) {
  return render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={['/']}>
    <Routes><Route path="*" element={<><Page /><WhatsNew administrator={administrator} /></>} /></Routes>
  </MemoryRouter></QueryClientProvider>)
}

const news = () => screen.queryByRole('dialog', { name: "What's new" })

function titles(container: HTMLElement, level = 3): string[] {
  return within(container).getAllByRole('heading', { level }).map(heading => heading.textContent ?? '')
}

describe("what's new", () => {
  it('starts a new account with nothing to catch up on: every note counts as read, none is shown', async () => {
    seen = { seen: null }
    renderWhatsNew()
    await waitFor(() => expect(saved).toEqual([ALL_IDS]))
    expect(news()).not.toBeInTheDocument()
  })

  it('tells what is new since the last visit, new things first, and marks it all as read once closed', async () => {
    seen = { seen: ['2026-11-17-whats-new'] }
    release = { version: '20261212', latest: '20261212.02', status: 'available' }
    const user = userEvent.setup()
    renderWhatsNew()
    const dialog = await screen.findByRole('dialog', { name: "What's new" })
    expect(await within(dialog).findByText('Version 20261212 · Available: 20261212.02')).toBeVisible()
    expect(within(dialog).getByText("Here's what's new since you last came in.")).toBeInTheDocument()
    // Someone who is not an administrator never sees the administrators' note.
    expect(titles(dialog)).toEqual(['Title 2026-12-20-folders', 'Title 2026-12-05-search', 'Title 2026-11-30-uploads'])
    expect(within(dialog).getAllByRole('listitem').map(item => within(item).getByText(/^(New|Improved|Fixed)$/).textContent))
      .toEqual(['New', 'Improved', 'Fixed'])
    expect(within(dialog).getByRole('link', { name: 'Take me there: Title 2026-12-20-folders' })).toHaveAttribute('href', '/documents')
    expect(saved).toEqual([])

    await user.click(within(dialog).getByRole('button', { name: 'Got it!' }))
    expect(news()).not.toBeInTheDocument()
    // Every unread note counts as read, the administrators' one too.
    await waitFor(() => expect(saved).toEqual([except('2026-11-17-whats-new')]))
    const version = screen.getByRole('button', { name: /Available: 20261212\.02/ })
    expect(version).toHaveTextContent('Version 20261212')
    await user.click(version)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(saved).toHaveLength(1)
  })

  it("shows administrators their own notes, and a note's link takes them there", async () => {
    seen = { seen: except('2026-12-10-storage') }
    const user = userEvent.setup()
    renderWhatsNew({ administrator: true })
    const dialog = await screen.findByRole('dialog', { name: "What's new" })
    expect(titles(dialog)).toEqual(['Title 2026-12-10-storage'])
    expect(within(dialog).getByText('Administrators only')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('link', { name: 'Take me there: Title 2026-12-10-storage' }))
    expect(screen.getByText('Page /admin/storage')).toBeInTheDocument()
    expect(news()).not.toBeInTheDocument()
    await waitFor(() => expect(saved).toEqual([['2026-12-10-storage']]))
  })

  it('shows nothing to someone whose only unread notes are for administrators, and marks them as read', async () => {
    seen = { seen: except('2026-12-10-storage') }
    renderWhatsNew()
    await waitFor(() => expect(saved).toEqual([['2026-12-10-storage']]))
    expect(news()).not.toBeInTheDocument()
  })

  it('closes quietly when the notes cannot be saved (they show again next time)', async () => {
    seen = { seen: except('2026-12-05-search') }
    saveFails = true
    const user = userEvent.setup()
    renderWhatsNew()
    await user.click(await screen.findByRole('button', { name: 'Got it!' }))
    await waitFor(() => expect(saved).toEqual([['2026-12-05-search']]))
    expect(news()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('opens the history while the check is pending and updates it in place', async () => {
    seen = { seen: ALL_IDS }
    let answer: (response: Response) => void = () => undefined
    release = () => new Promise<Response>(resolve => { answer = resolve })
    const user = userEvent.setup()
    renderWhatsNew()
    const button = await screen.findByRole('button', { name: "Version 20261212 · Checking for updates… · See what's new" })
    await user.click(button)
    const dialog = screen.getByRole('dialog', { name: "What's new" })
    expect(titles(dialog, 4)).toHaveLength(4)
    await act(async () => answer(Response.json({ version: '20261212', latest: '20261213', status: 'available' })))
    expect(await within(dialog).findByText('Version 20261212 · Available: 20261213')).toBeVisible()
    expect(button).toHaveAttribute('title', "Available: 20261213 · See what's new")
    expect(button).toHaveTextContent(/^Version 20261212$/)
    expect(saved).toEqual([])
  })

  it('keeps the installed tag and the history when the update check fails', async () => {
    seen = { seen: ALL_IDS }
    release = async () => new Response(null, { status: 503 })
    const user = userEvent.setup()
    renderWhatsNew()
    const button = await screen.findByRole('button', { name: "Version 20261212 · Could not check the latest version · See what's new" })
    expect(news()).not.toBeInTheDocument()
    await user.click(button)
    expect(news()).toHaveTextContent('Version 20261212 · Could not check the latest version')
    expect(screen.getByText('December 2026')).toBeVisible()
  })

  it('lists every note by month from the version button, administrators included', async () => {
    seen = { seen: ALL_IDS }
    const user = userEvent.setup()
    renderWhatsNew({ administrator: true })
    await waitFor(() => expect(cache.getQueryData(['whats-new'])).toEqual({ seen: ALL_IDS }))
    expect(news()).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /See what's new/ }))
    const dialog = await screen.findByRole('dialog', { name: "What's new" })
    expect(within(dialog).getByText('Everything new in the portal, newest first.')).toBeInTheDocument()
    expect(titles(dialog)).toEqual(['December 2026', 'November 2026'])
    expect(titles(dialog, 4)).toEqual([
      'Title 2026-12-20-folders',
      'Title 2026-12-10-storage',
      'Title 2026-12-05-search',
      'Title 2026-11-17-whats-new',
      'Title 2026-11-30-uploads',
    ])
    act(() => setLanguage('es'))
    expect(titles(screen.getByRole('dialog', { name: 'Novedades' }))).toEqual(['Diciembre de 2026', 'Noviembre de 2026'])
    expect(screen.getByText('Versión 20261212 · Al día')).toBeVisible()

    await user.click(within(screen.getByRole('dialog', { name: 'Novedades' })).getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog', { name: 'Novedades' })).not.toBeInTheDocument()
    expect(saved).toEqual([])
  })

  it('counts unread notes as read once the list of every note was seen, without showing them again', async () => {
    let answer: (response: Response) => void = () => undefined
    seen = () => new Promise<Response>(resolve => { answer = resolve })
    const user = userEvent.setup()
    renderWhatsNew()
    await user.click(screen.getByRole('button', { name: /See what's new/ }))
    const dialog = await screen.findByRole('dialog', { name: "What's new" })
    expect(within(dialog).queryByText('Administrators only')).not.toBeInTheDocument()
    expect(titles(dialog, 4)).toHaveLength(4)
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(news()).not.toBeInTheDocument()

    // The notes read so far arrive only now: what was unread counts as read, and is not shown.
    await act(async () => answer(Response.json({ seen: except('2026-12-05-search') })))
    await waitFor(() => expect(saved).toEqual([['2026-12-05-search']]))
    expect(news()).not.toBeInTheDocument()
  })

  it('shows the first news and the rest on request, in the chosen language', async () => {
    setLanguage('es')
    const user = userEvent.setup()
    const notes = Array.from({ length: NEWS_SHOWN + 2 }, (_, index) => note(`2026-12-${String(index + 1).padStart(2, '0')}-n`, 'new'))
    const onClose = vi.fn()
    render(<MemoryRouter><NewsDialog notes={notes} version="Versión 20261212 · Al día" close={onClose} /></MemoryRouter>)
    const dialog = screen.getByRole('dialog', { name: 'Novedades' })
    expect(titles(dialog)).toEqual(notes.slice(0, NEWS_SHOWN).map(item => `Título ${item.id}`))

    await user.click(within(dialog).getByRole('button', { name: 'Ver 2 novedades más' }))
    expect(titles(dialog)).toEqual(notes.map(item => `Título ${item.id}`))
    expect(within(dialog).getByRole('heading', { name: `Título ${notes[NEWS_SHOWN].id}` })).toHaveFocus()
    expect(within(dialog).queryByRole('button', { name: /más/ })).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: '¡Entendido!' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe("what's new in the app's shell", () => {
  it('opens the history only from the sidebar and returns focus to the version button', async () => {
    seen = { seen: ALL_IDS }
    vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }))
    cache.setQueryData(['reader-auth'], {
      ...signedOut, authenticated: true, administrator: false, name: 'Alex Morgan', email: 'alex@example.org',
      user_id: 1, dwelling_id: 1, expires_at: '2099-01-01T00:00:00Z',
    })
    cache.setQueryData(['general-settings'], { community_name: 'Maple Court' })
    cache.setQueryData(['features'], { actions: true, coefficient: true, events: true, documents: true, google_login: false })
    const user = userEvent.setup()
    render(<I18nRoot><QueryClientProvider client={cache}><LoginNoticeProvider><MemoryRouter initialEntries={['/']}>
      <Routes><Route element={<AppShell />}><Route index element={<p>Overview page</p>} /></Route></Routes>
    </MemoryRouter></LoginNoticeProvider></QueryClientProvider></I18nRoot>)
    await waitFor(() => expect(cache.getQueryData(['whats-new'])).toEqual({ seen: ALL_IDS }))
    expect(news()).not.toBeInTheDocument()

    const avatar = screen.getByRole('button', { name: /^User menu/ })
    await user.click(avatar)
    expect(within(screen.getByRole('navigation', { name: 'User options' })).queryByRole('button', { name: /what's new/i })).toBeNull()
    await user.click(avatar)
    const version = await screen.findByRole('button', { name: "Version 20261212 · Up to date · See what's new" })
    expect(version.closest('#site-navigation')).not.toBeNull()
    expect(version).toHaveAttribute('aria-haspopup', 'dialog')
    await user.click(version)
    const dialog = await screen.findByRole('dialog', { name: "What's new" })
    // Every note but the administrators' one.
    expect(titles(dialog, 4)).toHaveLength(4)
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(news()).not.toBeInTheDocument()
    expect(version).toHaveFocus()
    expect(saved).toEqual([])
  })
})
