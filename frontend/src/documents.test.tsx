import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { ApiError, api, cache } from './api/client'
import type {
  ActorOut, DocumentBrowseOut, DocumentDeletionOut, DocumentEventOut, DocumentFileMatch, DocumentFolderMatch, DocumentFolderOut, DocumentInfoOut,
  DocumentLimitsOut, DocumentOut, DocumentSearchPage, DocumentTreeFolderOut, DocumentUploadIn, DocumentVersionOut, FeatureFlagsOut, UserAuthOut,
} from './api/schema.gen'
import { UploadQueue } from './upload-queue'
import { DocumentsPage, eventText, folderOptions } from './documents'
import { DeletedDocumentsPage } from './documents-admin'
import { I18nRoot, t } from './i18n'

vi.mock('./api/client', async original => {
  const actual = await original<typeof import('./api/client')>()
  return { ...actual, api: vi.fn() }
})

const KiB = 1024, MiB = 1024 * KiB
const ana: ActorOut = { kind: 'resident', name: 'Ana López', user_id: 2 }
const bob: ActorOut = { kind: 'resident', name: 'Bob Smith', user_id: 3 }
const time = '2026-02-01T10:00:00Z'
const session: UserAuthOut = {
  authenticated: true, administrator: false, name: 'Ana López', email: 'ana@example.org', user_id: 2, dwelling_id: 1,
  expires_at: '2026-12-31T00:00:00Z',
}
const limits: DocumentLimitsOut = {
  extensions: ['csv', 'docx', 'jpg', 'mov', 'mp4', 'pdf', 'txt'], video_extensions: ['mp4', 'mov'],
  max_file_bytes: 50 * MiB, max_video_bytes: 1024 * MiB, chunk_bytes: 4 * MiB, max_folder_items: 1000, max_depth: 10,
  archive_max_items: 200, archive_max_files: 2000, archive_max_bytes: 4096 * MiB,
}

function version(id: string, number: number, size: number, author = ana, extension = 'pdf'): DocumentVersionOut {
  return { id, number, size, extension, author, media_type: 'application/pdf', sha256: '0'.repeat(64), created_at: time, purged_at: null }
}

function event(id: number, kind: DocumentEventOut['kind'], author: ActorOut, details: Partial<DocumentEventOut> = {}): DocumentEventOut {
  return {
    id, kind, author, created_at: time, folder: null, location: null, previous_location: null, name: null,
    previous_name: null, number: null, size: null, ...details,
  }
}

const folder: DocumentFolderOut = {
  id: 4, parent_id: null, name: 'Minutes', version: 1, author: bob, created_at: time, updated_at: time,
  file_count: 3, folder_count: 1, size: 3 * MiB, can_manage: true, can_delete: false,
}
const pdf: DocumentOut = {
  id: 7, folder_id: null, name: 'Acta.pdf', kind: 'pdf', previewable: true, version: 2, version_count: 2, author: ana,
  created_at: time, updated_at: '2026-02-03T10:00:00Z', current: version('v7-2', 2, 2 * MiB, bob), can_manage: true,
}
const docx: DocumentOut = {
  id: 8, folder_id: null, name: 'Budget.docx', kind: 'document', previewable: false, version: 1, version_count: 1,
  author: bob, created_at: time, updated_at: time, current: version('v8-1', 1, 20 * KiB, bob, 'docx'), can_manage: false,
}
const info: DocumentInfoOut = {
  ...pdf, location: [], deleted_at: null, deleted_by: null, purged_at: null,
  versions: [version('v7-2', 2, 2 * MiB, bob), { ...version('v7-1', 1, MiB), purged_at: '2026-02-02T10:00:00Z' }],
  text: { status: 'ready', ocr_pages: 2, partial: false },
}
const tree: DocumentTreeFolderOut[] = [
  { id: 4, name: 'Minutes', parent_id: null }, { id: 6, name: '2026', parent_id: 4 }, { id: 5, name: 'Plans', parent_id: null },
]

