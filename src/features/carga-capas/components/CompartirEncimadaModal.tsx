import { useMemo, useState } from 'react'
import { Button } from '../../../shared/components/Button'
import type { Encimada } from '../../../types'
import { compartirRemitoEncimada, construirResumenEncimada } from '../resumenEncimada'
import { MarcaLocalModal } from './MarcaLocalModal'

interface Props {
  encimada: Encimada
  onClose: () => void
}

export function CompartirEncimadaModal({ encimada, onClose }: Props) {
  const modelos = useMemo(() => {
    const resumen = construirResumenEncimada(encimada)
    const mapa = new Map<string, { nombre: string; prendas: number; talles: number }>()
    for (const modelo of resumen.modelos) {
      const actual = mapa.get(modelo.nombre)
      if (actual) {
        actual.prendas += modelo.prendas
        actual.talles += modelo.talles
      } else {
        mapa.set(modelo.nombre, {
          nombre: modelo.nombre,
          prendas: modelo.prendas,
          talles: modelo.talles,
        })
      }
    }
    return Array.from(mapa.values())
  }, [encimada])

  const [seleccion, setSeleccion] = useState<string[]>(() =>
    modelos.map((modelo) => modelo.nombre),
  )
  const [compartiendo, setCompartiendo] = useState(false)
  const [editorAbierto, setEditorAbierto] = useState(false)
  const [aviso, setAviso] = useState<{ texto: string; tono: 'ok' | 'error' } | null>(null)

  const seleccionadas = new Set(seleccion)
  const todos = modelos.length > 0 && seleccion.length === modelos.length
  const prendasSeleccionadas = modelos
    .filter((modelo) => seleccionadas.has(modelo.nombre))
    .reduce((a, modelo) => a + modelo.prendas, 0)

  const toggle = (nombre: string) => {
    setAviso(null)
    setSeleccion((prev) =>
      prev.includes(nombre) ? prev.filter((item) => item !== nombre) : [...prev, nombre],
    )
  }

  const handleCompartir = async () => {
    if (compartiendo || seleccion.length === 0) return
    setCompartiendo(true)
    setAviso(null)
    try {
      const resultado = await compartirRemitoEncimada(
        encimada,
        todos ? undefined : seleccion,
      )
      if (resultado === 'compartido') setAviso({ texto: 'Remito compartido', tono: 'ok' })
      else if (resultado === 'descargado') setAviso({ texto: 'Imagen descargada', tono: 'ok' })
    } catch {
      setAviso({ texto: 'No se pudo generar la imagen', tono: 'error' })
    } finally {
      setCompartiendo(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[90vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-h-[85vh] sm:max-w-md sm:rounded-lg">
        <div className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-stone-900">Compartir remito</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Elegí los modelos que querés incluir en la imagen.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <button
            type="button"
            onClick={() => setEditorAbierto(true)}
            className="mb-3 inline-flex items-center rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
          >
            Editar datos del local
          </button>

          {modelos.length === 0 ? (
            <div className="rounded-lg border border-dashed border-stone-200 px-3 py-6 text-center text-xs text-stone-400">
              No hay modelos cargados para compartir.
            </div>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  Modelos
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAviso(null)
                    setSeleccion(todos ? [] : modelos.map((modelo) => modelo.nombre))
                  }}
                  className="text-xs font-medium text-amber-700 hover:text-amber-900 hover:underline"
                >
                  {todos ? 'Quitar todos' : 'Seleccionar todos'}
                </button>
              </div>

              <div className="divide-y divide-stone-100 overflow-hidden rounded-lg border border-stone-200">
                {modelos.map((modelo) => {
                  const activo = seleccionadas.has(modelo.nombre)
                  return (
                    <label
                      key={modelo.nombre}
                      className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-stone-50"
                    >
                      <input
                        type="checkbox"
                        checked={activo}
                        onChange={() => toggle(modelo.nombre)}
                        className="h-4 w-4 shrink-0 rounded border-stone-300 accent-amber-700"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-stone-900">
                          {modelo.nombre}
                        </span>
                        <span className="block text-[11px] text-stone-500">
                          {modelo.talles} {modelo.talles === 1 ? 'talle' : 'talles'} por capa
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-stone-900">
                        {modelo.prendas}
                      </span>
                    </label>
                  )
                })}
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
                <span>
                  {seleccion.length} de {modelos.length} modelos
                </span>
                <span className="font-semibold text-stone-900">
                  {prendasSeleccionadas} prendas
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-stone-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <span
            role="status"
            className={`text-[11px] ${
              aviso?.tono === 'error'
                ? 'font-medium text-red-700'
                : aviso?.tono === 'ok'
                  ? 'font-medium text-emerald-700'
                  : 'text-stone-500'
            }`}
          >
            {aviso?.texto ?? (todos ? 'Se comparte la encimada completa' : 'Se comparte solo lo elegido')}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1 sm:flex-none" onClick={onClose}>
              Cerrar
            </Button>
            <Button
              className="flex-1 sm:flex-none"
              onClick={handleCompartir}
              disabled={compartiendo || seleccion.length === 0}
            >
              {compartiendo ? 'Generando…' : 'Compartir'}
            </Button>
          </div>
        </div>
      </div>
      {editorAbierto && <MarcaLocalModal onClose={() => setEditorAbierto(false)} />}
    </div>
  )
}
