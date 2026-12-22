import { useId, useState } from 'react'
import { useSearchParams } from 'react-router'
import { errorMessage } from './api/client'
import { EventDateField } from './event-date-field'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { PrivateValue } from './privacy'
import { Notice, currentYearPeriod, day, money, useCatalog, useMediaQuery, withDefaultPeriod, type DatePeriod } from './shared'

function calendarDay(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-')
}

// Do not pass invalid URL parameters to the calendar. The API still reports the invalid filter.
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return ''
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : ''
}

export function Filters({ defaultPeriod }: { defaultPeriod?: DatePeriod }) {
  const { t, rich } = useI18n()
  const [params, setParams] = useSearchParams()
  const effective = withDefaultPeriod(params, defaultPeriod)
  const categories = useCatalog('categories'), tags = useCatalog('tags')
  const compact = useMediaQuery('(max-width: 720px)')
  const [open, setOpen] = useState(false), [custom, setCustom] = useState(false)
  const fields = useId()
  const now = new Date(), today = calendarDay(now)
  const periods = {
    month: { start: `${today.slice(0, 7)}-01`, end: calendarDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)) },
    year: currentYearPeriod(),
    all: { start: '', end: '' },
  }
  const start = effective.get('start') ?? '', end = effective.get('end') ?? ''
  const period = custom ? 'custom' : Object.entries(periods).find(([, p]) => start === p.start && end === p.end)?.[0] ?? 'custom'
  const advanced = (['merchant', 'minimum', 'maximum'] as const).filter(key => params.get(key))
  const folded = compact && !open
  const category = params.get('uncategorized') === 'true' ? 'uncategorized' : params.get('category') || ''
  const description = params.get('q') || '', flow = params.get('flow') || ''
  const basic: { key: string; label: string; tag?: string }[] = []
  if (description) basic.push({ key: 'q', label: description })
  if (category) basic.push({ key: 'category', label: category === 'uncategorized' ? t('common.filters.uncategorized')
    : categories.data?.find(item => String(item.id) === category)?.name ?? `${t('common.filters.category')} #${category}` })
  for (const tag of new Set(params.getAll('tag'))) {
    basic.push({ key: 'tag', tag, label: tags.data?.find(item => String(item.id) === tag)?.name ?? `${t('common.filters.tag')} #${tag}` })
  }
  if (flow === 'income' || flow === 'expense') basic.push({ key: 'flow', label: flow === 'income' ? t('common.filters.income') : t('common.filters.expenses') })
  const count = advanced.length + basic.length + Number(params.has('merchant_exact'))
  function choosePeriod(value: string) {
    setCustom(value === 'custom')
    if (value === 'custom') { setOpen(true); return }
    if (value !== 'month' && value !== 'year' && value !== 'all') return
    const next = new URLSearchParams(params)
    next.set('start', periods[value].start)
    next.set('end', periods[value].end)
    next.delete('page')
    setParams(next, { replace: true })
  }
  function change(key: string, value: string, removeTag?: string) {
    setParams(previous => {
      const next = withDefaultPeriod(previous, defaultPeriod)
      if (value || defaultPeriod && (key === 'start' || key === 'end')) next.set(key, value)
      else next.delete(key, removeTag)
      if (key === 'category') {
        next.delete('uncategorized')
        if (value === 'uncategorized') { next.delete('category'); next.set('uncategorized', 'true') }
      }
      next.delete('page')
      return next
    }, { replace: true })
  }
  return <section className="filters finance-filters" aria-label={t('common.filters.label')}>
    <div className="period-bar">
      <label><span className={compact ? 'sr-only' : undefined}>{t('common.filters.period')}</span>
        <select value={period} onChange={e => choosePeriod(e.target.value)}>
          {(['month', 'year', 'all', 'custom'] as const).map(key => <option key={key} value={key}>{t(`common.filters.periods.${key}`)}</option>)}
        </select>
      </label>
      {compact && <button type="button" className="secondary" aria-expanded={open} aria-controls={fields} onClick={() => setOpen(!open)}>
        <Icon name="toggles" size={16} />{count ? t('common.filters.toggleCount', { count }) : t('common.filters.toggle')}
      </button>}
      {folded && (start || end) && <span className="muted">{start && end ? `${day(start)} — ${day(end)}`
        : `${start ? t('common.filters.from') : t('common.filters.to')} ${day(start || end)}`}</span>}
    </div>
    <div id={fields} className="finance-fields" hidden={folded}>
      <EventDateField name="start" label={t('common.filters.from')} value={validDate(start)} optional today={today} change={value => change('start', value)} />
      <EventDateField name="end" label={t('common.filters.to')} value={validDate(end)} optional today={today} change={value => change('end', value)} />
      <label>{t('common.filters.description')}<input type="search" placeholder={t('common.filters.search')} value={description} onChange={e => change('q', e.target.value)} /></label>
      <label>{t('common.filters.category')}<select value={category} onChange={e => change('category', e.target.value)}>
        <option value="">{t('common.filters.allCategories')}</option><option value="uncategorized">{t('common.filters.uncategorized')}</option>{categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      <label>{t('common.filters.tag')}<select value={params.get('tag') || ''} onChange={e => change('tag', e.target.value)}>
        <option value="">{t('common.filters.allTags')}</option>{tags.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      <label>{t('common.filters.type')}<select value={flow} onChange={e => change('flow', e.target.value)}>
        <option value="">{t('common.filters.allTypes')}</option><option value="income">{t('common.filters.income')}</option><option value="expense">{t('common.filters.expenses')}</option>
      </select></label>
      <div className="inline filter-options">
        <details><summary>{advanced.length ? t('common.filters.moreCount', { count: advanced.length }) : t('common.filters.more')}</summary><div className="inline">
          <label>{t('common.filters.merchant')}<input value={params.get('merchant') || ''} onChange={e => change('merchant', e.target.value)} /></label>
          <label>{t('common.filters.minimum')}<input inputMode="decimal" value={params.get('minimum') || ''} onChange={e => change('minimum', e.target.value.replace(',', '.'))} /></label>
          <label>{t('common.filters.maximum')}<input inputMode="decimal" value={params.get('maximum') || ''} onChange={e => change('maximum', e.target.value.replace(',', '.'))} /></label>
        </div></details>
        <button type="button" className="quiet" onClick={() => { setCustom(false); setParams({}) }}>{t('common.filters.clear')}</button>
      </div>
    </div>
    {(advanced.length > 0 || params.has('merchant_exact') || folded && basic.length > 0) && <div className="inline applied-filters">
      {folded && basic.map(({ key, label, tag }) => <span className="filter-chip" key={`${key}:${tag || ''}`}>
        {label}<button type="button" className="quiet" aria-label={t('common.filters.removeApplied', { label })} onClick={() => change(key, '', tag)}>
          <Icon name="close" size={14} />
        </button>
      </span>)}
      {params.has('merchant_exact') && <span className="filter-chip">{t('common.filters.merchantChip', { merchant: params.get('merchant_exact') || t('common.filters.noMerchant') })}<button type="button" className="quiet" aria-label={t('common.filters.removeMerchant')} onClick={() => change('merchant_exact', '')}><Icon name="close" size={14} /></button></span>}
      {advanced.map(key => {
        const value = params.get(key)!
        return <span className="filter-chip" key={key}>
          {key === 'merchant' ? t('common.filters.merchantContains', { merchant: value })
            : rich(`common.filters.${key}Chip`, { amount: () => <PrivateValue>{/^-?\d+(\.\d{1,2})?$/.test(value) ? money(value) : value}</PrivateValue> })}
          <button type="button" className="quiet" aria-label={t(`common.filters.remove.${key}`)} onClick={() => change(key, '')}>
            <Icon name="close" size={14} />
          </button>
        </span>
      })}
    </div>}
    {(categories.error || tags.error) && <Notice error>{errorMessage(categories.error || tags.error)}</Notice>}
  </section>
}