let features: FeatureFlagsOut, browse: DocumentBrowseOut, events: DocumentEventOut[], deletions: DocumentDeletionOut[]
let search: DocumentSearchPage
let uploaded: DocumentOut | Promise<DocumentOut>
// Replies to writes, by "METHOD /path".
let writes: Record<string, (body: unknown) => unknown>
const defaults = cache.getDefaultOptions()
const originalShow = HTMLDialogElement.prototype.showModal
const originalClose = HTMLDialogElement.prototype.close
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
})
afterAll(() => {
  HTMLDialogElement.prototype.showModal = originalShow
  HTMLDialogElement.prototype.close = originalClose
})
beforeEach(() => {
  cache.clear()
  cache.setDefaultOptions({ queries: { retry: false }, mutations: { retry: false } })
  features = { coefficient: true, actions: true, events: true, documents: true, google_login: false }
  browse = { folder: null, path: [], folders: [folder], files: [docx, pdf], limits, policy: 'creator' }
  uploaded = { ...pdf, id: 20, name: 'Plan.pdf' }
  events = []
  deletions = []
  search = { total: 0, page: 1, pages: 1, folders: [], files: [], pending: 0 }
  writes = {}
  vi.mocked(api).mockImplementation(async (url, method = 'GET', body) => {
    const write = writes[`${method} ${url}`]
    if (write) return write(body)
    if (method === 'POST' && url === '/documents/uploads') {
      const input = body as DocumentUploadIn
      return {
        id: input.upload_id, name: input.name, size: input.size, received: 0, folder_id: input.folder_id ?? null,
        document_id: input.document_id ?? null, expires_at: time,
      }
    }
    const chunk = /^\/documents\/uploads\/([^/]+)\/content\?offset=(\d+)$/.exec(url)
    if (method === 'PUT' && chunk) return { id: chunk[1], received: Number(chunk[2]) + (body as Blob).size }
    if (method === 'POST' && /^\/documents\/uploads\/[^/]+\/complete$/.test(url)) return uploaded
    if (method !== 'GET') throw new Error(`Unexpected API request: ${method} ${url}`)
    if (url === '/features') return features
    if (url === '/auth/session') return session
    if (url === '/documents/browse') return browse
    if (url === '/documents/browse?folder=4') return { ...browse, folder, path: [{ id: 4, name: 'Minutes' }], folders: [], files: [] }
    if (url === '/documents/folders') return tree
    if (url.startsWith('/documents/search?')) return search
    if (url === '/documents/files/7') return info
    if (/^\/(admin\/)?documents\/(files|folders)\/\d+\/history\?page=1$/.test(url)) {
      return { items: events, page: 1, pages: 1, total: events.length }
    }
    if (url === '/admin/documents/deleted?page=1') return { items: deletions, page: 1, pages: 1, total: deletions.length }
    throw new Error(`Unexpected API request: ${method} ${url}`)
  })
})
afterEach(() => {
  cleanup(); cache.clear(); cache.setDefaultOptions(defaults); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals()
  localStorage.removeItem('juntia_document_history_hidden')
  Reflect.deleteProperty(navigator, 'pdfViewerEnabled')
})

function page(children: ReactNode = null, address = '/documents') {
  render(<I18nRoot><QueryClientProvider client={cache}><MemoryRouter initialEntries={[address]}>
    <UploadQueue />
    {children ?? <Routes>
      <Route path="/documents" element={<DocumentsPage />} />
      <Route path="/documents/folders/:folderId" element={<DocumentsPage />} />
    </Routes>}
  </MemoryRouter></QueryClientProvider></I18nRoot>)
}

async function grid() {
  return within(await screen.findByRole('list', { name: 'Folders and files in Documents' }))
}

async function choose(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click((await grid()).getByRole('button', { name: `Options for ${name}` }))
  await user.click(within(screen.getByRole('menu', { name: `Options for ${name}` })).getByRole('menuitem', { name: option }))
}

function options(name: string) {
  return within(screen.getByRole('menu', { name: `Options for ${name}` })).getAllByRole('menuitem').map(item => item.textContent)
}

