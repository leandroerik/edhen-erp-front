import { descargarCsv } from '../../utils/export'
import { hoyISO } from '../../utils/format'
import type { Articulo } from '../../types'

function coloresDeArticulo(articulo: Articulo): string[] {
  const colores = (articulo.telas || [])
    .map((t) => String(t.colorNombre || '').trim())
    .filter(Boolean)
  return colores.length > 0 ? Array.from(new Set(colores)) : ['SIN COLOR']
}

function repartirStock(total: number, partes: number): number[] {
  if (partes <= 0) return []
  const base = Math.floor(total / partes)
  let resto = total - base * partes
  return Array.from({ length: partes }, () => {
    const extra = resto > 0 ? 1 : 0
    if (resto > 0) resto -= 1
    return base + extra
  })
}

export function exportarArticulosPosCsv(articulos: Articulo[], talles: string[] = ['UNICO']) {
  const tallesLimpios = talles.map((t) => String(t).trim()).filter(Boolean)
  const tallesFinal = tallesLimpios.length > 0 ? tallesLimpios : ['UNICO']

  const filas = articulos.flatMap((articulo) => {
    const colores = coloresDeArticulo(articulo)
    const stockTotal = Math.max(0, Math.round(Number(articulo.cantidadPrendas) || 0))
    const precio = Number(articulo.precioVenta) || 0
    const nombre = String(articulo.nombre || articulo.descripcion || '').trim()
    const stocksPorTalle = repartirStock(stockTotal, tallesFinal.length)

    return colores.flatMap((color) =>
      tallesFinal.map((talle, idx) => {
        const sku = `${articulo.codigoArticulo}-${color}-${talle}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .toUpperCase()

        return {
          sku,
          codigo_articulo: articulo.codigoArticulo || '',
          nombre_producto: nombre,
          color,
          talle,
          stock: stocksPorTalle[idx] ?? 0,
          precio,
        }
      }),
    )
  })

  descargarCsv(`edhen-pos-articulos-${hoyISO()}.csv`, filas)
}
