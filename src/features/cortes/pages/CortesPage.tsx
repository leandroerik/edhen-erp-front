import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Money } from '../../../shared/components/Money'
import { fechaISO, formatDate, hoyISO } from '../../../utils/format'
import { siguienteCodigo } from '../../../utils/codigos'
import { colorDeTaller, colorTallerAsignado, estiloTagTaller } from '../../../utils/talleres'
import { ordenarPorFechaYCodigoDesc } from '../../../utils/orden'
import { useErpStore } from '../../../data/erpStore'
import type { Corte, EstadoCorte, PagoTaller, Taller } from '../../../types'
import type { EstadoPagoCorte } from '../../pagos/pagos.utils'
import {
  ESTADO_PAGO_LABEL,
  resumenPagoCorte,
  totalManoObraCorte,
} from '../../pagos/pagos.utils'
import { NuevoCorteModal } from '../components/NuevoCorteModal'

const ESTADOS: { value: EstadoCorte; label: string }[] = [
  { value: 'PREPARADO', label: 'Preparado' },
  { value: 'EN_TALLER', label: 'En taller' },
  { value: 'ENTREGADO', label: 'Entregado' },
  { value: 'PAGADO', label: 'Pagado' },
]

const ESTADO_TAG: Record<EstadoCorte, string> = {
  PREPARADO: 'border-stone-200 bg-stone-50 text-stone-700',
  EN_TALLER: 'border-amber-200 bg-amber-50 text-amber-800',
  ENTREGADO: 'border-sky-200 bg-sky-50 text-sky-800',
  PAGADO: 'border-emerald-200 bg-emerald-50 text-emerald-800',
}

const ESTADO_DOT: Record<EstadoCorte, string> = {
  PREPARADO: 'bg-stone-400',
  EN_TALLER: 'bg-amber-500',
  ENTREGADO: 'bg-sky-500',
  PAGADO: 'bg-emerald-500',
}

const PAGO_DOT: Record<EstadoPagoCorte, string> = {
  PENDIENTE: 'bg-amber-500',
  PARCIAL: 'bg-sky-500',
  PAGADO: 'bg-emerald-500',
  A_FAVOR: 'bg-violet-500',
}

const TAG_BASE =
  'relative inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 h-8 text-xs font-medium transition-colors focus-within:ring-2 focus-within:ring-amber-500 focus-within:ring-offset-1'

const SELECT_OVERLAY = 'absolute inset-0 h-full w-full cursor-pointer opacity-0'

function corteAtrasado(corte: Corte, hoy: string): boolean {
  if (corte.estado === 'ENTREGADO' || corte.estado === 'PAGADO') return false
  const vence = fechaISO(corte.fechaEntregaPrometida)
  return !!corte.atrasado || (!!vence && vence < hoy)
}

function sinTallerAsignado(corte: Corte): boolean {
  return !corte.tallerId || corte.tallerId === 'sin-taller'
}

interface FilaProps {
  corte: Corte
  pagos: PagoTaller[]
  talleres: Taller[]
  hoy: string
  onEstado: (id: string, estado: EstadoCorte) => void
  onTaller: (id: string, tallerId: string, tallerNombre: string, precio?: number) => void
}