test('folders come first and each file has one link announcing preview or direct download in either view', async () => {
  const user = userEvent.setup()
  page()
  const list = await grid()
  expect(list.getAllByRole('checkbox').map(box => box.getAttribute('aria-label')))
    .toEqual(['Select Minutes', 'Select Acta.pdf', 'Select Budget.docx'])
  expect(screen.getByRole('heading', { name: '3 items' })).toBeVisible()
  expect(screen.getByText(/Everything here is visible to every neighbor/)).toBeVisible()
  const preview = list.getByRole('link', { name: 'Preview Acta.pdf' })
  expect(preview).toHaveAttribute('href', '/api/documents/versions/v7-2/preview')
  expect(preview).toHaveAttribute('target', '_blank')
  expect(preview).toHaveAttribute('rel', 'noopener noreferrer')
  await user.click(screen.getByRole('button', { name: 'List' }))
  expect(preview).toBeVisible()
  expect(preview.closest('ul')).toHaveAttribute('data-layout', 'list')
  expect(list.queryByRole('link', { name: 'Preview Budget.docx' })).toBeNull()
  expect(list.getByRole('link', { name: 'Download Budget.docx' })).toHaveAttribute('href', '/api/documents/versions/v8-1/download')
  expect(list.getByText('Version 2')).toBeVisible()
  expect(list.getByText('3 files · 3 MiB')).toBeVisible()
  await user.click(list.getByRole('link', { name: 'Minutes' }))
  expect(await screen.findByRole('heading', { name: 'Minutes', level: 1 })).toBeVisible()
  expect(await screen.findByText('This folder is empty.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Upload to Minutes' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
  const path = within(screen.getByRole('navigation', { name: 'Folder path' }))
  expect(path.getByRole('link', { name: 'Documents' })).toHaveAttribute('href', '/documents')
  expect(path.getByText('Minutes')).toHaveAttribute('aria-current', 'page')
})

test('the options menu offers what each person may do, with Delete last and in red', async () => {
  const user = userEvent.setup()
  page()
  await user.click((await grid()).getByRole('button', { name: 'Options for Acta.pdf' }))
  expect(options('Acta.pdf')).toEqual(['Preview', 'Download', 'Select', 'Rename', 'Move to…', 'Upload new version', 'Info', 'Delete'])
  const menu = within(screen.getByRole('menu', { name: 'Options for Acta.pdf' }))
  expect(menu.getByRole('menuitem', { name: 'Preview' })).toHaveFocus()
  expect(menu.getByRole('menuitem', { name: 'Preview' })).toHaveAttribute('target', '_blank')
  expect(menu.getByRole('menuitem', { name: 'Download' })).toHaveAttribute('href', '/api/documents/versions/v7-2/download')
  expect(menu.getByRole('menuitem', { name: 'Delete' })).toHaveClass('danger')
  await user.keyboard('{End}')
  expect(menu.getByRole('menuitem', { name: 'Delete' })).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(screen.getByRole('button', { name: 'Options for Acta.pdf' })).toHaveFocus()
  // Someone else's file, with the default policy: only reading.
  await user.click(screen.getByRole('button', { name: 'Options for Budget.docx' }))
  expect(options('Budget.docx')).toEqual(['Download', 'Select', 'Info'])
  await user.keyboard('{Escape}')
  // A folder holding files of other neighbors can be renamed or moved, but not deleted.
  await user.click(screen.getByRole('button', { name: 'Options for Minutes' }))
  expect(options('Minutes')).toEqual(['Download as ZIP', 'Select', 'Rename', 'Move to…', 'Info'])
  expect(screen.getByRole('menuitem', { name: 'Download as ZIP' })).toHaveAttribute('href', '/api/documents/archive?folder=4')
})

test('several selected items download together as one ZIP within the limits', async () => {
  browse.limits = { ...limits, archive_max_files: 4 }
  const user = userEvent.setup()
  page()
  await user.click((await grid()).getByRole('checkbox', { name: 'Select Minutes' }))
  await user.click(screen.getByRole('checkbox', { name: 'Select Acta.pdf' }))
  const bar = within(screen.getByRole('region', { name: 'Selection' }))
  expect(bar.getByRole('status')).toHaveTextContent('2 selected · 4 files · 5 MiB')
  expect(bar.getByRole('link', { name: 'Download ZIP' })).toHaveAttribute('href', '/api/documents/archive?folder=4&file=7')
  await user.click(screen.getByRole('button', { name: 'Options for Acta.pdf' }))
  expect(options('Acta.pdf')).toContain('Deselect')
  await user.keyboard('{Escape}')
  await choose(user, 'Budget.docx', 'Select')
  expect(screen.getByRole('checkbox', { name: 'Select Budget.docx' })).toBeChecked()
  expect(bar.getByRole('status')).toHaveTextContent(/^3 selected · 5 files · /)
  expect(bar.queryByRole('link', { name: 'Download ZIP' })).toBeNull()
  expect(bar.getByRole('button', { name: 'Download ZIP' })).toBeDisabled()
  expect(bar.getByText('The selection is too large to download at once: at most 4 files and 4 GiB.')).toBeVisible()
  await user.click(bar.getByRole('button', { name: 'Clear selection' }))
  expect(screen.queryByRole('region', { name: 'Selection' })).toBeNull()
  expect(screen.getByRole('checkbox', { name: 'Select Minutes' })).not.toBeChecked()
})

test('renaming keeps the extension and explains a name already in use next to the field', async () => {
  let attempts = 0
  writes['PATCH /documents/files/7'] = () => {
    if (++attempts === 1) throw new ApiError('document_name_taken', 409, { name: 'document_name_taken' })
    return { ...pdf, name: 'Acta 2026.pdf', version: 3 }
  }
  const user = userEvent.setup()
  page()
  await choose(user, 'Acta.pdf', 'Rename')
  const dialog = within(screen.getByRole('dialog', { name: 'Rename “Acta.pdf”' }))
  const field = dialog.getByLabelText('New name')
  expect(field).toHaveValue('Acta')
  expect(dialog.getByText('.pdf')).toBeVisible()
  await user.clear(field)
  await user.type(field, 'Acta 2026')
  await user.click(dialog.getByRole('button', { name: 'Rename' }))
  expect(await dialog.findByText(t('errors.codes.document_name_taken'))).toBeVisible()
  expect(field).toHaveAttribute('aria-invalid', 'true')
  await user.click(dialog.getByRole('button', { name: 'Rename' }))
  expect(await screen.findByText('Renamed to “Acta 2026.pdf”.')).toBeVisible()
  expect(api).toHaveBeenCalledWith('/documents/files/7', 'PATCH', { version: 2, name: 'Acta 2026.pdf' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('moving offers every folder except the item itself, the folders inside it and where it already is', async () => {
  const moving = folderOptions(tree, { kind: 'folder', value: folder })
  expect(moving.map(option => [option.id, option.depth, option.disabled, option.current])).toEqual([
    [null, 0, true, true], [4, 1, true, false], [6, 2, true, false], [5, 1, false, false],
  ])
  const nested = folderOptions(tree, { kind: 'file', value: { ...pdf, folder_id: 6 } })
  expect(nested.map(option => [option.id, option.disabled, option.current])).toEqual([
    [null, false, false], [4, false, false], [6, true, true], [5, false, false],
  ])
  writes['PATCH /documents/files/7'] = () => ({ ...pdf, folder_id: 5, version: 3 })
  const user = userEvent.setup()
  page()
  await choose(user, 'Acta.pdf', 'Move to…')
  const dialog = within(screen.getByRole('dialog', { name: 'Move “Acta.pdf”' }))
  expect(await dialog.findByRole('radio', { name: 'Documents (current location)' })).toBeDisabled()
  expect(dialog.getByRole('button', { name: 'Move here' })).toBeDisabled()
  await user.click(dialog.getByRole('radio', { name: 'Plans' }))
  await user.click(dialog.getByRole('button', { name: 'Move here' }))
  expect(await screen.findByText('“Acta.pdf” moved.')).toBeVisible()
  expect(api).toHaveBeenCalledWith('/documents/files/7', 'PATCH', { version: 2, folder_id: 5 })
})

test('deleting asks for confirmation and explains that only the administrator can restore it', async () => {
  writes['DELETE /documents/files/7'] = () => undefined
  const user = userEvent.setup()
  page()
  await choose(user, 'Acta.pdf', 'Delete')
  const dialog = within(screen.getByRole('dialog', { name: 'Delete “Acta.pdf”?' }))
  expect(dialog.getByText('The file will disappear for every neighbor.')).toBeVisible()
  expect(dialog.getByText(/^Only the administrator can see deleted documents/)).toBeVisible()
  await user.click(dialog.getByRole('button', { name: 'Move to deleted documents' }))
  expect(await screen.findByText('“Acta.pdf” moved to deleted documents.')).toBeVisible()
  expect(api).toHaveBeenCalledWith('/documents/files/7', 'DELETE', { version: 2 })
})

test('info shows who uploaded the file, its versions and the history of changes', async () => {
  events = [
    event(4, 'moved', bob, { previous_location: ['Minutes'], location: [] }),
    event(3, 'renamed', ana, { previous_name: 'acta.pdf', name: 'Acta.pdf' }),
    event(2, 'version_added', bob, { number: 2, size: 2 * MiB }),
    event(1, 'created', ana, { location: ['Minutes'], size: MiB }),
  ]
  const user = userEvent.setup()
  page()
  await choose(user, 'Acta.pdf', 'Info')
  const dialog = within(screen.getByRole('dialog', { name: 'Info: Acta.pdf' }))
  expect(await dialog.findByText('PDF · .pdf')).toBeVisible()
  expect(dialog.getByText('Uploaded by').nextElementSibling).toHaveTextContent(/^Ana López · /)
  expect(dialog.getByText('Search by text').nextElementSibling)
    .toHaveTextContent('Its text is searchable: 2 scanned pages were read with OCR.')
  expect(dialog.getByRole('link', { name: 'Download version 2' })).toHaveAttribute('href', '/api/documents/versions/v7-2/download')
  expect(dialog.queryByRole('link', { name: 'Download version 1' })).toBeNull()
  expect(dialog.getByText(/^Deleted permanently:/)).toBeVisible()
  expect(dialog.getByRole('button', { name: 'Upload new version' })).toBeVisible()
  const history = within(dialog.getByRole('region', { name: 'History' }))
  expect((await history.findAllByRole('listitem')).map(item => item.querySelector('p')?.textContent)).toEqual([
    'Moved it from Documents / Minutes to Documents.',
    'Renamed it from “acta.pdf” to “Acta.pdf”.',
    'Uploaded version 2 (2 MiB).',
    'Uploaded the file (1 MiB) to Documents / Minutes.',
  ])
  expect(history.getAllByText('Bob Smith')).toHaveLength(2)
  // Hiding the history keeps it hidden for the next item too.
  await user.click(dialog.getByRole('button', { name: 'Hide history' }))
  expect(dialog.queryByRole('region', { name: 'History' })).toBeNull()
  expect(dialog.getByRole('button', { name: 'Show history' })).toHaveAttribute('aria-expanded', 'false')
  await user.click(dialog.getByRole('button', { name: 'Close' }))
  await choose(user, 'Acta.pdf', 'Info')
  const again = within(screen.getByRole('dialog', { name: 'Info: Acta.pdf' }))
  expect(again.queryByRole('region', { name: 'History' })).toBeNull()
  await user.click(again.getByRole('button', { name: 'Show history' }))
  expect(again.getByRole('region', { name: 'History' })).toBeVisible()
  expect(again.getByRole('button', { name: 'Hide history' })).toHaveAttribute('aria-expanded', 'true')
})

test('text and CSV files open in the portal, CSV files as a table in their own encoding', async () => {
  const notes: DocumentOut = { ...docx, id: 9, name: 'Notas.txt', kind: 'text', previewable: true, current: version('v9-1', 1, 26, bob, 'txt') }
  const fees: DocumentOut = { ...docx, id: 10, name: 'Cuotas.csv', kind: 'text', previewable: true, current: version('v10-1', 1, 28, bob, 'csv') }
  browse = { ...browse, folders: [], files: [notes, fees] }
  // A spreadsheet's CSV in Windows-1252, with a quoted field.
  const contents: Record<string, Uint8Array<ArrayBuffer>> = {
    '/api/documents/versions/v9-1/preview': new TextEncoder().encode('Silencio de 22:00 a 8:00\n'),
    '/api/documents/versions/v10-1/preview': Uint8Array.from('vivienda;cuota\n1\xba A;"45,00"\n', char => char.charCodeAt(0)),
  }
  const fetch = vi.fn(async (input: string) => new Response(contents[input], { status: 206 }))
  vi.stubGlobal('fetch', fetch)
  const user = userEvent.setup()
  page()
  const list = await grid()
  await user.click(list.getByRole('link', { name: 'Preview Notas.txt' }))
  const viewer = within(screen.getByRole('dialog', { name: 'Notas.txt' }))
  expect(await viewer.findByText('Silencio de 22:00 a 8:00')).toBeVisible()
  expect(fetch).toHaveBeenCalledWith('/api/documents/versions/v9-1/preview', expect.objectContaining({ headers: { Range: 'bytes=0-1048575' } }))
  expect(viewer.getByRole('link', { name: 'Download' })).toHaveAttribute('href', '/api/documents/versions/v9-1/download')
  await user.click(viewer.getByRole('button', { name: 'Close' }))
  await user.click(list.getByRole('link', { name: 'Preview Cuotas.csv' }))
  const table = within(await screen.findByRole('table'))
  expect(table.getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['vivienda', 'cuota'])
  expect(table.getAllByRole('cell').map(cell => cell.textContent)).toEqual(['1º A', '45,00'])
})

test('on a computer that shows PDFs inside pages, PDFs open in the portal like the other previews', async () => {
  Object.defineProperty(navigator, 'pdfViewerEnabled', { configurable: true, value: true })
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: query === '(pointer: fine)', media: query })))
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([0x25]), { status: 206 })))
  const user = userEvent.setup()
  page()
  const list = await grid()
  for (const open of [
    () => user.click(list.getByRole('link', { name: 'Preview Acta.pdf' })),
    () => choose(user, 'Acta.pdf', 'Preview'),
  ]) {
    await open()
    const viewer = within(screen.getByRole('dialog', { name: 'Acta.pdf' }))
    expect(await viewer.findByTitle('Acta.pdf')).toHaveAttribute('src', '/api/documents/versions/v7-2/preview')
    expect(viewer.getByRole('link', { name: 'Download' })).toHaveAttribute('href', '/api/documents/versions/v7-2/download')
    await user.click(viewer.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  }
})

