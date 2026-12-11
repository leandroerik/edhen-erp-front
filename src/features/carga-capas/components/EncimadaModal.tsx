import { useState, useMemo, useRef } from 'react'
import { Button } from '../../../shared/components/Button'
import { Money } from '../../../shared/components/Money'
import { mockColores, mockModelos } from '../../../data/mock'
import { fechaISO, formatARS, hoyISO, uid } from '../../../utils/format'
import { formatCantidad, formatRollos, redondearRollos } from '../../../utils/stock'
import {
  buscarOpcionVigente,
  buscarPrecioVigente,
  comprasDesdeStock,
  promedioPorRollo,
} from '../../articulos/stockRollos'
import { usosStockDesdeDatos } from '../../../data/mock'
import { useErpStore } from '../../../data/erpStore'
import type {
  CargaCapas,
  Encimada,
  EncimadaItem,
  EstadoEncimada,
  TelaUsadaEncimada,
} from '../../../types'

interface Props {
  encimada?: Encimada
  idSugerido?: string
  codigoSugerido: string
  onClose: () => void
  onSave: (encimada: Encimada) => void | Promise<boolean | void>
}

interface CapaFila {
  id: string
  color: string
  capas: number
}

interface GrupoTelas {
  key: string
  telaNombre: string
  proveedorNombre: string
  compraCodigo: string
  compraFecha: string
  telas: TelaUsadaEncimada[]
}

const COLOR_SWATCH: Record<string, string> = {
  Negro: 'bg-stone-900',
  Blanco: 'bg-white',
  Crudo: 'bg-amber-50',
  Azul: 'bg-blue-600',
  Beige: 'bg-amber-100',
  Rojo: 'bg-red-600',
  Verde: 'bg-emerald-600',
  Gris: 'bg-stone-400',
  Camel: 'bg-amber-700',
  Marino: 'bg-blue-900',
  Rosa: 'bg-pink-300',
  Celeste: 'bg-sky-300',
  Terracota: 'bg-orange-700',
}

const inputCls =
  'h-10 w-full rounded border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-600 focus:outline-none'
const numberInputCls =
  'h-10 w-20 rounded border border-stone-300 bg-white px-2 text-center text-sm font-semibold text-stone-900 focus:border-amber-600 focus:outline-none'
const labelCls = 'mb-1 block text-xs font-medium text-stone-500'
const th = 'px-3 py-2 text-xs font-semibold uppercase tracking-wide text-stone-500'
const thRight = `${th} text-right`
const td = 'px-3 py-2.5 text-sm text-stone-900'
const tdRight = `${td} text-right tabular-nums`

function calcularPorcentajesPonderados(cantidades: number[]): number[] {
  const total = cantidades.reduce((a, b) => a + (Number(b) || 0), 0)
  if (total <= 0) {
    const igual = Math.round((100 / (cantidades.length || 1)) * 10) / 10
    return cantidades.map(() => igual)
  }

  let acumulado = 0
  return cantidades.map((c, idx) => {
    if (idx === cantidades.length - 1) {
      return Math.round((100 - acumulado) * 10) / 10
    }
    const pct = Math.round(((Number(c) || 0) / total) * 1000) / 10
    acumulado += pct
    return pct
  })
}

function filasDesdeEncimada(encimada?: Encimada): CapaFila[] {
  const agrupadas = new Map<string, CapaFila>()

  for (const carga of encimada?.cargas ?? []) {
    const key = carga.colorNombre.trim().toLowerCase()
    if (!key) continue
    const actual = agrupadas.get(key)
    if (actual) actual.capas += carga.capas
    else agrupadas.set(key, { id: uid('fila'), color: carga.colorNombre, capas: carga.capas })
  }

  const filas = Array.from(agrupadas.values())
  // Siempre termina con una fila ghost vacía
  return [...filas, { id: uid('fila'), color: '', capas: 0 }]
}

