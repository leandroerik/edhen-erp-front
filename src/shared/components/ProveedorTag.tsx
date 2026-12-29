import type { CSSProperties } from 'react'
import { rgba } from '../../utils/talleres'

const PALETA_PROVEEDOR = [
  '#b45309',
  '#1d4ed8',
  '#047857',
  '#7c3aed',
  '#be185d',
  '#0e7490',
  '#4338ca',
  '#15803d',
  '#9a3412',
  '#a21caf',
  '#4d7c0f',
  '#be123c',
]

function colorProveedor(nombre?: string): string {
  const texto = Array.from((nombre || '').trim().toLowerCase().normalize('NFD'))
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code < 0x300 || code > 0x36f
    })
    .join('')
  if (!texto) return '#57534e'

  let hash = 0
  for (let i = 0; i < texto.length; i++) {
    hash = (hash * 31 + texto.charCodeAt(i)) >>> 0
  }
  return PALETA_PROVEEDOR[hash % PALETA_PROVEEDOR.length]
}

interface Props {
  nombre: string
  onClick?: () => void
  active?: boolean
  className?: string
}

export function ProveedorTag({
  nombre,
  onClick,
  active = false,
  className = '',
}: Props) {
  const label = nombre.trim() || 'Sin proveedor'
  const color = colorProveedor(nombre)
  const clickable = Boolean(onClick) && Boolean(nombre.trim())

  const style = {
    '--prov-color': color,
    '--prov-bg': rgba(color, active ? 0.15 : 0.07),
    '--prov-bg-hover': rgba(color, active ? 0.2 : 0.13),
    '--prov-border': active ? color : rgba(color, 0.28),
    '--prov-border-hover': rgba(color, 0.5),
    boxShadow: active ? `inset 0 0 0 1px ${rgba(color, 0.55)}` : undefined,
  } as CSSProperties

  const classes = `inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs bg-[var(--prov-bg)] border-[var(--prov-border)] text-[var(--prov-color)] ${
    active ? 'font-semibold' : 'font-medium'
  } ${
    clickable
      ? 'cursor-pointer select-none transition-all hover:bg-[var(--prov-bg-hover)] hover:border-[var(--prov-border-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500'
      : ''
  } ${className}`

  const content = (
    <>
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <span className="truncate">{label}</span>
      {active && clickable && (
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          className="-ml-0.5 h-3 w-3 shrink-0"
        >
          <path
            fillRule="evenodd"
            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
            clipRule="evenodd"
          />
        </svg>
      )}
    </>
  )

  if (clickable) {
    return (
      <button
        type="button"
        title={active ? `Quitar filtro: ${label}` : `Filtrar por ${label}`}
        aria-pressed={active}
        onClick={(e) => {
          e.stopPropagation()
          onClick?.()
        }}
        style={style}
        className={classes}
      >
        {content}
      </button>
    )
  }

  return (
    <span title={label} style={style} className={classes}>
      {content}
    </span>
  )
}