test('a file the search opens shows in the viewer, or its info where the viewer does not show it', async () => {
  const answer = vi.mocked(api).getMockImplementation()!
  vi.mocked(api).mockImplementation(async (url, ...rest) => url === '/documents/files/99' ? Promise.reject(new ApiError('document_not_found', 404)) : answer(url, ...rest))
  Object.defineProperty(navigator, 'pdfViewerEnabled', { configurable: true, value: true })
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: query === '(pointer: fine)', media: query })))
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([0x25]), { status: 206 })))
  const user = userEvent.setup()
  page(null, '/documents?file=7')
  const viewer = within(await screen.findByRole('dialog', { name: 'Acta.pdf' }))
  expect(await viewer.findByTitle('Acta.pdf')).toHaveAttribute('src', '/api/documents/versions/v7-2/preview')
  await user.click(viewer.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await grid()).toBeTruthy()
  // Phones and tablets leave PDFs to the browser: the file's details say what it is and offer its download.
  cleanup()
  Reflect.deleteProperty(navigator, 'pdfViewerEnabled')
  page(null, '/documents?file=7')
  const details = within(await screen.findByRole('dialog', { name: 'Info: Acta.pdf' }))
  expect(details.getByRole('link', { name: 'Download version 2' })).toHaveAttribute('href', '/api/documents/versions/v7-2/download')
  cleanup()
  page(null, '/documents?file=99')
  expect(await screen.findByRole('dialog', { name: 'File not available' })).toHaveTextContent('The file does not exist or has been deleted.')
})

