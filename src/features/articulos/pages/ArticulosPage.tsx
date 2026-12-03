import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Money } from '../../../shared/components/Money'
import { Pagination } from '../../../shared/components/Pagination'
import { TallerTag } from '../../../shared/components/TallerTag'
import { TelaTag } from '../../../shared/components/TelaTag'
import { useErpStore } from '../../../data/erpStore'
import { telasUnicas } from '../../../utils/telas'
import { siguienteCodigo, siguienteId } from '../../../utils/codigos'
import { ordenarPorCodigoDesc } from '../../../utils/orden'
import type { Articulo } from '../../../types'
import { ArticuloModal } from '../components/ArticuloModal'
import { ArticuloDetalleModal } from '../components/ArticuloDetalleModal'
import { exportarArticulosPosCsv } from '../exportArticulosPos'

const th = 'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-stone-500'
const thRight = `${th} text-right`
const td = 'px-4 py-2.5 text-sm text-stone-900'
const tdRight = `${td} text-right tabular-nums`

interface FiltroTaller {
  id: string
  nombre: string
}

function tallerDeArticulo(a: Articulo): FiltroTaller | null {
  const id = (a.tallerId || '').trim()
  if (!id || id === 'sin-taller') return null
  return { id, nombre: (a.tallerNombre || '').trim() || id }
}

