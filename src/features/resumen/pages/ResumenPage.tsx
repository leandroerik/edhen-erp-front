import { useState, useMemo, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Money } from '../../../shared/components/Money'
import { Pagination } from '../../../shared/components/Pagination'
import { ProveedorTag } from '../../../shared/components/ProveedorTag'
import { formatARS } from '../../../utils/format'
import { formatCantidad, formatRollos, getStockInfo } from '../../../utils/stock'
import { stockDesdeCompras, usosStockDesdeDatos } from '../../../data/mock'
import { useErpStore } from '../../../data/erpStore'
import { resumenPagoCorte } from '../../pagos/pagos.utils'
import { telasUnicas } from '../../../utils/telas'
import {
  DisponibilidadTelaModal,
  type ColorDisponible,
} from '../components/DisponibilidadTelaModal'
import { exportarStockPosCsv } from '../exportStockPos'
import type { UnidadTela } from '../../../types'

const th = 'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-stone-500'
const thRight = `${th} text-right`
const td = 'px-4 py-3 text-sm text-stone-900'
const tdRight = `${td} text-right tabular-nums`

const FILAS_POR_PAGINA = 8
const DOLAR_STORAGE_KEY = 'edhen_erp_cotizacion_dolar'
const KPI_STORAGE_KEY = 'edhen_erp_resumen_kpis_ocultos_v3'
const KPI_IDS = [
  'venta',
  'costos',
  'ganancia',
  'invertido',
  'cortes',
  'stock',
  'saldo',
  'dolar',
] as const
type KpiId = (typeof KPI_IDS)[number]