test('a ZIP keeps hidden files across searches and pages and counts an overlapping folder only once', async () => {
  const user = userEvent.setup()
  browse.files = [pdf]
  browse.limits = { ...limits, archive_max_files: 4 }
  page()
  await user.click((await grid()).getByRole('checkbox', { name: 'Select Acta.pdf' }))
  const box = screen.getByRole('searchbox', { name: 'Search all documents' })
  search = { ...search, page: 1, pages: 2, total: 2, files: [{ ...docx, folder_id: 4, location: [{ id: 4, name: 'Minutes' }], excerpt: null }] }
  await user.type(box, 'm')
  await user.click(await screen.findByRole('checkbox', { name: 'Select Budget.docx' }))
  search = { ...search, page: 2, files: [], folders: [{ ...folder, location: [] }] }
  await user.click(screen.getByRole('button', { name: /Next.*search results/ }))
  await user.click(await screen.findByRole('checkbox', { name: 'Select Minutes' }))
  const bar = within(screen.getByRole('region', { name: 'Selection' }))
  expect(bar.getByRole('status')).toHaveTextContent('3 selected · 4 files · 5 MiB')
  expect(bar.getByRole('link', { name: 'Download ZIP' })).toHaveAttribute('href', '/api/documents/archive?file=7&folder=4')
  await user.click(bar.getByRole('button', { name: 'View selection' }))
  const dialog = within(screen.getByRole('dialog', { name: 'View selection' }))
  expect(dialog.getByText('Already included in a selected folder')).toBeVisible()
  await user.click(dialog.getByRole('button', { name: 'Deselect Minutes' }))
  await user.click(dialog.getByRole('button', { name: 'Deselect Acta.pdf' }))
  await user.click(dialog.getByRole('button', { name: 'Close' }))
  expect(bar.getByRole('link', { name: 'Download ZIP' })).toHaveAttribute('href', '/api/documents/archive?file=8')
})