export function ArticulosPage() {
  const { articulos, addArticulo, updateArticulo, deleteArticulo } = useErpStore()
  const [searchParams, setSearchParams] = useSearchParams()
  const articuloParam = searchParams.get('articulo')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Articulo | null>(null)
  const [viewing, setViewing] = useState<Articulo | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [mostrarKpis, setMostrarKpis] = useState(false)
  const [telasSeleccionadas, setTelasSeleccionadas] = useState<string[]>([])
  const [talleresSeleccionados, setTalleresSeleccionados] = useState<FiltroTaller[]>([])
  const [exportando, setExportando] = useState(false)
  const [seleccionExport, setSeleccionExport] = useState<Set<string>>(new Set())
  const [tallesExport] = useState<string[]>(['S', 'M', 'L', 'XL', 'XXL'])

  // Permite abrir el detalle desde Resumen: /articulos?articulo=<id>
  useEffect(() => {
    if (!articuloParam) return
    const articulo = articulos.find(
      (a) => a.id === articuloParam || a.codigoArticulo === articuloParam,
    )
    if (articulo) setViewing(articulo)
  }, [articuloParam, articulos])

  const cerrarDetalle = () => {
    setViewing(null)
    if (!searchParams.has('articulo')) return
    const siguientes = new URLSearchParams(searchParams)
    siguientes.delete('articulo')
    setSearchParams(siguientes, { replace: true })
  }

  const nextCodigo = siguienteCodigo(
    'ART',
    articulos.map((a) => a.codigoArticulo),
  )
  const nextId = siguienteId(
    'art',
    articulos.map((a) => a.id),
  )

  const clavesTelas = useMemo(
    () =>
      new Set(
        telasSeleccionadas.map((n) => n.trim().toLowerCase()).filter(Boolean),
      ),
    [telasSeleccionadas],
  )

  const esTelaActiva = (nombre: string) => clavesTelas.has(nombre.trim().toLowerCase())

  // Multi-selección: se muestran los artículos que usan ALGUNA de las telas elegidas.
  const toggleTela = (nombre: string) => {
    const key = nombre.trim().toLowerCase()
    if (!key) return
    setTelasSeleccionadas((prev) =>
      prev.some((n) => n.trim().toLowerCase() === key)
        ? prev.filter((n) => n.trim().toLowerCase() !== key)
        : [...prev, nombre.trim()],
    )
    setPage(1)
  }

  const clavesTalleres = useMemo(
    () => new Set(talleresSeleccionados.map((t) => t.id)),
    [talleresSeleccionados],
  )

  const esTallerActivo = (id?: string) => !!id && clavesTalleres.has(id.trim())

  // Multi-selección por taller con la misma lógica OR que las telas.
  const toggleTaller = (taller: FiltroTaller) => {
    setTalleresSeleccionados((prev) =>
      prev.some((t) => t.id === taller.id)
        ? prev.filter((t) => t.id !== taller.id)
        : [...prev, taller],
    )
    setPage(1)
  }

  const articulosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim()
    const lista = articulos.filter((a) => {
      if (clavesTelas.size > 0) {
        const usaAlguna = (a.telas || []).some((t) =>
          clavesTelas.has((t.telaNombre || '').trim().toLowerCase()),
        )
        if (!usaAlguna) return false
      }
      if (clavesTalleres.size > 0) {
        const info = tallerDeArticulo(a)
        if (!info || !clavesTalleres.has(info.id)) return false
      }
      if (!q) return true
      const enNombre = (a.nombre || '').toLowerCase().includes(q)
      const enCodigo = a.codigoArticulo.toLowerCase().includes(q)
      const enDesc = (a.descripcion || '').toLowerCase().includes(q)
      const enTelas = (a.telas || []).some(
        (t) =>
          t.telaNombre.toLowerCase().includes(q) ||
          t.colorNombre.toLowerCase().includes(q),
      )
      return enNombre || enCodigo || enDesc || enTelas
    })
    // Más nuevo primero (código descendente)
    return ordenarPorCodigoDesc(lista, (a) => a.codigoArticulo)
  }, [articulos, busqueda, clavesTelas, clavesTalleres])

  const totalFiltrados = articulosFiltrados.length
  const articulosPaginados = useMemo(() => {
    const start = (page - 1) * pageSize
    return articulosFiltrados.slice(start, start + pageSize)
  }, [articulosFiltrados, page, pageSize])

  const hayFiltros = Boolean(
    busqueda.trim() || telasSeleccionadas.length > 0 || talleresSeleccionados.length > 0,
  )

  // Al filtrar por tags mostramos automáticamente el análisis de venta/gasto/ganancia.
  useEffect(() => {
    if (telasSeleccionadas.length > 0 || talleresSeleccionados.length > 0) {
      setMostrarKpis(true)
    }
  }, [telasSeleccionadas, talleresSeleccionados])

  // KPIs del conjunto visible: respetan búsqueda y filtros de telas/talleres.
  const kpis = useMemo(() => {
    const totalArticulos = articulosFiltrados.length
    const totalPrendas = articulosFiltrados.reduce(
      (a, b) => a + (Number(b.cantidadPrendas) || 0),
      0,
    )
    const gastoProduccion = articulosFiltrados.reduce(
      (a, b) =>
        a +
        (Number(b.costoTotalProduccion) ||
          (Number(b.costoUnitario) || 0) * (Number(b.cantidadPrendas) || 0)),
      0,
    )
    const ventaProyectada = articulosFiltrados.reduce(
      (a, b) => a + (Number(b.precioVenta) || 0) * (Number(b.cantidadPrendas) || 0),
      0,
    )
    const gananciaTotal = articulosFiltrados.reduce(
      (a, b) =>
        a +
        (Number(b.gananciaTotal) ||
          (Number(b.gananciaUnitaria) || 0) * (Number(b.cantidadPrendas) || 0)),
      0,
    )
    const margenPromedio =
      gastoProduccion > 0 ? (gananciaTotal / gastoProduccion) * 100 : 0

    return {
      totalArticulos,
      totalPrendas,
      gastoProduccion,
      ventaProyectada,
      gananciaTotal,
      margenPromedio,
    }
  }, [articulosFiltrados])

  const handleSearchChange = (value: string) => {
    setBusqueda(value)
    setPage(1)
  }

  const limpiarFiltros = () => {
    setBusqueda('')
    setTelasSeleccionadas([])
    setTalleresSeleccionados([])
    setPage(1)
  }

  const handleDelete = (articulo: Articulo) => {
    const nombre = articulo.nombre || articulo.descripcion || articulo.codigoArticulo
    if (
      !window.confirm(
        `¿Eliminar el artículo ${articulo.codigoArticulo} — ${nombre}? Esta acción no se puede deshacer. Los artículos posteriores se renumeran para mantener la secuencia.`,
      )
    ) {
      return
    }
    deleteArticulo(articulo.id)
    if (viewing?.id === articulo.id) cerrarDetalle()
    if (editing?.id === articulo.id) setEditing(null)
  }

  const iniciarExportacion = () => {
    setExportando(true)
    setSeleccionExport(new Set(articulosFiltrados.map((a) => a.id)))
  }

  const toggleExportar = (articuloId: string) => {
    setSeleccionExport((prev) => {
      const next = new Set(prev)
      if (next.has(articuloId)) next.delete(articuloId)
      else next.add(articuloId)
      return next
    })
  }

  const cancelarExportacion = () => {
    setExportando(false)
    setSeleccionExport(new Set())
  }

  const exportarSeleccionados = () => {
    const seleccionados = articulosFiltrados.filter((a) => seleccionExport.has(a.id))
    if (seleccionados.length === 0) {
      window.alert('Seleccioná al menos un artículo para exportar.')
      return
    }
    exportarArticulosPosCsv(seleccionados, tallesExport)
    cancelarExportacion()
  }

  const renderArticuloCard = (a: Articulo) => {
    const nombre = a.nombre || a.descripcion || 'Artículo'
    const margen = Number(a.margenReal || 0)
    const cantidad = Number(a.cantidadPrendas) || 0
    const ventaTotal = (Number(a.precioVenta) || 0) * cantidad
    const gastoTotal =
      Number(a.costoTotalProduccion) || (Number(a.costoUnitario) || 0) * cantidad
    const gananciaTotal =
      Number(a.gananciaTotal) ||
      (Number(a.gananciaUnitaria) || 0) * cantidad ||
      ventaTotal - gastoTotal
    const telasResumen = telasUnicas(a.telas || [])
    const infoTaller = tallerDeArticulo(a)

    return (
      <div
        key={a.id}
        onClick={() => (exportando ? toggleExportar(a.id) : setViewing(a))}
        className={`cursor-pointer overflow-hidden rounded-xl border bg-white shadow-sm transition-colors hover:shadow active:bg-stone-50 ${seleccionExport.has(a.id) ? 'border-amber-400 bg-amber-50/30' : 'border-stone-200 hover:border-amber-200'}`}
      >
        <div className="px-3.5 pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {exportando && (
                <input
                  type="checkbox"
                  checked={seleccionExport.has(a.id)}
                  onChange={() => toggleExportar(a.id)}
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Seleccionar ${a.codigoArticulo}`}
                  className="h-4 w-4 accent-amber-600"
                />
              )}
              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                {a.codigoArticulo}
              </span>
            </div>
            <span
              title="Rendimiento (margen sobre costo)"
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                margen >= 100
                  ? 'bg-emerald-100 text-emerald-800'
                  : margen >= 50
                    ? 'bg-stone-100 text-stone-700'
                    : 'bg-amber-100 text-amber-800'
              }`}
            >
              {margen.toFixed(1)}%
            </span>
          </div>

          <div className="mt-1 flex min-w-0 items-center gap-1.5 overflow-hidden">
            <div className="truncate text-sm font-semibold text-stone-900">
              {nombre}
            </div>
            {telasResumen.length > 0 && (
              <div className="flex shrink-0 items-center gap-1">
                {telasResumen.map((t) => (
                  <TelaTag
                    key={t.key}
                    telaNombre={t.telaNombre}
                    compact
                    active={esTelaActiva(t.telaNombre)}
                    onClick={() => toggleTela(t.telaNombre)}
                  />
                ))}
              </div>
            )}
          </div>

          <TallerTag
            tallerId={a.tallerId}
            tallerNombre={a.tallerNombre}
            className="mt-1"
            active={!!infoTaller && esTallerActivo(infoTaller.id)}
            onClick={infoTaller ? () => toggleTaller(infoTaller) : undefined}
          />
        </div>

        <div className="mt-2.5 flex items-end justify-between gap-3 border-y border-stone-100 bg-stone-50/70 px-3.5 py-2.5">
          <div>
            <div className="text-[10px] text-stone-500">Precio venta</div>
            <div className="text-xl font-bold leading-tight text-stone-900">
              <Money value={a.precioVenta} />
            </div>
            <div className="text-[10px] text-stone-400">por prenda</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-stone-500">Cantidad</div>
            <div className="text-xl font-bold leading-tight text-stone-900">
              {cantidad}
            </div>
            <div className="text-[10px] text-stone-400">
              {cantidad === 1 ? 'prenda' : 'prendas'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-stone-100 py-2 text-center">
          <div className="px-1.5">
            <div className="text-[10px] text-stone-500">Venta total</div>
            <div className="mt-0.5 text-xs font-semibold text-stone-900">
              <Money value={ventaTotal} />
            </div>
          </div>
          <div className="px-1.5">
            <div className="text-[10px] text-stone-500">Gasto total</div>
            <div className="mt-0.5 text-xs font-semibold text-stone-900">
              <Money value={gastoTotal} />
            </div>
          </div>
          <div className="px-1.5">
            <div className="text-[10px] text-stone-500">Ganancia total</div>
            <div className="mt-0.5 text-xs font-semibold text-emerald-800">
              {gananciaTotal >= 0 ? '+' : ''}
              <Money value={gananciaTotal} />
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Artículos</h1>
          <p className="mt-0.5 text-xs text-stone-500 sm:text-sm">
            Costos de producción, telas asignadas y rentabilidad por prenda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm focus:border-amber-600 focus:outline-none sm:h-9 sm:w-56"
            placeholder="Buscar por prenda, tela o código..."
            value={busqueda}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          {!exportando ? (
            <>
              <button
                type="button"
                onClick={iniciarExportacion}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50"
              >
                Exportar
              </button>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-amber-700 px-3 text-xs font-medium text-white transition-colors hover:bg-amber-800"
              >
                + Nuevo
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={exportarSeleccionados}
                disabled={seleccionExport.size === 0}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-amber-700 px-3 text-xs font-medium text-white transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Exportar ({seleccionExport.size})
              </button>
              <button
                type="button"
                onClick={cancelarExportacion}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50"
              >
                Cancelar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Aparece recién al tocar un tag: muestra solo los seleccionados para quitarlos fácil */}
      {(telasSeleccionadas.length > 0 || talleresSeleccionados.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
          {telasSeleccionadas.length > 0 && (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                Telas
              </span>
              {telasSeleccionadas.map((nombre) => (
                <button
                  key={nombre.trim().toLowerCase()}
                  type="button"
                  title={`Quitar ${nombre} del filtro`}
                  onClick={() => toggleTela(nombre)}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-200"
                >
                  <span className="min-w-0">{nombre}</span>
                  <span className="shrink-0 text-[10px]">✕</span>
                </button>
              ))}
            </div>
          )}
          {talleresSeleccionados.length > 0 && (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                Talleres
              </span>
              {talleresSeleccionados.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  title={`Quitar ${t.nombre} del filtro`}
                  onClick={() => toggleTaller(t)}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-200"
                >
                  <span className="min-w-0 truncate">{t.nombre}</span>
                  <span className="shrink-0 text-[10px]">✕</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={limpiarFiltros}
            className="ml-auto shrink-0 whitespace-nowrap text-xs font-medium text-amber-700 hover:text-amber-900 hover:underline"
          >
            Limpiar ✕
          </button>
        </div>
      )}

      {/* Toggle de métricas */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setMostrarKpis((v) => !v)}
          aria-expanded={mostrarKpis}
          className="text-xs font-medium text-stone-600 hover:text-amber-800"
        >
          {mostrarKpis ? 'Ocultar métricas ▴' : 'Ver métricas ▾'}
        </button>
      </div>

      {mostrarKpis && (
      <>
        {hayFiltros && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs leading-relaxed text-amber-900">
            <span>
              Análisis de{' '}
              <strong className="font-semibold">{kpis.totalArticulos}</strong>{' '}
              {kpis.totalArticulos === 1 ? 'artículo filtrado' : 'artículos filtrados'}
            </span>
            <span className="text-amber-400">·</span>
            <span>
              <strong className="font-semibold">{kpis.totalPrendas}</strong>{' '}
              {kpis.totalPrendas === 1 ? 'prenda' : 'prendas'}
            </span>
          </div>
        )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-stone-200 bg-white p-3 shadow-sm sm:p-3.5">
          <div className="text-[11px] font-medium leading-tight text-stone-500 sm:text-xs">
            <span className="sm:hidden">Catálogo</span>
            <span className="hidden sm:inline">Catálogo de prendas</span>
          </div>
          <div className="mt-1 text-base font-bold text-stone-900 sm:text-2xl">
            {kpis.totalArticulos}{' '}
            <span className="text-[11px] font-normal text-stone-500 sm:text-sm">modelos</span>
          </div>
          <div className="mt-0.5 text-[10px] text-stone-500 sm:text-xs">
            {kpis.totalPrendas} prendas en producción
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-200 bg-white p-3 shadow-sm sm:p-3.5">
          <div className="text-[11px] font-medium leading-tight text-stone-500 sm:text-xs">
            <span className="sm:hidden">Gasto</span>
            <span className="hidden sm:inline">Gasto de producción</span>
          </div>
          <div className="mt-1 whitespace-nowrap text-base font-bold text-stone-900 sm:text-2xl">
            <Money value={kpis.gastoProduccion} />
          </div>
          <div className="mt-0.5 hidden text-xs text-stone-500 sm:block">
            Telas + mano de obra + avíos
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-200 bg-white p-3 shadow-sm sm:p-3.5">
          <div className="text-[11px] font-medium leading-tight text-stone-500 sm:text-xs">
            <span className="sm:hidden">Venta</span>
            <span className="hidden sm:inline">Venta proyectada</span>
          </div>
          <div className="mt-1 whitespace-nowrap text-base font-bold text-stone-900 sm:text-2xl">
            <Money value={kpis.ventaProyectada} />
          </div>
          <div className="mt-0.5 hidden text-xs text-stone-500 sm:block">
            Total precio público
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 shadow-sm sm:p-3.5">
          <div className="text-[11px] font-medium leading-tight text-emerald-800 sm:text-xs">
            <span className="sm:hidden">Ganancia</span>
            <span className="hidden sm:inline">Ganancia potencial</span>
          </div>
          <div className="mt-1 whitespace-nowrap text-base font-bold text-emerald-900 sm:text-2xl">
            <Money value={kpis.gananciaTotal} />
          </div>
          <div className="mt-0.5 text-[10px] font-medium text-emerald-700 sm:text-xs">
            Margen promedio: {kpis.margenPromedio.toFixed(1)}%
          </div>
        </div>
      </div>
      </>
      )}

      {totalFiltrados === 0 ? (
        <div className="rounded-lg border border-stone-200 bg-white p-6 text-center text-sm text-stone-400">
          {hayFiltros
            ? 'No se encontraron artículos con esos filtros.'
            : 'No hay artículos cargados todavía.'}
        </div>
      ) : (
        <>
          {/* Mobile: tarjetas */}
          <div className="space-y-3 sm:hidden">
            {articulosPaginados.map((a) => renderArticuloCard(a))}
          </div>

          {/* Desktop: tabla */}
          <div className="hidden overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm sm:block">
        <table className="w-full divide-y divide-stone-200">
          <thead className="bg-stone-50">
            <tr>
              {exportando && (
                <th className={`${th} text-center w-10`}>
                  <input
                    type="checkbox"
                    checked={articulosFiltrados.length > 0 && seleccionExport.size === articulosFiltrados.length}
                    ref={(el) => {
                      if (el) el.indeterminate = seleccionExport.size > 0 && seleccionExport.size < articulosFiltrados.length
                    }}
                    onChange={(e) => {
                      if (e.target.checked) setSeleccionExport(new Set(articulosFiltrados.map((a) => a.id)))
                      else setSeleccionExport(new Set())
                    }}
                    aria-label="Seleccionar todos"
                    className="h-4 w-4 accent-amber-600"
                  />
                </th>
              )}
              <th className={`${th} text-left`}>Código</th>
              <th className={`${th} text-left`}>Prenda / Telas</th>
              <th className={thRight}>Prendas</th>
              <th className={thRight}>Precio venta</th>
              <th className={thRight}>Venta total</th>
              <th className={thRight}>Gasto total</th>
              <th className={thRight}>Ganancia total</th>
              <th className="px-4 py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-stone-500">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {totalFiltrados === 0 ? (
              <tr>
                <td colSpan={exportando ? 9 : 8} className="px-4 py-8 text-center text-sm text-stone-400">
                  {hayFiltros
                    ? 'No se encontraron artículos con esos filtros.'
                    : 'No hay artículos cargados todavía.'}
                </td>
              </tr>
            ) : (
              articulosPaginados.map((a) => {
                const nombre = a.nombre || a.descripcion || 'Artículo'
                const descripcion = a.nombre && a.descripcion ? a.descripcion : ''
                const margen = Number(a.margenReal || 0)
                const telasResumen = telasUnicas(a.telas || [])
                const cantidadPrendas = Number(a.cantidadPrendas) || 0
                const ventaTotal = (Number(a.precioVenta) || 0) * cantidadPrendas
                const gastoTotal =
                  Number(a.costoTotalProduccion) ||
                  (Number(a.costoUnitario) || 0) * cantidadPrendas
                const infoTaller = tallerDeArticulo(a)

                return (
                  <tr
                    key={a.id}
                    onClick={() => (exportando ? toggleExportar(a.id) : setViewing(a))}
                    className={`group cursor-pointer transition-colors ${exportando && seleccionExport.has(a.id) ? 'bg-amber-50' : 'hover:bg-stone-50'}`}
                  >
                    {exportando && (
                      <td className={`${td} text-center`} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={seleccionExport.has(a.id)}
                          onChange={() => toggleExportar(a.id)}
                          aria-label={`Seleccionar ${a.codigoArticulo}`}
                          className="h-4 w-4 accent-amber-600"
                        />
                      </td>
                    )}
                    <td className={`${td} font-medium font-mono text-xs text-amber-900`}>
                      {a.codigoArticulo}
                    </td>
                    <td className={td}>
                      <div className="font-medium text-stone-900 group-hover:text-amber-800">
                        {nombre}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                        {descripcion && <span>{descripcion}</span>}
                        {telasResumen.map((t) => (
                          <TelaTag
                            key={t.key}
                            telaNombre={t.telaNombre}
                            active={esTelaActiva(t.telaNombre)}
                            onClick={() => toggleTela(t.telaNombre)}
                          />
                        ))}
                        <TallerTag
                          tallerId={a.tallerId}
                          tallerNombre={a.tallerNombre}
                          active={!!infoTaller && esTallerActivo(infoTaller.id)}
                          onClick={infoTaller ? () => toggleTaller(infoTaller) : undefined}
                        />
                      </div>
                    </td>
                    <td className={`${tdRight} text-base font-bold text-stone-900`}>
                      {cantidadPrendas}
                    </td>
                    <td className={`${tdRight} text-base font-bold text-stone-900`}>
                      <Money value={a.precioVenta} />
                    </td>
                    <td className={`${tdRight} font-medium`}>
                      <Money value={ventaTotal} />
                    </td>
                    <td className={`${tdRight} font-medium text-stone-600`}>
                      <Money value={gastoTotal} />
                    </td>
                    <td className={`${tdRight} font-bold text-emerald-900`}>
                      <div>
                        <Money value={a.gananciaTotal || 0} />
                      </div>
                      <span
                        className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          margen >= 100
                            ? 'bg-emerald-100 text-emerald-800'
                            : margen >= 50
                              ? 'bg-stone-100 text-stone-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {margen.toFixed(1)}% margen
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <div
                        className="flex items-center justify-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setViewing(a)}
                          className="rounded px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50"
                        >
                          Ver
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(a)}
                          className="rounded px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(a)}
                          className="rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
          </div>
        </>
      )}

      {/* Paginación */}
      <Pagination
        page={page}
        pageSize={pageSize}
        totalItems={totalFiltrados}
        onPageChange={setPage}
        onPageSizeChange={(newSize) => {
          setPageSize(newSize)
          setPage(1)
        }}
        pageSizeOptions={[10, 20, 50]}
        itemLabel="artículos"
      />

      {/* Modal de Detalle */}
      {viewing && (
        <ArticuloDetalleModal
          articulo={viewing}
          onClose={cerrarDetalle}
          onEdit={() => {
            const art = viewing
            cerrarDetalle()
            setEditing(art)
          }}
          onDelete={() => handleDelete(viewing)}
        />
      )}

      {/* Modal de Alta */}
      {open && (
        <ArticuloModal
          codigoSugerido={nextCodigo}
          onClose={() => setOpen(false)}
          onSave={(d) => {
            addArticulo({ id: nextId, ...(d as Omit<Articulo, 'id'>) })
          }}
        />
      )}

      {/* Modal de Edición */}
      {editing && (
        <ArticuloModal
          articulo={editing}
          codigoSugerido={editing.codigoArticulo}
          onClose={() => setEditing(null)}
          onSave={(data) => {
            updateArticulo({ ...editing, ...data })
          }}
        />
      )}
    </div>
  )
}
