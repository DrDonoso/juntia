import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import type { SummaryOut } from '../src/api/schema.gen'
import { enableMobileDarkMode } from './support'

test.use({ locale: 'en-US' })

async function mockDashboard(page: Page) {
  await page.clock.setFixedTime(new Date('2027-06-15T12:00:00Z'))
  const requests = { summaries: [] as URL[], transactions: [] as URL[] }
  const summary: SummaryOut = {
    income: '120.00', expense: '140.00', net: '-20.00', count: 4,
    balance: '280.00', balance_date: '2027-02-15',
    coverage_start: '2027-01-03', coverage_end: '2027-02-15',
    monthly: [
      { month: '2027-01', income: '120.00', expense: '100.00', net: '20.00' },
      { month: '2027-02', income: '0.00', expense: '40.00', net: '-40.00' },
    ],
    categories: [
      { category_id: 5, name: 'Cleaning', color: '#08735a', amount: '84.00' },
      { category_id: null, name: 'Uncategorized', color: '#64748b', amount: '56.00' },
    ],
    merchants: [
      { merchant: 'Servi & Co', name: 'Servi & Co', color: '#21639f', amount: '84.00' },
      { merchant: '', name: 'No merchant', color: '#21639f', amount: '56.00' },
    ],
    daily: [],
  }
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api', '')
    const json = (value: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(value) })
    if (path === '/auth/session') return json({ authenticated: true, administrator: false, name: 'Synthetic neighbor', email: 'resident@example.org', user_id: 1, dwelling_id: 1, expires_at: '2099-01-01T00:00:00Z' })
    if (path === '/settings/general') return json({ community_name: 'Synthetic community' })
    if (path === '/features') return json({ actions: true, coefficient: true, events: false, documents: false, google_login: false })
    if (path === '/notifications') return json({ kinds: [{ kind: 'accounts_ready', enabled: true }], today: '2027-06-15', unread: 0, items: [] })
    if (path === '/whats-new') return json({ seen: null })
    if (path === '/whats-new/seen') return json({ seen: [] })
    if (path === '/version') return json({ version: 'development', build_date: '' })
    if (path === '/version/status') return json({ version: '0.1.0', latest: null, status: 'local' })
    if (path === '/catalog/categories') return json([{ id: 5, name: 'Cleaning', color: '#08735a' }])
    if (path === '/catalog/tags') return json([{ id: 1, name: 'Recurring', color: '#64748b' }, { id: 2, name: 'Direct debit', color: '#64748b' }])
    if (path === '/summary') { requests.summaries.push(url); return json(summary) }
    if (path === '/transactions') { requests.transactions.push(url); return json({ items: [], total: 0, page: 1, pages: 1 }) }
    return route.abort()
  })
  return requests
}

function expectContext(url: URL) {
  expect(url.pathname).toBe('/transactions')
  expect(url.searchParams.get('start')).toBe('2026-02-01')
  expect(url.searchParams.get('end')).toBe('2026-11-30')
  expect(url.searchParams.get('q')).toBe('receipt')
  expect(url.searchParams.getAll('tag')).toEqual(['1', '2'])
  expect(url.searchParams.get('merchant')).toBe('Servi')
  expect(url.searchParams.get('minimum')).toBe('-999')
  expect(url.searchParams.get('maximum')).toBe('-1')
  expect(url.searchParams.get('flow')).toBe('expense')
  expect(url.searchParams.has('page')).toBe(false)
}

const customContext = 'start=2026-02-01&end=2026-11-30&q=receipt&tag=1&tag=2&merchant=Servi&minimum=-999&maximum=-1'

