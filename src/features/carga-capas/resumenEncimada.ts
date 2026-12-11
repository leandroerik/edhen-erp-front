import type { Encimada } from '../../types'
import { formatDate } from '../../utils/format'
import { getMarcaLocal } from './marcaLocal'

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

export interface RemitoColor {
  color: string
  prendas: number
}

export interface RemitoModelo {
  nombre: string
  talles: number
  prendas: number
  colores: RemitoColor[]
}

export interface RemitoEncimada {
  codigo: string
  fecha: string
  estado: string
  prendas: number
  modelos: RemitoModelo[]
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

export function construirRemitoEncimada(
  encimada: Encimada,
  modelosSeleccionados?: string[],
): RemitoEncimada {
  const resumen = construirResumenEncimada(encimada)
  const seleccion =
    modelosSeleccionados && modelosSeleccionados.length > 0
      ? new Set(modelosSeleccionados)
      : null
  const base = seleccion
    ? resumen.modelos.filter((modelo) => seleccion.has(modelo.nombre))
    : resumen.modelos

  const modelos: RemitoModelo[] = base.map((modelo) => {
    const colores: RemitoColor[] = []
    for (const color of resumen.colores) {
      const prendas = modelo.porColor[color.nombre.toLowerCase()] ?? 0
      if (prendas <= 0) continue
      colores.push({ color: color.nombre, prendas })
    }
    return {
      nombre: modelo.nombre,
      talles: modelo.talles,
      prendas: colores.reduce((a, c) => a + c.prendas, 0),
      colores,
    }
  })

  return {
    codigo: resumen.codigo,
    fecha: resumen.fecha,
    estado: resumen.estado,
    prendas: modelos.reduce((a, modelo) => a + modelo.prendas, 0),
    modelos,
  }
}

const ESCALA = 2
const ANCHO = 640
const PADDING = 48
const COLOR_ALTO = 26
const FUENTE = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif'
const TINTA = '#1c1917'
const TINTA_SUAVE = '#78716c'
const ACENTO = '#b45309'
const LINEA = '#e7e5e4'
const LINEA_SUAVE = '#f5f5f4'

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
  ctx.strokeStyle = '#d6d3d1'
  ctx.lineWidth = 1
  ctx.stroke()
}

