import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Pagination } from '../../../shared/components/Pagination'
import { TelaTag } from '../../../shared/components/TelaTag'
import { formatDate } from '../../../utils/format'
import { siguienteCodigo, siguienteId } from '../../../utils/codigos'
import { ordenarPorCodigoDesc } from '../../../utils/orden'
import { telasUnicas } from '../../../utils/telas'
import { useErpStore } from '../../../data/erpStore'
import type { Encimada } from '../../../types'
import { EncimadaModal } from '../components/EncimadaModal'
import { EncimadaDetalleModal } from '../components/EncimadaDetalleModal'

const th = 'px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-stone-500'
const thRight = `${th} text-right`
const td = 'px-4 py-2.5 text-sm text-stone-900'
const tdRight = `${td} text-right tabular-nums`

function totales(encimada: Encimada) {
  const capas = encimada.cargas.reduce((a, c) => a + c.capas, 0)
  const prendas = capas * encimada.items.reduce((a, i) => a + i.cantidad, 0)
  return { capas, prendas }
}

function telasDeEncimada(encimada: Encimada) {
  const fuente = encimada.telasUsadas.length > 0 ? encimada.telasUsadas : encimada.cargas
  return telasUnicas(fuente)
}

export function CargaCapasPage() {
  const { encimadas, articulos, saveEncimada, deleteEncimada } = useErpStore()
  const [searchParams, setSearchParams] = useSearchParams()
  const encimadaParam = searchParams.get('encimada')
  const [open, setOpen] = useState(false)
  const [viewing, setViewing] = useState<Encimada | null>(null)
  const [editing, setEditing] = useState<Encimada | null>(null)
  const [telasSeleccionadas, setTelasSeleccionadas] = useState<string[]>([])
  const [pagina, setPagina] = useState(1)
  const filasPorPagina = 10
  const nextCodigo = siguienteCodigo(
    'ENC',
    encimadas.map((e) => e.codigo),
  )
  const nextId = siguienteId(
    'enc',
    encimadas.map((e) => e.id),
  )

  // Código más alto primero (ENC-0036, ENC-0035, ...)
  const encimadasOrdenadas = useMemo(
    () => ordenarPorCodigoDesc(encimadas, (e) => e.codigo),
    [encimadas],
  )

  const clavesTelas = useMemo(
    () =>
      new Set(telasSeleccionadas.map((n) => n.trim().toLowerCase()).filter(Boolean)),
    [telasSeleccionadas],
  )

  const esTelaActiva = (nombre: string) => clavesTelas.has(nombre.trim().toLowerCase())

  // Multi-selección: se muestran las encimadas que usan ALGUNA de las telas elegidas.
  const toggleTela = (nombre: string) => {
    const key = nombre.trim().toLowerCase()
    if (!key) return
    setTelasSeleccionadas((prev) =>
      prev.some((n) => n.trim().toLowerCase() === key)
        ? prev.filter((n) => n.trim().toLowerCase() !== key)
        : [...prev, nombre.trim()],
    )
    setPagina(1)
  }

  const limpiarFiltros = () => {
    setTelasSeleccionadas([])
    setPagina(1)
  }

  const encimadasFiltradas = useMemo(() => {
    if (clavesTelas.size === 0) return encimadasOrdenadas
    return encimadasOrdenadas.filter((encimada) =>
      telasDeEncimada(encimada).some((tela) =>
        clavesTelas.has(tela.telaNombre.trim().toLowerCase()),
      ),
    )
  }, [encimadasOrdenadas, clavesTelas])

  const totalPaginas = Math.max(1, Math.ceil(encimadasFiltradas.length / filasPorPagina))
  const paginaActual = Math.min(Math.max(1, pagina), totalPaginas)
  const encimadasPaginadas = useMemo(() => {
    const inicio = (paginaActual - 1) * filasPorPagina
    return encimadasFiltradas.slice(inicio, inicio + filasPorPagina)
  }, [encimadasFiltradas, paginaActual, filasPorPagina])

  const cambiarPagina = (nuevaPagina: number) => {
    setPagina(nuevaPagina)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!encimadaParam) return
    const encimada = encimadas.find(
      (item) => item.id === encimadaParam || item.codigo === encimadaParam,
    )
    if (encimada) setViewing(encimada)
  }, [encimadaParam, encimadas])

  const cerrarDetalle = () => {
    setViewing(null)
    if (!searchParams.has('encimada')) return
    const siguientes = new URLSearchParams(searchParams)
    siguientes.delete('encimada')
    setSearchParams(siguientes, { replace: true })
  }

  const handleEliminar = (encimada: Encimada) => {
    const vinculados = articulos.filter((a) => a.encimadaId === encimada.id).length
    const extra = vinculados
      ? ` Los ${vinculados} ${vinculados === 1 ? 'artículo generado' : 'artículos generados'} desde ella se mantienen.`
      : ''
    if (
      !window.confirm(
        `¿Eliminar la encimada ${encimada.codigo}? Se liberan los rollos usados.${extra} Las encimadas posteriores se renumeran para mantener la secuencia.`,
      )
    ) {
      return
    }
    deleteEncimada(encimada.id)
    if (viewing?.id === encimada.id) cerrarDetalle()
    if (editing?.id === encimada.id) setEditing(null)
  }

  const abrirNueva = () => {
    setEditing(null)
    setOpen(true)
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-stone-900 sm:text-2xl">Carga de capas</h1>
          <p className="mt-0.5 hidden text-xs text-stone-500 sm:block sm:text-sm">
            Cargá capas por color y definí la cantidad de prendas por tizada.
          </p>
        </div>
        <button
          type="button"
          title="Nueva encimada"
          aria-label="Nueva encimada"
          onClick={abrirNueva}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-amber-700 px-3 text-lg font-medium text-white transition-colors hover:bg-amber-800 sm:px-4 sm:text-sm"
        >
          <span className="sm:hidden">+</span>
          <span className="hidden sm:inline">+ Nueva encimada</span>
        </button>
      </div>

      {/* Aparece recién al tocar una tela: muestra solo las seleccionadas para quitarlas fácil */}
      {telasSeleccionadas.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
            Telas
          </span>
          {telasSeleccionadas.map((nombre) => (
            <button
              key={nombre.trim().toLowerCase()}
              type="button"
              title={`Quitar ${nombre} del filtro`}
              onClick={() => toggleTela(nombre)}
              className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-200"
            >
              {nombre}
              <span className="text-[10px]">✕</span>
            </button>
          ))}
          <button
            type="button"
            onClick={limpiarFiltros}
            className="ml-auto text-xs font-medium text-amber-700 hover:text-amber-900 hover:underline"
          >
            Limpiar ✕
          </button>
        </div>
      )}

      {/* Vista Mobile: Tarjetas compactas */}
      <div className="mt-4 space-y-3 sm:hidden">
        {encimadasFiltradas.length === 0 ? (
          <div className="rounded-lg border border-stone-200 bg-white p-6 text-center text-sm text-stone-400">
            {encimadasOrdenadas.length === 0
              ? 'No hay encimadas cargadas.'
              : 'Ninguna encimada usa las telas seleccionadas.'}
          </div>
        ) : (
              encimadasPaginadas.map((encimada) => {
            const t = totales(encimada)
            const items = encimada.items.filter((i) => i.modeloNombre.trim())
            const telas = telasDeEncimada(encimada)

            return (
              <div
                key={encimada.id}
                onClick={() => setViewing(encimada)}
                className="cursor-pointer rounded-lg border border-stone-200 bg-white p-3.5 shadow-sm active:bg-stone-50 transition-colors"
              >
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">{encimada.codigo}</span>
                    <span className="shrink-0 text-xs text-stone-500">
                      {formatDate(encimada.fecha)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleEliminar(encimada)
                    }}
                    className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                  >
                    Eliminar
                  </button>
                </div>

                {telas.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {telas.map((tela) => (
                      <TelaTag
                        key={tela.key}
                        telaNombre={tela.telaNombre}
                        compact
                        active={esTelaActiva(tela.telaNombre)}
                        onClick={() => toggleTela(tela.telaNombre)}
                      />
                    ))}
                  </div>
                )}

                <div className="mt-2 space-y-1 text-xs text-stone-600">
                  {items.length === 0 ? (
                    <div className="text-stone-400">Sin modelos cargados.</div>
                  ) : (
                    items.map((item) => (
                      <div key={item.id} className="flex items-baseline justify-between gap-3">
                        <span className="font-medium text-stone-700">{item.modeloNombre}</span>
                        <span className="shrink-0 tabular-nums text-stone-500">
                          {t.capas} capas × {item.cantidad} ={' '}
                          <strong className="text-stone-800">
                            {t.capas * (Number(item.cantidad) || 0)}
                          </strong>{' '}
                          prendas
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between rounded bg-stone-50 px-2.5 py-1.5 text-xs">
                  <span className="text-stone-500">
                    Capas totales: <strong className="text-stone-800">{t.capas}</strong>
                  </span>
                  <span className="text-stone-500">
                    Total prendas: <strong className="text-stone-900">{t.prendas}</strong>
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Vista Escritorio: Tabla completa */}
      <div className="mt-4 hidden sm:block overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="w-full divide-y divide-stone-200">
          <thead className="bg-stone-50">
            <tr>
              <th className={`${th} text-left`}>Encimada</th>
              <th className={`${th} text-left`}>Telas usadas</th>
              <th className={thRight}>Capas</th>
              <th className={`${th} text-left`}>Modelos / capas por modelo</th>
              <th className={thRight}>Total prendas</th>
              <th className={`${th} text-right`}>Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {encimadasFiltradas.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-stone-400">
                  {encimadasOrdenadas.length === 0
                    ? 'No hay encimadas cargadas.'
                    : 'Ninguna encimada usa las telas seleccionadas.'}
                </td>
              </tr>
            ) : (
          encimadasPaginadas.map((encimada) => {
                const t = totales(encimada)
                const items = encimada.items.filter((i) => i.modeloNombre.trim())
                const telas = telasDeEncimada(encimada)
                return (
                  <tr
                    key={encimada.id}
                    onClick={() => setViewing(encimada)}
                    className="cursor-pointer hover:bg-stone-50"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-baseline gap-2 whitespace-nowrap">
                        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">{encimada.codigo}</span>
                        <span className="text-xs text-stone-500">{formatDate(encimada.fecha)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {telas.length > 0 ? (
                        <div className="flex max-w-[16rem] flex-wrap gap-1">
                          {telas.map((tela) => (
                            <TelaTag
                              key={tela.key}
                              telaNombre={tela.telaNombre}
                              active={esTelaActiva(tela.telaNombre)}
                              onClick={() => toggleTela(tela.telaNombre)}
                            />
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-stone-400">Sin telas</span>
                      )}
                    </td>
                    <td className={`${tdRight} font-semibold`}>{t.capas}</td>
                    <td className="px-4 py-2.5">
                      {items.length === 0 ? (
                        <span className="text-xs text-stone-400">Sin modelos</span>
                      ) : (
                        <div className="space-y-1">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-baseline justify-between gap-4 text-xs"
                            >
                              <span className="min-w-0 truncate font-medium text-stone-800">
                                {item.modeloNombre}
                              </span>
                              <span className="shrink-0 tabular-nums text-stone-500">
                                {t.capas} capas × {item.cantidad} ={' '}
                                <strong className="text-stone-900">
                                  {t.capas * (Number(item.cantidad) || 0)}
                                </strong>{' '}
                                prendas
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className={`${tdRight} font-semibold text-stone-900`}>{t.prendas}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div
                        className="flex items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setEditing(encimada)}
                          className="rounded px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEliminar(encimada)}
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

      <div className="mt-3">
        <Pagination
          page={paginaActual}
          pageSize={filasPorPagina}
          totalItems={encimadasFiltradas.length}
          onPageChange={cambiarPagina}
          itemLabel="encimadas"
        />
      </div>

      {viewing && (
        <EncimadaDetalleModal
          encimada={viewing}
          onClose={cerrarDetalle}
          onEdit={() => {
            const enc = viewing
            cerrarDetalle()
            setEditing(enc)
          }}
          onDelete={() => handleEliminar(viewing)}
        />
      )}

      {open && (
        <EncimadaModal
          idSugerido={nextId}
          codigoSugerido={nextCodigo}
          onClose={() => setOpen(false)}
          onSave={saveEncimada}
        />
      )}

      {editing && (
        <EncimadaModal
          encimada={editing}
          codigoSugerido={editing.codigo}
          onClose={() => setEditing(null)}
          onSave={saveEncimada}
        />
      )}
    </div>
  )
}
