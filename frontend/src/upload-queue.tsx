import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError, errorMessage } from './api/client'
import { extensionOf } from './document-upload'
import type { FeatureFlagsOut } from './api/schema.gen'
import { formatNumber, useI18n, type Translate } from './i18n'
import { Icon } from './icons'
import { byteSize } from './shared'
import { activeUpload, canRetry, pdfProblem, uploads, useUploads, type UploadEntry } from './uploads'

function uploadProblem(entry: UploadEntry, t: Translate) {
  const { job, file, error } = entry
  if (job.kind === 'attachment') return t('actions.attachments.failed', { name: file.name, error: errorMessage(error) })
  if (job.problem === 'unsupported') return t('documents.uploads.problems.unsupported')
  if (job.problem === 'empty') return t('documents.uploads.problems.empty')
  if (job.problem === 'too_large') return t('documents.uploads.problems.tooLarge', { size: byteSize(job.limitBytes) })
  return errorMessage(error)
}

function ReplaceFile({ entry }: { entry: UploadEntry }) {
  const { t } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState('')
  const { job, error, destination } = entry
  if (!(job.kind === 'document' && job.problem) && !(error instanceof ApiError && [
    'document_type_unsupported', 'document_type_mismatch', 'document_macros_unsupported', 'document_version_extension',
    'document_file_empty', 'document_too_large', 'document_name_invalid', 'action_pdf_required', 'upload_too_large',
  ].includes(error.code))) return null
  const accept = job.kind === 'attachment' ? '.pdf,application/pdf' : 'documentId' in job.target
    ? `.${extensionOf(destination)}` : job.limits.extensions.map(ext => `.${ext}`).join(',')
  return <>
    <input type="file" hidden ref={input} accept={accept} aria-label={t('common.replaceFile')} onChange={event => {
      const file = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (!file) return
      if (job.kind === 'attachment') {
        const invalid = pdfProblem(file)
        if (invalid) { setProblem(t(invalid === 'invalid' ? 'errors.codes.action_pdf_required' : 'errors.codes.upload_too_large')); return }
        uploads.attach([file], job.actionId, destination)
      } else uploads.add([file], job.target, destination, job.limits)
      uploads.dismiss(entry.id)
    }} />
    <button type="button" className="secondary" onClick={() => input.current?.click()}>{t('common.replaceFile')}</button>
    {problem && <span role="alert" className="danger">{problem}</span>}
  </>
}

function UploadRow({ entry }: { entry: UploadEntry }) {
  const { t } = useI18n()
  const { id, state, file, job, sent, result, destination } = entry
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (focused || (state !== 'done' && state !== 'cancelled')) return
    const timeout = setTimeout(() => uploads.dismiss(id), 5000)
    return () => clearTimeout(timeout)
  }, [id, state, focused])
  const active = activeUpload(entry)
  const failed = state === 'failed' || state === 'interrupted'
  const path = result?.folder_id == null ? '/documents' : `/documents/folders/${result.folder_id}`
  return <li data-state={state} onBlur={() => setFocused(false)}>
    <Icon name={state === 'done' ? 'check' : failed ? 'alert' : state === 'checking' ? 'spinner' : active ? 'upload' : 'close'}
      className={state === 'checking' ? 'icon-spin' : undefined} />
    <div className="upload-info">
      <div role="status">
        {state === 'done' ? <strong>{t('documents.uploads.states.done', { name: result?.name ?? file.name })}</strong> : <>
          <strong>{file.name}</strong>{' '}
          {active && entry.total > 1 && <span>{t('documents.uploads.position', { position: entry.position, total: entry.total })} · </span>}
          {state === 'uploading' && t('documents.uploads.states.sending')}
          {state === 'checking' && t('documents.uploads.states.checking')}
          {state === 'retrying' && t('documents.uploads.states.retrying')}
          {state === 'waiting' && t('documents.uploads.states.waiting')}
          {state === 'cancelled' && t('documents.uploads.states.cancelled')}
          {failed && t('documents.uploads.states.failed')}
        </>}
      </div>
      {job.kind === 'attachment'
        ? <Link to={`/actions/${job.actionId}`} onFocus={() => setFocused(true)}>{destination}</Link>
        : <span className="muted">{t('documents.uploads.destination', { folder: destination })}</span>}
      {result && result.kind !== 'video' && result.current.extension !== 'heic' &&
        <span className="muted"> · {t('documents.uploads.indexing')}</span>}
      {state === 'uploading' && job.kind === 'document' && <>
        <progress max={file.size} value={sent} aria-label={t('documents.uploads.progress', { name: file.name })} />
        <span className="muted">{t('documents.uploads.states.uploading', {
          sent: byteSize(sent), total: byteSize(file.size), percent: formatNumber(Math.floor(sent / file.size * 100) / 100, { style: 'percent' }),
        })}</span>
      </>}
      {failed && <p role="alert" className="danger">{state === 'interrupted'
        ? t('actions.attachments.interrupted') : uploadProblem(entry, t)}</p>}
    </div>
    <div className="inline">
      {result && <Link className="button secondary" to={`${path}?file=${result.id}`} onFocus={() => setFocused(true)}
        aria-label={t('documents.uploads.viewLabel', { name: result.name })}>{t('documents.uploads.view')}</Link>}
      {canRetry(entry) && <button type="button" className="secondary" onClick={() => uploads.retry(entry)}
        aria-label={t('actions.attachments.retryLabel', { name: file.name })}><Icon name="refresh" size={16} />{t('documents.uploads.retry')}</button>}
      {state === 'failed' && <ReplaceFile entry={entry} />}
      {active && job.kind === 'document' && <button type="button" className="secondary" onClick={() => uploads.cancel(entry)}>{t('documents.uploads.cancel')}</button>}
      {failed && <button type="button" className="quiet icon-button" onClick={() => uploads.dismiss(id)}
        aria-label={t('documents.uploads.dismissLabel', { name: file.name })}><Icon name="close" /></button>}
    </div>
  </li>
}

/** Mounted for the signed-in account, not for a particular route or folder. */
export function UploadQueue({ features }: { features?: FeatureFlagsOut }) {
  const { t } = useI18n()
  const entries = useUploads()
  useLayoutEffect(() => () => uploads.reset(), [])
  useLayoutEffect(() => {
    if (features?.documents === false) uploads.reset('document')
    if (features?.actions === false) uploads.reset('attachment')
  }, [features?.actions, features?.documents])
  if (!entries.length) return null
  // Keep the current transfer in view even when a large batch fills the scrollable list.
  const ordered = [...entries.filter(entry => entry.controller), ...entries.filter(entry => !entry.controller)]
  return <section className="upload-queue" aria-label={t('documents.uploads.title')}>
    {entries.some(activeUpload) && <p>{t('documents.uploads.keepOpen')}</p>}
    <ul>{ordered.map(entry => <UploadRow key={entry.id} entry={entry} />)}</ul>
  </section>
}
