import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { api, errorMessage } from './api/client'
import type { DwellingLayout, DwellingNeighborsOut } from './api/schema.gen'
import { useReaderAuth } from './auth'
import { DwellingZoneGrid, placedDwellings, rowName, useDwellingLayout } from './dwelling-layout'
import { useI18n } from './i18n'
import { EmailContact as NeighborEmail, Notice, PhoneLink, PresidentBadge, profileInitials } from './shared'

export { EmailContact as NeighborEmail } from './shared'

function NeighborDwelling({ dwelling, currentUserId, found, grouped = false }: {
  dwelling: DwellingNeighborsOut; currentUserId?: number | null; found?: number | null; grouped?: boolean
}) {
  const { t } = useI18n()
  const headingId = useId(), Heading = grouped ? 'h3' : 'h2', PersonHeading = grouped ? 'h4' : 'h3'
  return <section className="card neighbor-dwelling" aria-labelledby={headingId} data-dwelling={dwelling.id} tabIndex={-1}>
    <header><Heading id={headingId}>{dwelling.label}</Heading><span className="tag">{t('neighbors.directory.neighborCount', { count: dwelling.neighbors.length })}</span></header>
    {dwelling.neighbors.length === 0
      ? <p className="muted">{t('neighbors.directory.noNeighbors')}</p>
      : <ul className="neighbor-list">{dwelling.neighbors.map(person => <li key={person.id} data-neighbor={person.id}
        data-found={person.id === found || undefined} tabIndex={person.id === found ? -1 : undefined}>
        <span className="profile-avatar" aria-hidden="true">{profileInitials(person.name)}</span>
        <div className="neighbor-contact"><div className="neighbor-name"><PersonHeading>{person.name}</PersonHeading>
          {person.is_president && <PresidentBadge name={person.name} />}
          {person.id === currentUserId && <span className="tag">{t('neighbors.directory.you')}</span>}</div>
          <div className="neighbor-links">
            <NeighborEmail key={person.email} email={person.email} name={person.name} />
            <PhoneLink phone={person.phone} name={person.name} />
          </div>
        </div>
      </li>)}</ul>}
  </section>
}

