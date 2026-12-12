import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  History,
  MapPin,
  RefreshCw,
  Warehouse,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { inventarioApi } from '../../api/servicios'
import type { Bodega, LineaKardex, Producto, StockPorProducto, TipoMovimiento } from '../../api/types'
import { formatCOP, formatFecha } from '../../utils/format'
import { Badge, ErrorBanner } from '../ui/Primitives'
import { ESTADO_META, getStockEstado, type WarehouseSlot } from './warehouseLayout'

const NUMBER_FMT = new Intl.NumberFormat('es-CO')

const MOV_META: Record<TipoMovimiento, { label: string; tone: 'ok' | 'warn' | 'crit' | 'neutral' }> = {
  ENTRADA: { label: 'Entrada', tone: 'ok' },
  SALIDA: { label: 'Salida', tone: 'crit' },
  TRASLADO: { label: 'Traslado', tone: 'warn' },
  AJUSTE: { label: 'Ajuste', tone: 'neutral' },
  DEVOLUCION_CLIENTE: { label: 'Dev. cliente', tone: 'ok' },
  DEVOLUCION_PROVEEDOR: { label: 'Dev. prov.', tone: 'warn' },
}

function getErrMsg(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export interface SlotInspectorDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  productoId: number | null
  producto: Producto | null
  slot: WarehouseSlot | null
  bodegas: Bodega[]
  selectedBodegaId: number | null
  onSelectBodega: (bodegaId: number) => void
}