test('the search finds folders and files anywhere in Documents, says where they are and opens their folder', async () => {
  const year: DocumentFolderMatch = {
    ...folder, id: 6, parent_id: 4, name: 'Minutes 2026', file_count: 1, folder_count: 0, size: 2 * MiB, location: [{ id: 4, name: 'Minutes' }],
  }
  const march: DocumentFileMatch = {
    ...pdf, id: 9, folder_id: 6, name: 'Minutes of March.pdf', location: [{ id: 4, name: 'Minutes' }, { id: 6, name: 'Minutes 2026' }],
    excerpt: null,
  }
  search = { total: 2, page: 1, pages: 1, folders: [year], files: [march], pending: 0 }
  const user = userEvent.setup()
  page()
  await grid()
  const box = screen.getByRole('searchbox', { name: 'Search all documents' })
  await user.type(box, ' MINUTES')
  expect(api).toHaveBeenLastCalledWith('/documents/search?q=MINUTES&sort=name&page=1', 'GET', undefined, expect.any(AbortSignal))
  const results = within(await screen.findByRole('list', { name: 'Folders and files that contain “MINUTES”' }))
  expect(screen.getByRole('heading', { name: '2 results' })).toBeVisible()
  expect(results.getAllByRole('checkbox').map(check => check.getAttribute('aria-label'))).toEqual(['Select Minutes 2026', 'Select Minutes of March.pdf'])
  expect(results.getByRole('link', { name: 'In Documents / Minutes' })).toHaveAttribute('href', '/documents/folders/4')
  expect(results.getByRole('link', { name: 'In Documents / Minutes / Minutes 2026' })).toHaveAttribute('href', '/documents/folders/6')
  expect(results.getByRole('link', { name: 'Minutes 2026' })).toHaveAttribute('href', '/documents/folders/6')
  // Results can be selected and downloaded together, like the items of a folder.
  await user.click(results.getByRole('checkbox', { name: 'Select Minutes of March.pdf' }))
  expect(within(screen.getByRole('region', { name: 'Selection' })).getByRole('link', { name: 'Download ZIP' }))
    .toHaveAttribute('href', '/api/documents/archive?file=9')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'size')
  expect(api).toHaveBeenLastCalledWith('/documents/search?q=MINUTES&sort=size&page=1', 'GET', undefined, expect.any(AbortSignal))
  search = { total: 0, page: 1, pages: 1, folders: [], files: [], pending: 0 }
  await user.type(box, 'x')
  expect(await screen.findByText('No folder or file contains “MINUTESx” in its name or its text.')).toBeVisible()
  // Emptying the search shows the folder again.
  await user.clear(box)
  expect(await screen.findByRole('list', { name: 'Folders and files in Documents' })).toBeVisible()
  expect(screen.getByRole('heading', { name: '3 items' })).toBeVisible()
  search = { total: 2, page: 1, pages: 1, folders: [year], files: [march], pending: 0 }
  await user.type(box, 'minutes')
  await user.click(await screen.findByRole('link', { name: 'In Documents / Minutes' }))
  expect(await screen.findByRole('heading', { name: 'Minutes', level: 1 })).toBeVisible()
  expect(screen.getByRole('searchbox', { name: 'Search all documents' })).toHaveValue('')
})

