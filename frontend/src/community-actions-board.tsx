import { useState, type DragEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ApiError, api, cache, errorMessage } from './api/client'
import type { ActionBoardOut, ActionColumnOut, ActionPage, ActionSummaryOut } from './api/schema.gen'
import { formatNumber, useI18n } from './i18n'
import { Notice, useAction, useMediaQuery } from './shared'
import { Icon } from './icons'
import { ActionLabelBadge, ActionPagination, ActionTime, StatusBadge, StatusControl, attachmentCountLabel, commentCountLabel, type ActionStatus } from './community-action-shared'

function BoardColumn({ initial, filters, basePath, search, dragged, busy, start, end, drop, compact, onSaved }: {
  initial: ActionColumnOut; filters: string; basePath: string; search: string
  compact: boolean; onSaved?: (status: ActionStatus) => void
  dragged: ActionSummaryOut | null; busy: boolean
  start: (item: ActionSummaryOut) => void; end: () => void; drop: (status: ActionStatus) => void
}) {
  const { t } = useI18n()
  const [page, setPage] = useState(1)
  const [over, setOver] = useState(false)
  const params = new URLSearchParams(filters)
  params.set('status', initial.status); params.set('page', String(page))
  const query = useQuery({
    queryKey: ['actions', 'column', params.toString()],
    queryFn: () => api<ActionPage>(`/actions/items?${params}`), enabled: page > 1,
  })
  const data = page === 1 ? initial : query.data
  function dragOver(event: DragEvent) {
    if (!dragged || busy) return
    event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOver(true)
  }
  const closedHidden = (initial.status === 'done' || initial.status === 'discarded')
    && (new URLSearchParams(filters).get('scope') || 'open') === 'open'
  const status = t(`actions.status.${initial.status}`)
  return <section className={`action-column${over && dragged && !busy ? ' drag-over' : ''}`} aria-label={status}
    onDragOver={dragOver} onDragLeave={event => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOver(false)
    }} onDrop={event => {
      event.preventDefault(); setOver(false)
      if (dragged && !busy) drop(initial.status)
    }}>
    <header><h2><StatusBadge status={initial.status} /></h2><span className="tag" aria-label={t('actions.board.total', { count: initial.total })}>{formatNumber(initial.total)}</span></header>
    {closedHidden && <p className="muted">{t('actions.board.closedHidden')}</p>}
    {page > 1 && query.isPending && <Notice>{t('actions.board.loadingColumn')}</Notice>}
    {query.error && <Notice error>{errorMessage(query.error)}</Notice>}
    {data && <>
      <ul className="action-column-list" tabIndex={!compact && data.items.length ? 0 : undefined} aria-label={t('actions.board.cards', { status })}>{data.items.map(item => <li key={item.id} className="action-board-card" draggable={!compact && !busy}
        onDragStart={event => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', String(item.id))
          start(item)
        }} onDragEnd={end}>
        <div className="action-card-top"><span className="muted">#{item.id}</span>
          {!compact && <span className="action-drag-handle" draggable={!busy} title={t('actions.board.drag')} aria-hidden="true"><Icon name="grip" /></span>}</div>
        <h3><Link to={`${basePath}/${item.id}${search}`}>{item.title}</Link></h3>
        <div className="chips">{item.labels.map(label => <ActionLabelBadge key={label.id} label={label} />)}</div>
        <p className="action-card-counts">{commentCountLabel(item.comment_count)} · {attachmentCountLabel(item.attachment_count)}</p>
        <p className="muted action-card-time"><ActionTime value={item.updated_at} compact /></p>
        <StatusControl item={item} onSaved={onSaved} />
      </li>)}</ul>
      {data.items.length === 0 && !closedHidden && <p className="action-column-empty">{t('actions.board.empty')}</p>}
      <ActionPagination page={page} pages={data.pages} change={setPage} busy={query.isFetching || busy} label={t('actions.board.pagination', { status })} />
    </>}
  </section>
}

export function ActionsBoard({ filters, basePath, search, onSaved }: {
  filters: string; basePath: string; search: string; onSaved?: (status: ActionStatus) => void
}) {
  const { t } = useI18n()
  const compact = useMediaQuery('(max-width: 720px)')
  const [params, setParams] = useSearchParams()
  const query = useQuery({
    queryKey: ['actions', 'board', filters], queryFn: () => api<ActionBoardOut>(`/actions/board?${filters}`),
  })
  const [dragged, setDragged] = useState<ActionSummaryOut | null>(null)
  const operation = useAction(['actions'])
  const stale = operation.failure instanceof ApiError && operation.failure.code === 'action_stale'
  const scope = params.get('scope') || 'open'
  const columns = (query.data?.columns ?? []).filter(({ status }) => {
    if (!compact) return true
    if (params.get('status')) return params.get('status') === status
    const closed = status === 'done' || status === 'discarded'
    return scope === 'all' || closed === (scope === 'closed')
  })
  const column = columns.find(value => value.status === params.get('column')) ?? columns.find(value => value.total) ?? columns[0]
  function drop(status: ActionStatus) {
    const item = dragged
    setDragged(null)
    if (!item || item.status === status) return
    void operation.run(async () => {
      await api(`/actions/items/${item.id}`, 'PATCH', { version: item.version, status })
      onSaved?.(status)
    }, onSaved ? '' : t('actions.board.saved', { status: t(`actions.status.${status}`) }))
  }
  return <section aria-label={t('actions.board.label')}>
    {!compact && <p className="muted action-board-help">{t('actions.board.help')}</p>}
    {compact && column && <label className="action-board-picker">{t('actions.board.column')}
      <select value={column.status} disabled={columns.length === 1} onChange={event => {
        const next = new URLSearchParams(params)
        next.set('column', event.target.value)
        setParams(next, { replace: true })
      }}>{columns.map(({ status, total }) => <option key={status} value={status}>{t(`actions.status.${status}`)} ({formatNumber(total)})</option>)}</select>
    </label>}
    {operation.notice}
    {stale && <button className="secondary" disabled={operation.busy} onClick={() => void operation.run(async () => {
      await cache.invalidateQueries({ queryKey: ['actions'] })
    })}>{t('actions.board.refresh')}</button>}
    {query.isPending && <Notice>{t('actions.board.loading')}</Notice>}
    {query.error && <Notice error>{errorMessage(query.error)}</Notice>}
    {query.data && <div className="action-board" tabIndex={compact ? undefined : 0} role={compact ? undefined : 'region'} aria-label={compact ? undefined : t('actions.board.columns')}>
      {columns.filter(value => !compact || value === column).map(value => <BoardColumn key={`${filters}:${value.status}`} initial={value} filters={filters}
        basePath={basePath} search={search} dragged={dragged} busy={operation.busy} compact={compact} onSaved={onSaved}
        start={setDragged} end={() => setDragged(null)} drop={drop} />)}
    </div>}
  </section>
}