/** The directory, with `found`, a neighbor the search opened, marked. */
export function NeighborsDirectory({ dwellings, layout, currentUserId, found }: {
  dwellings: DwellingNeighborsOut[]; layout: DwellingLayout | null; currentUserId?: number | null; found?: number | null
}) {
  const { t } = useI18n()
  const [list, setList] = useState(false)
  const directory = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!found) return
    const person = directory.current?.querySelector<HTMLElement>(`[data-neighbor="${found}"]`)
    person?.scrollIntoView?.({ block: 'center', inline: 'nearest' })
    person?.focus({ preventScroll: true })
  }, [found, dwellings, layout, list])
  const byId = new Map(dwellings.map(dwelling => [dwelling.id, dwelling]))
  const placed = layout ? placedDwellings(layout) : new Set<number>()
  const unplaced = dwellings.filter(dwelling => !placed.has(dwelling.id))
  const floors = layout?.zones.flatMap(zone => zone.rows.map((row, index) => ({
    key: `${zone.id}:${row.id}`,
    label: `${zone.name} · ${layout.show_row_names ? rowName(zone, row.id) : t('neighbors.layout.row', { number: index + 1 })}`,
    ids: row.cells.filter(id => id !== null),
  }))).filter(floor => floor.ids.length) ?? []
  function home(id: number) {
    const dwelling = byId.get(id)
    return dwelling ? <NeighborDwelling key={id} dwelling={dwelling} currentUserId={currentUserId} found={found} grouped />
      : <Notice key={id} error>{t('neighbors.directory.missingDwelling')}</Notice>
  }
  function option(dwelling: DwellingNeighborsOut) {
    return <option key={dwelling.id} value={dwelling.id}>{dwelling.label}</option>
  }
  return <div ref={directory} className="neighbor-layout">
    {dwellings.length > 0 && <div className="directory-tools">
      {layout && <div className="view-buttons" role="group" aria-label={t('neighbors.directory.view')}>
        <button type="button" className="secondary" aria-pressed={!list} onClick={() => setList(false)}>{t('neighbors.directory.plan')}</button>
        <button type="button" className="secondary" aria-pressed={list} onClick={() => setList(true)}>{t('neighbors.directory.list')}</button>
      </div>}
      <label>{t('neighbors.directory.jump')}<select value="" onChange={event => {
        const target = directory.current?.querySelector<HTMLElement>(`[data-dwelling="${Number(event.target.value)}"]`)
        target?.scrollIntoView?.({ block: 'center', inline: 'nearest' })
        target?.focus({ preventScroll: true })
      }}>
        <option value="" disabled>{t('neighbors.directory.choose')}</option>
        {floors.map(floor => <optgroup key={floor.key} label={floor.label}>
          {floor.ids.map(id => { const dwelling = byId.get(id); return dwelling && option(dwelling) })}
        </optgroup>)}
        {layout ? unplaced.length > 0 && <optgroup label={t('neighbors.directory.otherDwellings')}>{unplaced.map(option)}</optgroup> : dwellings.map(option)}
      </select></label>
    </div>}
    {!layout ? <div className="neighbor-grid">{dwellings.map(dwelling => <NeighborDwelling key={dwelling.id} dwelling={dwelling} currentUserId={currentUserId} found={found} />)}</div>
      : list ? floors.map(floor => <section className="dwelling-layout-zone" key={floor.key} aria-label={floor.label}>
        <h2>{floor.label}</h2><div className="neighbor-grid">{floor.ids.map(home)}</div>
      </section>)
      : layout.zones.map(zone => <section className="dwelling-layout-zone" key={zone.id} aria-label={zone.name}>
      <h2>{zone.name}</h2>
      <DwellingZoneGrid zone={zone} showRowNames={layout.show_row_names} showColumnNames={layout.show_column_names}
        renderCell={(_position, id) => id === null ? <span className="dwelling-layout-space" aria-hidden="true" /> : home(id)} />
    </section>)}
    {layout && unplaced.length > 0 && <section aria-label={t('neighbors.directory.otherDwellings')}><h2>{t('neighbors.directory.otherDwellings')}</h2>
      <div className="neighbor-grid">{unplaced.map(dwelling => home(dwelling.id))}</div>
    </section>}
    {dwellings.length === 0 && <Notice>{t('neighbors.directory.empty')}</Notice>}
  </div>
}

function neighborParam(value: string | null): number | null {
  return value && /^[1-9][0-9]{0,9}$/.test(value) && Number(value) <= 2147483647 ? Number(value) : null
}

export function NeighborsPage() {
  const { t } = useI18n()
  const session = useReaderAuth()
  const layoutQuery = useDwellingLayout()
  const query = useQuery({
    queryKey: ['neighbors'], queryFn: () => api<DwellingNeighborsOut[]>('/neighbors'),
  })
  // The neighbor the search opened (`?neighbor=<id>`): brought into view and marked.
  const [params] = useSearchParams()
  const found = neighborParam(params.get('neighbor'))
  const listed = found === null || !query.data || query.data.some(dwelling => dwelling.neighbors.some(person => person.id === found))
  return <><div className="page-heading"><div><p className="eyebrow">{t('neighbors.page.eyebrow')}</p><h1>{t('neighbors.page.title')}</h1>
    <p className="muted">{t('neighbors.page.description')}</p></div>
    {session.data?.authenticated && session.data.dwelling_id !== null && <Link to="/profile" className="button secondary">{t('neighbors.page.updatePhone')}</Link>}
  </div>
    {(query.isPending || layoutQuery.isPending) && <Notice>{t('neighbors.page.loading')}</Notice>}
    {query.error && <Notice error>{errorMessage(query.error)}</Notice>}
    {layoutQuery.error && <Notice error>{errorMessage(layoutQuery.error)}</Notice>}
    {!listed && <Notice>{t('neighbors.directory.notFound')}</Notice>}
    {query.data && layoutQuery.data && <NeighborsDirectory dwellings={query.data} layout={layoutQuery.data.layout} currentUserId={session.data?.user_id} found={found} />}
  </>
}
