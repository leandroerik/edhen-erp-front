import { useNavigate } from 'react-router-dom'
import { useErpStore } from '../../data/erpStore'
import { colorTallerAsignado, estiloTagTaller } from '../../utils/talleres'

interface Props {
  tallerId?: string
  tallerNombre?: string
  className?: string
  /** Si se pasa, el tag filtra en vez de navegar al taller. */
  onClick?: () => void
  active?: boolean
}

export function TallerTag({
  tallerId,
  tallerNombre,
  className = '',
  onClick,
  active = false,
}: Props) {
  const navigate = useNavigate()
  const { talleres } = useErpStore()
  const sinTaller = !tallerId || tallerId === 'sin-taller'
  const clases = `inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
    sinTaller
      ? 'border-stone-200 bg-stone-50 text-stone-500'
      : 'cursor-pointer transition-opacity hover:opacity-80'
  } ${active ? 'font-semibold ring-2 ring-amber-500 ring-offset-1' : ''} ${className}`

  if (sinTaller || (!tallerId && !tallerNombre)) {
    return <span className={clases}>{sinTaller ? 'Sin asignar' : tallerNombre}</span>
  }

  const destino = tallerId || tallerNombre || ''
  const titulo = onClick
    ? `${active ? 'Quitar filtro' : 'Filtrar por'} ${tallerNombre || ''}`.trim()
    : `Ver taller ${tallerNombre || ''}`.trim()

  return (
    <button
      type="button"
      title={titulo}
      aria-pressed={onClick ? active : undefined}
      onClick={(e) => {
        e.stopPropagation()
        if (onClick) onClick()
        else navigate(`/talleres?taller=${encodeURIComponent(destino)}`)
      }}
      className={clases}
      style={estiloTagTaller(colorTallerAsignado(talleres, tallerId, tallerNombre))}
    >
      {tallerNombre}
    </button>
  )
}
