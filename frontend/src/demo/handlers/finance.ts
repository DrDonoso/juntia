/**
 * Finance endpoints of the demo API (the routes ../README.md assigns to finance): the readers'
 * ledger, summary and catalogs here, the administration in ./finance-admin.ts and the statements
 * and imports in ./finance-imports.ts.
 */
import type { CatalogOut, SummaryOut, TransactionOut, TransactionPage } from '../../api/schema.gen'
import { DemoApiError, http, idParam, pageParam, queryChoice, route, type HttpHandler } from '../core'
import { financeStore } from '../store/finance'
import { transactionOut } from '../store/finance-ledger'
import { financeAdminHandlers, kindParam } from './finance-admin'
import { financeImportHandlers } from './finance-imports'
import { SORTS, catalogOf, filterTransactions, readFilters, summaryOf, transactionPage } from './finance-queries'

const readerHandlers: HttpHandler[] = [
  http.get('/api/transactions', route('session', ({ url }): TransactionPage => {
    const filters = readFilters(url)
    const page = pageParam(url)
    const sort = queryChoice(url, 'sort', SORTS, 'date')
    const direction = url.searchParams.has('direction') ? queryChoice(url, 'direction', ['asc', 'desc'] as const, 'desc') : null
    const state = financeStore()
    return transactionPage(state, filterTransactions(state, filters), page, sort, direction)
  })),
  http.get('/api/transactions/:transactionId', route('session', ({ params }): TransactionOut => {
    const state = financeStore(), id = idParam(params, 'transactionId')
    const value = state.transactions.get(id)
    if (!value) throw new DemoApiError('transaction_not_found', 404)
    if (!state.order.has(id)) throw new DemoApiError('bank_order_missing', 503)
    return transactionOut(value)
  })),
  http.get('/api/summary', route('session', ({ url }): SummaryOut => {
    const state = financeStore()
    return summaryOf(state, filterTransactions(state, readFilters(url)))
  })),
  http.get('/api/catalog/:kind', route('session', ({ params }): CatalogOut[] => catalogOf(financeStore(), kindParam(params)))),
]

export const financeHandlers: HttpHandler[] = [...readerHandlers, ...financeAdminHandlers, ...financeImportHandlers]
