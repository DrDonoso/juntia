import { useId, useMemo, useState } from 'react'
import { formatNumber, useI18n } from './i18n'
import { InfoTip, Notice, byteSize } from './shared'

const MIB = 1024 * 1024
// The slider stops at round sizes: these multiples of 1, 10 and 100 MiB, GiB and TiB.
const ROUND = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8]
const UNITS = [1, 1024, 1024 * 1024]

/** The sizes the slider stops at, in whole MiB: round sizes between min and max, both included. */
export function sizeStops(min: number, max: number): number[] {
  const values = new Set([min, max])
  for (const unit of UNITS) {
    for (const power of [1, 10, 100]) {
      for (const base of ROUND) {
        const value = base * power * unit
        if (Number.isInteger(value) && value > min && value < max) values.add(value)
      }
    }
  }
  return [...values].sort((left, right) => left - right)
}

/** The stop closest to a size on the slider's scale, which is logarithmic like the stops. */
export function nearestStop(stops: readonly number[], size: number): number {
  let best = 0
  if (!(size > 0)) return best
  for (let index = 1; index < stops.length; index++) {
    if (Math.abs(Math.log(stops[index] / size)) < Math.abs(Math.log(stops[best] / size))) best = index
  }
  return best
}

/** A whole number of MiB between min and max, or null. */
export function parseSize(text: string, min: number, max: number): number | null {
  const trimmed = text.trim()
  if (!/^[0-9]{1,10}$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= min && value <= max ? value : null
}

// Keep partial input such as "1," while editing. Only exact whole MiB can be sent to the server.
function toMiB(input: string) {
  if (!/^(?:\d{1,8}(?:[.,]\d{0,10})?|[.,]\d{1,10})$/.test(input.trim())) return ''
  const value = Number(input.trim().replace(',', '.')) * 1024
  return Number.isSafeInteger(value) ? String(value) : ''
}

function inGiB(value: number) {
  return formatNumber(value / 1024, { useGrouping: false, maximumFractionDigits: 10 })
}

export function SizeField({ label, help, min, max, value, fallback, change, disabled = false, warning }: {
  label: string; help: string; min: number; max: number; value: string; fallback: number
  change: (value: string) => void; disabled?: boolean; warning?: string
}) {
  const { t } = useI18n()
  const id = useId()
  const [unit, setUnit] = useState<'MiB' | 'GiB'>('MiB')
  const [draft, setDraft] = useState<{ text: string; mib: string } | null>(null)
  const stops = useMemo(() => sizeStops(min, max), [min, max])
  const size = parseSize(value, min, max)
  const display = unit === 'MiB' ? value : draft?.mib === value ? draft.text : size === null ? '' : inGiB(size)
  const typed = value.trim() === '' ? Number.NaN : Number(value)
  // Out of range, the slider waits at the nearest end until the size is valid again.
  const position = nearestStop(stops, size ?? (Number.isFinite(typed) ? Math.min(max, Math.max(min, typed)) : fallback))
  const notes = [`${id}-hint`, ...size === null ? [`${id}-error`] : warning ? [`${id}-warning`] : []].join(' ')
  return <div className="size-field">
    <div className="size-field-header">
      <span className="size-field-label">
        <label id={`${id}-label`} htmlFor={`${id}-input`}>{label}</label>
        <InfoTip label={t('common.moreInfo', { name: label })}>{help}</InfoTip>
      </span>
      <span className="size-field-value" aria-hidden="true">{size === null ? '' : byteSize(size * MIB)}</span>
    </div>
    <div className="size-field-controls">
      <div className="size-field-slider">
        <input type="range" min={0} max={stops.length - 1} step={1} value={position} disabled={disabled}
          aria-labelledby={`${id}-label`} aria-valuetext={byteSize((size ?? stops[position]) * MIB)}
          onChange={event => { setDraft(null); change(String(stops[Number(event.currentTarget.value)])) }} />
        <div className="size-field-scale" aria-hidden="true"><span>{byteSize(min * MIB)}</span><span>{byteSize(max * MIB)}</span></div>
      </div>
      <span className="size-field-number">
        <input id={`${id}-input`} type="text" inputMode={unit === 'MiB' ? 'numeric' : 'decimal'} autoComplete="off" spellCheck={false} value={display}
          disabled={disabled} aria-invalid={size === null || undefined} aria-describedby={notes}
          onChange={event => {
            const text = event.currentTarget.value
            if (unit === 'MiB') { change(text); return }
            const mib = toMiB(text)
            setDraft({ text, mib })
            change(mib)
          }} />
        <select aria-label={t('common.sizeField.unit', { label })} value={unit} disabled={disabled || size === null && !!display}
          onChange={event => { setDraft(null); setUnit(event.target.value === 'GiB' ? 'GiB' : 'MiB') }}>
          <option value="MiB">MiB</option><option value="GiB">GiB</option>
        </select>
      </span>
    </div>
    <p id={`${id}-hint`} className="sr-only">{unit === 'MiB'
      ? t('common.sizeField.hint', { min: byteSize(min * MIB), max: byteSize(max * MIB) })
      : t('common.sizeField.gibHint', { min: inGiB(min), max: inGiB(max) })}</p>
    {size === null && <Notice id={`${id}-error`} error>
      {unit === 'MiB' ? t('common.sizeField.invalid', { min: formatNumber(min), max: formatNumber(max) })
        : t('common.sizeField.gibInvalid', { min: inGiB(min), max: inGiB(max) })}</Notice>}
    {size !== null && warning && <p id={`${id}-warning`} className="notice warning size-field-warning">{warning}</p>}
  </div>
}
