interface PaginationProps {
  page: number
  pageSize: number
  totalItems: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  itemLabel?: string
}

function buildPageTokens(
  current: number,
  total: number,
): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1)
  }
  const tokens: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) tokens.push('ellipsis-left')
  for (let p = start; p <= end; p++) tokens.push(p)
  if (end < total - 1) tokens.push('ellipsis-right')
  tokens.push(total)
  return tokens
}

export function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  itemLabel = 'filas',
}: PaginationProps) {
  if (totalItems === 0) return null

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const current = Math.min(Math.max(1, page), totalPages)
  const start = (current - 1) * pageSize + 1
  const end = Math.min(current * pageSize, totalItems)
  const pageTokens = buildPageTokens(current, totalPages)

  return (
    <div className="flex flex-col items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-4 py-2.5 text-xs text-stone-600 sm:flex-row">
      <div className="flex items-center gap-3">
        <span>
          Mostrando <strong className="text-stone-900">{start}</strong> a{' '}
          <strong className="text-stone-900">{end}</strong> de{' '}
          <strong className="text-stone-900">{totalItems}</strong> {itemLabel}
        </span>
        {onPageSizeChange && (
          <div className="hidden items-center gap-1.5 border-l border-stone-200 pl-3 sm:flex">
            <span className="text-stone-400">Por página:</span>
            {pageSizeOptions.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => onPageSizeChange(num)}
                className={`rounded px-1.5 py-0.5 text-xs font-medium transition-colors ${
                  pageSize === num
                    ? 'bg-amber-700 text-white'
                    : 'text-stone-600 hover:bg-amber-50 hover:text-amber-900'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1">
        <button
          type="button"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
          aria-label="Página anterior"
          className="inline-flex h-8 items-center justify-center rounded-md border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="sm:hidden">←</span>
          <span className="hidden sm:inline">← Anterior</span>
        </button>

        {pageTokens.map((token) =>
          typeof token === 'number' ? (
            <button
              key={token}
              type="button"
              onClick={() => onPageChange(token)}
              aria-current={token === current ? 'page' : undefined}
              className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-md px-2 text-xs font-semibold transition-colors ${
                token === current
                  ? 'bg-amber-700 text-white'
                  : 'border border-stone-300 bg-white text-stone-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900'
              }`}
            >
              {token}
            </button>
          ) : (
            <span key={token} className="px-1 text-xs text-stone-400">
              …
            </span>
          ),
        )}

        <button
          type="button"
          disabled={current >= totalPages}
          onClick={() => onPageChange(current + 1)}
          aria-label="Página siguiente"
          className="inline-flex h-8 items-center justify-center rounded-md border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="sm:hidden">→</span>
          <span className="hidden sm:inline">Siguiente →</span>
        </button>
      </div>
    </div>
  )
}
