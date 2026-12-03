import { descargarCsv } from '../../utils/export'
import { hoyISO } from '../../utils/format'
import type { StockGeneralTela } from './pages/ResumenPage'

export function exportarStockPosCsv(stock: StockGeneralTela[]) {
  const filas = stock.flatMap((tela) =>
    (tela.coloresDisponibles.length > 0
      ? tela.coloresDisponibles
      : [{
          colorId: '',
          colorNombre: 'SIN COLOR',
          disponibleCantidad: 0,
          disponibleRollos: 0,
        }]
    ).map((color) => {
      const sku = `${tela.telaNombre}-${color.colorNombre}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toUpperCase()

      const totalDisp = tela.disponibleCantidad || 0
      const valorizado = totalDisp > 0
        ? (Number(color.disponibleCantidad) / totalDisp) * (Number(tela.valorizadoPesos) || 0)
        : 0

      return {
        sku,
        tela: tela.telaNombre,
        variante_color: color.colorNombre,
        unidad: tela.unidad,
        stock_disponible: Number(color.disponibleCantidad) || 0,
        rollos_disponibles: Number(color.disponibleRollos) || 0,
        valorizado_ars: Math.round(valorizado),
        estado_stock: tela.info.label,
      }
    }),
  )

  descargarCsv(`edhen-pos-stock-telas-${hoyISO()}.csv`, filas)
}