test('files found by their text come after those found by name, with the words around the match', async () => {
  const named: DocumentFileMatch = { ...docx, name: 'Lift budget.docx', location: [], excerpt: null }
  const read: DocumentFileMatch = {
    ...pdf, location: [], excerpt: { before: '…the meeting approved the ', match: 'lift', after: ' repair before May…' },
  }
  // The server's order: here the larger file comes last, found by its text.
  search = { total: 2, page: 1, pages: 1, folders: [], files: [named, read], pending: 2 }
  const user = userEvent.setup()
  page()
  await grid()
  await user.type(screen.getByRole('searchbox', { name: 'Search all documents' }), 'lift')
  const results = within(await screen.findByRole('list', { name: 'Folders and files that contain “lift”' }))
  expect(results.getAllByRole('checkbox').map(check => check.getAttribute('aria-label'))).toEqual(['Select Lift budget.docx', 'Select Acta.pdf'])
  const excerpt = results.getByText((_, element) => element?.className === 'document-excerpt')
  expect(excerpt).toHaveTextContent('…the meeting approved the lift repair before May…')
  expect(within(excerpt).getByText('lift').tagName).toBe('MARK')
  expect(results.getAllByText((_, element) => element?.className === 'document-excerpt')).toHaveLength(1)
  expect(screen.getByText('2 files have not been read yet: their text cannot be found until they are.')).toBeVisible()
})

test('history entries explain what happened together with a folder', () => {
  expect(eventText(event(1, 'created', ana, { location: ['Minutes'] }), true, t)).toBe('Created the folder in Documents / Minutes.')
  expect(eventText(event(2, 'deleted', ana, { folder: 'Minutes' }), false, t)).toBe('Deleted it together with the folder “Minutes”.')
  expect(eventText(event(3, 'restored', ana, { location: [], name: 'Acta (2).pdf', previous_name: 'Acta.pdf' }), false, t))
    .toBe('Restored it in Documents as “Acta (2).pdf”, because “Acta.pdf” was already in use.')
  expect(eventText(event(4, 'purged', ana, { folder: 'Minutes' }), false, t)).toBe('Deleted it permanently together with the folder “Minutes”.')
  expect(eventText(event(5, 'version_purged', ana, { number: 1, size: KiB }), false, t)).toBe('Deleted version 1 (1 KiB) permanently.')
})

test('confirmed uploads clear themselves after five seconds but refused files stay until dismissed', async () => {
  page()
  await grid()
  const video = new File(['x'], 'party.mov')
  Object.defineProperty(video, 'size', { value: 2048 * MiB })
  vi.useFakeTimers()
  await act(async () => { fireEvent.change(screen.getByLabelText('Files to upload'), { target: { files: [
    new File(['%PDF-1.7 plan'], 'Plan.pdf'), new File(['MZ'], 'setup.exe'), new File([], 'empty.txt'), video,
  ] } }) })
  const queue = within(screen.getByRole('region', { name: 'Uploads' }))
  expect(queue.getByText('Uploaded as “Plan.pdf”.')).toBeVisible()
  const link = queue.getByRole('link', { name: 'View file: Plan.pdf' })
  expect(link).toHaveAttribute('href', '/documents?file=20')
  expect(queue.queryByRole('progressbar')).toBeNull()
  expect(queue.queryByText(/Keep this tab open/)).toBeNull()
  expect(queue.queryByText('Clear finished')).toBeNull()
  expect(queue.getByText(/^This type of file is not accepted/)).toBeVisible()
  expect(queue.getByText('The file is empty.')).toBeVisible()
  expect(queue.getByText('The file is larger than 1 GiB, the limit for this type of file.')).toBeVisible()
  expect(queue.getAllByText('To Documents')).toHaveLength(4)
  const started = vi.mocked(api).mock.calls.filter(([url]) => url === '/documents/uploads')
  expect(started).toEqual([['/documents/uploads', 'POST', {
    upload_id: expect.any(String), name: 'Plan.pdf', size: 13, folder_id: null,
  }, expect.any(AbortSignal)]])
  expect(queue.queryByRole('button', { name: 'Retry' })).toBeNull()
  act(() => link.focus())
  act(() => vi.advanceTimersByTime(5500))
  expect(link).toHaveFocus()
  act(() => link.blur())
  act(() => vi.advanceTimersByTime(4999))
  expect(link).toBeVisible()
  act(() => vi.advanceTimersByTime(1))
  expect(link).not.toBeInTheDocument()
  expect(queue.getAllByRole('alert')).toHaveLength(3)
  fireEvent.click(queue.getByRole('button', { name: 'Dismiss setup.exe' }))
  expect(queue.queryByText('setup.exe')).toBeNull()
})