test('duplicate descriptions open the chosen transaction and return to the same editable results', async ({ page }) => {
  await mockDashboard(page)
  const hit = { kind: 'transaction', title: 'Cleaning receipt', booking_date: '2027-01-08', amount: '-40.00', merchant: '', excerpt: null }
  const items = [{ ...hit, id: 71 }, { ...hit, id: 72 }]
  await page.route('**/api/search/results?*', route => route.fulfill({ json: { counts: [{ kind: 'transaction', total: 22 }], items, page: 2, pages: 2 } }))
  await page.route('**/api/search?*', route => route.fulfill({ json: { items } }))
  await page.route('**/api/transactions/72', route => route.fulfill({ json: {
    id: 72, description: hit.title, booking_date: hit.booking_date, value_date: hit.booking_date, amount: hit.amount,
    balance_after: '110.00', merchant: '', category_id: null, tags: [], classification_source: 'unclassified', version: 1,
  } }))
  const source = '/search?q=cleaning&kind=transaction&page=2'
  await page.goto(source)
  const box = page.getByRole('combobox', { name: 'Search the portal' })
  await expect(box).toHaveValue('cleaning')
  await page.getByRole('link', { name: /^Cleaning receipt/ }).nth(1).click()
  const detail = page.getByRole('dialog', { name: 'Transaction details' })
  await expect(detail.getByText('72', { exact: true })).toBeVisible()
  await expect(detail.getByText('€110.00')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(source)
  await expect(box).toHaveValue('cleaning')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(box).toHaveValue('cleaning')
  await box.press('End')
  await box.press('Backspace')
  await expect(box).toHaveValue('cleanin')
})

test('mobile presets preserve repeated filters and the Spanish calendar ignores the browser date order', async ({ page }) => {
  const requests = await mockDashboard(page)
  await page.setViewportSize({ width: 320, height: 650 })
  await page.goto('/?tag=1&tag=2&category=5')
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('combobox', { name: 'Language' }).selectOption('es')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Último saldo bancario' })).toBeInViewport()
  await expect(page.locator('.hero small')).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Filtros (3)' })).toBeVisible()
  const period = page.getByRole('combobox', { name: 'Periodo', exact: true })
  await period.selectOption('month')
  await expect.poll(() => requests.summaries.at(-1)?.searchParams.get('end')).toBe('2027-06-30')
  expect(requests.summaries.at(-1)?.searchParams.getAll('tag')).toEqual(['1', '2'])
  await page.getByRole('button', { name: 'Quitar filtro: Recurring' }).click()
  expect(new URL(page.url()).searchParams.getAll('tag')).toEqual(['2'])
  await period.selectOption('custom')
  await expect(page.getByRole('group', { name: 'Desde', exact: true })).toContainText('01/06/2027')
  await expect(page.getByRole('group', { name: 'Hasta', exact: true })).toContainText('30/06/2027')
  await period.selectOption('all')
  await expect.poll(() => requests.summaries.at(-1)?.searchParams.has('start')).toBe(false)
  await page.getByRole('button', { name: 'Filtros (2)' }).click()
  const table = page.getByRole('table', { name: /mensual/i })
  await expect(table).toBeHidden()
  await page.getByRole('button', { name: 'Desglose mensual' }).click()
  await expect(table).toContainText(/feb.*2027/i)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('home opens the current year, displays actual coverage and readable monthly/category values', async ({ page }) => {
  const requests = await mockDashboard(page)
  await page.goto('/')
  await expect(page.getByRole('group', { name: 'From', exact: true })).toContainText('01/01/2027')
  await expect(page.getByRole('group', { name: 'To', exact: true })).toContainText('31/12/2027')
  await expect(page.locator('p.coverage')).toHaveText('Data available up to 15/02/2027.')
  expect(requests.summaries.at(-1)?.searchParams.get('start')).toBe('2027-01-01')
  await expect(page.locator('.category-share').nth(0)).toHaveText(/60\.0\s*%/)
  await expect(page.locator('.category-share').nth(1)).toHaveText(/40\.0\s*%/)
  await expect(page.locator('.page-heading p.muted')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Expense calendar' })).toHaveCount(0)
  const table = page.getByRole('table', { name: 'Monthly trend data' })
  await expect(table.getByRole('row').nth(1).locator('td').last()).toHaveClass(/income/)
  await expect(table.getByRole('row').nth(2).locator('td').last()).toHaveClass(/expense/)
  const income = await page.locator('.recharts-bar').nth(0).locator('.recharts-rectangle').first().boundingBox()
  const expense = await page.locator('.recharts-bar').nth(1).locator('.recharts-rectangle').first().boundingBox()
  expect(income).not.toBeNull(); expect(expense).not.toBeNull()
  expect(expense!.x - income!.x - income!.width).toBeGreaterThanOrEqual(7.9)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await expect.poll(() => page.evaluate(() => document.querySelector('.hero')!.getBoundingClientRect().left >= document.querySelector('.sidebar')!.getBoundingClientRect().right)).toBe(true)
  await page.screenshot({ path: 'test-results/dashboard-refined.png', fullPage: true, animations: 'disabled' })
  await page.getByRole('link', { name: 'View transactions', exact: true }).click()
  expect(new URL(page.url()).searchParams.get('start')).toBe('2027-01-01')
  expect(new URL(page.url()).searchParams.get('end')).toBe('2027-12-31')
})

test('category names and bars preserve all home filters in transaction links', async ({ page }) => {
  await mockDashboard(page)
  await page.goto(`/?${customContext}`)
  await page.getByRole('link', { name: 'View transactions in category Cleaning' }).click()
  expectContext(new URL(page.url()))
  expect(new URL(page.url()).searchParams.get('category')).toBe('5')
  await page.goto(`/?${customContext}`)
  await page.getByRole('button', { name: 'Hide amounts', exact: true }).click()
  await expect(page.locator('.category-track')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show amounts', exact: true }).click()
  await page.locator('.category-track').first().click()
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true, level: 1 })).toBeVisible()
  expectContext(new URL(page.url()))
  expect(new URL(page.url()).searchParams.get('category')).toBe('5')
})

test('uncategorized and exact provider drilldowns remain visible and removable', async ({ page }) => {
  await mockDashboard(page)
  await page.goto(`/?${customContext}`)
  await page.getByRole('link', { name: 'View transactions in category Uncategorized' }).click()
  expectContext(new URL(page.url()))
  expect(new URL(page.url()).searchParams.get('uncategorized')).toBe('true')
  await expect(page.getByRole('combobox', { name: 'Category', exact: true })).toHaveValue('uncategorized')
  await page.goto(`/?${customContext}&category=5`)
  await page.getByRole('link', { name: 'View transactions from merchant Servi & Co' }).click()
  expectContext(new URL(page.url()))
  expect(new URL(page.url()).searchParams.get('category')).toBe('5')
  expect(new URL(page.url()).searchParams.get('merchant_exact')).toBe('Servi & Co')
  await expect(page.locator('.filter-chip').filter({ hasText: 'Merchant: Servi & Co' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove merchant filter' }).click()
  expect(new URL(page.url()).searchParams.has('merchant_exact')).toBe(false)
  expect(new URL(page.url()).searchParams.get('merchant')).toBe('Servi')
  await page.goto('/')
  await page.getByRole('link', { name: 'View transactions from merchant No merchant' }).click()
  expect(new URL(page.url()).searchParams.has('merchant_exact')).toBe(true)
  expect(new URL(page.url()).searchParams.get('merchant_exact')).toBe('')
})

test('open date bounds survive drilldowns and category shares respect privacy on mobile', async ({ page }) => {
  const requests = await mockDashboard(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Latest bank balance' })).toBeInViewport()
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await page.getByRole('button', { name: 'Clear From date' }).click()
  await expect(page.getByRole('button', { name: 'Clear From date' })).toHaveCount(0)
  await expect.poll(() => requests.summaries.at(-1)?.searchParams.has('start')).toBe(false)
  await page.getByRole('button', { name: 'Hide amounts', exact: true }).click()
  await expect(page.locator('.category-share .sensitive-value').first()).toHaveCSS('filter', 'blur(6px)')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('link', { name: 'View transactions in category Cleaning' }).click()
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true, level: 1 })).toBeVisible()
  expect(new URL(page.url()).searchParams.has('start')).toBe(true)
  expect(new URL(page.url()).searchParams.get('start')).toBe('')
  await expect.poll(() => requests.transactions.at(-1)?.searchParams.has('start')).toBe(false)
  expect(new URL(page.url()).searchParams.get('end')).toBe('2027-12-31')
})

test('a folded amount filter remains visible and removable on a phone, in either theme', async ({ page }) => {
  await mockDashboard(page)
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/?start=2026-05-01&end=2026-08-31')
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const more = page.locator('.filters summary')
  const amount = page.getByLabel('Minimum amount', { exact: true })
  await more.click()
  await amount.fill('500')
  await more.click()
  await expect(amount).toBeHidden()
  await expect(more).toHaveText('More filters (1)')
  const chip = page.locator('.applied-filters')
  await expect(chip).toContainText('Minimum: €500.00')
  await expect(chip.getByRole('button')).toHaveCSS('min-height', '44px')
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await enableMobileDarkMode(page)
    const contrast = await page.locator('.event-date-control').first().evaluate(field => {
      const style = getComputedStyle(field)
      function luminance(color: string) {
        const [r, g, b] = color.match(/\d+/g)!.map(channel => {
          const c = Number(channel) / 255
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const a = luminance(style.borderColor), b = luminance(style.backgroundColor)
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    })
    expect(contrast).toBeGreaterThanOrEqual(3)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await chip.getByRole('button', { name: 'Remove minimum amount' }).click()
  await expect(chip).toHaveCount(0)
  await expect(page).toHaveURL(/\/\?start=2026-05-01&end=2026-08-31$/)
})
