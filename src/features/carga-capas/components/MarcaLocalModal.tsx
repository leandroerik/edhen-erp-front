import { useState } from 'react'
import { Button } from '../../../shared/components/Button'
import {
  MARCA_LOCAL_DEFAULT,
  getMarcaLocal,
  saveMarcaLocal,
} from '../marcaLocal'

interface Props {
  onClose: () => void
}

const inputClass =
  'h-9 w-full rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-600 focus:outline-none'

export function MarcaLocalModal({ onClose }: Props) {
  const inicial = getMarcaLocal()
  const [direccion, setDireccion] = useState(inicial.direccion)
  const [galeria, setGaleria] = useState(inicial.galeria)
  const [redes, setRedes] = useState(inicial.redes.join('\n'))

  const handleGuardar = () => {
    saveMarcaLocal({
      direccion: direccion.trim(),
      galeria: galeria.trim(),
      redes: redes
        .split('\n')
        .map((linea) => linea.trim())
        .filter(Boolean),
    })
    onClose()
  }

  const handleRestablecer = () => {
    setDireccion(MARCA_LOCAL_DEFAULT.direccion)
    setGaleria(MARCA_LOCAL_DEFAULT.galeria)
    setRedes(MARCA_LOCAL_DEFAULT.redes.join('\n'))
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[90vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-h-[85vh] sm:max-w-md sm:rounded-lg">
        <div className="flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-stone-900">Datos del local</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Se muestran en el encabezado del remito que compartís.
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

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-stone-600">Dirección</span>
            <input
              className={inputClass}
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Av. Corrientes 1234, CABA"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-stone-600">Galería / local</span>
            <input
              className={inputClass}
              value={galeria}
              onChange={(e) => setGaleria(e.target.value)}
              placeholder="Galería Bond Street · Local 12"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-stone-600">
              Redes sociales
            </span>
            <textarea
              className="min-h-[76px] w-full resize-y rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-amber-600 focus:outline-none"
              value={redes}
              onChange={(e) => setRedes(e.target.value)}
              placeholder={'Instagram @edhen\nWhatsApp +54 9 11 5555 5555'}
            />
            <span className="mt-1 block text-[11px] text-stone-400">Una por línea.</span>
          </label>
        </div>

        <div className="flex flex-col gap-2 border-t border-stone-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={handleRestablecer}
            className="text-left text-xs font-medium text-stone-500 hover:text-stone-800 hover:underline"
          >
            Restablecer
          </button>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1 sm:flex-none" onClick={onClose}>
              Cancelar
            </Button>
            <Button className="flex-1 sm:flex-none" onClick={handleGuardar}>
              Guardar
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
