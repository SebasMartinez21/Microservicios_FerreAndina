import { useCallback, useEffect, useMemo, useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react'
import { catalogoApi, inventarioApi } from '../api/servicios'
import { ApiError } from '../api/client'
import type {
  Bodega,
  Devolucion,
  EstadoSugerencia,
  LineaKardex,
  Movimiento,
  Paginado,
  Producto,
  Stock,
  Sugerencia,
  TipoDevolucion,
  TipoMovimiento,
} from '../api/types'
import { Badge, Button, Card, EmptyState, ErrorBanner } from '../components/ui/Primitives'
import { useAuth } from '../context/useAuth'
import { formatFecha } from '../utils/format'

const INPUT_CLS =
  'h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-subtle)] focus:border-[var(--color-primary)] focus:outline-none'

const INPUT_SM_CLS =
  'h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-subtle)] focus:border-[var(--color-primary)] focus:outline-none'

const LABEL_CLS = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]'

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Ocurrió un error inesperado.'
}

function estadoStockBadge(cantidad: number, stockMinimo: number): { tone: 'ok' | 'warn' | 'crit'; label: string } {
  if (cantidad <= 0 || (stockMinimo > 0 && cantidad < stockMinimo)) {
    return { tone: 'crit', label: cantidad <= 0 ? 'Sin stock' : 'Bajo mínimo' }
  }
  if (stockMinimo > 0 && cantidad <= Math.ceil(stockMinimo * 1.2)) {
    return { tone: 'warn', label: 'En límite' }
  }
  return { tone: 'ok', label: 'Óptimo' }
}