test('sending all bytes is not a save: checking has no full bar and the server supplies the final name', async () => {
  page()
  await grid()
  let complete: (result: DocumentOut) => void = () => { throw new Error('Upload not started') }
  uploaded = new Promise(resolve => { complete = resolve })
  fireEvent.change(screen.getByLabelText('Files to upload'), { target: { files: [new File(['pdf'], 'Acta.pdf')] } })
  expect(screen.getByRole('progressbar')).toBeVisible()
  expect(await screen.findByText(/Checking the file/)).toBeVisible()
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.queryByRole('link', { name: /^View file:/ })).toBeNull()
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false)
  const saved = { ...pdf, id: 21, name: 'Acta (2).pdf' }
  browse = { ...browse, files: [...browse.files, saved] }
  complete(saved)
  expect(await screen.findByRole('link', { name: 'View file: Acta (2).pdf' })).toHaveAttribute('href', '/documents?file=21')
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true)
  const file = await (await grid()).findByRole('link', { name: `Preview ${saved.name}` })
  expect(file.closest('li')).toHaveAttribute('data-uploaded')
})

test('the server can refuse a file after transfer without offering to resend the same invalid file', async () => {
  page()
  await grid()
  let refuse: (error: ApiError) => void = () => { throw new Error('Upload not started') }
  uploaded = new Promise((_, reject) => { refuse = reject })
  fireEvent.change(screen.getByLabelText('Files to upload'), { target: { files: [new File(['bad'], 'Broken.pdf')] } })
  await screen.findByText(/Checking the file/)
  refuse(new ApiError('document_type_mismatch', 415))
  expect(await screen.findByRole('alert')).toHaveTextContent(t('errors.codes.document_type_mismatch'))
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull()
  expect(screen.queryByRole('link', { name: /^View file:/ })).toBeNull()
  const queue = within(screen.getByRole('region', { name: 'Uploads' }))
  expect(queue.getByRole('button', { name: 'Choose another file' })).toBeEnabled()
  uploaded = { ...pdf, id: 21, name: 'Fixed.pdf' }
  fireEvent.change(queue.getByLabelText('Choose another file', { selector: 'input' }), { target: { files: [new File(['pdf'], 'Fixed.pdf')] } })
  expect(await queue.findByRole('link', { name: 'View file: Fixed.pdf' })).toBeVisible()
  expect(queue.queryByText('Broken.pdf')).toBeNull()
})

test('with Documents turned off the page explains it instead of loading documents', async () => {
  features = { ...features, documents: false }
  page()
  expect(await screen.findByRole('heading', { name: 'Documents turned off' })).toBeVisible()
  expect(vi.mocked(api).mock.calls.some(([url]) => url.startsWith('/documents'))).toBe(false)
})

test('the administrator restores deleted documents or deletes them permanently', async () => {
  deletions = [
    {
      id: 'd1', name: 'Old minutes', folder_id: 9, document_id: null, file_kind: null, file_count: 2, folder_count: 1,
      stored_bytes: 3 * MiB, location: ['Archive'], author: bob, created_at: time,
    },
    {
      id: 'd2', name: 'Plan.pdf', folder_id: null, document_id: 11, file_kind: 'pdf', file_count: 1, folder_count: 0,
      stored_bytes: MiB, location: [], author: ana, created_at: time,
    },
  ]
  const settle = (id: string) => () => { deletions = deletions.filter(item => item.id !== id) }
  writes['POST /admin/documents/deletions/d1/restore'] = settle('d1')
  writes['POST /admin/documents/deletions/d2/purge'] = settle('d2')
  const user = userEvent.setup()
  page(<DeletedDocumentsPage />)
  const list = within(await screen.findByRole('list', { name: 'Deleted documents' }))
  expect(list.getByText('Folder · 2 files · 1 folders · 3 MiB')).toBeVisible()
  expect(list.getByText('Was in Documents / Archive')).toBeVisible()
  expect(list.getByText(/^Deleted by Bob Smith/)).toBeVisible()
  await user.click(list.getByRole('button', { name: 'Restore Old minutes' }))
  const restore = within(screen.getByRole('dialog', { name: 'Restore “Old minutes”?' }))
  await user.click(restore.getByRole('button', { name: 'Restore' }))
  expect(await screen.findByText('“Old minutes” restored.')).toBeVisible()
  expect(api).toHaveBeenCalledWith('/admin/documents/deletions/d1/restore', 'POST')
  await user.click(await screen.findByRole('button', { name: 'Delete permanently: Plan.pdf' }))
  const purge = within(screen.getByRole('dialog', { name: 'Delete “Plan.pdf” permanently?' }))
  expect(purge.getByText('It frees 1 MiB of the documents quotas.')).toBeVisible()
  await user.click(purge.getByRole('button', { name: 'Delete permanently' }))
  expect(await screen.findByText('“Plan.pdf” has been deleted permanently. 1 MiB freed.')).toBeVisible()
  expect(await screen.findByText('There are no deleted documents waiting to be restored or purged.')).toBeVisible()
})