function cargarImagen(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

interface RedFila {
  tipo: 'instagram' | 'whatsapp' | 'otra'
  titulo: string
  valor: string
}

const ICONO_INSTAGRAM =
  'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077'

const ICONO_WHATSAPP =
  'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z'

function parsearRed(linea: string): RedFila | null {
  const texto = linea.trim()
  if (!texto) return null
  const lower = texto.toLowerCase()

  const quitarPrefijo = (prefijos: string[]) => {
    for (const prefijo of prefijos) {
      if (lower.startsWith(prefijo)) {
        return texto
          .slice(prefijo.length)
          .replace(/^[\s:•·\-–—]+/, '')
          .trim()
      }
    }
    return texto
  }

  if (/^ig\b/.test(lower) || lower.startsWith('instagram')) {
    return { tipo: 'instagram', titulo: 'Instagram', valor: quitarPrefijo(['instagram', 'ig']) }
  }
  if (lower.startsWith('whatsapp') || /^wpp\b/.test(lower) || /^wa\b/.test(lower)) {
    return {
      tipo: 'whatsapp',
      titulo: 'WhatsApp',
      valor: quitarPrefijo(['whatsapp', 'wpp', 'wa']),
    }
  }
  return { tipo: 'otra', titulo: texto, valor: '' }
}

function dibujarIconoRed(
  ctx: CanvasRenderingContext2D,
  tipo: RedFila['tipo'],
  cx: number,
  cy: number,
  tamanio: number,
  color: string,
) {
  const path =
    tipo === 'instagram' ? ICONO_INSTAGRAM : tipo === 'whatsapp' ? ICONO_WHATSAPP : null
  if (!path) return
  const escala = tamanio / 24
  ctx.save()
  ctx.translate(cx - tamanio / 2, cy - tamanio / 2)
  ctx.scale(escala, escala)
  ctx.fillStyle = color
  ctx.fill(new Path2D(path))
  ctx.restore()
}

export async function generarRemitoEncimadaPng(
  encimada: Encimada,
  modelosSeleccionados?: string[],
): Promise<Blob> {
  const data = construirRemitoEncimada(encimada, modelosSeleccionados)
  const marca = getMarcaLocal()
  const logo = await cargarImagen(`${import.meta.env.BASE_URL}logo.png`)

  const ancho = ANCHO
  const anchoContenido = ancho - PADDING * 2
  const x = PADDING

  const logoAlto = 52
  const logoAncho = logo ? Math.min(200, (logo.width / logo.height) * logoAlto) : 0
  const lineasMarca = [marca.direccion, marca.galeria].filter(
    (linea) => linea.trim().length > 0,
  )
  const redesFilas = marca.redes
    .map((red) => parsearRed(red))
    .filter((red): red is RedFila => red !== null)
  const cabeceraAlto =
    (logoAncho > 0 ? logoAlto + 16 : 0) +
    lineasMarca.length * 17 +
    (redesFilas.length > 0 ? 10 + redesFilas.length * 22 : 0)

  const altoModelos = data.modelos.length
    ? data.modelos.reduce(
        (a, modelo, index) =>
          a +
          26 +
          modelo.colores.length * COLOR_ALTO +
          6 +
          (index < data.modelos.length - 1 ? 14 : 0),
        0,
      )
    : 36

  const bloqueTotalPie = 12 + 20 + 28 + 20 + 20
  const altoContenido =
    PADDING * 2 +
    cabeceraAlto +
    14 +
    26 +
    28 +
    28 +
    34 +
    altoModelos +
    (data.modelos.length ? bloqueTotalPie : 20 + 20)
  const altoLienzo = altoContenido + 40
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho * ESCALA
  lienzo.height = altoLienzo * ESCALA
  const ctx = lienzo.getContext('2d')
  if (!ctx) throw new Error('No se pudo crear el lienzo')

  ctx.scale(ESCALA, ESCALA)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ancho, altoLienzo)

  let y = PADDING

  const centroX = ancho / 2

  if (logo && logoAncho > 0) {
    ctx.drawImage(logo, centroX - logoAncho / 2, y, logoAncho, logoAlto)
    y += logoAlto + 16
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = TINTA_SUAVE
  ctx.font = `400 12px ${FUENTE}`
  lineasMarca.forEach((linea) => {
    ctx.fillText(linea, centroX, y + 5)
    y += 17
  })

  if (redesFilas.length > 0) {
    y += 10
    const fuenteTitulo = `600 12px ${FUENTE}`
    const fuenteValor = `400 12px ${FUENTE}`
    for (const red of redesFilas) {
      if (red.tipo === 'otra') {
        ctx.textAlign = 'center'
        ctx.fillStyle = TINTA_SUAVE
        ctx.font = fuenteValor
        ctx.fillText(red.titulo, centroX, y + 11)
        y += 22
        continue
      }

      const icono = 16
      const gap = 6
      ctx.font = fuenteTitulo
      const anchoTitulo = ctx.measureText(red.titulo).width
      ctx.font = fuenteValor
      const anchoValor = red.valor ? ctx.measureText(red.valor).width : 0
      const total = icono + gap + anchoTitulo + (red.valor ? gap + anchoValor : 0)
      let cx = centroX - total / 2

      dibujarIconoRed(ctx, red.tipo, cx + icono / 2, y + 11, icono, TINTA_SUAVE)
      cx += icono + gap

      ctx.textAlign = 'left'
      ctx.fillStyle = TINTA
      ctx.font = fuenteTitulo
      ctx.fillText(red.titulo, cx, y + 11)
      cx += anchoTitulo

      if (red.valor) {
        cx += gap
        ctx.fillStyle = TINTA_SUAVE
        ctx.font = fuenteValor
        ctx.fillText(red.valor, cx, y + 11)
      }

      y += 22
    }
  }

  y += 14
  ctx.strokeStyle = LINEA
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + anchoContenido, y)
  ctx.stroke()
  y += 26

  ctx.textAlign = 'left'
  ctx.fillStyle = ACENTO
  ctx.font = `700 12px ${FUENTE}`
  ctx.fillText('REMITO DE PRODUCCIÓN', x, y)

  ctx.textAlign = 'right'
  ctx.fillStyle = TINTA_SUAVE
  ctx.font = `500 12px ${FUENTE}`
  ctx.fillText(`${data.codigo} · ${data.estado}`, x + anchoContenido, y)
  y += 28

  ctx.textAlign = 'left'
  ctx.fillStyle = TINTA_SUAVE
  ctx.font = `500 12px ${FUENTE}`
  ctx.fillText(`Fecha: ${data.fecha}`, x, y)
  y += 28

  ctx.fillText('Nombre:', x, y)
  ctx.strokeStyle = '#d6d3d1'
  ctx.beginPath()
  ctx.moveTo(x + 58, y + 7)
  ctx.lineTo(x + anchoContenido, y + 7)
  ctx.stroke()
  y += 34

  if (data.modelos.length === 0) {
    ctx.textAlign = 'left'
    ctx.fillStyle = TINTA_SUAVE
    ctx.font = `400 13px ${FUENTE}`
    ctx.fillText('Sin modelos seleccionados.', x, y + 18)
    y += 36
  }

  data.modelos.forEach((modelo, index) => {
    const fuenteModelo = `700 15px ${FUENTE}`
    const fuenteTalle = `500 11px ${FUENTE}`
    const textoTalle = `${numero(modelo.talles)} ${
      modelo.talles === 1 ? 'talle' : 'talles'
    } por capa`

    ctx.font = fuenteTalle
    const anchoTalle = ctx.measureText(textoTalle).width

    ctx.fillStyle = ACENTO
    rectRedondeado(ctx, x, y + 2, 4, 18, 2)
    ctx.fill()

    ctx.textAlign = 'left'
    ctx.fillStyle = TINTA
    ctx.font = fuenteModelo
    ctx.fillText(
      ajustarTexto(
        ctx,
        modelo.nombre,
        anchoContenido - 28 - anchoTalle - 12,
        fuenteModelo,
      ),
      x + 14,
      y + 11,
    )

    ctx.textAlign = 'right'
    ctx.fillStyle = TINTA_SUAVE
    ctx.font = fuenteTalle
    ctx.fillText(textoTalle, x + anchoContenido, y + 11)
    ctx.textAlign = 'left'

    y += 26

    for (const color of modelo.colores) {
      const centro = y + COLOR_ALTO / 2
      dibujarPunto(ctx, x + 8, centro, 5, COLOR_HEX[color.color] ?? '#d6d3d1')

      const fuenteColor = `500 13px ${FUENTE}`
      ctx.textAlign = 'left'
      ctx.fillStyle = TINTA_SUAVE
      ctx.font = fuenteColor
      ctx.fillText(
        ajustarTexto(ctx, color.color, anchoContenido - 120, fuenteColor),
        x + 22,
        centro,
      )

      ctx.textAlign = 'right'
      ctx.fillStyle = TINTA
      ctx.font = `600 14px ${FUENTE}`
      ctx.fillText(numero(color.prendas), x + anchoContenido, centro)
      y += COLOR_ALTO
    }

    y += 6
    if (index < data.modelos.length - 1) {
      ctx.strokeStyle = LINEA_SUAVE
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + anchoContenido, y)
      ctx.stroke()
      y += 14
    }
  })

  if (data.modelos.length > 0) {
    y += 12
    ctx.strokeStyle = LINEA
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + anchoContenido, y)
    ctx.stroke()
    y += 20

    ctx.textAlign = 'left'
    ctx.fillStyle = TINTA_SUAVE
    ctx.font = `700 12px ${FUENTE}`
    ctx.fillText('TOTAL', x, y)

    ctx.textAlign = 'right'
    ctx.fillStyle = TINTA
    ctx.font = `700 30px ${FUENTE}`
    ctx.fillText(`${numero(data.prendas)} prendas`, x + anchoContenido, y)
    y += 28
  }

  y += 20
  ctx.textAlign = 'left'
  ctx.fillStyle = '#a8a29e'
  ctx.font = `400 10px ${FUENTE}`
  ctx.fillText('Generado con Edhen ERP', x, y)
  ctx.textAlign = 'right'
  ctx.fillText(`${data.codigo} · ${data.fecha}`, x + anchoContenido, y)
  y += 20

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

export async function compartirRemitoEncimada(
  encimada: Encimada,
  modelosSeleccionados?: string[],
): Promise<ResultadoCompartir> {
  const blob = await generarRemitoEncimadaPng(encimada, modelosSeleccionados)
  const nombre = `${encimada.codigo || 'encimada'}.png`
  const file = new File([blob], nombre, { type: 'image/png' })
  const data: ShareData = {
    files: [file],
    title: `Remito ${encimada.codigo}`,
    text: `Remito de producción ${encimada.codigo}`,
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
