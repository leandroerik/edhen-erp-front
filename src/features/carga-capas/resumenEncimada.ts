import type { Encimada } from '../../types'
import { formatDate } from '../../utils/format'

export interface ColorResumen {
  nombre: string
  capas: number
  prendas: number
}

export interface ModeloResumen {
  nombre: string
  talles: number
  prendas: number
  porColor: Record<string, number>
}

export interface ResumenEncimada {
  codigo: string
  fecha: string
  estado: string
  capas: number
  prendas: number
  colores: ColorResumen[]
  modelos: ModeloResumen[]
}

export function construirResumenEncimada(encimada: Encimada): ResumenEncimada {
  const mapa = new Map<string, { nombre: string; capas: number }>()
  for (const carga of encimada.cargas) {
    const nombre = (carga.colorNombre || '').trim()
    const capas = Number(carga.capas) || 0
    if (!nombre || capas <= 0) continue
    const key = nombre.toLowerCase()
    const actual = mapa.get(key)
    if (actual) actual.capas += capas
    else mapa.set(key, { nombre, capas })
  }

  const coloresBase = Array.from(mapa.entries()).map(([key, color]) => ({ key, ...color }))
  const items = encimada.items.filter(
    (item) => item.modeloNombre.trim() && Number(item.cantidad) > 0,
  )

  const capas = coloresBase.reduce((a, c) => a + c.capas, 0)
  const tallesPorCapa = items.reduce((a, i) => a + Number(i.cantidad), 0)
  const prendas = capas * tallesPorCapa

  const colores: ColorResumen[] = coloresBase.map((color) => ({
    nombre: color.nombre,
    capas: color.capas,
    prendas: color.capas * tallesPorCapa,
  }))

  const modelos: ModeloResumen[] = items.map((item) => {
    const cantidad = Number(item.cantidad) || 0
    const porColor: Record<string, number> = {}
    for (const color of coloresBase) porColor[color.key] = color.capas * cantidad
    return {
      nombre: item.modeloNombre.trim(),
      talles: cantidad,
      prendas: capas * cantidad,
      porColor,
    }
  })

  return {
    codigo: encimada.codigo,
    fecha: formatDate(encimada.fecha),
    estado: encimada.estado === 'CERRADA' ? 'Cerrada' : 'En corte',
    capas,
    prendas,
    colores,
    modelos,
  }
}

const ESCALA = 2
const ANCHO = 1000
const PADDING = 44
const FUENTE = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif'
const TINTA = '#1c1917'
const TINTA_SUAVE = '#78716c'
const SUAVE = '#64748b'
const ACENTO = '#b45309'
const MODELO_TINTA = '#3730a3'
const MODELO_BARRA = '#4338ca'
const CARD_FONDO = '#f7f8ff'
const CARD_BORDE = '#c7d2fe'
const CARD_SEPARADOR = '#e0e7ff'

const COLOR_HEX: Record<string, string> = {
  Negro: '#1c1917',
  Blanco: '#ffffff',
  Crudo: '#fef3c7',
  Azul: '#2563eb',
  Beige: '#fde68a',
  Rojo: '#dc2626',
  Verde: '#059669',
  Gris: '#a8a29e',
  Camel: '#b45309',
  Marino: '#1e3a8a',
  Rosa: '#f9a8d4',
  Celeste: '#7dd3fc',
  Terracota: '#c2410c',
}

function numero(valor: number): string {
  return new Intl.NumberFormat('es-AR').format(Math.round(valor))
}

function ajustarTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  max: number,
  fuente: string,
): string {
  ctx.font = fuente
  if (ctx.measureText(texto).width <= max) return texto
  let recorte = texto
  while (recorte.length > 1 && ctx.measureText(`${recorte}…`).width > max) {
    recorte = recorte.slice(0, -1)
  }
  return `${recorte}…`
}

function envolverTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  fuente: string,
  max: number,
  maxLineas: number,
): string[] {
  ctx.font = fuente
  const palabras = texto.split(/\s+/).filter(Boolean)
  const lineas: string[] = []
  let actual = ''
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra
    if (ctx.measureText(prueba).width <= max) {
      actual = prueba
    } else {
      if (actual) lineas.push(actual)
      actual = palabra
    }
  }
  if (actual) lineas.push(actual)
  if (lineas.length === 0) return ['']
  if (lineas.length > maxLineas) {
    lineas.length = maxLineas
    lineas[maxLineas - 1] = `${lineas[maxLineas - 1]}…`
  }
  return lineas.map((linea) => ajustarTexto(ctx, linea, max, fuente))
}

function rectRedondeado(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radio = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radio, y)
  ctx.arcTo(x + w, y, x + w, y + h, radio)
  ctx.arcTo(x + w, y + h, x, y + h, radio)
  ctx.arcTo(x, y + h, x, y, radio)
  ctx.arcTo(x, y, x + w, y, radio)
  ctx.closePath()
}

function dibujarPunto(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  color: string,
) {
  ctx.beginPath()
  ctx.arc(cx, cy, radio, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1
  ctx.stroke()
}

export async function generarResumenEncimadaPng(encimada: Encimada): Promise<Blob> {
  const data = construirResumenEncimada(encimada)

  const ancho = ANCHO
  const anchoContenido = ancho - PADDING * 2
  const x = PADDING
  const cardPad = 22

  const altoLienzo =
    PADDING * 2 +
    260 +
    data.modelos.reduce((a, modelo) => {
      const colores = data.colores.filter(
        (color) => (modelo.porColor[color.nombre.toLowerCase()] ?? 0) > 0,
      )
      return a + 88 + colores.length * 30 + 16
    }, 0) +
    200

  const lienzo = document.createElement('canvas')
  lienzo.width = ancho * ESCALA
  lienzo.height = altoLienzo * ESCALA
  const ctx = lienzo.getContext('2d')
  if (!ctx) throw new Error('No se pudo crear el lienzo')

  ctx.scale(ESCALA, ESCALA)
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ancho, altoLienzo)

  const lienzoY = PADDING

  ctx.textAlign = 'left'
  ctx.fillStyle = ACENTO
  ctx.font = `700 13px ${FUENTE}`
  ctx.fillText(data.codigo, x, lienzoY + 10)
  ctx.textAlign = 'right'
  ctx.fillStyle = TINTA_SUAVE
  ctx.font = `400 13px ${FUENTE}`
  ctx.fillText(`${data.fecha} · ${data.estado}`, x + anchoContenido, lienzoY + 10)
  let y = lienzoY + 28

  const tituloModelos = data.modelos.map((modelo) => modelo.nombre).join(' · ') || 'Sin modelos'
  const fuenteTitulo = `700 34px ${FUENTE}`
  const lineasTitulo = envolverTexto(ctx, tituloModelos, fuenteTitulo, anchoContenido, 3)
  ctx.textAlign = 'left'
  ctx.fillStyle = TINTA
  ctx.font = fuenteTitulo
  for (const linea of lineasTitulo) {
    ctx.fillText(linea, x, y + 22)
    y += 42
  }
  y += 20

  ctx.textAlign = 'left'
  ctx.fillStyle = TINTA_SUAVE
  ctx.font = `500 14px ${FUENTE}`
  ctx.fillText(
    `${numero(data.prendas)} prendas · ${numero(data.colores.length)} colores · ${numero(data.modelos.length)} modelos`,
    x,
    y + 8,
  )
  y += 34

  ctx.textAlign = 'left'
  ctx.fillStyle = TINTA
  ctx.font = `700 22px ${FUENTE}`
  ctx.fillText('Prendas por modelo', x, y + 12)
  y += 34

  if (data.modelos.length === 0) {
    ctx.textAlign = 'left'
    ctx.fillStyle = TINTA_SUAVE
    ctx.font = `400 15px ${FUENTE}`
    ctx.fillText('Sin modelos cargados.', x, y + 12)
    y += 40
  }

  for (const modelo of data.modelos) {
    const coloresConPrendas = data.colores.filter(
      (color) => (modelo.porColor[color.nombre.toLowerCase()] ?? 0) > 0,
    )
    const altoCard = 88 + coloresConPrendas.length * 30

    rectRedondeado(ctx, x, y, anchoContenido, altoCard, 16)
    ctx.fillStyle = CARD_FONDO
    ctx.fill()
    ctx.strokeStyle = CARD_BORDE
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.fillStyle = MODELO_BARRA
    rectRedondeado(ctx, x, y + 16, 6, 40, 3)
    ctx.fill()

    const fuenteNombre = `700 20px ${FUENTE}`
    ctx.textAlign = 'left'
    ctx.fillStyle = MODELO_TINTA
    ctx.font = fuenteNombre
    ctx.fillText(
      ajustarTexto(ctx, modelo.nombre, anchoContenido - 360, fuenteNombre),
      x + cardPad,
      y + 30,
    )

    ctx.fillStyle = SUAVE
    ctx.font = `500 13px ${FUENTE}`
    ctx.fillText(
      `${numero(modelo.talles)} ${modelo.talles === 1 ? 'talle' : 'talles'} por capa`,
      x + cardPad,
      y + 54,
    )

    ctx.textAlign = 'right'
    ctx.fillStyle = ACENTO
    ctx.font = `700 24px ${FUENTE}`
    ctx.fillText(numero(modelo.prendas), x + anchoContenido - cardPad, y + 28)
    ctx.fillStyle = SUAVE
    ctx.font = `500 12px ${FUENTE}`
    ctx.fillText('prendas', x + anchoContenido - cardPad, y + 50)

    let ry = y + 72
    ctx.strokeStyle = CARD_SEPARADOR
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x + cardPad, ry)
    ctx.lineTo(x + anchoContenido - cardPad, ry)
    ctx.stroke()
    ry += 8

    for (const color of coloresConPrendas) {
      const prendasColor = modelo.porColor[color.nombre.toLowerCase()] ?? 0

      dibujarPunto(ctx, x + cardPad + 6, ry + 13, 6, COLOR_HEX[color.nombre] ?? '#d6d3d1')

      const fuenteColor = `600 14px ${FUENTE}`
      ctx.textAlign = 'left'
      ctx.fillStyle = TINTA
      ctx.font = fuenteColor
      ctx.fillText(ajustarTexto(ctx, color.nombre, 150, fuenteColor), x + cardPad + 20, ry + 13)

      ctx.fillStyle = SUAVE
      ctx.font = `400 13px ${FUENTE}`
      ctx.fillText(`${numero(color.capas)} capas`, x + cardPad + 190, ry + 13)

      ctx.textAlign = 'right'
      ctx.fillStyle = TINTA
      ctx.font = `600 14px ${FUENTE}`
      ctx.fillText(`${numero(prendasColor)} prendas`, x + anchoContenido - cardPad, ry + 13)

      ry += 30
    }

    y += altoCard + 16
  }

  y += 8
  ctx.textAlign = 'left'
  ctx.fillStyle = TINTA_SUAVE
  ctx.font = `400 13px ${FUENTE}`
  ctx.fillText('Generado con Edhen ERP', x, y + 10)
  y += 30

  const altoFinal = Math.ceil(y + PADDING)
  const final = document.createElement('canvas')
  final.width = ancho * ESCALA
  final.height = altoFinal * ESCALA
  const ctxFinal = final.getContext('2d')
  if (!ctxFinal) throw new Error('No se pudo crear el lienzo final')
  ctxFinal.drawImage(
    lienzo,
    0,
    0,
    ancho * ESCALA,
    altoFinal * ESCALA,
    0,
    0,
    ancho * ESCALA,
    altoFinal * ESCALA,
  )

  const blob = await new Promise<Blob | null>((resolve) => final.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('No se pudo generar la imagen')
  return blob
}

export type ResultadoCompartir = 'compartido' | 'descargado' | 'cancelado'

export async function compartirResumenEncimada(
  encimada: Encimada,
): Promise<ResultadoCompartir> {
  const blob = await generarResumenEncimadaPng(encimada)
  const nombre = `${encimada.codigo || 'encimada'}.png`
  const file = new File([blob], nombre, { type: 'image/png' })
  const data: ShareData = {
    files: [file],
    title: `Resumen ${encimada.codigo}`,
    text: `Resumen de producción ${encimada.codigo}`,
  }

  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.(data)) {
    try {
      await navigator.share(data)
      return 'compartido'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelado'
    }
  }

  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return 'descargado'
}