export function SlotInspectorDrawer({
  open,
  onOpenChange,
  productoId,
  producto,
  slot,
  bodegas,
  selectedBodegaId,
  onSelectBodega,
}: SlotInspectorDrawerProps) {
  const [stockGlobal, setStockGlobal] = useState<StockPorProducto | null>(null)
  const [loadingStock, setLoadingStock] = useState(false)
  const [errorStock, setErrorStock] = useState<string | null>(null)

  const [kardexScope, setKardexScope] = useState<'SEDE' | 'RED'>('SEDE')
  const [lineasKardex, setLineasKardex] = useState<LineaKardex[]>([])
  const [totalKardex, setTotalKardex] = useState(0)
  const [loadingKardex, setLoadingKardex] = useState(false)
  const [errorKardex, setErrorKardex] = useState<string | null>(null)

  const reqSeqRef = useRef(0)

  const bodegaMap = useMemo(() => new Map(bodegas.map((b) => [b.id, b])), [bodegas])
  const selectedBodega = selectedBodegaId != null ? (bodegaMap.get(selectedBodegaId) ?? null) : null

  const cargarInspector = useCallback(
    async (prodId: number, bodId: number | null, scope: 'SEDE' | 'RED') => {
      const seq = ++reqSeqRef.current
      setLoadingStock(true)
      setLoadingKardex(true)
      setErrorStock(null)
      setErrorKardex(null)

      const [stockRes, kardexRes] = await Promise.allSettled([
        inventarioApi.stockDeProducto(prodId),
        inventarioApi.kardex({
          productoId: prodId,
          bodegaId: scope === 'SEDE' && bodId != null ? bodId : undefined,
          limite: 6,
        }),
      ])

      if (seq !== reqSeqRef.current) return

      if (stockRes.status === 'fulfilled') {
        setStockGlobal(stockRes.value)
        setErrorStock(null)
      } else {
        setErrorStock(getErrMsg(stockRes.reason, 'No se pudo consultar el saldo multi-bodega'))
      }
      setLoadingStock(false)

      if (kardexRes.status === 'fulfilled') {
        setLineasKardex(kardexRes.value.datos)
        setTotalKardex(kardexRes.value.total)
        setErrorKardex(null)
      } else {
        setErrorKardex(getErrMsg(kardexRes.reason, 'No se pudo consultar el historial de kardex'))
      }
      setLoadingKardex(false)
    },
    [],
  )

  useEffect(() => {
    if (!open || productoId == null) return
    let cancelado = false
    void Promise.resolve().then(() => {
      if (!cancelado) {
        void cargarInspector(productoId, selectedBodegaId, kardexScope)
      }
    })
    return () => {
      cancelado = true
    }
  }, [open, productoId, selectedBodegaId, kardexScope, cargarInspector])

  const filasSedes = useMemo(() => {
    const stockPorBodega = new Map(
      (stockGlobal?.bodegas ?? []).map((s) => [s.bodegaId, s] as const),
    )

    if (bodegas.length > 0) {
      return bodegas.map((b) => {
        const st = stockPorBodega.get(b.id)
        const cantidad = st?.cantidad ?? (b.id === selectedBodegaId && slot ? slot.cantidad : 0)
        const stockMinimo =
          st?.stockMinimo ?? (b.id === selectedBodegaId && slot ? slot.stockMinimo : 0)
        const estado = getStockEstado(cantidad, stockMinimo)
        const esExcedenteRF16 = stockMinimo > 0 && cantidad >= stockMinimo * 1.5
        return {
          bodegaId: b.id,
          codigo: b.codigo,
          ciudad: b.ciudad,
          nombre: b.nombre,
          cantidad,
          stockMinimo,
          estado,
          esExcedenteRF16,
        }
      })
    }

    return (stockGlobal?.bodegas ?? []).map((st) => {
      const estado = getStockEstado(st.cantidad, st.stockMinimo)
      return {
        bodegaId: st.bodegaId,
        codigo: `BOD-${st.bodegaId}`,
        ciudad: `Sede #${st.bodegaId}`,
        nombre: `Bodega #${st.bodegaId}`,
        cantidad: st.cantidad,
        stockMinimo: st.stockMinimo,
        estado,
        esExcedenteRF16: st.stockMinimo > 0 && st.cantidad >= st.stockMinimo * 1.5,
      }
    })
  }, [bodegas, stockGlobal, selectedBodegaId, slot])

  const codigoSku = slot?.codigo ?? producto?.codigo ?? (productoId ? `SKU-${productoId}` : '—')
  const nombreProd =
    slot?.nombre ?? producto?.nombre ?? (productoId ? `Producto #${productoId}` : 'Producto')
  const categoriaProd = slot?.categoria ?? producto?.categoria?.nombre ?? 'Catálogo general'
  const unidadProd = slot?.unidadMedida ?? producto?.unidadMedida ?? 'UND'
  const costoRef = slot?.costoReferencia ?? producto?.costoReferencia ?? 0

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/25 backdrop-blur-[1px]" />
        <Dialog.Content className="enter-subtle fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl focus:outline-none">
          {/* Cabecera técnica del estante */}
          <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-dark)] px-5 py-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-tabular rounded-[var(--radius-sm)] bg-slate-800 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                    {codigoSku}
                  </span>
                  {slot ? (
                    <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono-tabular text-[11px] text-slate-200">
                      <MapPin className="h-3 w-3 text-sky-400" aria-hidden="true" />
                      {slot.slotCode}
                    </span>
                  ) : (
                    <span className="rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-950/60 px-2 py-0.5 font-mono-tabular text-[11px] text-amber-300">
                      Sin slot activo en sede
                    </span>
                  )}
                  {slot && (
                    <Badge tone={ESTADO_META[slot.estado].badgeTone}>
                      {ESTADO_META[slot.estado].label}
                    </Badge>
                  )}
                </div>

                <Dialog.Title className="font-brand mt-2 text-base font-bold leading-snug tracking-tight text-white">
                  {nombreProd}
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-slate-300">
                  {categoriaProd} · Unidad <span className="font-mono-tabular">{unidadProd}</span>
                  {selectedBodega ? ` · Sede ${selectedBodega.ciudad} (${selectedBodega.codigo})` : ''}
                </Dialog.Description>
              </div>

              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar inspector de estante"
                  className="pressable inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>

            {/* Métricas rápidas del estante seleccionado */}
            <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-[var(--radius-md)] border border-slate-800 bg-slate-950/60 p-2.5">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Saldo sede</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-bold text-white">
                  {slot ? NUMBER_FMT.format(slot.cantidad) : '0'}{' '}
                  <span className="text-[11px] font-normal text-slate-400">{unidadProd}</span>
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Mínimo</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-200">
                  {slot ? NUMBER_FMT.format(slot.stockMinimo) : '—'}{' '}
                  <span className="text-[11px] font-normal text-slate-400">{unidadProd}</span>
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Valor sede</p>
                <p className="font-mono-tabular mt-0.5 truncate text-xs font-semibold text-emerald-400">
                  {formatCOP(slot ? slot.valor : 0)}
                </p>
                <p className="font-mono-tabular truncate text-[10px] text-slate-400">
                  c/u {formatCOP(costoRef)}
                </p>
              </div>
            </div>
          </div>

          {/* Cuerpo desplazable: Saldo en las 3 sedes + Kardex */}
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {/* SECCIÓN 1: Saldo en las 3 sedes (Manizales, Pereira, Armenia) */}
            <section aria-label="Saldo del producto en las tres sedes">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Warehouse className="h-4 w-4 text-[var(--color-ink-muted)]" aria-hidden="true" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                    Saldo en las 3 sedes
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {stockGlobal && (
                    <span className="font-mono-tabular rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-ink)]">
                      Total red: {NUMBER_FMT.format(stockGlobal.total)} {unidadProd}
                    </span>
                  )}
                  {productoId != null && (
                    <button
                      type="button"
                      title="Refrescar saldos y kardex"
                      aria-label="Refrescar saldos y kardex"
                      onClick={() => void cargarInspector(productoId, selectedBodegaId, kardexScope)}
                      className="pressable inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingStock || loadingKardex ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>
              </div>

              {errorStock ? (
                <ErrorBanner
                  mensaje={errorStock}
                  onRetry={
                    productoId != null
                      ? () => void cargarInspector(productoId, selectedBodegaId, kardexScope)
                      : undefined
                  }
                />
              ) : loadingStock && !stockGlobal ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }, (_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]"
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {filasSedes.map((fila) => {
                    const meta = ESTADO_META[fila.estado]
                    const esActual = fila.bodegaId === selectedBodegaId
                    const pct =
                      fila.stockMinimo > 0
                        ? Math.min(100, Math.round((fila.cantidad / (fila.stockMinimo * 1.6)) * 100))
                        : fila.cantidad > 0
                          ? 75
                          : 0

                    return (
                      <button
                        key={fila.bodegaId}
                        type="button"
                        onClick={() => onSelectBodega(fila.bodegaId)}
                        className={`pressable w-full rounded-[var(--radius-md)] border p-2.5 text-left ${
                          esActual
                            ? 'border-[var(--color-surface-dark)] bg-[var(--color-surface-muted)]/70'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)] hover:bg-[var(--color-bg)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="font-mono-tabular rounded-[var(--radius-sm)] bg-[var(--color-surface-dark)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              {fila.codigo}
                            </span>
                            <span className="truncate text-xs font-semibold text-[var(--color-ink)]">
                              {fila.ciudad}
                            </span>
                            {esActual && (
                              <span className="font-mono-tabular text-[10px] text-[var(--color-ink-subtle)]">
                                (en vista 3D)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {fila.esExcedenteRF16 && (
                              <Badge tone="ok" className="text-[10px]">
                                Trasladable RF16
                              </Badge>
                            )}
                            {!fila.esExcedenteRF16 && (
                              <Badge tone={meta.badgeTone} className="text-[10px]">
                                {meta.shortLabel}
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]">
                            <div
                              className="h-full rounded-full transition-all duration-200"
                              style={{ width: `${pct}%`, backgroundColor: meta.color }}
                            />
                          </div>
                          <span className="font-mono-tabular shrink-0 text-xs font-semibold text-[var(--color-ink)]">
                            {NUMBER_FMT.format(fila.cantidad)}{' '}
                            <span className="font-normal text-[var(--color-ink-muted)]">
                              / mín {NUMBER_FMT.format(fila.stockMinimo)} {unidadProd}
                            </span>
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>

            {/* SECCIÓN 2: Últimas líneas de Kardex */}
            <section aria-label="Últimos movimientos en kardex">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <History className="h-4 w-4 text-[var(--color-ink-muted)]" aria-hidden="true" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                    Últimas líneas de Kardex
                  </h3>
                  <span className="font-mono-tabular text-[11px] text-[var(--color-ink-subtle)]">
                    ({totalKardex})
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Alcance de kardex"
                  className="inline-flex rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5"
                >
                  {(['SEDE', 'RED'] as const).map((sc) => {
                    const active = kardexScope === sc
                    return (
                      <button
                        key={sc}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setKardexScope(sc)}
                        className={`pressable rounded-[3px] px-2 py-0.5 text-[11px] font-medium ${
                          active
                            ? 'bg-[var(--color-surface-dark)] text-white'
                            : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                        }`}
                      >
                        {sc === 'SEDE' ? 'Esta sede' : '3 sedes'}
                      </button>
                    )
                  })}
                </div>
              </div>

              {errorKardex ? (
                <ErrorBanner
                  mensaje={errorKardex}
                  onRetry={
                    productoId != null
                      ? () => void cargarInspector(productoId, selectedBodegaId, kardexScope)
                      : undefined
                  }
                />
              ) : loadingKardex ? (
                <div className="space-y-1.5">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div
                      key={i}
                      className="h-9 rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]"
                    />
                  ))}
                </div>
              ) : lineasKardex.length === 0 ? (
                <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg)] px-4 py-6 text-center">
                  <p className="text-xs font-medium text-[var(--color-ink)]">
                    Sin movimientos registrados
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">
                    {kardexScope === 'SEDE'
                      ? 'Prueba cambiando a "3 sedes" o registra un movimiento en Inventario.'
                      : 'Aún no existen entradas, salidas ni traslados para este SKU.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)]">
                        <th className="px-2.5 py-2 font-semibold">Fecha</th>
                        <th className="px-2 py-2 font-semibold">Tipo</th>
                        <th className="px-2 py-2 text-right font-semibold">Flujo</th>
                        <th className="px-2.5 py-2 text-right font-semibold">Saldo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)] bg-[var(--color-surface)]">
                      {lineasKardex.map((lk) => {
                        const meta = MOV_META[lk.tipo]
                        const bod = bodegaMap.get(lk.bodegaId)
                        return (
                          <tr key={lk.movimientoId} className="hover:bg-[var(--color-bg)]">
                            <td className="px-2.5 py-2 font-mono-tabular text-[11px] text-[var(--color-ink-muted)]">
                              <div>{formatFecha(lk.fecha)}</div>
                              {kardexScope === 'RED' && (
                                <span className="text-[10px] text-[var(--color-ink-subtle)]">
                                  {bod ? bod.codigo : `BOD-${lk.bodegaId}`}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-2">
                              <Badge tone={meta.tone} className="text-[10px]">
                                {meta.label}
                              </Badge>
                            </td>
                            <td className="px-2 py-2 text-right font-mono-tabular text-xs font-semibold">
                              {lk.entrada > 0 ? (
                                <span className="text-[var(--color-stock-ok)]">
                                  +{NUMBER_FMT.format(lk.entrada)}
                                </span>
                              ) : lk.salida > 0 ? (
                                <span className="text-[var(--color-stock-crit)]">
                                  −{NUMBER_FMT.format(lk.salida)}
                                </span>
                              ) : (
                                <span className="text-[var(--color-ink-subtle)]">0</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono-tabular text-xs font-bold text-[var(--color-ink)]">
                              {NUMBER_FMT.format(lk.saldo)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Pie de acciones operativas hacia /inventario */}
          <div className="border-t border-[var(--color-border)] bg-[var(--color-bg)] p-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Link
                to={`/inventario?productoId=${productoId ?? ''}&bodegaId=${selectedBodegaId ?? ''}`}
                onClick={() => onOpenChange(false)}
                className="pressable inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:bg-[var(--color-primary-hover)]"
              >
                <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                Registrar movimiento
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                to={`/inventario?tab=sugerencias&productoId=${productoId ?? ''}`}
                onClick={() => onOpenChange(false)}
                className="pressable inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Sugerencias RF16
              </Link>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