function normalizarNombreTela(nombre?: string): string {
  return (nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
}

export interface StockGeneralTela {
  telaId: string
  telaNombre: string
  unidad: UnidadTela
  orden: number
  compradoCantidad: number
  compradoRollos: number
  usadoCantidad: number
  usadoRollos: number
  disponibleCantidad: number
  disponibleRollos: number
  coloresCount: number
  coloresNombres: string[]
  coloresDisponibles: ColorDisponible[]
  valorizadoPesos: number
  info: ReturnType<typeof getStockInfo>
}

function OcultarKpiButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Ocultar ${label}`}
      aria-label={`Ocultar tarjeta ${label}`}
      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded text-[11px] leading-none text-stone-300 transition-colors hover:bg-stone-100 hover:text-stone-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
    >
      ✕
    </button>
  )
}

export function ResumenPage() {
  const navigate = useNavigate()
  const { compras, encimadas, articulos, cortes, pagos } = useErpStore()

  // Cotización USD persistida en localStorage
  const [cotizacionDolar, setCotizacionDolar] = useState<number>(() => {
    try {
      const guardado = localStorage.getItem(DOLAR_STORAGE_KEY)
      if (guardado) {
        const val = parseFloat(guardado)
        if (!isNaN(val) && val > 0) return val
      }
    } catch {
      // fallback
    }
    return 1200
  })

  const [inputDolar, setInputDolar] = useState(cotizacionDolar.toString())

  useEffect(() => {
    try {
      localStorage.setItem(DOLAR_STORAGE_KEY, cotizacionDolar.toString())
    } catch (e) {
      console.error('Error guardando cotización dólar', e)
    }
  }, [cotizacionDolar])

  const handleDolarChange = (valStr: string) => {
    setInputDolar(valStr)
    const val = parseFloat(valStr)
    if (!isNaN(val) && val > 0) {
      setCotizacionDolar(val)
    }
  }

  // Tarjetas KPI ocultables (persistidas por navegador)
  const [kpisOcultos, setKpisOcultos] = useState<KpiId[]>(() => {
    try {
      const guardado = localStorage.getItem(KPI_STORAGE_KEY)
      if (guardado) {
        const parsed: unknown = JSON.parse(guardado)
        if (Array.isArray(parsed)) {
          return parsed.filter((id): id is KpiId =>
            (KPI_IDS as readonly string[]).includes(String(id)),
          )
        }
      }
    } catch {
      // fallback
    }
    // Arrancan ocultas; el usuario puede mostrarlas.
    return [...KPI_IDS]
  })

  useEffect(() => {
    try {
      localStorage.setItem(KPI_STORAGE_KEY, JSON.stringify(kpisOcultos))
    } catch (e) {
      console.error('Error guardando tarjetas ocultas', e)
    }
  }, [kpisOcultos])

  const ocultarKpi = (id: KpiId) =>
    setKpisOcultos((prev) => (prev.includes(id) ? prev : [...prev, id]))

  const kpiVisible = (id: KpiId) => !kpisOcultos.includes(id)
  const algunKpiOculto = kpisOcultos.length > 0

  // Stock detallado y agregado
  const usosStock = useMemo(
    () => usosStockDesdeDatos(encimadas, articulos),
    [encimadas, articulos],
  )

  const stockFuente = useMemo(
    () => stockDesdeCompras(compras, usosStock),
    [compras, usosStock],
  )

  // Stock General agrupado por TELA (sin separar por color)
  const stockPorTela = useMemo<StockGeneralTela[]>(() => {
    const mapa = new Map<string, {
      telaId: string
      telaNombre: string
      unidad: UnidadTela
      orden: number
      compradoCantidad: number
      compradoRollos: number
      usadoCantidad: number
      usadoRollos: number
      colores: Set<string>
      coloresDisponibles: Map<string, ColorDisponible>
      valorizadoPesos: number
    }>()

    for (const item of stockFuente) {
      const actual = mapa.get(item.telaId) || {
        telaId: item.telaId,
        telaNombre: item.telaNombre,
        unidad: item.unidad,
        // Orden de carga: respeta el orden en que aparecen las compras.
        orden: mapa.size,
        compradoCantidad: 0,
        compradoRollos: 0,
        usadoCantidad: 0,
        usadoRollos: 0,
        colores: new Set<string>(),
        coloresDisponibles: new Map<string, ColorDisponible>(),
        valorizadoPesos: 0,
      }

      actual.compradoCantidad += item.compradoCantidad
      actual.compradoRollos += item.compradoRollos
      actual.usadoCantidad += item.usadoCantidad
      actual.usadoRollos += item.usadoRollos
      if (item.colorNombre) actual.colores.add(item.colorNombre)

      const colorActual = actual.coloresDisponibles.get(item.colorId) ?? {
        colorId: item.colorId,
        colorNombre: item.colorNombre,
        disponibleCantidad: 0,
        disponibleRollos: 0,
      }
      colorActual.disponibleCantidad += Math.max(0, item.disponibleCantidad)
      colorActual.disponibleRollos += Math.max(0, item.disponibleRollos)
      actual.coloresDisponibles.set(item.colorId, colorActual)

      for (const lote of item.lotesDetalle) {
        const cantLoteRestante = Math.max(0, lote.cantidad - (lote.usadoCantidad || 0))
        actual.valorizadoPesos += cantLoteRestante * (lote.precioUnitario || item.precioUnitario || 0)
      }

      mapa.set(item.telaId, actual)
    }

    return Array.from(mapa.values()).map((t) => {
      const dispCant = Math.max(0, t.compradoCantidad - t.usadoCantidad)
      const dispRollos = Math.max(0, t.compradoRollos - t.usadoRollos)
      const coloresDisponibles = Array.from(t.coloresDisponibles.values())
        .filter((c) => c.disponibleCantidad > 0.005 || c.disponibleRollos > 0.005)
        .sort(
          (a, b) =>
            b.disponibleRollos - a.disponibleRollos ||
            a.colorNombre.localeCompare(b.colorNombre),
        )

      return {
        telaId: t.telaId,
        telaNombre: t.telaNombre,
        unidad: t.unidad,
        orden: t.orden,
        compradoCantidad: t.compradoCantidad,
        compradoRollos: t.compradoRollos,
        usadoCantidad: t.usadoCantidad,
        usadoRollos: t.usadoRollos,
        disponibleCantidad: dispCant,
        disponibleRollos: dispRollos,
        coloresCount: coloresDisponibles.length,
        coloresNombres: Array.from(t.colores),
        coloresDisponibles,
        valorizadoPesos: t.valorizadoPesos,
        info: getStockInfo(t.compradoCantidad, t.usadoCantidad),
      }
    })
  }, [stockFuente])

  // KPIs reales
  const totalInvertidoCompras = useMemo(
    () => compras.reduce((acc, c) => acc + (Number(c.total) || 0), 0),
    [compras],
  )

  const stockValorizadoTotal = useMemo(
    () => stockPorTela.reduce((acc, t) => acc + t.valorizadoPesos, 0),
    [stockPorTela],
  )

  const cortesEnTaller = useMemo(
    () => cortes.filter((c) => c.estado === 'EN_TALLER').length,
    [cortes],
  )

  const totalAPagarTalleres = useMemo(() => {
    return cortes.reduce((acc, corte) => {
      // El saldo se considera cuando el corte ya fue llevado al taller.
      if (corte.estado === 'PREPARADO') return acc
      const res = resumenPagoCorte(corte, pagos)
      return acc + (res.saldo > 0 ? res.saldo : 0)
    }, 0)
  }, [cortes, pagos])

  // Productos: últimos cargados primero (mayor código al inicio)
  const productosResumen = useMemo(() => {
    const numeroCodigo = (codigo: string) => {
      const match = /(\d+)\s*$/.exec(codigo || '')
      return match ? Number(match[1]) : 0
    }

    return [...articulos]
      .sort((a, b) => numeroCodigo(b.codigoArticulo) - numeroCodigo(a.codigoArticulo))
      .map((art) => {
        const cantidad = Number(art.cantidadPrendas) || 0
        const precioVenta = Number(art.precioVenta) || 0
        const costoUnitario = Number(art.costoUnitario) || 0
        const gananciaTotal =
          Number(art.gananciaTotal) ||
          (Number(art.gananciaUnitaria) || precioVenta - costoUnitario) * cantidad

        const costoTela = Number(art.costoTelaTotalUsado) || 0
        const costoTaller = (Number(art.manoObra) || 0) * cantidad
        const costoVarios = Number(art.aviosTotales) || 0
        const costoTotal =
          Number(art.costoTotalProduccion) || costoTela + costoTaller + costoVarios || costoUnitario * cantidad

        return {
          ...art,
          cantidad,
          precioVenta,
          costoUnitario,
          costoTela,
          costoTaller,
          costoVarios,
          costoTotal,
          gananciaTotal,
        }
      })
  }, [articulos])

  const totalPrendas = useMemo(
    () => productosResumen.reduce((acc, p) => acc + p.cantidad, 0),
    [productosResumen],
  )

  // Totales globales de producción: venta, costo y ganancia.
  const totalesGlobales = useMemo(
    () =>
      productosResumen.reduce(
        (acc, p) => ({
          venta: acc.venta + p.precioVenta * p.cantidad,
          costo: acc.costo + p.costoTotal,
          costoTela: acc.costoTela + (p.costoTela || 0),
          costoTaller: acc.costoTaller + (p.costoTaller || 0),
          costoVarios: acc.costoVarios + (p.costoVarios || 0),
          ganancia: acc.ganancia + p.gananciaTotal,
        }),
        { venta: 0, costo: 0, costoTela: 0, costoTaller: 0, costoVarios: 0, ganancia: 0 },
      ),
    [productosResumen],
  )

  // Tags de tela (tipo de tela, sin color) para filtrar y sumar la selección.
  const [telasSeleccionadas, setTelasSeleccionadas] = useState<string[]>([])

  const toggleTela = (nombre: string) => {
    const key = nombre.trim().toLowerCase()
    if (!key) return
    setTelasSeleccionadas((prev) =>
      prev.some((n) => n.trim().toLowerCase() === key)
        ? prev.filter((n) => n.trim().toLowerCase() !== key)
        : [...prev, nombre.trim()],
    )
  }

  const esTelaSeleccionada = (nombre: string) => {
    const key = nombre.trim().toLowerCase()
    return telasSeleccionadas.some((n) => n.trim().toLowerCase() === key)
  }

  // Tocar un producto abre su detalle en la sección Artículos.
  const verArticulo = (id: string) =>
    navigate(`/articulos?articulo=${encodeURIComponent(id)}`)

  const productosFiltrados = useMemo(() => {
    if (telasSeleccionadas.length === 0) return productosResumen
    const seleccion = new Set(telasSeleccionadas.map((n) => n.trim().toLowerCase()))
    return productosResumen.filter((producto) =>
      (producto.telas || []).some((tela) =>
        seleccion.has((tela.telaNombre || '').trim().toLowerCase()),
      ),
    )
  }, [productosResumen, telasSeleccionadas])

  const totalesSeleccion = useMemo(() => {
    return productosFiltrados.reduce(
      (acc, p) => ({
        venta: acc.venta + p.precioVenta * p.cantidad,
        costo: acc.costo + p.costoTotal,
        ganancia: acc.ganancia + p.gananciaTotal,
        prendas: acc.prendas + p.cantidad,
      }),
      { venta: 0, costo: 0, ganancia: 0, prendas: 0 },
    )
  }, [productosFiltrados])

  const [seccionActiva, setSeccionActiva] = useState<'productos' | 'stock' | 'rentabilidad' | 'margen'>('productos')
  const [costosAbierto, setCostosAbierto] = useState(false)

  // Filtros de disponibilidad por tela
  const [busqueda, setBusqueda] = useState('')
  const [ocultarAgotadas, setOcultarAgotadas] = useState(true)
  const [proveedoresStockFiltro, setProveedoresStockFiltro] = useState<string[]>([])
  const [paginaProductos, setPaginaProductos] = useState(1)
  const [filasProductos, setFilasProductos] = useState(FILAS_POR_PAGINA)
  const [paginaStock, setPaginaStock] = useState(1)
  const [filasStock, setFilasStock] = useState(FILAS_POR_PAGINA)

  useEffect(() => {
    setPaginaProductos(1)
  }, [telasSeleccionadas, filasProductos])

  const totalPaginasProductos = Math.max(1, Math.ceil(productosFiltrados.length / filasProductos))
  const paginaProductosActual = Math.min(Math.max(1, paginaProductos), totalPaginasProductos)
  const indiceProductos = (paginaProductosActual - 1) * filasProductos
  const productosPaginados = productosFiltrados.slice(indiceProductos, indiceProductos + filasProductos)

  const texto = busqueda.trim().toLowerCase()

  const proveedorPorTela = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const compra of compras) {
      const key = normalizarNombreTela(compra.telaNombre || '')
      const prov = (compra.proveedorNombre || '').trim()
      if (key && prov && !mapa.has(key)) mapa.set(key, prov)
    }
    return mapa
  }, [compras])

  const proveedoresStock = useMemo(() => {
    const set = new Set<string>()
    for (const item of stockPorTela) {
      const prov = proveedorPorTela.get(normalizarNombreTela(item.telaNombre)) || ''
      if (prov) set.add(prov)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))
  }, [stockPorTela, proveedorPorTela])

  const stockFiltrado = useMemo(() => {
    return stockPorTela
      .filter((s) => {
        if (ocultarAgotadas && s.info.nivel === 'AGOTADO') return false
        const prov = proveedorPorTela.get(normalizarNombreTela(s.telaNombre)) || ''
        if (proveedoresStockFiltro.length > 0 && !proveedoresStockFiltro.includes(prov)) return false
        if (!texto) return true
        return s.telaNombre.toLowerCase().includes(texto) ||
          s.coloresNombres.some((c) => c.toLowerCase().includes(texto)) ||
          prov.toLowerCase().includes(texto)
      })
      .sort((a, b) => {
        // Orden de carga descendente: lo último cargado aparece primero.
        const diff = b.orden - a.orden
        if (diff !== 0) return diff
        return a.telaNombre.localeCompare(b.telaNombre)
      })
  }, [stockPorTela, ocultarAgotadas, texto, proveedoresStockFiltro, proveedorPorTela])

  const [telaDetalle, setTelaDetalle] = useState<StockGeneralTela | null>(null)

  const inversionFiltrada = useMemo(
    () => stockFiltrado.reduce((acc, t) => acc + t.valorizadoPesos, 0),
    [stockFiltrado],
  )


  const totalPaginasStock = Math.max(1, Math.ceil(stockFiltrado.length / filasStock))
  const paginaStockActual = Math.min(Math.max(1, paginaStock), totalPaginasStock)
  const indiceStock = (paginaStockActual - 1) * filasStock
  const stockPaginado = stockFiltrado.slice(indiceStock, indiceStock + filasStock)

  // -------------------------------------------------------------
  // ANÁLISIS POR TELA COMPRADA: GASTO EN TELA, VENTA Y GANANCIA
  // -------------------------------------------------------------
  const telasAnalisis = useMemo(() => {
    const mapa = new Map<
      string,
      {
        key: string
        telaNombre: string
        gastoTela: number
        comprasCount: number
        rollosComprados: number
        venta: number
        ganancia: number
        prendasCount: number
        articulosIds: Set<string>
        comprasDetalle: Array<{
          id: string
          codigo: string
          fecha: string
          proveedor: string
          rollos: number
          total: number
        }>
        articulosDetalle: Array<{
          id: string
          codigo: string
          descripcion: string
          prendas: number
          venta: number
          ganancia: number
        }>
      }
    >()
    const keyPorCompraCodigo = new Map<string, string>()
    const keyPorStockKey = new Map<string, string>()

    for (const compra of compras) {
      const nombreLimpio = (compra.telaNombre || '').trim()
      const key = normalizarNombreTela(nombreLimpio)
      if (!key) continue

      const lotes = compra.lotes || []
      const subtotalLotes = lotes.reduce((acc, l) => acc + (Number(l.subtotal) || 0), 0)
      const gastoCompra =
        Number(compra.total) || subtotalLotes + (Number(compra.flete) || 0)
      const rollosCompra = lotes.reduce((acc, l) => acc + (Number(l.rollos) || 0), 0)

      const actual = mapa.get(key) || {
        key,
        telaNombre: nombreLimpio,
        gastoTela: 0,
        comprasCount: 0,
        rollosComprados: 0,
        venta: 0,
        ganancia: 0,
        prendasCount: 0,
        articulosIds: new Set<string>(),
        comprasDetalle: [],
        articulosDetalle: [],
      }
      actual.gastoTela += gastoCompra
      actual.comprasCount += 1
      actual.rollosComprados += rollosCompra
      actual.comprasDetalle.push({
        id: compra.id,
        codigo: compra.codigo || '',
        fecha: compra.fecha || '',
        proveedor: compra.proveedorNombre || '',
        rollos: rollosCompra,
        total: gastoCompra,
      })
      mapa.set(key, actual)

      const codigoNorm = (compra.codigo || '').trim().toLowerCase()
      if (codigoNorm) {
        keyPorCompraCodigo.set(codigoNorm, key)
        for (const lote of lotes) {
          keyPorStockKey.set(`${codigoNorm}-${String(lote.id || '').trim().toLowerCase()}`, key)
        }
      }
    }

    const keysCompradas = Array.from(mapa.keys())
    if (keysCompradas.length === 0) return []

    const encimadasPorId = new Map(encimadas.map((e) => [e.id, e]))

    const resolverClavesCompradas = (t: {
      compraCodigo?: string
      stockKey?: string
      telaNombre?: string
    }): string[] => {
      const compraCodigo = (t.compraCodigo || '').trim().toLowerCase()
      if (compraCodigo && compraCodigo !== 'custom') {
        const encontrada = keyPorCompraCodigo.get(compraCodigo)
        if (encontrada) return [encontrada]
      }

      const stockKey = (t.stockKey || '').trim().toLowerCase()
      if (stockKey) {
        const porStock = keyPorStockKey.get(stockKey)
        if (porStock) return [porStock]

        const prefijoCodigo = Array.from(keyPorCompraCodigo.keys()).find((cod) =>
          stockKey.startsWith(`${cod}-`),
        )
        if (prefijoCodigo) {
          const encontrada = keyPorCompraCodigo.get(prefijoCodigo)
          if (encontrada) return [encontrada]
        }
      }

      const nombreDesdeStock = stockKey.startsWith('stk-') ? stockKey.slice(4) : ''
      const candidatos = [
        normalizarNombreTela(t.telaNombre),
        normalizarNombreTela(nombreDesdeStock),
      ].filter(Boolean)

      for (const candidato of candidatos) {
        if (mapa.has(candidato)) return [candidato]
      }

      for (const candidato of candidatos) {
        const prefijos = keysCompradas.filter(
          (k) => k.startsWith(`${candidato} `) || candidato.startsWith(`${k} `),
        )
        if (prefijos.length > 0) return prefijos
      }

      return []
    }

    for (const art of productosResumen) {
      let telas: Array<{
        compraCodigo?: string
        stockKey?: string
        telaNombre?: string
        costoUsado?: number
      }> = art.telas || []

      if (telas.length === 0 && art.encimadaId) {
        const enc = encimadasPorId.get(art.encimadaId)
        if (enc?.telasUsadas && enc.telasUsadas.length > 0) {
          telas = enc.telasUsadas
        } else if (enc?.cargas && enc.cargas.length > 0) {
          telas = enc.cargas.map((c) => ({ telaNombre: c.telaNombre }))
        }
      }

      if (telas.length === 0) continue

      const ventaArt = art.precioVenta * art.cantidad
      const gananciaArt = art.gananciaTotal
      const totalCostoTelasArt = telas.reduce((acc, t) => acc + (Number(t.costoUsado) || 0), 0)

      for (const t of telas) {
        const destinos = resolverClavesCompradas(t)
        if (destinos.length === 0) continue

        const fraccion =
          totalCostoTelasArt > 0
            ? (Number(t.costoUsado) || 0) / totalCostoTelasArt
            : 1 / telas.length

        const costoDestinos = destinos.reduce(
          (acc, k) => acc + (mapa.get(k)?.gastoTela || 0),
          0,
        )

        for (const key of destinos) {
          const destino = mapa.get(key)
          if (!destino) continue
          const pesoDestino =
            destinos.length === 1
              ? 1
              : costoDestinos > 0
                ? destino.gastoTela / costoDestinos
                : 1 / destinos.length
          const ventaAtribuida = ventaArt * fraccion * pesoDestino
          const gananciaAtribuida = gananciaArt * fraccion * pesoDestino
          const prendasAtribuidas = art.cantidad * fraccion * pesoDestino
          destino.venta += ventaAtribuida
          destino.ganancia += gananciaAtribuida
          destino.prendasCount += prendasAtribuidas
          destino.articulosIds.add(art.id)
          destino.articulosDetalle.push({
            id: art.id,
            codigo: art.codigoArticulo || '',
            descripcion: art.descripcion || art.nombre || '',
            prendas: prendasAtribuidas,
            venta: ventaAtribuida,
            ganancia: gananciaAtribuida,
          })
        }
      }
    }

    return Array.from(mapa.values())
      .map((t) => ({
        key: t.key,
        telaNombre: t.telaNombre,
        gastoTela: t.gastoTela,
        comprasCount: t.comprasCount,
        rollosComprados: t.rollosComprados,
        venta: t.venta,
        ganancia: t.ganancia,
        prendasCount: Math.round(t.prendasCount),
        articulosCount: t.articulosIds.size,
        comprasDetalle: t.comprasDetalle,
        articulosDetalle: t.articulosDetalle,
      }))
      .sort((a, b) => b.ganancia - a.ganancia || b.venta - a.venta || b.gastoTela - a.gastoTela)
  }, [compras, encimadas, productosResumen])

  const [telaAnalisisFiltro, setTelaAnalisisFiltro] = useState<string | null>(null)
  const [hoverTelaKey, setHoverTelaKey] = useState<string | null>(null)

  const telasMostradas = useMemo(() => {
    if (!telaAnalisisFiltro) return telasAnalisis
    const filtradas = telasAnalisis.filter((t) => t.key === telaAnalisisFiltro)
    return filtradas.length > 0 ? filtradas : telasAnalisis
  }, [telasAnalisis, telaAnalisisFiltro])

  const resumenFiltroTela = useMemo(
    () =>
      telasMostradas.reduce(
        (acc, t) => ({
          gastoTela: acc.gastoTela + t.gastoTela,
          comprasCount: acc.comprasCount + t.comprasCount,
          rollosComprados: acc.rollosComprados + t.rollosComprados,
          venta: acc.venta + t.venta,
          ganancia: acc.ganancia + t.ganancia,
          articulosCount: acc.articulosCount + t.articulosCount,
          prendasCount: acc.prendasCount + t.prendasCount,
        }),
        {
          gastoTela: 0,
          comprasCount: 0,
          rollosComprados: 0,
          venta: 0,
          ganancia: 0,
          articulosCount: 0,
          prendasCount: 0,
        },
      ),
    [telasMostradas],
  )

  const maxGrafico = useMemo(() => {
    let max = 1000
    for (const t of telasMostradas) {
      max = Math.max(max, t.gastoTela, t.venta, Math.max(0, t.ganancia))
    }
    return max * 1.15
  }, [telasMostradas])

  const telaHover = useMemo(
    () => (hoverTelaKey ? telasMostradas.find((t) => t.key === hoverTelaKey) ?? null : null),
    [hoverTelaKey, telasMostradas],
  )

  const [rankingAgrupacion, setRankingAgrupacion] = useState<'tela' | 'proveedor'>('tela')
  const [margenExpandido, setMargenExpandido] = useState<string | null>(null)

  useEffect(() => {
    setMargenExpandido(null)
  }, [rankingAgrupacion])

  const gruposMargen = useMemo(() => {
    const grupos = new Map<
      string,
      {
        key: string
        nombre: string
        gastoTela: number
        comprasCount: number
        venta: number
        ganancia: number
        prendasCount: number
        compras: Array<{
          id: string
          codigo: string
          fecha: string
          proveedor: string
          rollos: number
          total: number
        }>
        productos: Array<{
          id: string
          codigo: string
          descripcion: string
          prendas: number
          venta: number
          ganancia: number
        }>
        telas: Array<{
          key: string
          nombre: string
          gastoTela: number
          venta: number
          ganancia: number
          margen: number
        }>
      }
    >()
    for (const t of telasAnalisis) {
      const nombre =
        rankingAgrupacion === 'tela'
          ? t.telaNombre
          : (proveedorPorTela.get(normalizarNombreTela(t.telaNombre)) || '').trim() || 'Sin proveedor'
      const key = normalizarNombreTela(nombre) || 'sin-proveedor'
      const actual = grupos.get(key) || {
        key,
        nombre,
        gastoTela: 0,
        comprasCount: 0,
        venta: 0,
        ganancia: 0,
        prendasCount: 0,
        compras: [],
        productos: [],
        telas: [],
      }
      actual.gastoTela += t.gastoTela
      actual.comprasCount += t.comprasCount
      actual.venta += t.venta
      actual.ganancia += t.ganancia
      actual.prendasCount += t.prendasCount
      actual.compras.push(...t.comprasDetalle)
      actual.productos.push(...t.articulosDetalle)
      actual.telas.push({
        key: t.key,
        nombre: t.telaNombre,
        gastoTela: t.gastoTela,
        venta: t.venta,
        ganancia: t.ganancia,
        margen: t.venta > 0 ? (t.ganancia / t.venta) * 100 : 0,
      })
      grupos.set(key, actual)
    }
    return Array.from(grupos.values())
      .map((g) => ({ ...g, margen: g.venta > 0 ? (g.ganancia / g.venta) * 100 : 0 }))
      .sort((a, b) => b.margen - a.margen || b.ganancia - a.ganancia || b.venta - a.venta)
  }, [telasAnalisis, proveedorPorTela, rankingAgrupacion])

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Resumen</h1>
          <p className="mt-0.5 text-xs text-stone-500 sm:text-sm">
            Métricas clave de taller, rendimiento por tela y valorización de inventario.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() =>
              kpiVisible('dolar')
                ? ocultarKpi('dolar')
                : setKpisOcultos((prev) => prev.filter((id) => id !== 'dolar'))
            }
            aria-pressed={kpiVisible('dolar')}
            title={kpiVisible('dolar') ? 'Ocultar cotización USD' : 'Mostrar cotización USD'}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 shadow-sm transition-colors hover:bg-stone-50"
          >
            <span aria-hidden="true">$</span>
            {kpiVisible('dolar') ? 'Ocultar USD' : 'Mostrar USD'}
          </button>
          <button
            type="button"
            onClick={() => setKpisOcultos(algunKpiOculto ? [] : [...KPI_IDS])}
            aria-expanded={!algunKpiOculto}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 shadow-sm transition-colors hover:bg-stone-50"
          >
            <span aria-hidden="true">{algunKpiOculto ? '↺' : '▾'}</span>
            {algunKpiOculto ? 'Mostrar tarjetas' : 'Ocultar tarjetas'}
            {algunKpiOculto && (
              <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600">
                {kpisOcultos.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tarjetas KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {/* Venta */}
        <div
          className={`relative rounded-xl border border-t-2 border-stone-200 border-t-blue-600/70 bg-white p-3 shadow-sm sm:p-3.5 ${
            kpiVisible('venta') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton label="Venta" onClick={() => ocultarKpi('venta')} />
          <div className="pr-6 text-xs font-medium text-stone-500">Venta</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-stone-900 sm:text-lg">
            <Money value={totalesGlobales.venta} />
          </div>
          {kpiVisible('dolar') && (
            <div className="mt-0.5 text-xs text-stone-500">
              USD ≈ ${(totalesGlobales.venta / (cotizacionDolar || 1)).toFixed(0)}
            </div>
          )}
        </div>

        {/* Costos */}
        <div
          className={`relative rounded-xl border border-t-2 border-stone-200 border-t-amber-600/70 bg-white p-3 shadow-sm transition-colors hover:border-amber-300 sm:p-3.5 ${
            kpiVisible('costos') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton label="Costos" onClick={() => ocultarKpi('costos')} />
          <button type="button" onClick={() => setCostosAbierto(true)} className="block w-full text-left" title="Ver detalle de costos">
            <div className="pr-6 text-xs font-medium text-stone-500">Costos</div>
            <div className="mt-1 text-base font-semibold tabular-nums text-stone-900 sm:text-lg">
              <Money value={totalesGlobales.costo} />
            </div>
            {kpiVisible('dolar') && (
              <div className="mt-0.5 text-xs text-stone-500">
                USD ~ ${(totalesGlobales.costo / (cotizacionDolar || 1)).toFixed(0)}
              </div>
            )}
            <div className="mt-1.5 text-[11px] font-medium text-amber-700">Ver detalle</div>
          </button>
        </div>

        {/* Ganancia */}
        <div
          className={`relative rounded-xl border border-t-2 border-stone-200 border-t-emerald-600/70 bg-white p-3 shadow-sm sm:p-3.5 ${
            kpiVisible('ganancia') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton label="Ganancia" onClick={() => ocultarKpi('ganancia')} />
          <div className="pr-6 text-xs font-medium text-stone-500">Ganancia</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-emerald-800 sm:text-lg">
            <Money value={totalesGlobales.ganancia} />
          </div>
          {kpiVisible('dolar') && (
            <div className="mt-0.5 text-xs font-medium text-emerald-700">
              USD ≈ ${(totalesGlobales.ganancia / (cotizacionDolar || 1)).toFixed(0)}
            </div>
          )}
        </div>

        {/* Inversión en tela */}
        <div
          className={`relative rounded-xl border border-t-2 border-stone-200 border-t-amber-600/70 bg-white p-3 shadow-sm sm:p-3.5 ${
            kpiVisible('invertido') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton
            label="Inversión en tela"
            onClick={() => ocultarKpi('invertido')}
          />
          <div className="pr-6 text-xs font-medium text-stone-500">Inversión en tela</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-stone-900 sm:text-lg">
            <Money value={totalInvertidoCompras} />
          </div>
          {kpiVisible('dolar') && (
            <div className="mt-0.5 text-xs text-stone-500">
              USD ≈ ${(totalInvertidoCompras / (cotizacionDolar || 1)).toFixed(0)}
            </div>
          )}
        </div>

        {/* Stock valorizado */}
        <div
          className={`relative rounded-xl border border-t-2 border-stone-200 border-t-emerald-600/70 bg-white p-3 shadow-sm sm:p-3.5 ${
            kpiVisible('stock') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton
            label="Stock valorizado"
            onClick={() => ocultarKpi('stock')}
          />
          <div className="pr-6 text-xs font-medium text-stone-500">Stock valorizado</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-stone-900 sm:text-lg">
            <Money value={stockValorizadoTotal} />
          </div>
          {kpiVisible('dolar') && (
            <div className="mt-0.5 text-xs font-medium text-emerald-700">
              USD ≈ ${(stockValorizadoTotal / (cotizacionDolar || 1)).toFixed(0)}
            </div>
          )}
        </div>

        {/* Cortes en taller */}
        <div
          className={`relative rounded-xl border border-t-2 border-stone-200 border-t-stone-400/70 bg-white p-3 shadow-sm sm:p-3.5 ${
            kpiVisible('cortes') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton
            label="Cortes en taller"
            onClick={() => ocultarKpi('cortes')}
          />
          <div className="pr-6 text-xs font-medium text-stone-500">Cortes en taller</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-stone-900">{cortesEnTaller}</span>
            <span className="text-xs text-stone-500">activos</span>
          </div>
          <div className="mt-0.5 text-xs text-stone-500">
            <Link to="/cortes" className="text-amber-700 hover:underline">Ir a cortes →</Link>
          </div>
        </div>

        {/* Total a pagar talleres */}
        <div
          className={`relative rounded-xl border border-t-2 border-stone-200 border-t-amber-600/70 bg-white p-3 shadow-sm sm:p-3.5 ${
            kpiVisible('saldo') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton
            label="Saldo a pagar"
            onClick={() => ocultarKpi('saldo')}
          />
          <div className="pr-6 text-xs font-medium text-stone-500">Saldo a pagar</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-stone-900 sm:text-lg">
            <Money value={totalAPagarTalleres} />
          </div>
          <div className="mt-0.5 text-xs text-stone-500">
            <Link to="/pagos" className="text-amber-700 hover:underline">Ir a pagos →</Link>
          </div>
        </div>

        {/* Cotización Dólar Persistida */}
        <div
          className={`relative col-span-2 rounded-xl border border-t-2 border-stone-200 border-t-stone-400/70 bg-white p-3 shadow-sm sm:col-span-1 sm:p-3.5 ${
            kpiVisible('dolar') ? '' : 'hidden'
          }`}
        >
          <OcultarKpiButton
            label="Cotización USD"
            onClick={() => ocultarKpi('dolar')}
          />
          <label className="block pr-6 text-xs font-medium text-stone-500">Cotización USD</label>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="text-xs font-semibold text-stone-400">$</span>
            <input
              type="number"
              min={1}
              value={inputDolar}
              onChange={(e) => handleDolarChange(e.target.value)}
              className="h-8 w-full rounded border border-stone-300 bg-white px-2 text-sm font-semibold text-stone-900 focus:border-amber-600 focus:outline-none"
              placeholder="1200"
            />
          </div>
          <div className="mt-0.5 text-[10px] text-stone-400">Guardado automático</div>
        </div>
      </div>

      <div className="rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="border-b border-stone-200 px-3 pt-3 sm:px-4">
          <div className="flex gap-1 overflow-x-auto">
            {([
              { id: 'productos' as const, label: 'Productos' },
              { id: 'stock' as const, label: 'Disponibilidad de telas' },
              { id: 'rentabilidad' as const, label: 'Rentabilidad por tela' },
              { id: 'margen' as const, label: 'Margen de ganancia' },
            ]).map((tab) => {
              const activa = seccionActiva === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSeccionActiva(tab.id)}
                  className={`shrink-0 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                    activa ? 'border-amber-600 text-amber-800' : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        {seccionActiva === 'productos' && (
        <div>
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div>
              <h2 className="text-base font-semibold text-stone-900">Productos</h2>
              <p className="mt-0.5 text-xs text-stone-500">Cantidad y precios por producto.</p>
            </div>
            <span
              title={`${(telasSeleccionadas.length > 0 ? totalesSeleccion.prendas : totalPrendas).toLocaleString('es-AR')} prendas`}
              className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700"
            >
              {productosFiltrados.length} {productosFiltrados.length === 1 ? 'artículo' : 'artículos'}
            </span>
          </div>

          <>
            {/* Totales de las telas seleccionadas desde los productos */}
            {telasSeleccionadas.length > 0 && (
              <div className="space-y-2 border-t border-stone-100 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2 sm:p-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                    Telas
                  </span>
                  <div className="flex min-w-0 flex-wrap items-center gap-1">
                    {telasSeleccionadas.map((nombre) => (
                      <button
                        key={nombre}
                        type="button"
                        onClick={() => toggleTela(nombre)}
                        title={`Quitar ${nombre} del filtro`}
                        className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-200"
                      >
                        <span className="min-w-0 truncate">{nombre}</span>
                        <span className="shrink-0 text-[10px]" aria-hidden="true">✕</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTelasSeleccionadas([])}
                    className="ml-auto whitespace-nowrap text-[11px] font-medium text-amber-700 hover:text-amber-900 hover:underline"
                  >
                    Limpiar
                  </button>
                </div>
                <div className="grid grid-cols-3 divide-x divide-stone-100 rounded-lg border border-stone-200 bg-white py-2.5 shadow-sm">
                  <div className="px-2 text-center sm:px-3">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500">
                      Venta
                    </div>
                    <div className="mt-0.5 whitespace-nowrap text-sm font-semibold tabular-nums text-stone-900">
                      <Money value={totalesSeleccion.venta} />
                    </div>
                  </div>
                  <div className="px-2 text-center sm:px-3">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500">
                      Costo
                    </div>
                    <div className="mt-0.5 whitespace-nowrap text-sm font-semibold tabular-nums text-amber-900">
                      <Money value={totalesSeleccion.costo} />
                    </div>
                  </div>
                  <div className="px-2 text-center sm:px-3">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-stone-500">
                      Ganancia
                    </div>
                    <div className="mt-0.5 whitespace-nowrap text-sm font-bold tabular-nums text-emerald-700">
                      <Money value={totalesSeleccion.ganancia} />
                    </div>
                  </div>
                </div>
                <div className="text-center text-[10px] text-stone-500">
                  {telasSeleccionadas.length}{' '}
                  {telasSeleccionadas.length === 1 ? 'tela' : 'telas'} ·{' '}
                  {productosFiltrados.length}{' '}
                  {productosFiltrados.length === 1 ? 'producto' : 'productos'} ·{' '}
                  {totalesSeleccion.prendas} prendas
                </div>
              </div>
            )}

            {/* Mobile: tarjetas por producto (scroll vertical) */}
            <div className="max-h-[520px] space-y-3 overflow-y-auto border-t border-stone-100 p-3 md:hidden">
              {productosFiltrados.length === 0 ? (
                <div className="py-8 text-center text-sm text-stone-400">
                  {productosResumen.length === 0
                    ? 'Todavía no hay productos generados.'
                    : 'Ningún producto usa las telas seleccionadas.'}
                </div>
              ) : (
                productosPaginados.map((p) => {
                  const telasProducto = telasUnicas(p.telas || [])
                  return (
                    <div
                      key={p.id}
                      role="button"
                      tabIndex={0}
                      title={`Ver detalle de ${p.nombre}`}
                      onClick={() => verArticulo(p.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          verArticulo(p.id)
                        }
                      }}
                      className="flex cursor-pointer items-start justify-between gap-2 rounded-lg border border-stone-200 p-2.5 transition-colors hover:border-amber-300 hover:bg-amber-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-stone-900">
                          {p.nombre}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {p.codigoArticulo} · {p.cantidad} u.
                        </div>
                        {telasProducto.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {telasProducto.map((tela) => {
                              const activa = esTelaSeleccionada(tela.telaNombre)
                              return (
                                <button
                                  key={tela.key}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    toggleTela(tela.telaNombre)
                                  }}
                                  aria-pressed={activa}
                                  className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] font-medium transition-colors ${
                                    activa
                                      ? 'border-amber-400 bg-amber-100 text-amber-900'
                                      : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-300'
                                  }`}
                                >
                                  {tela.telaNombre}
                                </button>
                              )
                            })}
                          </div>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                          <span className="text-stone-600">
                            Venta total{' '}
                            <strong className="font-semibold text-stone-900">
                              <Money value={p.precioVenta * p.cantidad} />
                            </strong>
                          </span>
                          <span className="text-emerald-700">
                            Ganancia <strong className="font-semibold"><Money value={p.gananciaTotal} /></strong>
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-[11px] font-semibold text-stone-700">
                          <Money value={p.precioVenta} />
                        </div>
                        <div className="text-[10px] text-stone-400">c/u</div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Escritorio: tabla simple con scroll vertical */}
            <div className="hidden max-h-[520px] overflow-auto border-t border-stone-100 md:block">
              <table className="w-full divide-y divide-stone-200">
                <thead className="sticky top-0 z-10 bg-stone-50 shadow-sm">
                  <tr>
                    <th className={`${th} text-left`}>Producto</th>
                    <th className={thRight}>Cantidad</th>
                    <th className={thRight}>Precio venta</th>
                    <th className={thRight}>Venta total</th>
                    <th className={thRight}>Ganancia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {productosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-sm text-stone-400">
                        {productosResumen.length === 0
                          ? 'Todavía no hay productos generados.'
                          : 'Ningún producto usa las telas seleccionadas.'}
                      </td>
                    </tr>
                  ) : (
                    productosPaginados.map((p) => {
                      const telasProducto = telasUnicas(p.telas || [])
                      return (
                        <tr
                          key={p.id}
                          tabIndex={0}
                          title={`Ver detalle de ${p.nombre}`}
                          onClick={() => verArticulo(p.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') verArticulo(p.id)
                          }}
                          className="cursor-pointer transition-colors hover:bg-amber-50/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          <td className={td}>
                            <div className="font-medium text-stone-900">{p.nombre}</div>
                            <div className="text-xs text-stone-500">{p.codigoArticulo}</div>
                            {telasProducto.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {telasProducto.map((tela) => {
                                  const activa = esTelaSeleccionada(tela.telaNombre)
                                  return (
                                    <button
                                      key={tela.key}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        toggleTela(tela.telaNombre)
                                      }}
                                      aria-pressed={activa}
                                      className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] font-medium transition-colors ${
                                        activa
                                          ? 'border-amber-400 bg-amber-100 text-amber-900'
                                          : 'border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-300'
                                      }`}
                                    >
                                      {tela.telaNombre}
                                    </button>
                                  )
                                })}
                              </div>
                            )}
                          </td>
                          <td className={tdRight}>{p.cantidad}</td>
                          <td className={`${tdRight} font-medium`}>
                            <Money value={p.precioVenta} />
                          </td>
                          <td className={`${tdRight} font-semibold`}>
                            <Money value={p.precioVenta * p.cantidad} />
                          </td>
                          <td className={`${tdRight} font-semibold text-emerald-700`}>
                            <Money value={p.gananciaTotal} />
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-stone-100 px-3 pb-3 pt-3 sm:px-4">
              <Pagination
                page={paginaProductosActual}
                pageSize={filasProductos}
                totalItems={productosFiltrados.length}
                onPageChange={setPaginaProductos}
                onPageSizeChange={(size) => {
                  setFilasProductos(size)
                  setPaginaProductos(1)
                }}
                itemLabel={productosFiltrados.length === 1 ? 'producto' : 'productos'}
              />
            </div>
          </>
        </div>
        )}

        {seccionActiva === 'stock' && (
        <div className="space-y-3 px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-stone-900">Disponibilidad de telas</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Stock disponible por tipo de tela, de mayor a menor.
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Inversión en tela (filtro actual): <span className="font-semibold tabular-nums text-stone-800"><Money value={inversionFiltrada} /></span>
              <span className="text-stone-400"> · {stockFiltrado.length} {stockFiltrado.length === 1 ? 'tela' : 'telas'}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="h-9 w-full rounded-md border border-stone-300 bg-white px-3 text-sm focus:border-amber-600 focus:outline-none sm:w-64"
              placeholder="Buscar tela o color..."
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value)
                setPaginaStock(1)
              }}
            />
            <label className="inline-flex h-9 items-center gap-2 rounded-md border border-stone-300 bg-white px-3 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={ocultarAgotadas}
                onChange={(e) => {
                  setOcultarAgotadas(e.target.checked)
                  setPaginaStock(1)
                }}
                className="accent-amber-600"
              />
              Ocultar agotadas
            </label>
            <button
              type="button"
              onClick={() => exportarStockPosCsv(stockFiltrado)}
              className="inline-flex h-9 items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50"
            >
              Exportar POS
            </button>
          </div>
        </div>

        {proveedoresStock.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-stone-500">Proveedor:</span>
            <button type="button" onClick={() => { setProveedoresStockFiltro([]); setPaginaStock(1) }} className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${proveedoresStockFiltro.length === 0 ? 'bg-amber-700 text-white' : 'border border-stone-300 bg-white text-stone-600 hover:bg-stone-50'}`}>Todos</button>
            {proveedoresStock.map((prov) => {
              const activaProv = proveedoresStockFiltro.includes(prov)
              return <ProveedorTag key={prov} nombre={prov} active={activaProv} onClick={() => { setProveedoresStockFiltro((prev) => prev.includes(prov) ? prev.filter((p) => p !== prov) : [...prev, prov]); setPaginaStock(1) }} />
            })}
            {proveedoresStockFiltro.length > 0 && <button type="button" onClick={() => { setProveedoresStockFiltro([]); setPaginaStock(1) }} className="text-[11px] font-medium text-stone-500 underline underline-offset-2 hover:text-stone-800">Limpiar</button>}
          </div>
        )}

        {/* Vista Mobile: Tarjetas de disponibilidad */}
        <div className="grid gap-2.5 sm:grid-cols-2 md:hidden">
          {stockPaginado.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-400 sm:col-span-2">
              No se encontraron telas con los filtros aplicados.
            </div>
          ) : (
            stockPaginado.map((item) => {
              const pct = Math.max(
                0,
                Math.min(100, Math.round(item.info.disponiblePct * 100)),
              )
              return (
                <div
                  key={item.telaId}
                  role="button"
                  tabIndex={0}
                  onClick={() => setTelaDetalle(item)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTelaDetalle(item) } }}
                  className="cursor-pointer rounded-xl border border-stone-200 bg-white p-3.5 text-left shadow-sm transition-colors hover:border-amber-300 hover:bg-amber-50/20 active:bg-stone-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-stone-900">
                        {item.telaNombre}
                      </div>
                      {(() => {
                        const prov = proveedorPorTela.get(normalizarNombreTela(item.telaNombre)) || ''
                        if (!prov) return null
                        const activaProv = proveedoresStockFiltro.includes(prov)
                        return <div className="mt-1"><ProveedorTag nombre={prov} active={activaProv} onClick={() => { setProveedoresStockFiltro((prev) => prev.includes(prov) ? prev.filter((x) => x !== prov) : [...prev, prov]); setPaginaStock(1) }} className="max-w-full" /></div>
                      })()}
                      <div className="mt-1 text-base font-semibold tabular-nums text-stone-900 sm:text-lg">
                        {formatCantidad(item.disponibleCantidad, item.unidad)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${item.info.badgeClass}`}
                    >
                      {item.info.label}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500">
                    <span className="font-medium text-stone-600">
                      {formatRollos(item.disponibleRollos)}{' '}
                      {item.disponibleRollos === 1 ? 'rollo' : 'rollos'}
                    </span>
                    <span className="font-semibold tabular-nums text-stone-600">{pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                    <div
                      className={`h-full rounded-full ${item.info.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-stone-400">
                    <span>
                      {item.coloresCount}{' '}
                      {item.coloresCount === 1 ? 'color con stock' : 'colores con stock'}
                    </span>
                    <span className="font-medium text-amber-700">Ver colores →</span>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Vista Escritorio: Tabla de disponibilidad */}
        <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm md:block">
          <table className="w-full divide-y divide-stone-200">
            <thead className="bg-stone-50">
              <tr>
                <th className={`${th} text-left`}>Tela</th>
                <th className={`${th} text-left`}>Proveedor</th>
                <th className={`${th} text-left`}>Estado</th>
                <th className={thRight}>Disponible</th>
                <th className={thRight}>Rollos disp.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {stockPaginado.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-stone-400">
                    No se encontraron telas con los filtros aplicados.
                  </td>
                </tr>
              ) : (
                stockPaginado.map((item) => {
                  const pct = Math.max(
                    0,
                    Math.min(100, Math.round(item.info.disponiblePct * 100)),
                  )
                  return (
                    <tr
                      key={item.telaId}
                      role="button"
                      tabIndex={0}
                      onClick={() => setTelaDetalle(item)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTelaDetalle(item) } }}
                      title="Ver colores y rollos"
                      className="cursor-pointer hover:bg-stone-50/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <td className={`${td} font-medium text-stone-900`}>
                        <div>{item.telaNombre}</div>
                        <div className="text-[11px] font-normal text-stone-400">
                          {item.coloresCount}{' '}
                          {item.coloresCount === 1 ? 'color con stock' : 'colores con stock'}
                        </div>
                      </td>
                      <td className={td}>
                        {(() => {
                          const prov = proveedorPorTela.get(normalizarNombreTela(item.telaNombre)) || ''
                          if (!prov) return <span className="text-xs text-stone-400">-</span>
                          const activaProv = proveedoresStockFiltro.includes(prov)
                          return <ProveedorTag nombre={prov} active={activaProv} onClick={() => { setProveedoresStockFiltro((prev) => prev.includes(prov) ? prev.filter((x) => x !== prov) : [...prev, prov]); setPaginaStock(1) }} />
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${item.info.badgeClass}`}
                          >
                            {item.info.label}
                          </span>
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-stone-200">
                            <div
                              className={`h-full rounded-full ${item.info.barClass}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium tabular-nums text-stone-500">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className={`${tdRight} font-semibold`}>
                        {formatCantidad(item.disponibleCantidad, item.unidad)}
                      </td>
                      <td className={tdRight}>
                        {formatRollos(item.disponibleRollos)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-2">
          <Pagination
            page={paginaStockActual}
            pageSize={filasStock}
            totalItems={stockFiltrado.length}
            onPageChange={setPaginaStock}
            onPageSizeChange={(size) => {
              setFilasStock(size)
              setPaginaStock(1)
            }}
            itemLabel="telas"
          />
        </div>
        </div>
        )}

        {seccionActiva === 'rentabilidad' && (
      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 border-b border-stone-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-stone-900">
              Rentabilidad por tela comprada
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Filtrá por tela para ver cuánto se gastó en compras y cuánto se ganó con sus productos.
            </p>
          </div>

          {/* Leyenda */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-3 rounded-sm bg-emerald-600" />
              <span className="font-medium text-stone-700">Ganancia</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-3 rounded-sm bg-stone-600" />
              <span className="text-stone-600">Venta</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-3 rounded-sm bg-amber-600" />
              <span className="text-stone-600">Gastado en tela</span>
            </div>
          </div>
        </div>

        {telasAnalisis.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-400">
            No hay telas compradas registradas para analizar.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Filtro por tela comprada */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTelaAnalisisFiltro(null)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  !telaAnalisisFiltro
                    ? 'bg-amber-700 text-white'
                    : 'border border-stone-300 bg-white text-stone-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900'
                }`}
              >
                Todas ({telasAnalisis.length})
              </button>
              {telasAnalisis.map((t) => {
                const activa = telaAnalisisFiltro === t.key
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTelaAnalisisFiltro(activa ? null : t.key)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      activa
                        ? 'bg-amber-700 text-white'
                        : 'border border-stone-300 bg-white text-stone-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900'
                    }`}
                  >
                    {t.telaNombre}
                  </button>
                )
              })}
            </div>

            {/* Totales directos del filtro activo */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-amber-800">
                  Gastado en tela
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-amber-950">
                  <Money value={resumenFiltroTela.gastoTela} />
                </div>
                <div className="mt-0.5 text-[11px] text-amber-800/80">
                  {resumenFiltroTela.comprasCount}{' '}
                  {resumenFiltroTela.comprasCount === 1 ? 'compra' : 'compras'} ·{' '}
                  {formatRollos(resumenFiltroTela.rollosComprados)} rollos
                </div>
              </div>

              <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-stone-500">
                  Venta proyectada
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-stone-900">
                  <Money value={resumenFiltroTela.venta} />
                </div>
                <div className="mt-0.5 text-[11px] text-stone-500">
                  {resumenFiltroTela.articulosCount}{' '}
                  {resumenFiltroTela.articulosCount === 1 ? 'producto' : 'productos'} ·{' '}
                  {resumenFiltroTela.prendasCount.toLocaleString('es-AR')} prendas
                </div>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-emerald-800">
                  Ganancia neta
                </div>
                <div className="mt-1 text-lg font-bold tabular-nums text-emerald-900">
                  <Money value={resumenFiltroTela.ganancia} />
                </div>
                <div className="mt-0.5 text-[11px] text-emerald-700">
                  {resumenFiltroTela.gastoTela > 0
                    ? `Retorno sobre compra: ${((resumenFiltroTela.ganancia / resumenFiltroTela.gastoTela) * 100).toFixed(0)}%`
                    : 'Sin compras registradas'}
                </div>
              </div>
            </div>

            {/* Gráfico SVG de columnas por tela comprada */}
            {(() => {
              const esUnica = telasMostradas.length === 1
              const padLeft = 64
              const padRight = 20
              const padTop = 28
              const padBottom = esUnica ? 36 : 62
              const chartH = 190
              const svgHeight = padTop + chartH + padBottom
              const groupW = 76
              const svgWidth = esUnica
                ? 560
                : Math.max(660, padLeft + padRight + telasMostradas.length * groupW)
              const chartW = svgWidth - padLeft - padRight

              const formatoEje = (v: number) => {
                if (v >= 1000000) return `$${(v / 1000000).toFixed(1)}M`
                if (v >= 1000) return `$${(v / 1000).toFixed(0)}k`
                return `$${Math.round(v)}`
              }

              if (esUnica) {
                const unica = telasMostradas[0]
                const columnas = [
                  { label: 'Gastado en tela', valor: unica.gastoTela, color: '#d97706' },
                  { label: 'Venta', valor: unica.venta, color: '#57534e' },
                  { label: 'Ganancia', valor: unica.ganancia, color: '#059669' },
                ]
                const slotW = chartW / columnas.length
                const barW = 54

                return (
                  <div className="rounded-lg border border-stone-200 bg-stone-50/40 p-3">
                    <svg
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="mx-auto h-auto w-full max-w-2xl select-none"
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
                        const y = padTop + chartH - pct * chartH
                        const valor = Math.round(pct * maxGrafico)
                        return (
                          <g key={pct}>
                            <line
                              x1={padLeft}
                              y1={y}
                              x2={svgWidth - padRight}
                              y2={y}
                              stroke={pct === 0 ? '#d6d3d1' : '#e7e5e4'}
                              strokeWidth="1"
                            />
                            <text
                              x={padLeft - 10}
                              y={y + 3.5}
                              textAnchor="end"
                              className="fill-stone-400 font-mono text-[11px]"
                            >
                              {formatoEje(valor)}
                            </text>
                          </g>
                        )
                      })}

                      {columnas.map((col, idx) => {
                        const cx = padLeft + idx * slotW + slotW / 2
                        const positivo = Math.max(0, col.valor)
                        const h = maxGrafico > 0 ? (positivo / maxGrafico) * chartH : 0
                        const barH = positivo > 0 ? Math.max(4, h) : 0
                        const y = padTop + chartH - barH

                        return (
                          <g key={col.label}>
                            <rect
                              x={cx - barW / 2}
                              y={y}
                              width={barW}
                              height={barH}
                              rx={6}
                              fill={col.color}
                            />
                            <text
                              x={cx}
                              y={y - 7}
                              textAnchor="middle"
                              className="fill-stone-800 text-[11px] font-bold"
                            >
                              {formatARS(col.valor)}
                            </text>
                            <text
                              x={cx}
                              y={padTop + chartH + 20}
                              textAnchor="middle"
                              className="fill-stone-700 text-xs font-medium"
                            >
                              {col.label}
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                )
              }

              const barW = 14
              const barGap = 3
              const groupBarsW = barW * 3 + barGap * 2

              return (
                <div className="space-y-2">
                  <div className="overflow-x-auto rounded-lg border border-stone-200 bg-stone-50/40 p-3">
                    <svg
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      style={{ minWidth: `${svgWidth}px` }}
                      className="h-auto w-full select-none"
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
                        const y = padTop + chartH - pct * chartH
                        const valor = Math.round(pct * maxGrafico)
                        return (
                          <g key={pct}>
                            <line
                              x1={padLeft}
                              y1={y}
                              x2={svgWidth - padRight}
                              y2={y}
                              stroke={pct === 0 ? '#d6d3d1' : '#e7e5e4'}
                              strokeWidth="1"
                            />
                            <text
                              x={padLeft - 10}
                              y={y + 3.5}
                              textAnchor="end"
                              className="fill-stone-400 font-mono text-[11px]"
                            >
                              {formatoEje(valor)}
                            </text>
                          </g>
                        )
                      })}

                      {telasMostradas.map((t, idx) => {
                        const cx =
                          padLeft +
                          (idx + 0.5) * (chartW / telasMostradas.length)
                        const startX = cx - groupBarsW / 2
                        const isHovered = hoverTelaKey === t.key
                        const vals = [
                          { valor: t.gastoTela, color: '#d97706' },
                          { valor: t.venta, color: '#57534e' },
                          { valor: t.ganancia, color: '#059669' },
                        ]
                        const nombreCorto =
                          t.telaNombre.length > 13
                            ? `${t.telaNombre.slice(0, 12)}…`
                            : t.telaNombre

                        return (
                          <g
                            key={t.key}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoverTelaKey(t.key)}
                            onMouseLeave={() => setHoverTelaKey(null)}
                            onClick={() => setTelaAnalisisFiltro(t.key)}
                          >
                            <title>
                              {`${t.telaNombre} — Gastado: ${formatARS(t.gastoTela)} | Venta: ${formatARS(t.venta)} | Ganancia: ${formatARS(t.ganancia)}`}
                            </title>

                            <rect
                              x={cx - groupW / 2 + 2}
                              y={padTop - 4}
                              width={groupW - 4}
                              height={chartH + 8}
                              rx={6}
                              fill={isHovered ? '#fef3c7' : 'transparent'}
                              opacity={isHovered ? 0.55 : 0}
                            />

                            {vals.map((v, bIdx) => {
                              const positivo = Math.max(0, v.valor)
                              const h = maxGrafico > 0 ? (positivo / maxGrafico) * chartH : 0
                              const barH = positivo > 0 ? Math.max(3, h) : 0
                              const bx = startX + bIdx * (barW + barGap)
                              const by = padTop + chartH - barH
                              return (
                                <rect
                                  key={bIdx}
                                  x={bx}
                                  y={by}
                                  width={barW}
                                  height={barH}
                                  rx={3}
                                  fill={v.color}
                                />
                              )
                            })}

                            <text
                              x={cx}
                              y={padTop + chartH + 14}
                              textAnchor="end"
                              transform={`rotate(-28 ${cx} ${padTop + chartH + 14})`}
                              className={`text-[11px] font-medium ${
                                isHovered ? 'fill-amber-900 font-semibold' : 'fill-stone-600'
                              }`}
                            >
                              {nombreCorto}
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>

                  {/* Detalle rápido al pasar el mouse o indicación */}
                  {telaHover ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3.5 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-stone-900">{telaHover.telaNombre}</span>
                        <span className="text-[11px] text-stone-500">
                          {telaHover.articulosCount}{' '}
                          {telaHover.articulosCount === 1 ? 'producto' : 'productos'} ·{' '}
                          {telaHover.prendasCount.toLocaleString('es-AR')} u.
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-stone-600">
                          Gastado:{' '}
                          <strong className="text-amber-900">
                            <Money value={telaHover.gastoTela} />
                          </strong>
                        </span>
                        <span className="text-stone-600">
                          Venta:{' '}
                          <strong className="text-stone-900">
                            <Money value={telaHover.venta} />
                          </strong>
                        </span>
                        <span className="text-stone-600">
                          Ganancia:{' '}
                          <strong className="text-emerald-800">
                            <Money value={telaHover.ganancia} />
                          </strong>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-stone-500">
                      Tocá una tela en el gráfico o en los botones de arriba para ver su detalle completo.
                    </p>
                  )}
                </div>
              )
            })()}
          </div>
        )}
      </div>
        )}
      </div>

        {seccionActiva === 'margen' && (
      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 border-b border-stone-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-stone-900">Ranking por margen de ganancia</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Ordenado por mayor margen sobre venta (ganancia / venta), de arriba hacia abajo.
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-1 rounded-lg border border-stone-200 bg-white p-1 sm:w-auto">
            {(
              [
                ['tela', 'Por tela'],
                ['proveedor', 'Por proveedor'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRankingAgrupacion(id)}
                aria-pressed={rankingAgrupacion === id}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                  rankingAgrupacion === id
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {gruposMargen.length === 0 ? (
          <div className="py-12 text-center text-sm text-stone-400">
            No hay telas compradas registradas para analizar.
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-lg border border-stone-200 bg-white shadow-sm">
            <div className="hidden grid-cols-[2rem_minmax(0,1fr)_5.5rem_6rem_6rem] gap-2 border-b border-stone-200 bg-stone-50 px-3.5 py-2 text-[11px] font-medium uppercase tracking-wide text-stone-500 sm:grid">
              <span>#</span>
              <span>{rankingAgrupacion === 'tela' ? 'Tela' : 'Proveedor'}</span>
              <span className="text-right">Margen</span>
              <span className="text-right">Venta</span>
              <span className="text-right">Ganancia</span>
            </div>
            <div className="divide-y divide-stone-100">
              {gruposMargen.map((g, idx) => {
                const abierto = margenExpandido === g.key
                return (
                  <div key={g.key}>
                    <button
                      type="button"
                      onClick={() => setMargenExpandido(abierto ? null : g.key)}
                      aria-expanded={abierto}
                      className={`grid w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-stone-50 sm:grid-cols-[2rem_minmax(0,1fr)_5.5rem_6rem_6rem] ${
                        idx === 0 || abierto ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                          idx === 0 ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate text-sm font-medium text-stone-900">
                          <span className="text-[10px] text-stone-400">{abierto ? '▾' : '▸'}</span>
                          {g.nombre}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {g.comprasCount} {g.comprasCount === 1 ? 'compra' : 'compras'} ·{' '}
                          {g.prendasCount.toLocaleString('es-AR')} prendas ·{' '}
                          <Money value={g.gastoTela} /> en tela
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`text-sm font-bold tabular-nums ${
                            g.margen >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {g.margen.toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-stone-400 sm:hidden">margen</div>
                      </div>
                      <div className="hidden text-right text-xs font-medium tabular-nums text-stone-700 sm:block">
                        <Money value={g.venta} />
                      </div>
                      <div className="hidden text-right text-xs font-semibold tabular-nums text-emerald-800 sm:block">
                        <Money value={g.ganancia} />
                      </div>
                    </button>

                    {abierto && (
                      <div className="space-y-3 border-t border-stone-100 bg-stone-50/60 px-3.5 py-3">
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs">
                          <span className="font-semibold text-emerald-900">
                            Cómo se compone el margen
                          </span>
                          <span className="text-emerald-800">
                            Ganancia <strong><Money value={g.ganancia} /></strong> ÷ Venta{' '}
                            <strong><Money value={g.venta} /></strong> ={' '}
                            <strong className="tabular-nums">{g.margen.toFixed(1)}%</strong>
                          </span>
                        </div>

                        {rankingAgrupacion === 'proveedor' && g.telas.length > 0 && (
                          <div>
                            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                              Telas ({g.telas.length})
                            </div>
                            <div className="max-h-52 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200 bg-white">
                              {g.telas.map((t) => (
                                <div
                                  key={t.key}
                                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                >
                                  <span className="font-medium text-stone-800">{t.nombre}</span>
                                  <span className="tabular-nums text-stone-500">
                                    Gastado <Money value={t.gastoTela} /> · Venta{' '}
                                    <Money value={t.venta} /> · Ganancia{' '}
                                    <span className="font-semibold text-emerald-700">
                                      <Money value={t.ganancia} />
                                    </span>{' '}
                                    ·{' '}
                                    <span className="font-semibold text-emerald-800">
                                      {t.margen.toFixed(1)}%
                                    </span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                            Compras de tela ({g.compras.length})
                          </div>
                          {g.compras.length === 0 ? (
                            <p className="text-xs text-stone-400">Sin compras registradas.</p>
                          ) : (
                            <div className="max-h-52 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200 bg-white">
                              {g.compras.map((c) => (
                                <div
                                  key={c.id}
                                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-medium text-stone-800">
                                      {c.codigo || 'Compra'}
                                    </span>
                                    <span className="ml-2 text-stone-400">
                                      {c.fecha}
                                      {c.proveedor ? ` · ${c.proveedor}` : ''}
                                    </span>
                                  </div>
                                  <span className="tabular-nums text-stone-600">
                                    {formatRollos(c.rollos)} rollos ·{' '}
                                    <strong className="text-amber-900">
                                      <Money value={c.total} />
                                    </strong>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                            Productos ({g.productos.length})
                          </div>
                          {g.productos.length === 0 ? (
                            <p className="text-xs text-stone-400">
                              Sin productos que usen esta tela.
                            </p>
                          ) : (
                            <div className="max-h-52 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200 bg-white">
                              {g.productos.map((prod) => (
                                <div
                                  key={prod.id}
                                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-medium text-stone-800">
                                      {prod.codigo || 'Producto'}
                                    </span>
                                    {prod.descripcion && (
                                      <span className="ml-2 text-stone-500">
                                        {prod.descripcion}
                                      </span>
                                    )}
                                  </div>
                                  <span className="tabular-nums text-stone-500">
                                    {Math.round(prod.prendas)} u. · Venta{' '}
                                    <Money value={prod.venta} /> · Ganancia{' '}
                                    <strong className="text-emerald-700">
                                      <Money value={prod.ganancia} />
                                    </strong>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
        )}

      {costosAbierto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => setCostosAbierto(false)} role="dialog" aria-modal="true" aria-label="Detalle de costos">
          <div className="w-full overflow-hidden rounded-t-2xl bg-white shadow-xl pb-[env(safe-area-inset-bottom)] sm:max-w-sm sm:rounded-xl sm:pb-0" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-stone-300 sm:hidden" />
            <div className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-base font-semibold text-stone-900">Detalle de costos</h2>
                <p className="mt-0.5 text-xs text-stone-500">Costo total de producción</p>
              </div>
              <button type="button" onClick={() => setCostosAbierto(false)} aria-label="Cerrar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700">✕</button>
            </div>
            <div className="space-y-2.5 px-4 py-3 sm:px-5 sm:py-4">
              {[
                { label: 'Costo tela', value: totalesGlobales.costoTela || 0, hint: 'Tela usada' },
                { label: 'Costo varios', value: totalesGlobales.costoVarios || 0, hint: 'Avíos y otros' },
                { label: 'Costo taller', value: totalesGlobales.costoTaller || 0, hint: 'Mano de obra' },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-stone-700">{item.label}</div>
                    <div className="text-[11px] text-stone-400">{item.hint}</div>
                  </div>
                  <div className="shrink-0 text-sm font-semibold tabular-nums text-stone-900"><Money value={item.value} /></div>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
                <span className="text-xs font-semibold text-amber-900">Total</span>
                <span className="text-base font-bold tabular-nums text-amber-950"><Money value={totalesGlobales.costo} /></span>
              </div>
            </div>
          </div>
        </div>
      )}

      {telaDetalle && (
        <DisponibilidadTelaModal
          telaNombre={telaDetalle.telaNombre}
          unidad={telaDetalle.unidad}
          disponibleCantidad={telaDetalle.disponibleCantidad}
          disponibleRollos={telaDetalle.disponibleRollos}
          colores={telaDetalle.coloresDisponibles}
          onClose={() => setTelaDetalle(null)}
        />
      )}
    </div>
  )
}
