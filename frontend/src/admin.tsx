import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, cache, errorMessage } from './api/client'
import type {
  AccountOut, CatalogOut, ConfirmIn, FeatureFlagIn, FeatureFlagsOut, GeneralSettings, ImportOut, PreviewOut,
  RowDecision, RuleImpact, RuleIn, RuleOut,
} from './api/schema.gen'
import { FileDrop, Modal, Notice, PermanentDeletion, byteSize, day, money, useAction, useCatalog, useDraftGuard, useFeatures, useFeedback, useGeneralSettings } from './shared'
import { PDF_BYTES, pdfProblem, retryableUpload } from './uploads'
import { MetadataFields, TransactionTags, metadataDraft, prepareMetadata, useTransaction, type MetadataDraft } from './transaction-metadata'
import { DocumentPolicyCard } from './documents-admin'
import { Icon } from './icons'
import { formatNumber, useI18n } from './i18n'

function GeneralForm({ value, busy, save }: { value: string; busy: boolean; save: (name: string) => void }) {
  const { t } = useI18n()
  const [name, setName] = useState(value)
  return <form onSubmit={event => { event.preventDefault(); save(name) }}>
    <label>{t('admin.general.name')}<input required maxLength={150} value={name} onChange={event => setName(event.target.value)} disabled={busy} /></label>
    <p className="muted">{t('admin.general.nameHint')}</p>
    <button disabled={busy || !name.trim()}>{busy ? t('common.saving') : t('common.saveChanges')}</button>
  </form>
}

export function GeneralPage() {
  const { t } = useI18n()
  const query = useGeneralSettings()
  const action = useAction()
  return <><div className="page-heading"><div><p className="eyebrow">{t('admin.eyebrow')}</p><h1>{t('admin.general.title')}</h1><p className="muted">{t('admin.general.subtitle')}</p></div></div>
    <section className="card general-settings"><h2>{t('admin.general.section')}</h2>
      {query.isPending && <Notice>{t('admin.general.loading')}</Notice>}
      {query.error && <Notice error>{errorMessage(query.error)}</Notice>}
      {action.notice}
      {query.data && <GeneralForm key={query.data.community_name} value={query.data.community_name} busy={action.busy} save={name => void action.run(async () => {
        const result = await api<GeneralSettings>('/admin/settings/general', 'PATCH', { community_name: name })
        cache.setQueryData(['general-settings'], result)
      }, t('admin.general.saved'))} />}
    </section></>
}

const featureKeys = ['coefficient', 'actions', 'events', 'documents'] as const

export function FeaturesPage() {
  const { t } = useI18n()
  const query = useFeatures(), action = useAction(false)
  return <div className="feature-flags"><div className="page-heading"><div><p className="eyebrow">{t('admin.eyebrow')}</p><h1>{t('admin.features.title')}</h1>
    <p className="muted">{t('admin.features.subtitle')}</p></div></div>
    {query.isPending && <Notice>{t('admin.features.loading')}</Notice>}
    {query.error && <><Notice error>{errorMessage(query.error)}</Notice><button type="button" className="secondary" disabled={query.isFetching} onClick={() => void query.refetch()}>{t('common.retryLoading')}</button></>}
    {action.notice}
    {action.busy && <Notice>{t('admin.features.saving')}</Notice>}
    {query.data && featureKeys.map(key => {
      const enabled = query.data[key]
      const label = t(`admin.features.${key}.label`)
      return <section key={key} className="card feature-flag" aria-labelledby={`feature-${key}`}>
        <div><h2 id={`feature-${key}`}>{label}</h2><p id={`feature-${key}-description`} className="muted">{t(`admin.features.${key}.description`)}</p></div>
        <button type="button" role="switch" aria-checked={enabled}
          aria-labelledby={`feature-${key}`} aria-describedby={`feature-${key}-description`}
          disabled={action.busy || !!query.error} onClick={() => void action.run(async () => {
            const body: FeatureFlagIn = { enabled: !enabled }
            const saved = await api<FeatureFlagsOut>(`/admin/settings/features/${key}`, 'PATCH', body)
            await cache.cancelQueries({ queryKey: ['features'] })
            cache.setQueryData(['features'], saved)
          }, enabled ? t('admin.features.disabledNotice', { feature: label }) : t('admin.features.enabledNotice', { feature: label }))}>
          {enabled ? t('admin.features.enabled') : t('admin.features.disabled')}
        </button>
      </section>
    })}
    {query.data?.documents && !query.error && <DocumentPolicyCard />}
    <p className="muted">{t('admin.features.footer')}</p>
  </div>
}

