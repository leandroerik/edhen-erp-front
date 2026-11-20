interface Props {
  telaNombre: string
  compact?: boolean
  className?: string
  /** Si se pasa, el tag se renderiza como botón y filtra por esta tela. */
  onClick?: () => void
  active?: boolean
}

export function TelaTag({
  telaNombre,
  compact = false,
  className = '',
  onClick,
  active = false,
}: Props) {
  const tela = telaNombre.trim() || 'Sin tela'
  const size = compact ? 'px-1.5 py-0 text-[10px]' : 'px-2 py-0.5 text-[11px]'
  const clickable = Boolean(onClick)
  const tapTarget = clickable && compact ? 'min-h-7 px-2 py-1' : ''
  const colors = active
    ? 'border-amber-400 bg-amber-100 text-amber-900'
    : 'border-stone-200 bg-stone-50 text-stone-700'
  const interaction = clickable
    ? 'cursor-pointer transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500'
    : ''
  const classes = `inline-flex max-w-full items-center rounded-full border font-medium ${size} ${colors} ${tapTarget} ${interaction} ${className}`
  const content = <span className="truncate">{tela}</span>

  if (clickable) {
    return (
      <button
        type="button"
        title={active ? `Quitar filtro: ${tela}` : `Filtrar por ${tela}`}
        aria-pressed={active}
        onClick={(e) => {
          // El tag vive dentro de tarjetas/filas clickeables: no abrir el detalle.
          e.stopPropagation()
          onClick?.()
        }}
        className={classes}
      >
        {content}
      </button>
    )
  }

  return (
    <span title={tela} className={classes}>
      {content}
    </span>
  )
}
