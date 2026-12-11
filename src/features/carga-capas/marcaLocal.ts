export interface MarcaLocal {
  direccion: string
  galeria: string
  redes: string[]
}

export const MARCA_LOCAL_DEFAULT: MarcaLocal = {
  direccion: 'Av. Corrientes 1234, CABA',
  galeria: 'Galería Bond Street · Local 12',
  redes: ['Instagram @edhen', 'WhatsApp +54 9 11 5555 5555'],
}

const STORAGE_KEY = 'edhen_erp_marca_local'

function normalizar(marca: Partial<MarcaLocal> | null | undefined): MarcaLocal {
  return {
    direccion:
      typeof marca?.direccion === 'string'
        ? marca.direccion.trim()
        : MARCA_LOCAL_DEFAULT.direccion,
    galeria:
      typeof marca?.galeria === 'string' ? marca.galeria.trim() : MARCA_LOCAL_DEFAULT.galeria,
    redes: Array.isArray(marca?.redes)
      ? marca.redes.map((red) => String(red).trim()).filter(Boolean)
      : [...MARCA_LOCAL_DEFAULT.redes],
  }
}

export function getMarcaLocal(): MarcaLocal {
  if (typeof window === 'undefined') return { ...MARCA_LOCAL_DEFAULT }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...MARCA_LOCAL_DEFAULT }
    return normalizar(JSON.parse(raw))
  } catch {
    return { ...MARCA_LOCAL_DEFAULT }
  }
}

export function saveMarcaLocal(marca: MarcaLocal) {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizar(marca)))
}