function AccountName({ value }: { value: AccountOut }) {
  const { t } = useI18n()
  const [name, setName] = useState(value.name)
  const action = useAction()
  return <section className="card"><header><h2>{t('admin.account.title')}</h2><span className="tag">{t('admin.account.fixedIban')}</span></header>
    <p className="iban">{value.iban.match(/.{1,4}/g)?.join(' ')}</p>
    <form className="inline" onSubmit={e => { e.preventDefault(); void action.run(async () => {
      await api('/admin/account', 'PATCH', { name })
    }, t('admin.account.saved')) }}><label>{t('admin.account.name')}<input value={name} maxLength={150} required onChange={e => setName(e.target.value)} /></label><button className="secondary" disabled={action.busy}>{t('admin.account.save')}</button></form>{action.notice}
  </section>
}

type Draft = { metadata: MetadataDraft; manual: boolean; choice: string }
function draftsFor(preview: PreviewOut): Record<number, Draft> {
  return Object.fromEntries(preview.rows.map(row => [row.ordinal, {
    metadata: metadataDraft(row), manual: false, choice: '',
  }]))
}
function pendingSuggestions(preview: PreviewOut, excluded: number[] = []) {
  return preview.rows.filter(row => row.status !== 'duplicate' && !row.skip_ai && !row.ai_reviewed && !excluded.includes(row.ordinal))
}

function MatchCandidate({ id }: { id: number }) {
  const { t } = useI18n()
  const { data, error, refetch } = useTransaction(id)
  if (error) return <div><Notice error>{errorMessage(error)}</Notice>
    <button type="button" className="quiet" onClick={() => void refetch()}>{t('common.retryLoading')}</button></div>
  return <small className="match-candidate">{data
    ? `#${id} · ${day(data.booking_date)} · ${data.description} · ${money(data.amount)}`
    : t('common.loading')}</small>
}

const REVIEW_PAGE_SIZE = 30