function Modal({
  open,
  onOpenChange,
  titulo,
  descripcion,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  titulo: string
  descripcion?: string
  children: React.ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">{titulo}</Dialog.Title>
              {descripcion && (
                <Dialog.Description className="mt-1 text-xs text-[var(--color-ink-muted)]">
                  {descripcion}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Cerrar"
                className="pressable rounded-[var(--radius-sm)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PaginacionBar({
  pagina,
  limite,
  total,
  onPageChange,
}: {
  pagina: number
  limite: number
  total: number
  onPageChange: (next: number) => void
}) {
  const totalPaginas = Math.max(1, Math.ceil(total / limite))
  if (total === 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] px-4 py-3 text-xs text-[var(--color-ink-muted)]">
      <span className="font-mono-tabular">
        Página {pagina} de {totalPaginas} · {total} registros
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={pagina <= 1}
          onClick={() => onPageChange(pagina - 1)}
        >
          Anterior
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={pagina >= totalPaginas}
          onClick={() => onPageChange(pagina + 1)}
        >
          Siguiente
        </Button>
      </div>
    </div>
  )
}

interface SharedProps {
  bodegas: Bodega[]
  productos: Producto[]
  bodegaMap: Map<number, Bodega>
  productoMap: Map<number, Producto>
  esAdmin: boolean
}

function StockBodegasTab({
  bodegas,
  productoMap,
  esAdmin,
  onBodegasUpdated,
}: SharedProps & { onBodegasUpdated: () => void }) {
  const [bodegaId, setBodegaId] = useState<number>(() => bodegas[0]?.id ?? 0)
  const [bajoMinimo, setBajoMinimo] = useState(false)
  const [pagina, setPagina] = useState(1)
  const [stockData, setStockData] = useState<Paginado<Stock> | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Modal bodega (crear/editar)
  const [bodegaModalOpen, setBodegaModalOpen] = useState(false)
  const [editBodega, setEditBodega] = useState<Bodega | null>(null)
  const [bCodigo, setBCodigo] = useState('')
  const [bNombre, setBNombre] = useState('')
  const [bCiudad, setBCiudad] = useState('')
  const [bDireccion, setBDireccion] = useState('')
  const [bActiva, setBActiva] = useState(true)
  const [guardandoBodega, setGuardandoBodega] = useState(false)
  const [bodegaError, setBodegaError] = useState<string | null>(null)

  // Modal confirmar baja bodega
  const [bajaBodega, setBajaBodega] = useState<Bodega | null>(null)
  const [dandoBaja, setDandoBaja] = useState(false)

  // Modal editar stock mínimo
  const [minStockItem, setMinStockItem] = useState<Stock | null>(null)
  const [nuevoMinimo, setNuevoMinimo] = useState('')
  const [guardandoMinimo, setGuardandoMinimo] = useState(false)
  const [minimoError, setMinimoError] = useState<string | null>(null)

  const effectiveBodegaId = useMemo(
    () => (bodegas.some((b) => b.id === bodegaId) ? bodegaId : (bodegas[0]?.id ?? 0)),
    [bodegas, bodegaId],
  )
  const [refreshTick, setRefreshTick] = useState(0)

  const recargarStock = useCallback(() => {
    setRefreshTick((t) => t + 1)
  }, [])

  useEffect(() => {
    if (!effectiveBodegaId) return
    let cancelado = false
    void Promise.resolve().then(async () => {
      if (cancelado) return
      setCargando(true)
      setError(null)
      try {
        const res = await inventarioApi.stockDeBodega(effectiveBodegaId, {
          pagina,
          limite: 15,
          bajoMinimo: bajoMinimo ? true : undefined,
        })
        if (!cancelado) setStockData(res)
      } catch (err) {
        if (!cancelado) setError(getErrorMessage(err))
      } finally {
        if (!cancelado) setCargando(false)
      }
    })
    return () => {
      cancelado = true
    }
  }, [effectiveBodegaId, pagina, bajoMinimo, refreshTick])

  const bodegaSeleccionada = useMemo(
    () => bodegas.find((b) => b.id === effectiveBodegaId) ?? null,
    [bodegas, effectiveBodegaId],
  )

  function abrirCrearBodega() {
    setEditBodega(null)
    setBCodigo('')
    setBNombre('')
    setBCiudad('')
    setBDireccion('')
    setBActiva(true)
    setBodegaError(null)
    setBodegaModalOpen(true)
  }

  function abrirEditarBodega(b: Bodega) {
    setEditBodega(b)
    setBCodigo(b.codigo)
    setBNombre(b.nombre)
    setBCiudad(b.ciudad)
    setBDireccion(b.direccion ?? '')
    setBActiva(b.activa)
    setBodegaError(null)
    setBodegaModalOpen(true)
  }

  async function handleGuardarBodega(e: React.FormEvent) {
    e.preventDefault()
    setGuardandoBodega(true)
    setBodegaError(null)
    try {
      if (editBodega) {
        await inventarioApi.actualizarBodega(editBodega.id, {
          codigo: bCodigo.trim(),
          nombre: bNombre.trim(),
          ciudad: bCiudad.trim(),
          direccion: bDireccion.trim() || undefined,
          activa: bActiva,
        })
      } else {
        await inventarioApi.crearBodega({
          codigo: bCodigo.trim(),
          nombre: bNombre.trim(),
          ciudad: bCiudad.trim(),
          direccion: bDireccion.trim() || undefined,
        })
      }
      setBodegaModalOpen(false)
      onBodegasUpdated()
    } catch (err) {
      setBodegaError(getErrorMessage(err))
    } finally {
      setGuardandoBodega(false)
    }
  }

  async function handleDarDeBajaBodega() {
    if (!bajaBodega) return
    setDandoBaja(true)
    try {
      await inventarioApi.darDeBajaBodega(bajaBodega.id)
      setBajaBodega(null)
      onBodegasUpdated()
    } catch (err) {
      setError(getErrorMessage(err))
      setBajaBodega(null)
    } finally {
      setDandoBaja(false)
    }
  }

  function abrirEditarMinimo(item: Stock) {
    setMinStockItem(item)
    setNuevoMinimo(String(item.stockMinimo))
    setMinimoError(null)
  }

  async function handleGuardarMinimo(e: React.FormEvent) {
    e.preventDefault()
    if (!minStockItem) return
    const val = Number(nuevoMinimo)
    if (!Number.isFinite(val) || val < 0) {
      setMinimoError('Ingresa un valor numérico mayor o igual a 0.')
      return
    }
    setGuardandoMinimo(true)
    setMinimoError(null)
    try {
      await inventarioApi.fijarStockMinimo(minStockItem.bodegaId, minStockItem.productoId, val)
      setMinStockItem(null)
      recargarStock()
    } catch (err) {
      setMinimoError(getErrorMessage(err))
    } finally {
      setGuardandoMinimo(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex md:items-end md:gap-4">
            <div className="min-w-[220px]">
              <label htmlFor="stock-bodega-select" className={LABEL_CLS}>
                Bodega
              </label>
              <select
                id="stock-bodega-select"
                value={effectiveBodegaId}
                onChange={(e) => {
                  setBodegaId(Number(e.target.value))
                  setPagina(1)
                }}
                className={INPUT_CLS}
              >
                {bodegas.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nombre} ({b.ciudad}){!b.activa ? ' · Inactiva' : ''}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] px-3 text-sm font-medium text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={bajoMinimo}
                onChange={(e) => {
                  setBajoMinimo(e.target.checked)
                  setPagina(1)
                }}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>Solo bajo mínimo</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={recargarStock}>
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar
            </Button>
            {esAdmin && (
              <>
                <Button type="button" variant="primary" size="sm" onClick={abrirCrearBodega}>
                  <Plus className="h-3.5 w-3.5" />
                  Nueva bodega
                </Button>
                {bodegaSeleccionada && (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => abrirEditarBodega(bodegaSeleccionada)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar bodega
                    </Button>
                    {bodegaSeleccionada.activa && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => setBajaBodega(bodegaSeleccionada)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Dar de baja
                      </Button>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </Card>

      {error && <ErrorBanner mensaje={error} onRetry={recargarStock} />}

      <Card className="overflow-hidden">
        {cargando ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">Cargando existencias...</div>
        ) : !stockData || stockData.datos.length === 0 ? (
          <div className="p-6">
            <EmptyState
              titulo="Sin registros de stock"
              descripcion={
                bajoMinimo
                  ? 'No hay productos bajo mínimo en esta bodega.'
                  : 'Esta bodega aún no tiene movimientos o existencias registradas.'
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3 text-right">Stock actual</th>
                    <th className="px-4 py-3 text-right">Stock mínimo</th>
                    <th className="px-4 py-3">Estado</th>
                    {esAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {stockData.datos.map((row) => {
                    const prod = productoMap.get(row.productoId)
                    const est = estadoStockBadge(row.cantidad, row.stockMinimo)
                    return (
                      <tr key={`${row.bodegaId}-${row.productoId}`} className="hover:bg-[var(--color-surface-muted)]/60">
                        <td className="px-4 py-3 font-mono-tabular text-xs font-medium text-[var(--color-ink)]">
                          {prod ? prod.codigo : `#${row.productoId}`}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--color-ink)]">
                            {prod ? prod.nombre : `Producto #${row.productoId}`}
                          </div>
                          {prod && (
                            <div className="text-xs text-[var(--color-ink-subtle)]">
                              {prod.categoria.nombre} · {prod.unidadMedida}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[var(--color-ink)]">
                          {row.cantidad}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-[var(--color-ink-muted)]">
                          {row.stockMinimo}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={est.tone}>
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                est.tone === 'ok'
                                  ? 'bg-[var(--color-stock-ok)]'
                                  : est.tone === 'warn'
                                    ? 'bg-[var(--color-stock-warn)]'
                                    : 'bg-[var(--color-stock-crit)]'
                              }`}
                            />
                            {est.label}
                          </Badge>
                        </td>
                        {esAdmin && (
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => abrirEditarMinimo(row)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Fijar mínimo
                            </Button>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <PaginacionBar
              pagina={stockData.pagina}
              limite={stockData.limite}
              total={stockData.total}
              onPageChange={setPagina}
            />
          </>
        )}
      </Card>

      {/* Modal Crear / Editar Bodega */}
      <Modal
        open={bodegaModalOpen}
        onOpenChange={setBodegaModalOpen}
        titulo={editBodega ? 'Editar bodega' : 'Nueva bodega'}
        descripcion="Configura los datos operativos de la sede."
      >
        <form onSubmit={(e) => void handleGuardarBodega(e)} className="space-y-3">
          {bodegaError && <ErrorBanner mensaje={bodegaError} />}
          <div>
            <label className={LABEL_CLS}>Código</label>
            <input
              required
              value={bCodigo}
              onChange={(e) => setBCodigo(e.target.value)}
              placeholder="BOD-MZL"
              className={`${INPUT_SM_CLS} font-mono-tabular`}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Nombre</label>
            <input
              required
              value={bNombre}
              onChange={(e) => setBNombre(e.target.value)}
              placeholder="Bodega Principal Manizales"
              className={INPUT_SM_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Ciudad</label>
            <input
              required
              value={bCiudad}
              onChange={(e) => setBCiudad(e.target.value)}
              placeholder="Manizales"
              className={INPUT_SM_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Dirección (opcional)</label>
            <input
              value={bDireccion}
              onChange={(e) => setBDireccion(e.target.value)}
              placeholder="Zona Industrial Juanchito"
              className={INPUT_SM_CLS}
            />
          </div>
          {editBodega && (
            <label className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={bActiva}
                onChange={(e) => setBActiva(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              Bodega activa
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setBodegaModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={guardandoBodega}>
              {guardandoBodega ? 'Guardando...' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Baja Bodega */}
      <Modal
        open={Boolean(bajaBodega)}
        onOpenChange={(open) => {
          if (!open) setBajaBodega(null)
        }}
        titulo="Dar de baja bodega"
        descripcion={
          bajaBodega
            ? `¿Confirmas desactivar la bodega ${bajaBodega.nombre} (${bajaBodega.codigo})?`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setBajaBodega(null)}>
            Cancelar
          </Button>
          <Button type="button" variant="danger" size="sm" disabled={dandoBaja} onClick={() => void handleDarDeBajaBodega()}>
            {dandoBaja ? 'Procesando...' : 'Confirmar baja'}
          </Button>
        </div>
      </Modal>

      {/* Modal Fijar Stock Mínimo */}
      <Modal
        open={Boolean(minStockItem)}
        onOpenChange={(open) => {
          if (!open) setMinStockItem(null)
        }}
        titulo="Editar stock mínimo"
        descripcion={
          minStockItem
            ? `Producto: ${productoMap.get(minStockItem.productoId)?.nombre ?? `#${minStockItem.productoId}`}`
            : undefined
        }
      >
        <form onSubmit={(e) => void handleGuardarMinimo(e)} className="space-y-3">
          {minimoError && <ErrorBanner mensaje={minimoError} />}
          <div>
            <label className={LABEL_CLS}>Stock mínimo</label>
            <input
              type="number"
              min={0}
              required
              value={nuevoMinimo}
              onChange={(e) => setNuevoMinimo(e.target.value)}
              className={`${INPUT_SM_CLS} font-mono-tabular`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setMinStockItem(null)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={guardandoMinimo}>
              {guardandoMinimo ? 'Guardando...' : 'Actualizar mínimo'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

type TipoMovimientoManual = 'ENTRADA' | 'SALIDA' | 'AJUSTE' | 'TRASLADO'

const TIPOS_MOVIMIENTO_MANUAL: Array<{ value: TipoMovimientoManual; label: string }> = [
  { value: 'ENTRADA', label: 'Entrada' },
  { value: 'SALIDA', label: 'Salida' },
  { value: 'AJUSTE', label: 'Ajuste' },
  { value: 'TRASLADO', label: 'Traslado' },
]

function generarIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

function MovimientosTab({ bodegas, productos, bodegaMap, productoMap }: SharedProps) {
  const [tipo, setTipo] = useState<TipoMovimientoManual>('ENTRADA')
  const [productoId, setProductoId] = useState<number>(() => productos[0]?.id ?? 0)
  const [cantidad, setCantidad] = useState<string>('1')
  const [bodegaOrigenId, setBodegaOrigenId] = useState<number>(() => bodegas[0]?.id ?? 0)
  const [bodegaDestinoId, setBodegaDestinoId] = useState<number>(() => bodegas[1]?.id ?? bodegas[0]?.id ?? 0)
  const [motivo, setMotivo] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState(generarIdempotencyKey)

  const [enviando, setEnviando] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [feedbackOk, setFeedbackOk] = useState<Movimiento | null>(null)

  // Historial paginado y filtros
  const [fProductoId, setFProductoId] = useState<string>('')
  const [fBodegaId, setFBodegaId] = useState<string>('')
  const [fTipo, setFTipo] = useState<string>('')
  const [fDesde, setFDesde] = useState<string>('')
  const [fHasta, setFHasta] = useState<string>('')
  const [pagina, setPagina] = useState(1)
  const [historial, setHistorial] = useState<Paginado<Movimiento> | null>(null)
  const [cargandoHist, setCargandoHist] = useState(false)
  const [histError, setHistError] = useState<string | null>(null)

  const effectiveProductoId = useMemo(
    () => (productos.some((p) => p.id === productoId) ? productoId : (productos[0]?.id ?? 0)),
    [productos, productoId],
  )
  const effectiveOrigenId = useMemo(
    () => (bodegas.some((b) => b.id === bodegaOrigenId) ? bodegaOrigenId : (bodegas[0]?.id ?? 0)),
    [bodegas, bodegaOrigenId],
  )
  const effectiveDestinoId = useMemo(
    () => (bodegas.some((b) => b.id === bodegaDestinoId) ? bodegaDestinoId : (bodegas[1]?.id ?? bodegas[0]?.id ?? 0)),
    [bodegas, bodegaDestinoId],
  )
  const [refreshTick, setRefreshTick] = useState(0)

  const recargarHistorial = useCallback(() => {
    setRefreshTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let cancelado = false
    void Promise.resolve().then(async () => {
      if (cancelado) return
      setCargandoHist(true)
      setHistError(null)
      try {
        const res = await inventarioApi.listarMovimientos({
          pagina,
          limite: 15,
          productoId: fProductoId ? Number(fProductoId) : undefined,
          bodegaId: fBodegaId ? Number(fBodegaId) : undefined,
          tipo: fTipo ? (fTipo as TipoMovimiento) : undefined,
          desde: fDesde || undefined,
          hasta: fHasta || undefined,
        })
        if (!cancelado) setHistorial(res)
      } catch (err) {
        if (!cancelado) setHistError(getErrorMessage(err))
      } finally {
        if (!cancelado) setCargandoHist(false)
      }
    })
    return () => {
      cancelado = true
    }
  }, [pagina, fProductoId, fBodegaId, fTipo, fDesde, fHasta, refreshTick])

  const necesitaOrigen = tipo === 'SALIDA' || tipo === 'TRASLADO'
  const necesitaDestino = tipo === 'ENTRADA' || tipo === 'TRASLADO' || tipo === 'AJUSTE'

  async function handleRegistrar(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    setFeedbackOk(null)

    const cantNum = Number(cantidad)
    if (!effectiveProductoId) {
      setFormError('Selecciona un producto.')
      return
    }
    if (!Number.isFinite(cantNum) || cantNum <= 0) {
      setFormError('La cantidad debe ser mayor a 0.')
      return
    }
    if (tipo === 'TRASLADO' && effectiveOrigenId === effectiveDestinoId) {
      setFormError('La bodega origen y destino deben ser distintas para un traslado.')
      return
    }

    setEnviando(true)
    try {
      const mov = await inventarioApi.registrarMovimiento(
        {
          tipo,
          productoId: effectiveProductoId,
          cantidad: cantNum,
          bodegaOrigenId: necesitaOrigen ? effectiveOrigenId : null,
          bodegaDestinoId: necesitaDestino ? effectiveDestinoId : null,
          motivo: motivo.trim() || undefined,
        },
        idempotencyKey,
      )
      setFeedbackOk(mov)
      setMotivo('')
      setCantidad('1')
      setIdempotencyKey(generarIdempotencyKey())
      setPagina(1)
      recargarHistorial()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Formulario ágil móvil-first RNF18 (inputs h-11) */}
      <Card className="p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-ink)]">Registrar movimiento</h2>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Operación rápida en piso con protección de idempotencia.
            </p>
          </div>
          <span className="font-mono-tabular text-[11px] text-[var(--color-ink-subtle)]">
            Key: {idempotencyKey.slice(0, 8)}…
          </span>
        </div>

        <form onSubmit={(e) => void handleRegistrar(e)} className="space-y-4">
          {formError && <ErrorBanner mensaje={formError} />}
          {feedbackOk && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--color-stock-ok-bg)] px-3.5 py-2.5 text-sm text-[var(--fa-emerald-700)]"
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-semibold">Movimiento #{feedbackOk.id} registrado</span> ({feedbackOk.tipo} ·{' '}
                <span className="font-mono-tabular">{feedbackOk.cantidad}</span> uds).
                {feedbackOk.saldoDestino !== null && (
                  <span className="ml-2 font-mono-tabular">Saldo destino: {feedbackOk.saldoDestino}</span>
                )}
                {feedbackOk.saldoOrigen !== null && (
                  <span className="ml-2 font-mono-tabular">Saldo origen: {feedbackOk.saldoOrigen}</span>
                )}
              </div>
            </div>
          )}

          {/* Selector táctil de tipo */}
          <div>
            <span className={LABEL_CLS}>Tipo de movimiento</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TIPOS_MOVIMIENTO_MANUAL.map((item) => {
                const active = tipo === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setTipo(item.value)}
                    className={`pressable h-11 rounded-[var(--radius-md)] border px-3 text-sm font-semibold ${
                      active
                        ? 'border-[var(--color-surface-dark)] bg-[var(--color-surface-dark)] text-white'
                        : 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="mov-producto" className={LABEL_CLS}>
                Producto
              </label>
              <select
                id="mov-producto"
                value={effectiveProductoId}
                onChange={(e) => setProductoId(Number(e.target.value))}
                className={INPUT_CLS}
                required
              >
                {productos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo} — {p.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mov-cantidad" className={LABEL_CLS}>
                Cantidad
              </label>
              <input
                id="mov-cantidad"
                type="number"
                min={1}
                step="1"
                inputMode="numeric"
                required
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                className={`${INPUT_CLS} font-mono-tabular`}
              />
            </div>

            {necesitaOrigen && (
              <div>
                <label htmlFor="mov-origen" className={LABEL_CLS}>
                  Bodega origen
                </label>
                <select
                  id="mov-origen"
                  value={effectiveOrigenId}
                  onChange={(e) => setBodegaOrigenId(Number(e.target.value))}
                  className={INPUT_CLS}
                  required
                >
                  {bodegas.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nombre} ({b.ciudad})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {necesitaDestino && (
              <div>
                <label htmlFor="mov-destino" className={LABEL_CLS}>
                  {tipo === 'AJUSTE' ? 'Bodega' : 'Bodega destino'}
                </label>
                <select
                  id="mov-destino"
                  value={effectiveDestinoId}
                  onChange={(e) => setBodegaDestinoId(Number(e.target.value))}
                  className={INPUT_CLS}
                  required
                >
                  {bodegas.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nombre} ({b.ciudad})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="md:col-span-2 lg:col-span-2">
              <label htmlFor="mov-motivo" className={LABEL_CLS}>
                Motivo / Observación (opcional)
              </label>
              <input
                id="mov-motivo"
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej. Despacho mostrador, conteo cíclico, reposición..."
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="lg" disabled={enviando} className="w-full sm:w-auto">
              <ArrowLeftRight className="h-4 w-4" />
              {enviando ? 'Registrando...' : 'Registrar movimiento'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Filtros e historial */}
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--color-border)] p-4">
          <h3 className="mb-3 text-sm font-semibold text-[var(--color-ink)]">Historial de movimientos</h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <select
              aria-label="Filtrar por producto"
              value={fProductoId}
              onChange={(e) => {
                setFProductoId(e.target.value)
                setPagina(1)
              }}
              className={INPUT_SM_CLS}
            >
              <option value="">Todos los productos</option>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.codigo} — {p.nombre}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por bodega"
              value={fBodegaId}
              onChange={(e) => {
                setFBodegaId(e.target.value)
                setPagina(1)
              }}
              className={INPUT_SM_CLS}
            >
              <option value="">Todas las bodegas</option>
              {bodegas.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nombre}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por tipo"
              value={fTipo}
              onChange={(e) => {
                setFTipo(e.target.value)
                setPagina(1)
              }}
              className={INPUT_SM_CLS}
            >
              <option value="">Todos los tipos</option>
              <option value="ENTRADA">ENTRADA</option>
              <option value="SALIDA">SALIDA</option>
              <option value="AJUSTE">AJUSTE</option>
              <option value="TRASLADO">TRASLADO</option>
              <option value="DEVOLUCION_CLIENTE">DEVOLUCION_CLIENTE</option>
              <option value="DEVOLUCION_PROVEEDOR">DEVOLUCION_PROVEEDOR</option>
            </select>

            <input
              type="date"
              aria-label="Desde"
              value={fDesde}
              onChange={(e) => {
                setFDesde(e.target.value)
                setPagina(1)
              }}
              className={`${INPUT_SM_CLS} font-mono-tabular`}
            />

            <input
              type="date"
              aria-label="Hasta"
              value={fHasta}
              onChange={(e) => {
                setFHasta(e.target.value)
                setPagina(1)
              }}
              className={`${INPUT_SM_CLS} font-mono-tabular`}
            />
          </div>
        </div>

        {histError && (
          <div className="p-4">
            <ErrorBanner mensaje={histError} onRetry={recargarHistorial} />
          </div>
        )}

        {cargandoHist ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">Cargando historial...</div>
        ) : !historial || historial.datos.length === 0 ? (
          <div className="p-6">
            <EmptyState
              titulo="Sin movimientos"
              descripcion="No se encontraron movimientos con los filtros seleccionados."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3">Origen / Destino</th>
                    <th className="px-4 py-3 text-right">Cantidad</th>
                    <th className="px-4 py-3">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {historial.datos.map((m) => {
                    const prod = productoMap.get(m.productoId)
                    const orig = m.bodegaOrigenId ? bodegaMap.get(m.bodegaOrigenId)?.nombre ?? `#${m.bodegaOrigenId}` : '—'
                    const dest = m.bodegaDestinoId ? bodegaMap.get(m.bodegaDestinoId)?.nombre ?? `#${m.bodegaDestinoId}` : '—'
                    return (
                      <tr key={m.id} className="hover:bg-[var(--color-surface-muted)]/60">
                        <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--color-ink-muted)]">#{m.id}</td>
                        <td className="px-4 py-3 font-mono-tabular text-xs whitespace-nowrap">{formatFecha(m.fecha)}</td>
                        <td className="px-4 py-3">
                          <Badge tone={m.tipo === 'SALIDA' || m.tipo === 'DEVOLUCION_PROVEEDOR' ? 'warn' : 'ok'}>
                            {m.tipo}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                            {prod?.codigo ?? `#${m.productoId}`}
                          </span>{' '}
                          <span className="font-medium text-[var(--color-ink)]">{prod?.nombre ?? ''}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-muted)]">
                          {orig} → {dest}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold">{m.cantidad}</td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-muted)]">{m.motivo ?? '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <PaginacionBar
              pagina={historial.pagina}
              limite={historial.limite}
              total={historial.total}
              onPageChange={setPagina}
            />
          </>
        )}
      </Card>
    </div>
  )
}

function KardexTab({ bodegas, productos, bodegaMap }: SharedProps) {
  const [productoId, setProductoId] = useState<number>(() => productos[0]?.id ?? 0)
  const [bodegaId, setBodegaId] = useState<string>('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [pagina, setPagina] = useState(1)
  const [data, setData] = useState<Paginado<LineaKardex> | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const effectiveProductoId = useMemo(
    () => (productos.some((p) => p.id === productoId) ? productoId : (productos[0]?.id ?? 0)),
    [productos, productoId],
  )
  const [refreshTick, setRefreshTick] = useState(0)

  const recargarKardex = useCallback(() => {
    setRefreshTick((t) => t + 1)
  }, [])

  useEffect(() => {
    if (!effectiveProductoId) return
    let cancelado = false
    void Promise.resolve().then(async () => {
      if (cancelado) return
      setCargando(true)
      setError(null)
      try {
        const res = await inventarioApi.kardex({
          productoId: effectiveProductoId,
          bodegaId: bodegaId ? Number(bodegaId) : undefined,
          desde: desde || undefined,
          hasta: hasta || undefined,
          pagina,
          limite: 20,
        })
        if (!cancelado) setData(res)
      } catch (err) {
        if (!cancelado) setError(getErrorMessage(err))
      } finally {
        if (!cancelado) setCargando(false)
      }
    })
    return () => {
      cancelado = true
    }
  }, [effectiveProductoId, bodegaId, desde, hasta, pagina, refreshTick])

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="kardex-producto" className={LABEL_CLS}>
              Producto (obligatorio)
            </label>
            <select
              id="kardex-producto"
              value={effectiveProductoId}
              onChange={(e) => {
                setProductoId(Number(e.target.value))
                setPagina(1)
              }}
              className={INPUT_CLS}
            >
              {productos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.codigo} — {p.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="kardex-bodega" className={LABEL_CLS}>
              Bodega (opcional)
            </label>
            <select
              id="kardex-bodega"
              value={bodegaId}
              onChange={(e) => {
                setBodegaId(e.target.value)
                setPagina(1)
              }}
              className={INPUT_CLS}
            >
              <option value="">Todas las bodegas</option>
              {bodegas.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="kardex-desde" className={LABEL_CLS}>
              Desde
            </label>
            <input
              id="kardex-desde"
              type="date"
              value={desde}
              onChange={(e) => {
                setDesde(e.target.value)
                setPagina(1)
              }}
              className={`${INPUT_CLS} font-mono-tabular`}
            />
          </div>

          <div>
            <label htmlFor="kardex-hasta" className={LABEL_CLS}>
              Hasta
            </label>
            <input
              id="kardex-hasta"
              type="date"
              value={hasta}
              onChange={(e) => {
                setHasta(e.target.value)
                setPagina(1)
              }}
              className={`${INPUT_CLS} font-mono-tabular`}
            />
          </div>
        </div>
      </Card>

      {error && <ErrorBanner mensaje={error} onRetry={recargarKardex} />}

      <Card className="overflow-hidden">
        {cargando ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">Cargando Kardex...</div>
        ) : !data || data.datos.length === 0 ? (
          <div className="p-6">
            <EmptyState
              titulo="Sin líneas de Kardex"
              descripcion="No hay movimientos registrados para este producto en el rango indicado."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <tr>
                    <th className="px-4 py-3">Mov. ID</th>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Bodega</th>
                    <th className="px-4 py-3 text-right">Entrada</th>
                    <th className="px-4 py-3 text-right">Salida</th>
                    <th className="px-4 py-3 text-right">Saldo acumulado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {data.datos.map((row) => (
                    <tr key={`${row.movimientoId}-${row.bodegaId}`} className="hover:bg-[var(--color-surface-muted)]/60">
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                        #{row.movimientoId}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs whitespace-nowrap">{formatFecha(row.fecha)}</td>
                      <td className="px-4 py-3">
                        <Badge tone="neutral">{row.tipo}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--color-ink)]">
                        {bodegaMap.get(row.bodegaId)?.nombre ?? `Bodega #${row.bodegaId}`}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-[var(--fa-emerald-700)]">
                        {row.entrada > 0 ? `+${row.entrada}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-[var(--fa-red-700)]">
                        {row.salida > 0 ? `-${row.salida}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[var(--color-ink)]">
                        {row.saldo}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginacionBar
              pagina={data.pagina}
              limite={data.limite}
              total={data.total}
              onPageChange={setPagina}
            />
          </>
        )}
      </Card>
    </div>
  )
}

function DevolucionesTab({ bodegas, productos, bodegaMap, productoMap }: SharedProps) {
  const [tipo, setTipo] = useState<TipoDevolucion>('CLIENTE')
  const [productoId, setProductoId] = useState<number>(() => productos[0]?.id ?? 0)
  const [bodegaId, setBodegaId] = useState<number>(() => bodegas[0]?.id ?? 0)
  const [cantidad, setCantidad] = useState('1')
  const [motivo, setMotivo] = useState('')
  const [referencia, setReferencia] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const [filtroTipo, setFiltroTipo] = useState<string>('')
  const [pagina, setPagina] = useState(1)
  const [lista, setLista] = useState<Paginado<Devolucion> | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const effectiveProductoId = useMemo(
    () => (productos.some((p) => p.id === productoId) ? productoId : (productos[0]?.id ?? 0)),
    [productos, productoId],
  )
  const effectiveBodegaId = useMemo(
    () => (bodegas.some((b) => b.id === bodegaId) ? bodegaId : (bodegas[0]?.id ?? 0)),
    [bodegas, bodegaId],
  )
  const [refreshTick, setRefreshTick] = useState(0)

  const recargar = useCallback(() => {
    setRefreshTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let cancelado = false
    void Promise.resolve().then(async () => {
      if (cancelado) return
      setCargando(true)
      setError(null)
      try {
        const res = await inventarioApi.listarDevoluciones({
          pagina,
          limite: 15,
          tipo: filtroTipo ? (filtroTipo as TipoDevolucion) : undefined,
        })
        if (!cancelado) setLista(res)
      } catch (err) {
        if (!cancelado) setError(getErrorMessage(err))
      } finally {
        if (!cancelado) setCargando(false)
      }
    })
    return () => {
      cancelado = true
    }
  }, [pagina, filtroTipo, refreshTick])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    setFeedback(null)
    const cant = Number(cantidad)
    if (!Number.isFinite(cant) || cant <= 0) {
      setFormError('La cantidad debe ser mayor a 0.')
      return
    }
    if (!motivo.trim()) {
      setFormError('El motivo es obligatorio.')
      return
    }
    setEnviando(true)
    try {
      const dev = await inventarioApi.registrarDevolucion({
        tipo,
        productoId: effectiveProductoId,
        bodegaId: effectiveBodegaId,
        cantidad: cant,
        motivo: motivo.trim(),
        referencia: referencia.trim() || undefined,
      })
      setFeedback(`Devolución #${dev.id} (${dev.tipo}) registrada correctamente.`)
      setMotivo('')
      setReferencia('')
      setCantidad('1')
      setPagina(1)
      recargar()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--color-ink)]">Registrar devolución</h2>
        <p className="mb-4 text-xs text-[var(--color-ink-muted)]">
          CLIENTE ingresa unidades al stock; PROVEEDOR descuenta unidades del stock.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && <ErrorBanner mensaje={formError} />}
          {feedback && (
            <div className="rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--color-stock-ok-bg)] px-3.5 py-2.5 text-sm text-[var(--fa-emerald-700)]">
              {feedback}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="dev-tipo" className={LABEL_CLS}>
                Tipo de devolución
              </label>
              <select
                id="dev-tipo"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoDevolucion)}
                className={INPUT_CLS}
              >
                <option value="CLIENTE">CLIENTE (entra stock)</option>
                <option value="PROVEEDOR">PROVEEDOR (sale stock)</option>
              </select>
            </div>

            <div>
              <label htmlFor="dev-producto" className={LABEL_CLS}>
                Producto
              </label>
              <select
                id="dev-producto"
                value={effectiveProductoId}
                onChange={(e) => setProductoId(Number(e.target.value))}
                className={INPUT_CLS}
                required
              >
                {productos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo} — {p.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dev-bodega" className={LABEL_CLS}>
                Bodega
              </label>
              <select
                id="dev-bodega"
                value={effectiveBodegaId}
                onChange={(e) => setBodegaId(Number(e.target.value))}
                className={INPUT_CLS}
                required
              >
                {bodegas.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dev-cantidad" className={LABEL_CLS}>
                Cantidad
              </label>
              <input
                id="dev-cantidad"
                type="number"
                min={1}
                required
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                className={`${INPUT_CLS} font-mono-tabular`}
              />
            </div>

            <div>
              <label htmlFor="dev-referencia" className={LABEL_CLS}>
                Referencia (factura / orden)
              </label>
              <input
                id="dev-referencia"
                type="text"
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder="FAC-1024 / OC-88"
                className={`${INPUT_CLS} font-mono-tabular`}
              />
            </div>

            <div>
              <label htmlFor="dev-motivo" className={LABEL_CLS}>
                Motivo
              </label>
              <input
                id="dev-motivo"
                type="text"
                required
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Producto defectuoso, error de despacho..."
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="lg" disabled={enviando}>
              <RotateCcw className="h-4 w-4" />
              {enviando ? 'Guardando...' : 'Registrar devolución'}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] p-4">
          <h3 className="text-sm font-semibold text-[var(--color-ink)]">Historial de devoluciones</h3>
          <select
            aria-label="Filtrar devoluciones por tipo"
            value={filtroTipo}
            onChange={(e) => {
              setFiltroTipo(e.target.value)
              setPagina(1)
            }}
            className="h-9 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
          >
            <option value="">Todos los tipos</option>
            <option value="CLIENTE">CLIENTE</option>
            <option value="PROVEEDOR">PROVEEDOR</option>
          </select>
        </div>

        {error && (
          <div className="p-4">
            <ErrorBanner mensaje={error} onRetry={recargar} />
          </div>
        )}

        {cargando ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">Cargando devoluciones...</div>
        ) : !lista || lista.datos.length === 0 ? (
          <div className="p-6">
            <EmptyState titulo="Sin devoluciones" descripcion="No hay devoluciones registradas con este filtro." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3">Bodega</th>
                    <th className="px-4 py-3 text-right">Cant.</th>
                    <th className="px-4 py-3">Referencia</th>
                    <th className="px-4 py-3">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {lista.datos.map((d) => {
                    const prod = productoMap.get(d.productoId)
                    return (
                      <tr key={d.id} className="hover:bg-[var(--color-surface-muted)]/60">
                        <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--color-ink-muted)]">#{d.id}</td>
                        <td className="px-4 py-3 font-mono-tabular text-xs whitespace-nowrap">{formatFecha(d.fecha)}</td>
                        <td className="px-4 py-3">
                          <Badge tone={d.tipo === 'CLIENTE' ? 'ok' : 'warn'}>{d.tipo}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                            {prod?.codigo ?? `#${d.productoId}`}
                          </span>{' '}
                          <span className="font-medium">{prod?.nombre ?? ''}</span>
                        </td>
                        <td className="px-4 py-3 text-xs">{bodegaMap.get(d.bodegaId)?.nombre ?? `#${d.bodegaId}`}</td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold">{d.cantidad}</td>
                        <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                          {d.referencia ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-muted)]">{d.motivo}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <PaginacionBar pagina={lista.pagina} limite={lista.limite} total={lista.total} onPageChange={setPagina} />
          </>
        )}
      </Card>
    </div>
  )
}

function estadoSugerenciaTone(estado: EstadoSugerencia): 'warn' | 'ok' | 'crit' | 'neutral' {
  if (estado === 'PENDIENTE') return 'warn'
  if (estado === 'ACEPTADA') return 'ok'
  if (estado === 'RECHAZADA') return 'crit'
  return 'neutral'
}

function SugerenciasTab({ bodegaMap, productoMap, esAdmin }: SharedProps) {
  const [estado, setEstado] = useState<string>('PENDIENTE')
  const [pagina, setPagina] = useState(1)
  const [data, setData] = useState<Paginado<Sugerencia> | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [accionConfirm, setAccionConfirm] = useState<{ tipo: 'aceptar' | 'rechazar'; sug: Sugerencia } | null>(null)
  const [procesando, setProcesando] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  const recargar = useCallback(() => {
    setRefreshTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let cancelado = false
    void Promise.resolve().then(async () => {
      if (cancelado) return
      setCargando(true)
      setError(null)
      try {
        const res = await inventarioApi.listarSugerencias({
          pagina,
          limite: 15,
          estado: estado ? (estado as EstadoSugerencia) : undefined,
        })
        if (!cancelado) setData(res)
      } catch (err) {
        if (!cancelado) setError(getErrorMessage(err))
      } finally {
        if (!cancelado) setCargando(false)
      }
    })
    return () => {
      cancelado = true
    }
  }, [pagina, estado, refreshTick])

  async function handleConfirmarAccion() {
    if (!accionConfirm) return
    setProcesando(true)
    setError(null)
    try {
      if (accionConfirm.tipo === 'aceptar') {
        await inventarioApi.aceptarSugerencia(accionConfirm.sug.id)
      } else {
        await inventarioApi.rechazarSugerencia(accionConfirm.sug.id)
      }
      setAccionConfirm(null)
      recargar()
    } catch (err) {
      setError(getErrorMessage(err))
      setAccionConfirm(null)
    } finally {
      setProcesando(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-ink)]">Sugerencias de reabastecimiento (RF16)</h2>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Traslados internos sugeridos y órdenes de compra derivadas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filtrar por estado de sugerencia"
            value={estado}
            onChange={(e) => {
              setEstado(e.target.value)
              setPagina(1)
            }}
            className="h-9 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
          >
            <option value="">Todos los estados</option>
            <option value="PENDIENTE">PENDIENTE</option>
            <option value="ACEPTADA">ACEPTADA</option>
            <option value="RECHAZADA">RECHAZADA</option>
            <option value="DERIVADA">DERIVADA</option>
          </select>
          <Button type="button" variant="secondary" size="sm" onClick={recargar}>
            <RefreshCw className="h-3.5 w-3.5" />
            Actualizar
          </Button>
        </div>
      </Card>

      {error && <ErrorBanner mensaje={error} onRetry={recargar} />}

      <Card className="overflow-hidden">
        {cargando ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">Cargando sugerencias...</div>
        ) : !data || data.datos.length === 0 ? (
          <div className="p-6">
            <EmptyState
              titulo="Sin sugerencias"
              descripcion="No hay sugerencias de reabastecimiento para el estado seleccionado."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3">Ruta / Destino</th>
                    <th className="px-4 py-3 text-right">Cantidad</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Creada</th>
                    {esAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {data.datos.map((sug) => {
                    const prod = productoMap.get(sug.productoId)
                    const orig = sug.bodegaOrigenId
                      ? bodegaMap.get(sug.bodegaOrigenId)?.nombre ?? `#${sug.bodegaOrigenId}`
                      : 'Proveedor'
                    const dest = bodegaMap.get(sug.bodegaDestinoId)?.nombre ?? `#${sug.bodegaDestinoId}`
                    const puedeDecidir = esAdmin && sug.tipo === 'TRASLADO' && sug.estado === 'PENDIENTE'
                    return (
                      <tr key={sug.id} className="hover:bg-[var(--color-surface-muted)]/60">
                        <td className="px-4 py-3 font-mono-tabular text-xs text-[var(--color-ink-muted)]">#{sug.id}</td>
                        <td className="px-4 py-3">
                          <Badge tone={sug.tipo === 'TRASLADO' ? 'dark' : 'neutral'}>{sug.tipo}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                            {prod?.codigo ?? `#${sug.productoId}`}
                          </span>{' '}
                          <span className="font-medium">{prod?.nombre ?? ''}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-muted)]">
                          {orig} → {dest}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold">{sug.cantidad}</td>
                        <td className="px-4 py-3">
                          <Badge tone={estadoSugerenciaTone(sug.estado)}>{sug.estado}</Badge>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-xs whitespace-nowrap">
                          {formatFecha(sug.creadaEn)}
                        </td>
                        {esAdmin && (
                          <td className="px-4 py-3 text-right">
                            {puedeDecidir ? (
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="accent"
                                  size="sm"
                                  onClick={() => setAccionConfirm({ tipo: 'aceptar', sug })}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Aceptar traslado
                                </Button>
                                <Button
                                  type="button"
                                  variant="danger"
                                  size="sm"
                                  onClick={() => setAccionConfirm({ tipo: 'rechazar', sug })}
                                >
                                  Rechazar
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-[var(--color-ink-subtle)]">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <PaginacionBar pagina={data.pagina} limite={data.limite} total={data.total} onPageChange={setPagina} />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(accionConfirm)}
        onOpenChange={(open) => {
          if (!open) setAccionConfirm(null)
        }}
        titulo={accionConfirm?.tipo === 'aceptar' ? 'Aceptar traslado sugerido' : 'Rechazar sugerencia'}
        descripcion={
          accionConfirm
            ? `Sugerencia #${accionConfirm.sug.id} · ${
                productoMap.get(accionConfirm.sug.productoId)?.nombre ?? `Producto #${accionConfirm.sug.productoId}`
              } (${accionConfirm.sug.cantidad} uds).`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setAccionConfirm(null)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant={accionConfirm?.tipo === 'aceptar' ? 'accent' : 'danger'}
            size="sm"
            disabled={procesando}
            onClick={() => void handleConfirmarAccion()}
          >
            {procesando ? 'Procesando...' : accionConfirm?.tipo === 'aceptar' ? 'Confirmar traslado' : 'Confirmar rechazo'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}

export function InventarioPage() {
  const { esAdmin } = useAuth()
  const [bodegas, setBodegas] = useState<Bodega[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [cargandoBase, setCargandoBase] = useState(true)
  const [errorBase, setErrorBase] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const recargarBase = useCallback(() => {
    setRefreshTick((t) => t + 1)
  }, [])

  useEffect(() => {
    let cancelado = false
    void Promise.resolve().then(async () => {
      if (cancelado) return
      setCargandoBase(true)
      setErrorBase(null)
      try {
        const [bodRes, prodRes] = await Promise.all([
          inventarioApi.listarBodegas({ limite: 100 }),
          catalogoApi.listarProductos({ limite: 100 }),
        ])
        if (cancelado) return
        setBodegas(bodRes.datos)
        setProductos(prodRes.datos)
      } catch (err) {
        if (!cancelado) setErrorBase(getErrorMessage(err))
      } finally {
        if (!cancelado) setCargandoBase(false)
      }
    })
    return () => {
      cancelado = true
    }
  }, [refreshTick])

  const bodegaMap = useMemo(() => new Map(bodegas.map((b) => [b.id, b])), [bodegas])
  const productoMap = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])

  const tabTriggerCls =
    'pressable inline-flex items-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] data-[state=active]:bg-[var(--color-surface-dark)] data-[state=active]:text-white'

  return (
    <div className="enter-subtle space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-2xl font-bold text-[var(--color-ink)]">Operación de Inventario</h1>
          <p className="text-sm text-[var(--color-ink-muted)]">
            Control de existencias por bodega, movimientos en piso, Kardex, devoluciones y reabastecimiento.
          </p>
        </div>
      </div>

      {errorBase && <ErrorBanner mensaje={errorBase} onRetry={recargarBase} />}

      {cargandoBase ? (
        <Card className="p-8 text-center text-sm text-[var(--color-ink-muted)]">
          Cargando catálogo y bodegas...
        </Card>
      ) : (
        <Tabs.Root defaultValue="stock" className="space-y-4">
          <Tabs.List
            aria-label="Secciones de inventario"
            className="flex gap-1 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5"
          >
            <Tabs.Trigger value="stock" className={tabTriggerCls}>
              <Warehouse className="h-4 w-4" />
              Stock y Bodegas
            </Tabs.Trigger>
            <Tabs.Trigger value="movimientos" className={tabTriggerCls}>
              <ArrowLeftRight className="h-4 w-4" />
              Movimientos
            </Tabs.Trigger>
            <Tabs.Trigger value="kardex" className={tabTriggerCls}>
              <Package className="h-4 w-4" />
              Kardex
            </Tabs.Trigger>
            <Tabs.Trigger value="devoluciones" className={tabTriggerCls}>
              <RotateCcw className="h-4 w-4" />
              Devoluciones
            </Tabs.Trigger>
            <Tabs.Trigger value="reabastecimiento" className={tabTriggerCls}>
              <AlertTriangle className="h-4 w-4" />
              Reabastecimiento
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="stock">
            <StockBodegasTab
              bodegas={bodegas}
              productos={productos}
              bodegaMap={bodegaMap}
              productoMap={productoMap}
              esAdmin={esAdmin}
              onBodegasUpdated={recargarBase}
            />
          </Tabs.Content>

          <Tabs.Content value="movimientos">
            <MovimientosTab
              bodegas={bodegas}
              productos={productos}
              bodegaMap={bodegaMap}
              productoMap={productoMap}
              esAdmin={esAdmin}
            />
          </Tabs.Content>

          <Tabs.Content value="kardex">
            <KardexTab
              bodegas={bodegas}
              productos={productos}
              bodegaMap={bodegaMap}
              productoMap={productoMap}
              esAdmin={esAdmin}
            />
          </Tabs.Content>

          <Tabs.Content value="devoluciones">
            <DevolucionesTab
              bodegas={bodegas}
              productos={productos}
              bodegaMap={bodegaMap}
              productoMap={productoMap}
              esAdmin={esAdmin}
            />
          </Tabs.Content>

          <Tabs.Content value="reabastecimiento">
            <SugerenciasTab
              bodegas={bodegas}
              productos={productos}
              bodegaMap={bodegaMap}
              productoMap={productoMap}
              esAdmin={esAdmin}
            />
          </Tabs.Content>
        </Tabs.Root>
      )}
    </div>
  )
}