export function EncimadaModal({ encimada, idSugerido, codigoSugerido, onClose, onSave }: Props) {
  const [codigo, setCodigo] = useState(encimada?.codigo ?? codigoSugerido)
  const [fecha, setFecha] = useState(() =>
    encimada?.fecha ? fechaISO(encimada.fecha) : hoyISO(),
  )
  const [estado, setEstado] = useState<EstadoEncimada>(encimada?.estado ?? 'EN_CORTE')
  const [notas, setNotas] = useState(encimada?.notas ?? '')
  const [filas, setFilas] = useState<CapaFila[]>(() => filasDesdeEncimada(encimada))
  const [telasUsadas, setTelasUsadas] = useState<TelaUsadaEncimada[]>(
    encimada?.telasUsadas ?? [],
  )
  const [rollosEdit, setRollosEdit] = useState<Record<string, string>>({})
  const [selectedRolloKey, setSelectedRolloKey] = useState('')
  const [actualizandoPrecios, setActualizandoPrecios] = useState(false)
  const idRef = useRef(encimada?.id ?? idSugerido ?? uid('enc'))
  const [guardando, setGuardando] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [items, setItems] = useState<EncimadaItem[]>(() => {
    if (encimada?.items && encimada.items.length > 0) {
      const tienePcts = encimada.items.every(
        (i) => typeof i.porcentaje === 'number' && i.porcentaje > 0,
      )
      const base = tienePcts
        ? encimada.items
        : (() => {
            const pcts = calcularPorcentajesPonderados(encimada.items.map((i) => i.cantidad))
            return encimada.items.map((it, idx) => ({ ...it, porcentaje: pcts[idx] }))
          })()
      // Agregar ghost al final
      return [...base, { id: uid('ei'), modeloNombre: '', cantidad: 0, porcentaje: 0 }]
    }
    return [{ id: uid('ei'), modeloNombre: '', cantidad: 0, porcentaje: 100 }]
  })

  // Helper: asegura ghost al final de items
  const ensureItemsGhost = (list: EncimadaItem[]): EncimadaItem[] => {
    if (list.length === 0) return [{ id: uid('ei'), modeloNombre: '', cantidad: 0, porcentaje: 100 }]
    const last = list[list.length - 1]
    if (last.modeloNombre.trim() || last.cantidad > 0) {
      return [...list, { id: uid('ei'), modeloNombre: '', cantidad: 0, porcentaje: 0 }]
    }
    return list
  }

  const capasTotales = filas.reduce((a, f) => a + (Number(f.capas) || 0), 0)
  const prendasTotales = items.reduce(
    (a, i) => a + capasTotales * (Number(i.cantidad) || 0),
    0,
  )
  const costoTotalTelas = telasUsadas.reduce(
    (a, t) => a + (Number(t.costoUsado) || 0),
    0,
  )
  const rollosTotales = telasUsadas.reduce(
    (a, t) => a + (Number(t.rollosUsados) || 0),
    0,
  )
  const itemsValidos = items.filter((i) => i.modeloNombre.trim() && i.cantidad > 0)
  const cargasValidas = filas.filter((f) => f.color.trim() && f.capas > 0)
  const puedeGuardar = cargasValidas.length > 0 && itemsValidos.length > 0

  const gruposTelas = telasUsadas.reduce<GrupoTelas[]>((grupos, tela) => {
    const key = `${tela.compraCodigo}|${tela.telaId}`
    const grupo = grupos.find((g) => g.key === key)
    if (grupo) grupo.telas.push(tela)
    else
      grupos.push({
        key,
        telaNombre: tela.telaNombre,
        proveedorNombre: tela.proveedorNombre,
        compraCodigo: tela.compraCodigo,
        compraFecha: tela.compraFecha,
        telas: [tela],
      })
    return grupos
  }, [])

  const { compras, encimadas, articulos, refrescarComprasDesdeSheets } = useErpStore()
  const usosStock = useMemo(
    () => usosStockDesdeDatos(encimadas, articulos),
    [encimadas, articulos],
  )
  const comprasLista = useMemo(
    () => comprasDesdeStock(compras, usosStock),
    [compras, usosStock],
  )

  const gruposStock = useMemo(() => {
    return comprasLista
      .map((compra) => ({
        ...compra,
        opciones: compra.opciones.filter(
          (op) =>
            op.rollosDisponibles > 0 &&
            !telasUsadas.some((t) => t.stockKey === op.stockKey),
        ),
      }))
      .filter((compra) => compra.opciones.length > 0)
  }, [comprasLista, telasUsadas])

  const opcionesStock = useMemo(() => {
    return comprasLista.flatMap((compra) => compra.opciones)
  }, [comprasLista])

  // Precio actual de cada tela usada, según las compras cargadas.
  const telasConCambio = useMemo(
    () =>
      telasUsadas.filter((tela) => {
        const actual = buscarPrecioVigente(tela, opcionesStock)
        const precioActual = actual?.precioUnitario
        const nombreActual = String(actual?.telaNombre || '').trim()
        return (
          (typeof precioActual === 'number' &&
            Math.abs(precioActual - (Number(tela.precioUnitario) || 0)) > 0.5) ||
          (!!nombreActual && nombreActual !== String(tela.telaNombre || '').trim())
        )
      }),
    [telasUsadas, opcionesStock],
  )

  const handleActualizarPrecios = async () => {
    if (actualizandoPrecios) return
    setActualizandoPrecios(true)
    try {
      // Consulta las compras directo en Sheets: no hace falta sincronizar todo.
      const comprasSheets = await refrescarComprasDesdeSheets()
      const base = comprasSheets ?? compras
      const opcionesFrescas = comprasDesdeStock(base, usosStock).flatMap(
        (c) => c.opciones,
      )

      const nuevasTelas = telasUsadas.map((tela) => {
        const opcion = buscarOpcionVigente(tela, opcionesFrescas)
        if (!opcion) return tela
        const rollos = Number(tela.rollosUsados) || 0
        const promedio = promedioPorRollo(opcion)
        const cantidadUsada =
          promedio > 0
            ? Math.round(rollos * promedio * 10) / 10
            : Number(tela.cantidadUsada) || 0
        const precio = Number(opcion.precioUnitario) || tela.precioUnitario
        const mismaCompra = opcion.compraCodigo === tela.compraCodigo
        return {
          ...tela,
          telaNombre: String(opcion.telaNombre || '').trim() || tela.telaNombre,
          precioUnitario: precio,
          rollosDisponibles: Math.max(rollos, opcion.rollosDisponibles + rollos),
          cantidadDisponible:
            opcion.cantidadDisponible + (Number(tela.cantidadUsada) || 0),
          cantidadUsada,
          costoUsado: Math.round(cantidadUsada * precio),
          compraFecha: mismaCompra ? opcion.compraFecha : tela.compraFecha,
          proveedorNombre: mismaCompra
            ? opcion.proveedorNombre
            : tela.proveedorNombre,
        }
      })

      const hayCambios = nuevasTelas.some((tela, idx) => {
        const previa = telasUsadas[idx]
        return (
          Math.abs(tela.precioUnitario - previa.precioUnitario) > 0.5 ||
          Math.abs(tela.cantidadUsada - previa.cantidadUsada) > 0.05 ||
          tela.telaNombre !== previa.telaNombre
        )
      })

      if (!hayCambios) {
        window.alert(
          comprasSheets
            ? 'Los precios, nombres y metrajes ya coinciden con las compras de Sheets.'
            : 'No se pudo consultar Sheets. Los datos locales ya estǭn al d��a.',
        )
        return
      }

      const costoNuevo = nuevasTelas.reduce(
        (a, t) => a + (Number(t.costoUsado) || 0),
        0,
      )
      const metrajeActual = telasUsadas.reduce(
        (a, t) => a + (Number(t.cantidadUsada) || 0),
        0,
      )
      const metrajeNuevo = nuevasTelas.reduce(
        (a, t) => a + (Number(t.cantidadUsada) || 0),
        0,
      )

      const mensaje = [
        '¿Actualizar precio y metraje de las telas con los datos actuales de Sheets?',
        '',
        `Costo de telas actual: ${formatARS(costoTotalTelas)}`,
        `Costo de telas nuevo: ${formatARS(costoNuevo)}`,
        `Metraje actual: ${formatRollos(metrajeActual)} (m/kg)`,
        `Metraje nuevo: ${formatRollos(metrajeNuevo)} (m/kg)`,
        '',
        'Al guardar la encimada se recalculan los costos de los artículos vinculados y de sus cortes. El precio de venta se conserva.',
        comprasSheets
          ? ''
          : 'No se pudo consultar Sheets: se usaron las compras cargadas localmente.',
      ].join('\n')

      if (!window.confirm(mensaje)) return

      setTelasUsadas(nuevasTelas)
    } finally {
      setActualizandoPrecios(false)
    }
  }

  const agregarTelaDesdeStock = () => {
    const opcion = opcionesStock.find((op) => op.key === selectedRolloKey)
    if (!opcion) return

    const rollosUsados = redondearRollos(opcion.rollosDisponibles)
    // Promedio real del lote completo (no del stock restante).
    const promPorRollo = promedioPorRollo(opcion) || 15
    const cantidadUsada = Math.round(rollosUsados * promPorRollo * 10) / 10
    const costoUsado = Math.round(cantidadUsada * opcion.precioUnitario)

    const nuevaTela: TelaUsadaEncimada = {
      id: `tue-${telasUsadas.length + 1}`,
      stockKey: opcion.stockKey,
      loteId: opcion.loteId,
      compraCodigo: opcion.compraCodigo,
      compraFecha: opcion.compraFecha,
      proveedorNombre: opcion.proveedorNombre,
      telaId: opcion.telaId,
      telaNombre: opcion.telaNombre,
      colorId: opcion.colorId,
      colorNombre: opcion.colorNombre,
      unidad: opcion.unidad,
      precioUnitario: opcion.precioUnitario,
      rollosDisponibles: opcion.rollosDisponibles,
      cantidadDisponible: opcion.cantidadDisponible,
      rollosUsados,
      cantidadUsada,
      costoUsado,
    }

    setTelasUsadas((prev) => [...prev, nuevaTela])
    setSelectedRolloKey('')

    setFilas((prev) => {
      const existe = prev.some(
        (f) => f.color.trim().toLowerCase() === opcion.colorNombre.trim().toLowerCase(),
      )
      if (!existe) {
        if (prev.length === 1 && !prev[0].color.trim()) {
          return [{ id: prev[0].id, color: opcion.colorNombre, capas: prev[0].capas || 0 }]
        }
        return [...prev, { id: uid('fila'), color: opcion.colorNombre, capas: 0 }]
      }
      return prev
    })
  }

  const updateTelaRollos = (id: string, rawVal: number | string) => {
    setTelasUsadas((prev) =>
      prev.map((t) => {
        if (t.id === id) {
          if (rawVal === '') {
            return { ...t, rollosUsados: 0, cantidadUsada: 0, costoUsado: 0 }
          }
          const num =
            typeof rawVal === 'string'
              ? parseFloat(rawVal.replace(',', '.'))
              : rawVal
          if (Number.isNaN(num)) return t
          const isCustom = t.compraCodigo === 'CUSTOM'
          const maxRollos = isCustom ? Math.max(t.rollosDisponibles, num) : t.rollosDisponibles
          const r = Math.max(0, Math.min(maxRollos, redondearRollos(num)))
          const opcion = buscarOpcionVigente(t, opcionesStock)
          const promPorRollo = opcion
            ? promedioPorRollo(opcion) || 15
            : t.rollosDisponibles > 0
              ? t.cantidadDisponible / t.rollosDisponibles
              : 15
          const cantidadUsada = Math.round(r * promPorRollo * 10) / 10
          const costoUsado = Math.round(cantidadUsada * t.precioUnitario)
          return {
            ...t,
            rollosDisponibles: maxRollos,
            cantidadDisponible:
              isCustom && num > t.rollosDisponibles
                ? (t.cantidadDisponible / (t.rollosDisponibles || 1)) * maxRollos
                : t.cantidadDisponible,
            rollosUsados: r,
            cantidadUsada,
            costoUsado,
          }
        }
        return t
      }),
    )
  }

  const removeTela = (id: string) => {
    setTelasUsadas((prev) => prev.filter((t) => t.id !== id))
  }

  const updateFila = (id: string, patch: Partial<Pick<CapaFila, 'color' | 'capas'>>) => {
    setFilas((prev) => {
      const updated = prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
      // Si se editó la última fila (ghost) y ya tiene contenido → agregar nueva ghost
      const last = updated[updated.length - 1]
      if (last.id === id && (last.color.trim() || last.capas > 0)) {
        return [...updated, { id: uid('fila'), color: '', capas: 0 }]
      }
      return updated
    })
  }

  const removeFila = (id: string) => {
    setFilas((prev) => {
      const next = prev.filter((f) => f.id !== id)
      if (next.length === 0) return [{ id: uid('fila'), color: '', capas: 0 }]
      // Asegurar que siempre haya una ghost al final
      const last = next[next.length - 1]
      if (last.color.trim() || last.capas > 0) {
        return [...next, { id: uid('fila'), color: '', capas: 0 }]
      }
      return next
    })
  }

  const updateItemCantidad = (id: string, cantidad: number) => {
    setItems((prev) => {
      const cant = Math.max(0, Math.round(cantidad))
      const next = prev.map((i) => (i.id === id ? { ...i, cantidad: cant } : i))
      const pcts = calcularPorcentajesPonderados(next.map((i) => i.cantidad))
      const updated = next.map((it, idx) => ({ ...it, porcentaje: pcts[idx] }))
      return ensureItemsGhost(updated)
    })
  }

  const updateItemNombre = (id: string, modeloNombre: string) => {
    setItems((prev) => {
      const next = prev.map((i) => (i.id === id ? { ...i, modeloNombre } : i))
      return ensureItemsGhost(next)
    })
  }

  const updateItemPorcentaje = (id: string, porcentaje: number) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === id)
      if (idx < 0) return prev
      let val = Math.max(0, Math.min(100, Math.round((Number(porcentaje) || 0) * 10) / 10))
      const otros = prev.filter((_, i) => i !== idx)
      const otrosValidos = otros.filter((i) => i.modeloNombre.trim() && i.cantidad > 0)
      const base =
        otrosValidos.length > 0 ? otrosValidos : otros.filter((i) => i.modeloNombre.trim() || i.cantidad > 0)
      if (base.length === 0) val = 100
      const restante = Math.round((100 - val) * 10) / 10
      const pesos = base.map((i) => Math.max(0, Number(i.cantidad) || 0))
      const totalPeso = pesos.reduce((a, b) => a + b, 0)
      let acumulado = 0
      const pctPorId = new Map<string, number>()
      base.forEach((it, i) => {
        if (i === base.length - 1) {
          pctPorId.set(it.id, Math.round((restante - acumulado) * 10) / 10)
        } else {
          const p =
            totalPeso > 0
              ? Math.round(((restante * pesos[i]) / totalPeso) * 10) / 10
              : Math.round((restante / base.length) * 10) / 10
          pctPorId.set(it.id, p)
          acumulado += p
        }
      })
      return ensureItemsGhost(
        prev.map((it) => {
          if (it.id === id) return { ...it, porcentaje: val }
          if (pctPorId.has(it.id)) return { ...it, porcentaje: pctPorId.get(it.id) }
          return { ...it, porcentaje: 0 }
        }),
      )
    })
  }

  const removeItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((i) => i.id !== id)
      const lista = next.length
        ? next
        : [{ id: uid('ei'), modeloNombre: '', cantidad: 0, porcentaje: 100 }]
      const pcts = calcularPorcentajesPonderados(lista.map((i) => i.cantidad))
      const updated = lista.map((it, idx) => ({ ...it, porcentaje: pcts[idx] }))
      return ensureItemsGhost(updated)
    })
  }

  const handleSave = async () => {
    if (!puedeGuardar || guardando) return

    const cargas: CargaCapas[] = cargasValidas.map((f, idx) => {
      const color = mockColores.find(
        (c) => c.nombre.toLowerCase() === f.color.trim().toLowerCase(),
      )
      const telaPpal = telasUsadas[0]
      return {
        id: `cc-${idx + 1}`,
        telaId: telaPpal?.telaId ?? 'tel-1',
        telaNombre: telaPpal?.telaNombre ?? 'Morley',
        colorId: color?.id ?? `col-${idx + 1}`,
        colorNombre: f.color.trim(),
        unidad: telaPpal?.unidad ?? 'METRO',
        capas: f.capas,
        rollosUsados: 0,
        cantidadUsada: f.capas * 1.2,
        fechaHora: new Date().toISOString(),
      }
    })

    const itemsNumerados: EncimadaItem[] = itemsValidos.map((it, idx) => ({ ...it, id: `ei-${idx + 1}` }))
    setSaveError(null)
    setGuardando(true)
    try {
      const resultado = await onSave({
        id: idRef.current,
        codigo: codigo.trim() || codigoSugerido,
        fecha,
        estado,
        items: itemsNumerados,
        cargas,
        telasUsadas,
        notas: notas.trim() || undefined,
      })
      if (resultado === false) {
        setSaveError(
          'Se guardó en este navegador, pero Google Sheets no confirmó el guardado. Revisá la conexión (URL del Web App) en Ajustes.',
        )
        return
      }
      onClose()
    } catch (err: any) {
      setSaveError(`No se pudo guardar: ${err?.message || err}`)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[95vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-h-[92vh] sm:max-w-2xl sm:rounded-lg">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
          <h2 className="text-base font-semibold text-stone-900">
            {encimada ? 'Editar encimada' : 'Nueva encimada'}
          </h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            ✕
          </button>
        </div>

        {/* Datos generales */}
        <div className="border-b border-stone-200 bg-stone-50 px-4 py-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Código</label>
              <input
                className={inputCls}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Fecha</label>
              <input
                type="date"
                className={inputCls}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Estado</label>
              <select
                className={inputCls}
                value={estado}
                onChange={(e) => setEstado(e.target.value as EstadoEncimada)}
              >
                <option value="EN_CORTE">En corte</option>
                <option value="CERRADA">Cerrada</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Notas</label>
              <input
                className={inputCls}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Opcional"
              />
            </div>
          </div>
        </div>

        {/* Cuerpo del formulario */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">

          {/* Capas y modelos */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Capas por color */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                  Capas por color
                </span>
                <span className="text-xs text-stone-500">
                  Total: <strong className="text-stone-800">{capasTotales}</strong>
                </span>
              </div>
              <div className="overflow-hidden rounded border border-stone-200">
                <table className="w-full divide-y divide-stone-200">
                  <thead className="bg-stone-50">
                    <tr>
                      <th className={`${th} text-left`}>Color</th>
                      <th className={thRight}>Capas</th>
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filas.map((f) => (
                      <tr key={f.id}>
                        <td className="p-1.5">
                          <input
                            list="colores-carga-capas"
                            className={inputCls}
                            value={f.color}
                            onChange={(e) => updateFila(f.id, { color: e.target.value })}
                            placeholder="Color"
                          />
                        </td>
                        <td className="p-1.5 text-right">
                          <input
                            type="number"
                            min={0}
                            className={numberInputCls}
                            value={f.capas || ''}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              updateFila(f.id, {
                                capas: Math.max(0, Math.round(Number(e.target.value) || 0)),
                              })
                            }
                            placeholder="0"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeFila(f.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-red-600"
                            title="Quitar"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modelos — tabla unificada mobile + desktop */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                  Modelos
                </span>
                <span className="text-xs text-stone-500">
                  {itemsValidos.length}{' '}
                  {itemsValidos.length === 1 ? 'modelo' : 'modelos'}
                </span>
              </div>
              <div className="overflow-x-auto rounded border border-stone-200">
                <table className="w-full min-w-[430px] divide-y divide-stone-200">
                  <thead className="bg-stone-50">
                    <tr>
                      <th className={`${th} text-left`}>Modelo</th>
                      <th className={thRight} title="Talles o moldes en tizada">Talles</th>
                      <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wide text-stone-400" title="Porcentaje de tela asignado al modelo">% tela</th>
                      <th className={thRight} title="Prendas = capas × talles">Prendas</th>
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {items.map((it) => {
                      const cantidad = Number(it.cantidad) || 0
                      const prendasItem = capasTotales * cantidad
                      const esValido = it.modeloNombre.trim() && cantidad > 0
                      return (
                        <tr key={it.id}>
                          <td className="p-1.5">
                            <input
                              list="modelos-carga-capas"
                              className={inputCls}
                              value={it.modeloNombre}
                              onChange={(e) => updateItemNombre(it.id, e.target.value)}
                              placeholder="Modelo"
                            />
                          </td>
                          <td className="p-1.5 text-right">
                            <input
                              type="number"
                              min={0}
                              className="h-10 w-14 rounded border border-stone-300 bg-white px-1 text-center text-sm font-semibold text-stone-900 focus:border-amber-600 focus:outline-none"
                              value={it.cantidad || ''}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) =>
                                updateItemCantidad(it.id, Number(e.target.value) || 0)
                              }
                              placeholder="1"
                            />
                          </td>
                          <td className="p-1.5 text-right">
                            <div className="inline-flex items-center gap-0.5 text-stone-500">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={0.1}
                                className="h-8 w-14 rounded border border-stone-200 bg-stone-50 px-1 text-center text-xs text-stone-600 focus:border-amber-500 focus:bg-white focus:outline-none disabled:bg-stone-100 disabled:text-stone-300"
                                value={esValido ? Number(it.porcentaje || 0) : ''}
                                onFocus={(e) => e.currentTarget.select()}
                                onChange={(e) =>
                                  updateItemPorcentaje(it.id, Number(e.target.value) || 0)
                                }
                                placeholder="0"
                                disabled={!esValido}
                                title="Porcentaje de tela para este modelo"
                              />
                              <span className="text-[11px] text-stone-400">%</span>
                            </div>
                          </td>
                          <td className={`${tdRight} font-semibold text-stone-700`}>
                            {prendasItem}
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => removeItem(it.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-red-600"
                              title="Quitar"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-1.5 text-[10px] text-stone-400 px-1">
                Escribí en la última fila para agregar más modelos.
              </div>
            </div>
          </div>

          {/* Telas y costos (colapsable, opcional) */}
          <details className="group rounded-lg border border-stone-200 bg-white">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
              <div className="flex items-center gap-2">
                <span className="text-stone-400 transition-transform group-open:rotate-90">
                  ▸
                </span>
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-700">
                  Telas y costos
                </span>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-500">
                  Opcional
                </span>
              </div>
              <span className="text-xs text-stone-500">
                {telasUsadas.length === 0 ? (
                  'Sin telas asignadas'
                ) : (
                  <>
                    {telasUsadas.length} {telasUsadas.length === 1 ? 'color' : 'colores'} ·{' '}
                    {formatRollos(rollosTotales)} {rollosTotales === 1 ? 'rollo' : 'rollos'} ·{' '}
                    <strong className="font-semibold text-stone-800">
                      <Money value={costoTotalTelas} />
                    </strong>
                    {telasConCambio.length > 0 && (
                      <span className="ml-1.5 font-medium text-amber-700">
                        · ↻ {telasConCambio.length} sin actualizar
                      </span>
                    )}
                  </>
                )}
              </span>
            </summary>

            <div className="space-y-2.5 border-t border-stone-200 p-3">
              {telasUsadas.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleActualizarPrecios}
                    disabled={actualizandoPrecios}
                    title="Consulta en Sheets el precio y el metraje actuales de cada lote"
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                      telasConCambio.length > 0
                        ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                    } disabled:cursor-wait disabled:opacity-60`}
                  >
                    {actualizandoPrecios
                      ? 'Consultando Sheets…'
                      : telasConCambio.length > 0
                        ? `↻ Actualizar precios (${telasConCambio.length})`
                        : '↻ Actualizar precios'}
                  </button>
                  <span className="text-[11px] text-stone-500">
                    Precios y metrajes según Sheets
                  </span>
                </div>
              )}
              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                <select
                  className={inputCls}
                  value={selectedRolloKey}
                  onChange={(e) => setSelectedRolloKey(e.target.value)}
                >
                  <option value="">Tela y color del stock</option>
                  {gruposStock.map((compra) => {
                    const telas = Array.from(
                      new Set(compra.opciones.map((op) => op.telaNombre)),
                    )
                    return (
                      <optgroup
                        key={compra.codigo}
                        label={`${telas.join(' / ')} · ${compra.codigo}`}
                      >
                        {compra.opciones.map((op) => (
                          <option key={op.key} value={op.key}>
                            {telas.length > 1 ? `${op.telaNombre} · ` : ''}
                            {op.colorNombre} · {formatRollos(op.rollosDisponibles)}{' '}
                            {op.rollosDisponibles === 1 ? 'rollo' : 'rollos'}
                          </option>
                        ))}
                      </optgroup>
                    )
                  })}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!selectedRolloKey}
                  onClick={agregarTelaDesdeStock}
                >
                  + Usar tela
                </Button>
              </div>

              {telasUsadas.length === 0 ? (
                <div className="rounded border border-dashed border-stone-200 px-3 py-2 text-center text-xs text-stone-400">
                  Sin telas asignadas. Podés guardar solo con capas y modelos.
                </div>
              ) : (
                <div className="space-y-2">
                  {gruposTelas.map((grupo) => {
                    const rollosGrupo = grupo.telas.reduce(
                      (a, t) => a + (Number(t.rollosUsados) || 0),
                      0,
                    )
                    const costoGrupo = grupo.telas.reduce(
                      (a, t) => a + (Number(t.costoUsado) || 0),
                      0,
                    )
                    return (
                      <div
                        key={grupo.key}
                        className="rounded-lg border border-stone-200 bg-stone-50/70 p-2"
                        title={`${grupo.proveedorNombre} · ${grupo.compraFecha}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-stone-900">
                              {grupo.telaNombre}
                            </span>
                            <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-stone-500 ring-1 ring-stone-200">
                              {grupo.compraCodigo}
                            </span>
                          </div>
                          <span className="text-[11px] text-stone-500">
                            Stock:{' '}
                            <strong className="text-stone-700">
                              {formatRollos(
                                grupo.telas.reduce(
                                  (a, t) => a + (Number(t.rollosDisponibles) || 0),
                                  0,
                                ),
                              )}{' '}
                              rollos disp.
                            </strong>{' '}
                            · Usando: <strong className="text-amber-800">{formatRollos(rollosGrupo)}</strong>
                            {' '}· Subtotal:{' '}
                            <strong className="font-semibold text-stone-800">
                              <Money value={costoGrupo} />
                            </strong>
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {grupo.telas.map((tela) => {
                            const quedan = tela.rollosDisponibles - tela.rollosUsados
                            const esTodo = tela.rollosUsados >= tela.rollosDisponibles
                            return (
                              <div key={tela.id} className="flex flex-col items-start gap-0.5">
                                <div className="flex items-center gap-1.5 rounded-full border border-stone-200 bg-white py-1 pl-2.5 pr-1.5 shadow-sm">
                                <span
                                  className={`h-2.5 w-2.5 shrink-0 rounded-full border border-stone-300 ${COLOR_SWATCH[tela.colorNombre] ?? 'bg-stone-200'
                                    }`}
                                />
                                <span className="text-xs font-semibold text-stone-800">
                                  {tela.colorNombre}
                                </span>
                                <div className="flex items-center gap-1 bg-stone-100/80 rounded-lg p-0.5 border border-stone-200">
                                                                    <button
                                    type="button"
                                    disabled={tela.rollosUsados <= 0}
                                    onClick={() => updateTelaRollos(tela.id, Math.max(0, redondearRollos(tela.rollosUsados - 0.5)))}
                                    className="h-7 w-7 flex items-center justify-center rounded bg-white text-stone-700 font-bold hover:bg-stone-50 disabled:opacity-30 disabled:cursor-not-allowed shadow-xs text-xs"
                                    title="Restar 0,5 rollo"
                                  >
                                    −
                                  </button>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    className="h-7 w-11 rounded border border-stone-300 bg-white px-1 text-center text-xs font-bold text-stone-900 focus:border-amber-600 focus:outline-none"
                                    value={
                                      rollosEdit[tela.id] ??
                                      (tela.rollosUsados === 0 ? '' : formatRollos(tela.rollosUsados))
                                    }
                                    onFocus={(e) => {
                                      e.currentTarget.select()
                                      setRollosEdit((prev) => ({
                                        ...prev,
                                        [tela.id]:
                                          tela.rollosUsados === 0
                                            ? ''
                                            : String(redondearRollos(tela.rollosUsados)),
                                      }))
                                    }}
                                    onChange={(e) => {
                                      const raw = e.target.value
                                      setRollosEdit((prev) => ({ ...prev, [tela.id]: raw }))
                                      if (raw.trim() === '' || /[.,]$/.test(raw.trim())) return
                                      updateTelaRollos(tela.id, raw)
                                    }}
                                    onBlur={() => {
                                      setRollosEdit((prev) => {
                                        const next = { ...prev }
                                        delete next[tela.id]
                                        return next
                                      })
                                      if (!tela.rollosUsados || tela.rollosUsados < 0) {
                                        updateTelaRollos(tela.id, 0)
                                      } else if (tela.rollosUsados > tela.rollosDisponibles) {
                                        updateTelaRollos(tela.id, tela.rollosDisponibles)
                                      }
                                    }}
                                    title={`Rollos a usar (decimales libres). Máx. ${formatRollos(tela.rollosDisponibles)} disponibles`}
                                  />
                                                                    <button
                                    type="button"
                                    disabled={tela.rollosUsados >= tela.rollosDisponibles}
                                    onClick={() => updateTelaRollos(tela.id, Math.min(tela.rollosDisponibles, redondearRollos(tela.rollosUsados + 0.5)))}
                                    className="h-7 w-7 flex items-center justify-center rounded bg-white text-stone-700 font-bold hover:bg-stone-50 disabled:opacity-30 disabled:cursor-not-allowed shadow-xs text-xs"
                                    title="Sumar 0,5 rollo"
                                  >
                                    +
                                  </button>
                                  <span className="text-[10px] font-semibold text-stone-600 px-1">
                                    / {formatRollos(tela.rollosDisponibles)}
                                  </span>
                                </div>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${esTodo
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-stone-100 text-stone-600'
                                    }`}
                                >
                                  {esTodo ? 'Todo' : `Quedan ${formatRollos(quedan)}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeTela(tela.id)}
                                  className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] text-stone-400 hover:bg-stone-100 hover:text-red-600"
                                  title="Quitar tela"
                                >
                                  ✕
                                </button>
                                </div>
                                <span className="pl-1 text-[10px] text-stone-500">
                                  {formatCantidad(Number(tela.cantidadUsada) || 0, tela.unidad)} usados ·{' '}
                                  <Money value={tela.precioUnitario} />/{tela.unidad === 'METRO' ? 'm' : 'kg'} ·{' '}
                                  <strong className="font-semibold text-stone-700">
                                    <Money value={tela.costoUsado} />
                                  </strong>
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </details>

          <datalist id="colores-carga-capas">
            {mockColores.map((c) => (
              <option key={c.id} value={c.nombre} />
            ))}
          </datalist>

          <datalist id="modelos-carga-capas">
            {mockModelos.map((m) => (
              <option key={m.id} value={m.nombre} />
            ))}
          </datalist>
        </div>

        {saveError && (
          <div className="mx-4 mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            {saveError}
          </div>
        )}

        {/* Pie con totales y botones */}
        <div className="flex flex-col items-stretch justify-between gap-3 border-t border-stone-200 bg-white px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <span>
              Capas: <strong className="text-stone-900">{capasTotales}</strong>
            </span>
            <span className="text-stone-300">|</span>
            <span>
              Modelos: <strong className="text-stone-900">{itemsValidos.length}</strong>
            </span>
            <span className="text-stone-300">|</span>
            <span>
              Prendas: <strong className="text-stone-900">{prendasTotales}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button className="flex-1 sm:flex-none" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              className="flex-1 sm:flex-none"
              disabled={!puedeGuardar || guardando}
              onClick={handleSave}
            >
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