function ImportReview({ preview, update, complete, action, suggest, retry, continueManually, close, aiError, aiBypassed }: {
  preview: PreviewOut; update: (value: PreviewOut) => void; complete: (value: ImportOut) => void
  action: ReturnType<typeof useAction>
  suggest: (value: PreviewOut, excluded?: number[]) => Promise<void>
  retry: (excluded: number[]) => Promise<void>
  continueManually: () => Promise<void>
  close: () => void
  aiError: string; aiBypassed: boolean
}) {
  const { t } = useI18n()
  const categories = useCatalog('categories'), tags = useCatalog('tags')
  const [confirmed, setConfirmed] = useState(false)
  const [drafts, setDrafts] = useState(() => draftsFor(preview))
  const [seenVersion, setSeenVersion] = useState(preview.version)
  const [requestedPage, setPage] = useState(0)
  const [onlyPending, setOnlyPending] = useState(false)
  const [jump, setJump] = useState<{ ordinal: number } | null>(null)
  const decision = useRef<HTMLSelectElement>(null)
  useLayoutEffect(() => {
    if (!jump) return
    decision.current?.focus()
    decision.current?.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, [jump])
  if (seenVersion !== preview.version) {
    setSeenVersion(preview.version)
    const next = draftsFor(preview)
    for (const row of preview.rows) {
      const old = drafts[row.ordinal]
      if (old) next[row.ordinal] = { ...next[row.ordinal], choice: old.choice, ...(old.manual ? { metadata: old.metadata, manual: true } : {}) }
    }
    setDrafts(next)
  }
  const pending = preview.rows.filter(row => row.status === 'review' && !drafts[row.ordinal]?.choice)
  const unresolved = pending.length
  const rows = onlyPending && unresolved ? pending : preview.rows
  const pages = Math.max(1, Math.ceil(rows.length / REVIEW_PAGE_SIZE))
  const page = Math.min(requestedPage, pages - 1)
  function nextPending() {
    const last = jump ? pending.findIndex(row => row.ordinal === jump.ordinal) : -1
    const next = pending[last + 1] ?? pending[0]
    setPage(Math.floor(rows.indexOf(next) / REVIEW_PAGE_SIZE))
    setJump({ ordinal: next.ordinal })
  }
  const excluded = preview.rows.filter(row => drafts[row.ordinal]?.manual || drafts[row.ordinal]?.choice.startsWith('existing:')).map(row => row.ordinal)
  async function save() {
    const decisions: RowDecision[] = []
    for (const row of preview.rows) {
      const draft = drafts[row.ordinal]
      if (row.status === 'duplicate') continue
      decisions.push({
        ordinal: row.ordinal,
        create_new: draft.choice === 'new',
        existing_id: draft.choice.startsWith('existing:') ? Number(draft.choice.split(':')[1]) : null,
        enrichment: draft.manual && !draft.choice.startsWith('existing:') ? prepareMetadata(draft.metadata, tags.data || []) : null,
      })
    }
    const body: ConfirmIn = { version: preview.version, decisions }
    return api<ImportOut>(`/admin/imports/${preview.id}/confirm`, 'POST', body)
  }
  async function submit() {
    let result: ImportOut | undefined
    await action.run(async () => { result = await save() })
    if (result) complete(result)
  }
  return <section className="import-review">
    <div className="import-review-summary"><p>{t('admin.import.review.summary', { filename: preview.filename, count: preview.rows.length })}</p><span className="tag">{t('admin.import.review.verified')}</span></div>
    <fieldset className="review-fields" disabled={action.busy}>
    <div className={`account-check${preview.account_confirmed ? ' account-check-confirmed' : ''}`}><strong>{t('admin.import.review.account')}</strong><p className="iban">{preview.iban.match(/.{1,4}/g)?.join(' ')}</p>
      {preview.account_confirmed ? <p className="income">{t('admin.import.review.accountConfirmed')}</p> : <>
        <Notice>{t('admin.import.review.accountDetected')}</Notice>
        <label className="check"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />{t('admin.import.review.confirmIban')}</label>
        <button disabled={!confirmed || action.busy} onClick={() => void action.run(async () => {
          const next = await api<PreviewOut>(`/admin/imports/${preview.id}/account`, 'POST', { iban: preview.iban, version: preview.version })
          update(next); await suggest(next)
        })}>{t('admin.import.review.confirmAccount')}</button>
        {preview.ai_enabled && <small className="muted">{t('admin.import.review.aiAfterConfirm')}</small>}
      </>}
    </div>
    <p className="coverage">{[
      t('admin.import.review.period', { start: day(preview.rows.at(-1)?.booking_date || null), end: day(preview.rows[0]?.booking_date || null) }),
      t('admin.import.review.newRows', { count: preview.rows.filter(r => r.status === 'new').length }),
      t('admin.import.review.duplicateRows', { count: preview.rows.filter(r => r.status === 'duplicate').length }),
      t('admin.import.review.reviewRows', { count: preview.rows.filter(r => r.status === 'review').length }),
    ].join(' · ')}</p>
    {(categories.error || tags.error) && <Notice error>{errorMessage(categories.error || tags.error)}</Notice>}
    {preview.account_confirmed && <>
      {aiError && <div className="import-ai-error"><Notice error>{aiError}</Notice>
        <div className="inline"><button className="secondary" onClick={() => void action.run(() => retry(excluded))}>{t('admin.import.review.retrySuggestions')}</button>
          {!aiBypassed && <button className="secondary" onClick={() => void action.run(continueManually)}>{t('admin.import.review.continueManually')}</button>}</div>
        {aiBypassed && <Notice>{t('admin.import.review.bypassed')}</Notice>}
      </div>}
      {!preview.ai_enabled && <Notice>{t('admin.import.review.aiDisabled')}</Notice>}
      {preview.ai_enabled && !action.busy && !aiError && <p className="classification-status">{t('admin.import.review.aiReady', { count: preview.rows.filter(row => row.ai_reviewed).length })}</p>}
      <div className="table-scroll"><table><thead><tr><th>{t('admin.import.review.columns.description')}</th><th>{t('admin.import.review.columns.amount')}</th><th>{t('admin.import.review.columns.balance')}</th><th>{t('admin.import.review.columns.decision')}</th></tr></thead>
        <tbody>{rows.slice(page * REVIEW_PAGE_SIZE, (page + 1) * REVIEW_PAGE_SIZE).map(row => {
          const draft = drafts[row.ordinal]
          const categoryId = draft.metadata.category_id
          return <tr key={row.ordinal}><td className="concept"><small>{t('admin.import.review.dates', { date: day(row.booking_date), valueDate: day(row.value_date) })}</small>{row.description}</td><td className="numeric">{money(row.amount)}</td><td className="numeric">{money(row.balance_after)}</td>
            <td><span className="tag">{t(`admin.import.review.status.${row.status}`)}</span>
              {row.matched_rule && <small>{t('admin.import.review.rule', { name: row.matched_rule })}</small>}{row.ai_reviewed && <small>{t('admin.import.review.aiSuggestion')}</small>}
              <div className="suggested-metadata">
                <span className="badge"><i style={{ background: categories.data?.find(item => item.id === categoryId)?.color || '#64748b' }} />
                  {categoryId == null ? t('finance.uncategorized') : categories.data?.find(item => item.id === categoryId)?.name || t('finance.categoryNumber', { id: categoryId })}</span>
                {draft.metadata.merchant && <small>{draft.metadata.merchant}</small>}
                <TransactionTags value={draft.metadata} available={tags.data || []} />
              </div>
              {row.status === 'review' && <>
                {row.candidates.map(id => <MatchCandidate key={id} id={id} />)}
                <label>{t('admin.import.review.resolve')}<select required ref={row.ordinal === jump?.ordinal ? decision : undefined}
                  value={draft.choice} onChange={e => setDrafts({ ...drafts, [row.ordinal]: { ...draft, choice: e.target.value } })}>
                <option value="">{t('admin.import.review.chooseDecision')}</option><option value="new">{t('admin.import.review.keepNew')}</option>{row.candidates.map(id => <option key={id} value={`existing:${id}`}>{t('admin.import.review.linkExisting', { id })}</option>)}
              </select></label></>}
              {row.status !== 'duplicate' && !draft.choice.startsWith('existing:') && <details><summary>{t('admin.import.review.editClassification')}</summary><MetadataFields value={draft.metadata} disabled={action.busy} change={metadata => setDrafts({ ...drafts, [row.ordinal]: { ...draft, metadata, manual: true } })} /></details>}
              {(row.status === 'duplicate' || draft.choice.startsWith('existing:')) && <small>{t('admin.import.review.keepsClassification')}</small>}
            </td></tr>
        })}</tbody></table></div>
      <div className="pagination"><button className="secondary" disabled={!page} onClick={() => setPage(page - 1)}>{t('common.pagination.previous')}</button><span>{t('common.pagination.page', { page: page + 1, pages })}</span><button className="secondary" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>{t('common.pagination.next')}</button></div>
    </>}
    </fieldset>
    <footer className="import-dialog-footer">
      {preview.account_confirmed && unresolved > 0 && <div className="inline review-pending">
        <span role="status">{t('admin.import.review.unresolved', { count: unresolved })}</span>
        <label className="check"><input type="checkbox" checked={onlyPending} onChange={e => {
          setOnlyPending(e.target.checked); setPage(0); setJump(null)
        }} />{t('admin.import.review.onlyPending')}</label>
        <button className="secondary" type="button" onClick={nextPending}>{t('admin.import.review.nextPending')}</button>
      </div>}
      <button className="secondary" disabled={action.busy} onClick={close}>{t('common.cancel')}</button>
      {preview.account_confirmed && <button disabled={action.busy || unresolved > 0 || Boolean(aiError && !aiBypassed)} onClick={() => void submit()}>{action.busy ? t('admin.import.review.processing') : t('admin.import.review.save')}</button>}
    </footer>
  </section>
}

export function ImportPage() {
  const { t } = useI18n()
  const account = useQuery({ queryKey: ['account'], queryFn: () => api<AccountOut | null>('/account') })
  const [preview, setPreview] = useState<PreviewOut | null>(null)
  const [result, setResult] = useState<ImportOut | null>(null)
  const [open, setOpen] = useState(false)
  const [statement, setStatement] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [progress, setProgress] = useState('')
  const [aiError, setAiError] = useState('')
  const [aiBypassed, setAiBypassed] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const fileButton = useRef<HTMLButtonElement>(null)
  const action = useAction()
  async function suggest(value: PreviewOut, excluded: number[] = []) {
    setAiError(''); setAiBypassed(false)
    if (!value.account_confirmed || !value.ai_enabled) return
    let current = value
    const total = pendingSuggestions(current, excluded).length
    try {
      if (current.ai_in_progress) throw new Error(t('admin.import.errors.aiBusyRetry'))
      while (pendingSuggestions(current, excluded).length) {
        const remaining = pendingSuggestions(current, excluded).length
        setProgress(t('admin.import.processing.suggesting', { done: formatNumber(total - remaining), count: total }))
        const next = await api<PreviewOut>(`/admin/imports/${current.id}/ai`, 'POST', { version: current.version, exclude_ordinals: excluded })
        setPreview(next)
        if (pendingSuggestions(next, excluded).length >= remaining) throw new Error(t('admin.import.errors.aiIncomplete'))
        current = next
      }
    } catch (error) {
      setAiError(errorMessage(error))
    } finally {
      setProgress('')
    }
  }
  async function refreshPreview() {
    if (!preview) throw new Error(t('admin.import.errors.noPreview'))
    const current = await api<PreviewOut>(`/admin/imports/${preview.id}`)
    setPreview(current)
    if (current.ai_in_progress) throw new Error(t('admin.import.errors.aiBusyContinue'))
    return current
  }
  function close() {
    if (!preview || window.confirm(t('admin.import.discard'))) {
      setOpen(false); setPreview(null); setProgress('')
    }
  }
  function selectFiles(files: FileList) {
    if (!files.length) return
    const invalid = pdfProblem(files[0])
    if (files.length !== 1 || invalid) {
      action.reset()
      setOpen(false)
      setFileError(t(invalid === 'tooLarge' ? 'errors.codes.upload_too_large' : 'admin.import.upload.invalid'))
      setStatement(null)
      setResult(null)
      return
    }
    selectFile(files[0])
  }
  function selectFile(file: File) {
    setFileError(''); setStatement(file); setPreview(null); setResult(null); setAiError(''); setAiBypassed(false); setOpen(true)
    void action.run(async () => {
      setProgress(t('admin.import.processing.reading'))
      try {
        const data = new FormData(); data.append('file', file)
        const next = await api<PreviewOut>('/admin/imports/preview', 'POST', data)
        setPreview(next)
        await suggest(next)
      } finally { setProgress('') }
    })
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('admin.eyebrow')}</p><h1>{t('admin.import.title')}</h1><p className="muted">{t('admin.import.subtitle')}</p></div></div>
    {account.error && <Notice error>{errorMessage(account.error)}</Notice>}
    {account.data && <AccountName key={account.data.name} value={account.data} />}
    <section className="card upload"><h2>{t('admin.import.upload.title')}</h2><p>{t('admin.import.upload.help')}</p>
      <FileDrop disabled={action.busy} select={selectFiles}>
        <button ref={fileButton} type="button" disabled={action.busy} onClick={() => fileInput.current?.click()}>{fileError ? t('common.replaceFile') : t('admin.import.upload.select')}</button>
        <span className="muted">{t('admin.import.upload.drop', { size: byteSize(PDF_BYTES) })}</span>
        {statement && <span>{statement.name}</span>}
      </FileDrop>
      <input ref={fileInput} type="file" hidden aria-label={t('admin.import.upload.input')} accept=".pdf,application/pdf" disabled={action.busy} onChange={event => {
        if (event.target.files) selectFiles(event.target.files)
        event.target.value = ''
      }} />
      {fileError && <Notice error>{fileError}</Notice>}
      <small className="muted">{t('admin.import.upload.privacy')}</small>
    </section>
    {result && <Notice>{t('admin.import.confirmed', { count: result.inserted, duplicates: formatNumber(result.duplicates) })}</Notice>}
    {open && <Modal title={t('admin.import.dialog')} className="import-dialog" disabled={action.busy} close={close} restoreFocusRef={fileButton}>
      <div className="import-dialog-content">
        {action.busy && <section className="import-processing" role="status" aria-live="polite" aria-atomic="true">
          <Icon name="spinner" size={44} className="loading-spinner icon-spin" />
          <h3>{t('admin.import.processing.title')}</h3>
          <p>{progress || t('admin.import.processing.updating')}</p>
          <small className="muted">{t('admin.import.processing.wait')}</small>
        </section>}
        <div className="import-review-controls" hidden={action.busy} inert={action.busy} aria-busy={action.busy}>
          {action.notice}
          {!preview && statement && <>
            <p className="muted">{statement.name}</p>
            {retryableUpload(action.failure)
              ? <button type="button" onClick={() => selectFile(statement)}>{t('common.retry')}</button>
              : <button type="button" onClick={() => fileInput.current?.click()}>{t('common.replaceFile')}</button>}
          </>}
          {preview && <ImportReview key={preview.id} preview={preview} update={setPreview} action={action}
            suggest={suggest} retry={async excluded => suggest(await refreshPreview(), excluded)}
            continueManually={async () => { await refreshPreview(); setAiBypassed(true) }}
            close={close} aiError={aiError} aiBypassed={aiBypassed}
            complete={value => { setResult(value); setPreview(null); setOpen(false) }} />}
        </div>
      </div>
    </Modal>}
  </>
}

type CatalogKind = 'categories' | 'tags'

function CatalogEditor({ kind, item, saved, remove }: { kind: CatalogKind; item?: CatalogOut; saved: () => void; remove?: () => void }) {
  const { t } = useI18n()
  const [name, setName] = useState(item?.name || ''), [color, setColor] = useState(item?.color || '#21639f')
  const action = useAction()
  return <form className="catalog-editor" onSubmit={e => { e.preventDefault(); void action.run(async () => {
    await api(`/admin/catalog/${kind}${item ? `/${item.id}` : ''}`, item ? 'PATCH' : 'POST', { name, color })
    if (!item) setName('')
    saved()
  }) }}>
    <label>{item ? t('admin.catalog.name') : kind === 'categories' ? t('admin.catalog.newCategory') : t('admin.catalog.newTag')}<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
    <label>{t('admin.catalog.color')}<input type="color" value={color} onChange={e => setColor(e.target.value)} /></label><button className="secondary" disabled={action.busy}>{item ? t('common.save') : t('admin.catalog.create')}</button>
    {remove && <button type="button" className="quiet danger" disabled={action.busy} onClick={remove}>{t('common.delete')}</button>}{action.notice}
  </form>
}
export function CatalogPage() {
  const { t } = useI18n()
  const categories = useCatalog('categories'), tags = useCatalog('tags')
  const [deleting, setDeleting] = useState<{ kind: CatalogKind; item: CatalogOut } | null>(null)
  const feedback = useFeedback()
  const saved = () => feedback.show(t('admin.catalog.saved'))
  return <><h1>{t('admin.catalog.title')}</h1>{feedback.notice}<div className="dashboard-grid">{(['categories', 'tags'] as const).map(kind => {
    const query = kind === 'categories' ? categories : tags
    return <section className="card" key={kind}><h2>{kind === 'categories' ? t('admin.catalog.categories') : t('admin.catalog.tags')}</h2><CatalogEditor kind={kind} saved={saved} />
      {query.error && <Notice error>{errorMessage(query.error)}</Notice>}{query.data?.map(item => <CatalogEditor key={`${item.id}:${item.name}:${item.color}`} kind={kind} item={item} saved={saved} remove={() => setDeleting({ kind, item })} />)}
    </section>
  })}</div>
    {deleting && <PermanentDeletion title={t('admin.catalog.confirmDelete', { name: deleting.item.name })}
      close={() => setDeleting(null)} remove={async () => {
        await api(`/admin/catalog/${deleting.kind}/${deleting.item.id}`, 'DELETE')
        feedback.show(t('admin.catalog.deleted', { name: deleting.item.name }))
      }}><p>{t('admin.catalog.deleteEffect')}</p></PermanentDeletion>}
  </>
}

function RuleEditor({ item, close, saved }: { item?: RuleOut; close: () => void; saved: () => void }) {
  const defaults: RuleIn = item ? {
    name: item.name, priority: item.priority, enabled: item.enabled,
    description_mode: item.description_mode, description_value: item.description_value,
    detail_mode: item.detail_mode, detail_value: item.detail_value, amount_sign: item.amount_sign,
    amount_min: item.amount_min, amount_max: item.amount_max, account_ref: item.account_ref, currency: item.currency,
    set_category: item.set_category, set_merchant: item.set_merchant, add_tags: item.add_tags, skip_ai: item.skip_ai,
  } : { name: '', priority: 100, enabled: true, description_mode: 'contains', description_value: '', skip_ai: true, add_tags: [] }
  const [rule, setRule] = useState<RuleIn>(defaults)
  const [impact, setImpact] = useState<RuleImpact | null>(null)
  const { t } = useI18n()
  const action = useAction(), categories = useCatalog('categories'), tags = useCatalog('tags')
  const guard = useDraftGuard(JSON.stringify(rule) !== JSON.stringify(defaults), close)
  function change(update: Partial<RuleIn>) { setRule({ ...rule, ...update }); setImpact(null); action.reset() }
  function submit(event: FormEvent) { event.preventDefault(); void action.run(async () => {
    await api(`/admin/rules${item ? `/${item.id}` : ''}`, item ? 'PUT' : 'POST', rule)
    saved()
  }) }
  return <Modal title={item ? item.name : t('admin.rules.create')} close={guard.dismiss} disabled={action.busy} className="rule-editor">
    {(categories.error || tags.error) && <Notice error>{errorMessage(categories.error || tags.error)}</Notice>}
    <form onSubmit={submit}><fieldset className="rule-fields" disabled={action.busy}>
    <div className="form-grid"><label>{t('admin.rules.name')}<input required maxLength={100} value={rule.name} onChange={e => change({ name: e.target.value })} /></label>
      <label>{t('admin.rules.priority')}<input type="number" min={0} max={100000} required value={rule.priority ?? 100} onChange={e => change({ priority: Number(e.target.value) })} /></label>
      <label>{t('admin.rules.matchType')}<select value={rule.description_mode} onChange={e => change({ description_mode: e.target.value as RuleIn['description_mode'] })}>
        <option value="contains">{t('admin.rules.contains')}</option><option value="starts_with">{t('admin.rules.startsWith')}</option><option value="exact">{t('admin.rules.exactMatch')}</option><option value="regex">{t('admin.rules.regex')}</option>
      </select></label><label>{t('admin.rules.description')}<input required maxLength={300} value={rule.description_value} onChange={e => change({ description_value: e.target.value })} /></label>
      <label>{t('admin.rules.amountType')}<select value={rule.amount_sign || ''} onChange={e => change({ amount_sign: e.target.value === 'positive' ? 'positive' : e.target.value === 'negative' ? 'negative' : null })}><option value="">{t('admin.rules.anyAmount')}</option><option value="positive">{t('admin.rules.income')}</option><option value="negative">{t('admin.rules.expense')}</option></select></label>
      <label>{t('admin.rules.minimum')}<input inputMode="decimal" value={rule.amount_min ?? ''} onChange={e => change({ amount_min: e.target.value.replace(',', '.') || null })} /></label>
      <label>{t('admin.rules.maximum')}<input inputMode="decimal" value={rule.amount_max ?? ''} onChange={e => change({ amount_max: e.target.value.replace(',', '.') || null })} /></label>
      <label>{t('admin.rules.setCategory')}<select value={rule.set_category ?? ''} onChange={e => change({ set_category: e.target.value ? Number(e.target.value) : null })}><option value="">{t('admin.rules.keepCategory')}</option>{categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>{t('admin.rules.setMerchant')}<input value={rule.set_merchant ?? ''} maxLength={200} onChange={e => change({ set_merchant: e.target.value || null })} /></label>
    </div><fieldset><legend>{t('admin.rules.addTags')}</legend><div className="chips">{tags.data?.map(tag => <label className="check" key={tag.id}><input type="checkbox" checked={rule.add_tags?.includes(tag.id) || false} onChange={e => change({ add_tags: e.target.checked ? [...rule.add_tags || [], tag.id] : rule.add_tags?.filter(id => id !== tag.id) })} />{tag.name}</label>)}</div></fieldset>
    <details><summary>{t('admin.rules.moreConditions')}</summary><div className="form-grid">
      <label>{t('admin.rules.iban')}<input value={rule.account_ref || ''} onChange={e => change({ account_ref: e.target.value || null })} /></label>
      <label>{t('admin.rules.detail')}<select value={rule.detail_mode || ''} onChange={e => change({ detail_mode: e.target.value ? e.target.value as RuleIn['detail_mode'] : null, detail_value: e.target.value ? rule.detail_value || '' : null })}><option value="">{t('admin.rules.noCondition')}</option><option value="contains">{t('admin.rules.contains')}</option><option value="starts_with">{t('admin.rules.startsWith')}</option><option value="exact">{t('admin.rules.matches')}</option><option value="regex">{t('admin.rules.regex')}</option></select></label>
      {rule.detail_mode && <label>{t('admin.rules.detailText')}<input required value={rule.detail_value || ''} onChange={e => change({ detail_value: e.target.value })} /></label>}
      <p className="muted">{t('admin.rules.detailHelp')}</p>
    </div></details>
    <div className="inline"><label className="check"><input type="checkbox" checked={rule.enabled ?? true} onChange={e => change({ enabled: e.target.checked })} />{t('admin.rules.enabled')}</label><label className="check"><input type="checkbox" checked={rule.skip_ai ?? true} onChange={e => change({ skip_ai: e.target.checked })} />{t('admin.rules.skipAi')}</label></div>
    </fieldset>
    <div className="inline"><button disabled={action.busy}>{t('admin.rules.save')}</button>
      <button type="button" className="secondary" disabled={action.busy} onClick={guard.dismiss}>{t('common.cancel')}</button></div>
    </form>
    {action.notice}
    <section className="rule-history">
      <h3>{t('admin.rules.history')}</h3>
      <p className="muted">{t('admin.rules.historyHint')}</p>
      <button type="button" className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
        setImpact(null)
        setImpact(await api<RuleImpact>('/admin/rules/preview', 'POST', rule))
      })}>{t('admin.rules.preview')}</button>
    {impact && <div className="notice"><p>{t('admin.rules.impact', { count: impact.count })}</p>
      <ul>{impact.sample.map(row => <li key={row.id}>{day(row.booking_date)} · {row.description} · {money(row.amount)}</li>)}</ul>
      <button type="button" disabled={action.busy || !impact.count} onClick={() => void action.run(async () => {
        await api('/admin/rules/apply', 'POST', { revision: impact.revision, rule }); setImpact(null)
      }, t('admin.rules.applied'))}>{t('admin.rules.apply', { count: impact.count })}</button>
    </div>}
    </section>
    {guard.confirmation}
  </Modal>
}

