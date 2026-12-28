import { useSyncExternalStore } from 'react'
import { ApiError, api, cache } from './api/client'
import type { ActionAttachmentOut, DocumentLimitsOut, DocumentOut } from './api/schema.gen'
import { extensionOf, localProblem, uploadDocument, type LocalProblem, type UploadTarget } from './document-upload'

export const PDF_BYTES = 20 * 1024 * 1024

export function pdfProblem(file: File) {
  return !/\.pdf$/i.test(file.name) || file.size === 0 ? 'invalid' : file.size > PDF_BYTES ? 'tooLarge' : null
}

export function createUploadId(): string {
  // Unlike randomUUID, getRandomValues also works on the app's HTTP development origins.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

type Job =
  | { kind: 'document'; target: UploadTarget; limits: DocumentLimitsOut; problem?: LocalProblem; limitBytes: number }
  | { kind: 'attachment'; actionId: number }

export type UploadEntry = {
  id: string
  file: File
  destination: string
  job: Job
  position: number
  total: number
  state: 'waiting' | 'uploading' | 'retrying' | 'checking' | 'done' | 'failed' | 'cancelled' | 'interrupted'
  sent: number
  error?: unknown
  result?: DocumentOut
  controller?: AbortController
}

let entries: UploadEntry[] = []
const listeners = new Set<() => void>()

export function activeUpload(entry: UploadEntry) {
  return entry.state === 'waiting' || !!entry.controller
}

export function canRetry(entry: UploadEntry) {
  if (entry.state !== 'failed') return false
  if (entry.job.kind === 'document' && entry.job.problem) return false
  const { error } = entry
  return retryableUpload(error) || error instanceof ApiError &&
    (error.code === 'document_upload_incomplete' || error.code === 'document_upload_offset')
}

export function retryableUpload(error: unknown) {
  return !(error instanceof ApiError) || error.status >= 500 || error.status === 408 || error.status === 429
}

function publish(next: UploadEntry[]) {
  entries = next
  window.removeEventListener('beforeunload', warnBeforeLeaving)
  if (entries.some(activeUpload)) window.addEventListener('beforeunload', warnBeforeLeaving)
  listeners.forEach(listener => listener())
}

function warnBeforeLeaving(event: BeforeUnloadEvent) {
  event.preventDefault()
}

function update(id: string, change: Partial<UploadEntry>) {
  publish(entries.map(entry => entry.id === id ? { ...entry, ...change } : entry))
}

function stopsBatch(error: unknown) {
  return error instanceof ApiError && [
    'action_attachment_limit',
    'action_storage_user_quota', 'action_storage_community_quota', 'storage_low_space',
  ].includes(error.code)
}

// One sequential queue for Documents and one per action. A large video must not block an attachment.
const actionOf = (entry: UploadEntry) => entry.job.kind === 'attachment' ? entry.job.actionId : null

async function work(actionId: number | null) {
  const queue = entries.filter(entry => actionOf(entry) === actionId)
  if (queue.some(entry => entry.controller)) return
  const entry = queue.find(item => item.state === 'waiting')
  if (!entry) return
  const { id, file, job } = entry
  const controller = new AbortController(), { signal } = controller
  update(id, { state: entry.sent >= file.size ? 'checking' : 'uploading', controller })
  try {
    if (job.kind === 'document') {
      let sent = entry.sent
      const phase = () => sent >= file.size ? 'checking' : 'uploading'
      const result = await uploadDocument({
        file, uploadId: id, target: job.target, chunkBytes: job.limits.chunk_bytes, signal,
        progress: bytes => {
          if (signal.aborted) return
          sent = bytes
          update(id, { sent, state: phase() })
        },
        retrying: waiting => { if (!signal.aborted) update(id, { state: waiting ? 'retrying' : phase() }) },
      })
      if (signal.aborted) return
      update(id, { state: 'done', result, controller: undefined })
      void cache.invalidateQueries({ queryKey: ['documents'] })
    } else {
      const data = new FormData()
      data.append('file', file)
      data.append('upload_id', id)
      try {
        await api<ActionAttachmentOut>(`/actions/items/${job.actionId}/attachments`, 'POST', data, signal)
      } finally {
        if (!signal.aborted) await cache.invalidateQueries({ queryKey: ['actions'] })
      }
      if (!signal.aborted) update(id, { state: 'done', controller: undefined })
    }
  } catch (error) {
    if (signal.aborted) return
    if (error instanceof ApiError && (error.status === 401 || error.code === 'session_changed')) {
      uploads.reset()
      return
    }
    if (error instanceof ApiError && (error.code === 'documents_disabled' || error.code === 'actions_disabled')) {
      uploads.reset(job.kind)
      return
    }
    update(id, { state: 'failed', error, controller: undefined })
    if (job.kind === 'attachment' && stopsBatch(error)) {
      publish(entries.map(item => actionOf(item) === actionId && item.state === 'waiting'
        ? { ...item, state: 'interrupted' } : item))
    }
  } finally {
    void work(actionId)
  }
}

function add(files: File[], destination: string, jobFor: (file: File) => Job) {
  if (!files.length) return
  const added = files.map((file, index): UploadEntry => {
    const job = jobFor(file)
    return {
      id: createUploadId(), file, destination, job, position: index + 1, total: files.length, sent: 0,
      state: job.kind === 'document' && job.problem ? 'failed' : 'waiting',
    }
  })
  publish([...entries, ...added])
  void work(actionOf(added[0]))
}

export const uploads = {
  add(files: File[], target: UploadTarget, destination: string, limits: DocumentLimitsOut) {
    add(files, destination, file => ({
      kind: 'document', target, limits, problem: localProblem(file, limits),
      limitBytes: limits.video_extensions.includes(extensionOf(file.name)) ? limits.max_video_bytes : limits.max_file_bytes,
    }))
  },
  attach(files: File[], actionId: number, title: string) {
    add(files, title, () => ({ kind: 'attachment', actionId }))
  },
  retry(entry: UploadEntry) {
    // Reuse the upload ID: resume the shared file or recover a PDF whose reply was lost.
    update(entry.id, { state: 'waiting', error: undefined, position: 1, total: 1 })
    void work(actionOf(entry))
  },
  cancel(entry: UploadEntry) {
    entry.controller?.abort()
    update(entry.id, { state: 'cancelled', controller: undefined })
    void api(`/documents/uploads/${entry.id}`, 'DELETE').catch(() => {
      console.warn('A cancelled upload could not be discarded; the server removes it within a day.')
    })
  },
  dismiss(id: string) {
    publish(entries.filter(entry => entry.id !== id))
  },
  reset(kind?: Job['kind']) {
    for (const entry of entries) if (!kind || entry.job.kind === kind) entry.controller?.abort()
    publish(kind ? entries.filter(entry => entry.job.kind !== kind) : [])
  },
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useUploads() {
  return useSyncExternalStore(subscribe, () => entries)
}
