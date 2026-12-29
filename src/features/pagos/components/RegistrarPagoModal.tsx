import { useState } from 'react'
import { Button } from '../../../shared/components/Button'
import { Money } from '../../../shared/components/Money'
import { formatARS, formatDate, toISODate, uid } from '../../../utils/format'
import type { Corte, PagoTaller, TipoPagoTaller } from '../../../types'
import { TIPO_PAGO_LABEL, resumenPagoCorte } from '../pagos.utils'

interface Props {
  cortes: Corte[]
  pagos: PagoTaller[]
  corteIdInicial?: string
  pagoInicial?: PagoTaller
  onClose: () => void
  onSave: (pago: PagoTaller) => void
}

type Modo = 'monto' | 'prendas'
type TipoSeleccion = TipoPagoTaller | 'AUTO'

const redondear = (n: number) => Math.round((Number(n) || 0) * 100) / 100
const numero = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 })

const inputCls =
  'h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-amber-600 focus:outline-none'
const labelCls = 'mb-1 block text-xs font-medium text-stone-500'

export function RegistrarPagoModal({
  cortes,
  pagos,
  corteIdInicial,
  pagoInicial,
  onClose,
  onSave,
}: Props) {
  const editando = Boolean(pagoInicial)
  const opcionesTipo: TipoSeleccion[] = editando
    ? ['ADELANTO', 'PARCIAL', 'FINAL']
    : ['AUTO', 'ADELANTO', 'PARCIAL', 'FINAL']
  const [corteId, setCorteId] = useState(
    pagoInicial?.corteId || corteIdInicial || cortes[0]?.id || '',
  )
  const [fecha, setFecha] = useState(() => pagoInicial?.fecha || toISODate(new Date()))
  const [modo, setModo] = useState<Modo>('monto')
  const [valor, setValor] = useState(() => Number(pagoInicial?.monto) || 0)
  const [concepto, setConcepto] = useState(pagoInicial?.concepto ?? '')
  const [tipoSeleccion, setTipoSeleccion] = useState<TipoSeleccion>(
    pagoInicial?.tipo ?? 'AUTO',
  )
  const [historialAbierto, setHistorialAbierto] = useState(false)

  const corte = cortes.find((item) => item.id === corteId)
  const resumen = corte
    ? resumenPagoCorte(
        corte,
        pagoInicial ? pagos.filter((pago) => pago.id !== pagoInicial.id) : pagos,
      )
    : null
  const historial = corte ? resumenPagoCorte(corte, pagos).pagos : []
  const saldo = resumen?.saldo ?? 0
  const saldoAFavor = saldo < -0.005 ? Math.abs(saldo) : 0
  const precioPorPrenda = Number(corte?.precioPorPrenda) || 0
  const montoEfectivo = redondear(modo === 'prendas' ? valor * precioPorPrenda : valor)
  const prendasEquivalentes = precioPorPrenda > 0 ? montoEfectivo / precioPorPrenda : 0
  const exceso = saldo > 0 ? Math.max(0, montoEfectivo - saldo) : montoEfectivo
  const sinSaldo = saldo <= 0.005

  const cambiarModo = (siguiente: Modo) => {
    if (siguiente === modo || (siguiente === 'prendas' && precioPorPrenda <= 0)) return
    setValor((actual) =>
      redondear(siguiente === 'prendas' ? (precioPorPrenda > 0 ? actual / precioPorPrenda : 0) : actual * precioPorPrenda),
    )
    setModo(siguiente)
  }

  const handleCorteChange = (id: string) => {
    setCorteId(id)
    setValor(0)
    setModo('monto')
  }

  const aplicarPorcentaje = (porcentaje: number) => {
    if (saldo <= 0) return
    setModo('monto')
    setValor(redondear((saldo * porcentaje) / 100))
  }

  const handleSave = () => {
    if (!corte || montoEfectivo <= 0 || !fecha) return

    const tipoAutomatico: TipoPagoTaller =
      (resumen?.pagos.length ?? 0) === 0
        ? 'ADELANTO'
        : montoEfectivo >= saldo - 0.005
          ? 'FINAL'
          : 'PARCIAL'
    const tipo = tipoSeleccion === 'AUTO' ? tipoAutomatico : tipoSeleccion

    const datos = {
      fecha,
      tallerId: corte.tallerId,
      tallerNombre: corte.tallerNombre,
      corteId: corte.id,
      corteCodigo: corte.codigo,
      monto: montoEfectivo,
      tipo,
      concepto: concepto.trim() || undefined,
    }

    onSave(pagoInicial ? { ...pagoInicial, ...datos } : { id: uid('pago'), ...datos })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[94dvh] w-full max-w-md flex-col rounded-lg bg-white shadow-xl sm:max-h-[90vh]">
        <div className="flex items-center justify-between gap-2 border-b border-stone-200 px-4 py-3 sm:px-5">
          <h2 className="text-base font-semibold text-stone-900">
            {editando ? 'Editar pago a taller' : 'Registrar pago a taller'}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            ✕
          </button>
        </div>

        {cortes.length === 0 ? (
          <div className="space-y-4 p-4 sm:p-5">
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              No hay cortes con taller asignado. Asigná un taller desde la sección Cortes para
              poder registrar pagos.
            </p>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={onClose}>
                Cerrar
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-3 overflow-y-auto p-4 sm:p-5">
              <div>
                <label className={labelCls}>Corte</label>
                <select
                  className={`${inputCls} disabled:bg-stone-100 disabled:text-stone-500`}
                  value={corteId}
                  disabled={editando}
                  onChange={(e) => handleCorteChange(e.target.value)}
                >
                  {cortes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.codigo} · {item.modeloNombre} · {item.tallerNombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-stone-500">
                    {saldo < -0.005
                      ? 'Saldo a favor'
                      : editando
                        ? 'Saldo antes de este pago'
                        : 'Saldo pendiente'}
                  </span>
                  <span
                    className={`text-base font-semibold tabular-nums ${
                      saldo > 0
                        ? 'text-amber-800'
                        : saldo < 0
                          ? 'text-violet-700'
                          : 'text-stone-900'
                    }`}
                  >
                    <Money value={saldoAFavor || Math.max(0, saldo)} />
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-stone-500">
                  Total <Money value={resumen?.total ?? 0} /> · Pagado{' '}
                  <Money value={resumen?.pagado ?? 0} />
                  {precioPorPrenda > 0 && (
                    <>
                      {' '}
                      · <Money value={precioPorPrenda} /> / prenda
                    </>
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-stone-500">
                    {modo === 'prendas' ? 'Cantidad de prendas' : 'Monto del pago ($)'}
                  </label>
                  {precioPorPrenda > 0 && (
                    <div className="inline-flex rounded-md border border-stone-200 bg-stone-100 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => cambiarModo('monto')}
                        className={`rounded px-2 py-0.5 font-medium ${
                          modo === 'monto' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
                        }`}
                      >
                        En $
                      </button>
                      <button
                        type="button"
                        onClick={() => cambiarModo('prendas')}
                        className={`rounded px-2 py-0.5 font-medium ${
                          modo === 'prendas'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-500'
                        }`}
                      >
                        En prendas
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputCls}
                  value={valor || ''}
                  onChange={(e) => setValor(Number(e.target.value) || 0)}
                  placeholder="0"
                />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-stone-500">
                    {modo === 'prendas' ? (
                      <>
                        = <Money value={montoEfectivo} />
                      </>
                    ) : precioPorPrenda > 0 ? (
                      `= ${numero(prendasEquivalentes)} prenda(s)`
                    ) : (
                      'Ingresá el monto a pagar'
                    )}
                  </span>
                  {saldo > 0 && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => aplicarPorcentaje(50)}
                        className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                      >
                        50%
                      </button>
                      <button
                        type="button"
                        onClick={() => aplicarPorcentaje(100)}
                        className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                      >
                        Saldo total
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className={labelCls}>Tipo de pago</label>
                <div className="inline-flex w-full rounded-md border border-stone-200 bg-stone-100 p-0.5 text-[11px]">
                  {opcionesTipo.map((tipo) => (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => setTipoSeleccion(tipo)}
                      className={`flex-1 rounded px-2 py-1 font-medium transition-colors ${
                        tipoSeleccion === tipo
                          ? 'bg-white text-stone-900 shadow-sm'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      {tipo === 'AUTO' ? 'Automático' : TIPO_PAGO_LABEL[tipo]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                  <label className={labelCls}>Concepto (opcional)</label>
                  <input
                    className={inputCls}
                    value={concepto}
                    onChange={(e) => setConcepto(e.target.value)}
                    placeholder="Ej. adelanto para telas"
                  />
                </div>
              </div>

              {exceso > 0 ? (
                <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {sinSaldo ? (
                    saldoAFavor > 0 ? (
                      'Ya hay saldo a favor; este pago se sumará al favor.'
                    ) : (
                      'No hay saldo pendiente; este pago quedará como saldo a favor.'
                    )
                  ) : (
                    <>
                      Supera el saldo por <strong><Money value={exceso} /></strong>. El excedente
                      quedará a favor del taller.
                    </>
                  )}
                </p>
              ) : null}

              <div className="rounded-md border border-stone-200">
                <button
                  type="button"
                  onClick={() => setHistorialAbierto((v) => !v)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-stone-50"
                >
                  <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Historial del corte
                  </span>
                  <span className="flex items-center gap-2 text-[11px] text-stone-400">
                    {historial.length} pago(s)
                    <span className="text-stone-500">{historialAbierto ? '▲' : '▼'}</span>
                  </span>
                </button>
                {historialAbierto &&
                  (historial.length > 0 ? (
                    <div className="divide-y divide-stone-100 border-t border-stone-100">
                      {historial.map((pago) => (
                        <div
                          key={pago.id}
                          className={`flex items-center justify-between gap-3 px-3 py-2 ${
                            pago.id === pagoInicial?.id ? 'bg-amber-50/70' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-medium text-stone-800">
                              <span>{TIPO_PAGO_LABEL[pago.tipo]}</span>
                              <span className="text-stone-300">·</span>
                              <span className="font-normal text-stone-500">
                                {formatDate(pago.fecha)}
                              </span>
                            </div>
                            {pago.concepto && (
                              <div className="mt-0.5 truncate text-[11px] text-stone-400">
                                {pago.concepto}
                              </div>
                            )}
                          </div>
                          <span className="shrink-0 text-sm font-semibold text-stone-900">
                            <Money value={pago.monto} />
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="border-t border-stone-100 px-3 py-2.5 text-xs text-stone-400">
                      Todavía no hay pagos registrados para este corte.
                    </p>
                  ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-stone-200 px-4 py-3 sm:px-5">
              <Button
                className="h-10 flex-1 sm:h-9 sm:flex-none"
                variant="secondary"
                onClick={onClose}
              >
                Cancelar
              </Button>
              <Button
                className="h-10 flex-1 sm:h-9 sm:flex-none"
                onClick={handleSave}
                disabled={!corte || montoEfectivo <= 0 || !fecha}
              >
                {montoEfectivo > 0 ? `Guardar ${formatARS(montoEfectivo)}` : 'Guardar pago'}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