const matchModes = { contains: 'contains', starts_with: 'startsWith', exact: 'exactMatch', regex: 'regex' } as const

export function RulesPage() {
  const { t } = useI18n()
  const query = useQuery({ queryKey: ['admin', 'rules'], queryFn: () => api<RuleOut[]>('/admin/rules') })
  const categories = useCatalog('categories'), tags = useCatalog('tags'), feedback = useFeedback()
  const [editing, setEditing] = useState<RuleOut | 'new' | null>(null)
  const [deleting, setDeleting] = useState<RuleOut | null>(null)
  const rules = query.data?.slice().sort((a, b) => a.priority - b.priority || a.id - b.id)
  const error = query.error || categories.error || tags.error
  function conditions(rule: RuleOut) {
    return [
      `${t(`admin.rules.${matchModes[rule.description_mode]}`)}: ${rule.description_value}`,
      rule.detail_mode && `${t('admin.rules.detail')} · ${t(`admin.rules.${matchModes[rule.detail_mode]}`)}: ${rule.detail_value}`,
      rule.amount_sign && (rule.amount_sign === 'positive' ? t('admin.rules.income') : t('admin.rules.expense')),
      rule.amount_min !== null && `≥ ${money(rule.amount_min)}`, rule.amount_max !== null && `≤ ${money(rule.amount_max)}`,
      rule.currency, rule.account_ref && `IBAN ····${rule.account_ref.slice(-4)}`,
    ].filter(Boolean).join(' · ')
  }
  function effects(rule: RuleOut) {
    return [
      rule.set_category !== null && (categories.data?.find(c => c.id === rule.set_category)?.name || `#${rule.set_category}`),
      rule.set_merchant, ...rule.add_tags.map(id => `#${tags.data?.find(tag => tag.id === id)?.name || id}`),
      rule.skip_ai && t('admin.rules.noAi'),
    ].filter(Boolean).join(' · ') || t('admin.rules.keepCategory')
  }
  return <>
    <div className="page-heading"><div><h1>{t('admin.rules.title')}</h1><p className="muted">{t('admin.rules.help')}</p></div>
      <button type="button" onClick={() => setEditing('new')}>{t('admin.rules.create')}</button></div>
    {feedback.notice}
    {query.isPending && <Notice>{t('common.loading')}</Notice>}
    {error && <Notice error>{errorMessage(error)}</Notice>}
    {rules && !rules.length && <p className="card empty">{t('admin.rules.empty')}</p>}
    {rules && rules.length > 0 && <ol className="card rule-list">{rules.map(rule => <li key={rule.id}>
      <div className="rule-rank"><span>{t('admin.rules.rank')}</span>{formatNumber(rule.priority)}</div>
      <div><h2>{rule.name}</h2><p className="muted">{conditions(rule)}</p></div>
      <div className="rule-result"><Icon name="arrow-right" size={16} /><span>{effects(rule)}</span></div>
      <span className="tag" data-enabled={rule.enabled}>{rule.enabled ? t('admin.rules.enabled') : t('admin.rules.disabled')}</span>
      <div className="inline">
        <button type="button" className="secondary" aria-label={t('admin.rules.editLabel', { name: rule.name })} onClick={() => setEditing(rule)}>{t('common.edit')}</button>
        <button type="button" className="quiet danger icon-button" aria-label={t('admin.rules.deleteLabel', { name: rule.name })} title={t('admin.rules.delete')}
          onClick={() => setDeleting(rule)}><Icon name="trash" size={16} /></button>
      </div>
    </li>)}</ol>}
    {editing && <RuleEditor item={editing === 'new' ? undefined : editing} close={() => setEditing(null)}
      saved={() => { setEditing(null); feedback.show(t('admin.rules.saved')) }} />}
    {deleting && <PermanentDeletion title={t('admin.rules.confirmDelete', { name: deleting.name })} close={() => setDeleting(null)} remove={async () => {
      await api(`/admin/rules/${deleting.id}`, 'DELETE')
      feedback.show(t('admin.rules.deleted', { name: deleting.name }))
    }}><p>{t('admin.rules.deleteEffect')}</p></PermanentDeletion>}
  </>
}