function CorteFila({ corte, pagos, talleres, hoy, onEstado, onTaller }: FilaProps) {
  const navigate = useNavigate()
  const cantidad = Number(corte.cantidadPrendas) || 0
  const sinTaller = sinTallerAsignado(corte)
  const colorTaller = colorDeTaller(
    colorTallerAsignado(talleres, corte.tallerId, corte.tallerNombre),
  )
  const estadoActual = ESTADOS.find((e) => e.value === corte.estado)?.label ?? corte.estado
  const resumenPago = resumenPagoCorte(corte, pagos)
  const atrasado = corteAtrasado(corte, hoy)
  const enviadas = corte.seguimiento?.enviadas ?? cantidad
  const entregadas = corte.seguimiento?.entregadas ?? 0

  const handleTaller = (id: string) => {
    const t = talleres.find((item) => item.id === id)
    onTaller(corte.id, id, t ? t.nombre : 'Sin asignar')
  }

  return (
    <div
      className={`flex flex-col gap-2.5 p-3 md:grid md:grid-cols-[1.1fr_1.2fr_1.4fr_1fr] md:items-center md:gap-3 md:px-4 ${
        sinTaller ? 'bg-amber-50/40' : ''
      }`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-semibold text-amber-900">{corte.codigo}</span>
          <span className="text-[11px] text-stone-400">{formatDate(corte.fecha)}</span>
          {atrasado && (
            <span
              title={`Entrega prometida: ${formatDate(corte.fechaEntregaPrometida)}`}
              className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
              Atrasado
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate text-sm font-semibold text-stone-900">
          {corte.modeloNombre}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span
          title={sinTaller ? 'Tocá para asignar un taller' : `Taller: ${corte.tallerNombre} · tocá para cambiar`}
          className={`${TAG_BASE} ${sinTaller ? 'border-dashed border-amber-300 bg-amber-50 text-amber-800' : ''}`}
          style={sinTaller ? undefined : estiloTagTaller(colorTaller)}
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${sinTaller ? 'bg-amber-500' : ''}`}
            style={sinTaller ? undefined : { backgroundColor: colorTaller }}
          />
          <span className="truncate">{sinTaller ? 'Asignar taller' : corte.tallerNombre}</span>
          <select
            aria-label={`Taller del corte ${corte.codigo}`}
            value={corte.tallerId || ''}
            onChange={(e) => handleTaller(e.target.value)}
            className={SELECT_OVERLAY}
          >
            <option value="">-- Sin taller --</option>
            {talleres.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        </span>

        <span
          title="Tocá para cambiar el estado"
          className={`${TAG_BASE} shrink-0 ${ESTADO_TAG[corte.estado]}`}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${ESTADO_DOT[corte.estado]}`} />
          <span>{estadoActual}</span>
          <select
            aria-label={`Estado del corte ${corte.codigo}`}
            value={corte.estado}
            onChange={(e) => onEstado(corte.id, e.target.value as EstadoCorte)}
            className={SELECT_OVERLAY}
          >
            {ESTADOS.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </select>
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-md bg-stone-50 p-2 md:bg-transparent md:p-0">
        <div className="min-w-0">
          <div className="text-[10px] text-stone-500">Prendas</div>
          <div className="text-sm font-semibold text-stone-900">{cantidad}</div>
          <div className="text-[10px] text-stone-400">
            Ent. {entregadas}/{enviadas}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] text-stone-500">$/prenda</div>
          <input
            type="number"
            min="0"
            aria-label={`Precio por prenda del corte ${corte.codigo}`}
            value={corte.precioPorPrenda || ''}
            onChange={(e) =>
              onTaller(corte.id, corte.tallerId, corte.tallerNombre, Math.max(0, Number(e.target.value) || 0))
            }
            className="mt-0.5 h-8 w-full min-w-0 rounded border border-stone-300 bg-white px-1.5 text-right text-xs font-semibold text-stone-900 focus:border-amber-600 focus:outline-none"
          />
        </div>
        <div className="text-right">
          <div className="text-[10px] text-stone-500">Total</div>
          <div className="mt-0.5 text-sm font-semibold text-amber-900">
            <Money value={totalManoObraCorte(corte)} />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-2 md:block md:border-0 md:pt-0">
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-stone-700">
          <span className={`h-2 w-2 shrink-0 rounded-full ${PAGO_DOT[resumenPago.estado]}`} />
          {resumenPago.saldo > 0 ? (
            <span>
              Debe{' '}
              <strong className="font-semibold text-amber-800">
                <Money value={resumenPago.saldo} />
              </strong>
            </span>
          ) : resumenPago.saldo < 0 ? (
            <span>
              A favor{' '}
              <strong className="font-semibold text-emerald-700">
                <Money value={-resumenPago.saldo} />
              </strong>
            </span>
          ) : (
            <span>{ESTADO_PAGO_LABEL[resumenPago.estado]}</span>
          )}
        </div>
        {sinTaller ? (
          <span className="shrink-0 text-[11px] text-amber-700">Asigná taller</span>
        ) : (
          <button
            type="button"
            onClick={() => navigate(`/pagos?corte=${encodeURIComponent(corte.id)}`)}
            className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
          >
            {resumenPago.saldo > 0 ? 'Pagar' : 'Ver pagos'}
          </button>
        )}
      </div>
    </div>
  )
}

export function CortesPage() {
  const { cortes, pagos, talleres, changeEstadoCorte, assignTallerCorte, addCorte } = useErpStore()
  const [filtroEstado, setFiltroEstado] = useState<EstadoCorte | 'TODOS'>('TODOS')
  const [soloSinAsignar, setSoloSinAsignar] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [openModal, setOpenModal] = useState(false)
  const hoy = hoyISO()
  const sinAsignarCount = useMemo(() => cortes.filter(sinTallerAsignado).length, [cortes])
  const hayFiltros =
    filtroEstado !== 'TODOS' || soloSinAsignar || busqueda.trim().length > 0

  const limpiarFiltros = () => {
    setFiltroEstado('TODOS')
    setSoloSinAsignar(false)
    setBusqueda('')
  }

  const totales = useMemo(() => {
    let total = 0
    let prendas = 0
    let atrasados = 0
    let saldo = 0
    for (const c of cortes) {
      total += totalManoObraCorte(c)
      prendas += Number(c.cantidadPrendas) || 0
      if (corteAtrasado(c, hoy)) atrasados += 1
      const resumen = resumenPagoCorte(c, pagos)
      if (resumen.saldo > 0) saldo += resumen.saldo
    }
    return { total, prendas, atrasados, saldo }
  }, [cortes, pagos, hoy])

  const etapas = useMemo(
    () =>
      ESTADOS.map((e) => {
        const lista = cortes.filter((c) => c.estado === e.value)
        return {
          ...e,
          count: lista.length,
          total: lista.reduce((acum, c) => acum + totalManoObraCorte(c), 0),
        }
      }),
    [cortes],
  )

  const cortesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const lista = (filtroEstado === 'TODOS'
      ? cortes
      : cortes.filter((c) => c.estado === filtroEstado)
    ).filter((c) =>
      (!soloSinAsignar || sinTallerAsignado(c)) &&
      (q
        ? `${c.codigo} ${c.modeloNombre} ${c.tallerNombre ?? ''}`
            .toLowerCase()
            .includes(q)
        : true),
    )
    return ordenarPorFechaYCodigoDesc(lista, (c) => c.fecha, (c) => c.codigo)
  }, [cortes, filtroEstado, soloSinAsignar, busqueda])

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Cortes</h1>
          <p className="mt-0.5 hidden text-xs text-stone-500 sm:block sm:text-sm">
            Seguí cada corte por etapa y asigná talleres y precios desde la lista.
          </p>
        </div>
        <button
          type="button"
          title="Nuevo corte"
          aria-label="Nuevo corte"
          onClick={() => setOpenModal(true)}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-amber-700 px-3 text-lg font-medium text-white transition-colors hover:bg-amber-800 sm:px-4 sm:text-sm"
        >
          <span className="sm:hidden">+</span>
          <span className="hidden sm:inline">+ Nuevo corte</span>
        </button>
      </div>

      <div className="grid grid-cols-3 divide-x divide-stone-100 rounded-lg border border-stone-200 bg-white py-2.5 shadow-sm">
        <div className="px-2 text-center sm:px-3">
          <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500">
            Total cortes
          </div>
          <div className="mt-0.5 whitespace-nowrap text-sm font-semibold text-stone-900">
            <Money value={totales.total} />
          </div>
          <div className="text-[10px] text-stone-400">{cortes.length} cortes</div>
        </div>
        <div className="px-2 text-center sm:px-3">
          <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500">
            Prendas
          </div>
          <div className="mt-0.5 text-sm font-semibold text-stone-900">{totales.prendas}</div>
          <div
            className={`text-[10px] ${
              totales.atrasados > 0 ? 'font-medium text-red-700' : 'text-stone-400'
            }`}
          >
            {totales.atrasados > 0 ? `${totales.atrasados} atrasados` : 'Al día'}
          </div>
        </div>
        <div className="px-2 text-center sm:px-3">
          <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500">
            Saldo a pagar
          </div>
          <div className="mt-0.5 whitespace-nowrap text-sm font-semibold text-amber-800">
            <Money value={totales.saldo} />
          </div>
          <div className="text-[10px] text-stone-400">pendiente</div>
        </div>
      </div>

      <div className="rounded-lg border border-stone-200 bg-white px-2 py-3 shadow-sm sm:px-4">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            Etapas del corte
          </span>
          <button
            type="button"
            onClick={() => setFiltroEstado('TODOS')}
            className={`text-xs font-medium ${
              filtroEstado === 'TODOS'
                ? 'text-amber-800'
                : 'text-stone-500 hover:text-stone-900'
            }`}
          >
            Todos ({cortes.length})
          </button>
        </div>
        <div className="relative grid grid-cols-4 gap-1">
          <div className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[11px] h-0.5 bg-stone-200" />
          {etapas.map((e) => {
            const activo = filtroEstado === e.value
            return (
              <button
                key={e.value}
                type="button"
                onClick={() => setFiltroEstado(activo ? 'TODOS' : e.value)}
                className={`relative flex flex-col items-center rounded-md px-0.5 py-1 transition-colors ${
                  activo ? 'bg-amber-50' : 'hover:bg-stone-50'
                }`}
              >
                <span
                  className={`z-10 h-3.5 w-3.5 rounded-full border-2 ${
                    activo ? 'border-amber-700 bg-amber-700' : 'border-stone-300 bg-white'
                  }`}
                />
                <span
                  className={`mt-1 text-[11px] font-semibold leading-tight ${
                    activo ? 'text-amber-900' : 'text-stone-700'
                  }`}
                >
                  {e.label}
                </span>
                <span className="text-[10px] tabular-nums text-stone-500">{e.count}</span>
                <span className="text-[10px] tabular-nums text-stone-400">
                  <Money value={e.total} />
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {cortes.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            className="h-9 flex-1 rounded-md border border-stone-300 bg-white px-3 text-sm focus:border-amber-600 focus:outline-none"
            placeholder="Buscar por código, prenda o taller..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
              <input
                type="checkbox"
                checked={soloSinAsignar}
                onChange={(e) => setSoloSinAsignar(e.target.checked)}
                className="h-4 w-4 accent-amber-700"
              />
              Sin asignar
              <span className="tabular-nums text-stone-400">{sinAsignarCount}</span>
            </label>
            <div className="flex items-center gap-2">
              {hayFiltros && (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="h-9 rounded-md px-2 text-xs font-medium text-amber-800 hover:bg-amber-50"
                >
                  Limpiar filtros
                </button>
              )}
              <span className="shrink-0 text-xs font-medium text-stone-500">
                {cortesFiltrados.length} de {cortes.length}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="divide-y divide-stone-100 overflow-hidden rounded-lg border border-stone-200 bg-white shadow-sm">
        {cortesFiltrados.length === 0 ? (
          <p className="p-8 text-center text-sm text-stone-400">
            {busqueda
              ? 'No se encontraron cortes con esa búsqueda.'
              : soloSinAsignar
                ? 'Todos los cortes tienen taller asignado.'
                : 'No hay cortes registrados en este estado.'}
          </p>
        ) : (
          cortesFiltrados.map((c) => (
            <CorteFila
              key={c.id}
              corte={c}
              pagos={pagos}
              talleres={talleres}
              hoy={hoy}
              onEstado={changeEstadoCorte}
              onTaller={assignTallerCorte}
            />
          ))
        )}
      </div>

      <NuevoCorteModal
        open={openModal}
        codigoSugerido={siguienteCodigo(
          'C',
          cortes.map((c) => c.codigo),
        )}
        onClose={() => setOpenModal(false)}
        onSave={(nuevo) => addCorte(nuevo)}
      />
    </div>
  )
}
