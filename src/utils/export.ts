export function descargarBlob(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function escaparCsv(valor: unknown): string {
  const s = String(valor ?? '')
  if (/[",\n;\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function descargarCsv(nombre: string, filas: Record<string, unknown>[]) {
  if (filas.length === 0) return
  const columnas = Object.keys(filas[0])
  const bom = '\uFEFF'
  const contenido = [
    columnas.join(';'),
    ...filas.map((fila) => columnas.map((col) => escaparCsv(fila[col])).join(';')),
  ].join('\n')
  descargarBlob(new Blob([bom + contenido], { type: 'text/csv;charset=utf-8;' }), nombre)
}
