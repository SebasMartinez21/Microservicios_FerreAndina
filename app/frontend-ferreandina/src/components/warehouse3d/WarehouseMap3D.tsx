import { Canvas } from '@react-three/fiber'
import {
  Boxes,
  Crosshair,
  Layers,
  PanelRightOpen,
  RotateCcw,
  Warehouse,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import type { Bodega, Producto, Stock } from '../../api/types'
import { Badge, EmptyState, ErrorBanner } from '../ui/Primitives'
import { SlotInspectorDrawer } from './SlotInspectorDrawer'
import {
  buildWarehouseLayout,
  DEFAULT_CAM_POS,
  DEFAULT_CAM_ZOOM,
  ESTADO_META,
  type StockEstado,
} from './warehouseLayout'
import { WarehouseScene, type ZoomCommand } from './WarehouseScene'

export interface WarehouseMap3DProps {
  bodegas: Bodega[]
  selectedBodegaId: number | null
  onSelectBodega: (bodegaId: number) => void
  stocks: Stock[]
  productos: Producto[]
  highlightedProductId: number | null
  focusNonce: number
  inspectorOpen: boolean
  onInspectorOpenChange: (open: boolean) => void
  onSelectProduct: (productoId: number | null, openInspector?: boolean) => void
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  reducedMotion?: boolean
}

export function WarehouseMap3D({
  bodegas,
  selectedBodegaId,
  onSelectBodega,
  stocks,
  productos,
  highlightedProductId,
  focusNonce,
  inspectorOpen,
  onInspectorOpenChange,
  onSelectProduct,
  loading = false,
  error = null,
  onRetry,
  reducedMotion = false,
}: WarehouseMap3DProps) {
  const [hoveredId, setHoveredId] = useState<number | null>(null)
  const [resetTrigger, setResetTrigger] = useState(0)
  const [zoomCommand, setZoomCommand] = useState<ZoomCommand | null>(null)
  const [manualAisleFocus, setManualAisleFocus] = useState<{
    seq: number
    target: [number, number, number]
  } | null>(null)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)

  const layout = useMemo(() => buildWarehouseLayout(stocks, productos), [stocks, productos])

  const productoMap = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])

  const counts = useMemo(() => {
    const c = { ok: 0, warn: 0, crit: 0 }
    for (const s of layout.slots) c[s.estado] += 1
    return c
  }, [layout.slots])

  const selectedSlot = useMemo(
    () =>
      highlightedProductId != null
        ? (layout.slots.find((s) => s.productoId === highlightedProductId) ?? null)
        : null,
    [layout.slots, highlightedProductId],
  )

  const selectedProducto = useMemo(
    () => (highlightedProductId != null ? (productoMap.get(highlightedProductId) ?? null) : null),
    [productoMap, highlightedProductId],
  )

  const hoveredSlot = useMemo(
    () => (hoveredId != null ? (layout.slots.find((s) => s.productoId === hoveredId) ?? null) : null),
    [layout.slots, hoveredId],
  )

  const selectedBodega = useMemo(
    () => bodegas.find((b) => b.id === selectedBodegaId) ?? null,
    [bodegas, selectedBodegaId],
  )

  useEffect(() => {
    document.body.style.cursor = hoveredId != null ? 'pointer' : 'auto'
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [hoveredId])

  const handleViewportPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const container = viewportRef.current
    const tip = tooltipRef.current
    if (!container || !tip) return
    const rect = container.getBoundingClientRect()
    const rawX = e.clientX - rect.left + 14
    const rawY = e.clientY - rect.top + 14
    const maxX = Math.max(12, rect.width - 268)
    const maxY = Math.max(12, rect.height - 96)
    const clampedX = Math.min(Math.max(12, rawX), maxX)
    const clampedY = Math.min(Math.max(12, rawY), maxY)
    tip.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`
  }

  const activeFocusTarget = useMemo<[number, number, number] | null>(() => {
    if (manualAisleFocus && manualAisleFocus.seq > focusNonce) {
      return manualAisleFocus.target
    }
    return selectedSlot ? selectedSlot.position : null
  }, [manualAisleFocus, focusNonce, selectedSlot])

  const effectiveFocusTrigger = Math.max(focusNonce, manualAisleFocus?.seq ?? 0)

  const handleFocusAisle = (zCenter: number) => {
    setManualAisleFocus({
      seq: effectiveFocusTrigger + 1,
      target: [0, 0.6, zCenter],
    })
  }

  return (
    <section
      aria-label="Mapa 3D isométrico de bodegas"
      className="flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]"
    >
      {/* Cabecera técnica con selector de sede */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-dark)] text-white">
            <Warehouse className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-brand truncate text-sm font-bold tracking-tight text-[var(--color-ink)]">
                Mapa 3D Isométrico de Bodega
              </h2>
              {selectedBodega && (
                <span className="font-mono-tabular rounded-[var(--radius-sm)] bg-[var(--color-surface-dark)] px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                  {selectedBodega.codigo}
                </span>
              )}
            </div>
            <p className="truncate text-xs text-[var(--color-ink-muted)]">
              {selectedBodega
                ? `${selectedBodega.nombre} · ${selectedBodega.ciudad} (${layout.slots.length} SKUs en estantería)`
                : 'Selecciona una sede para inspeccionar pasillos y niveles'}
            </p>
          </div>
        </div>

        {/* Selector rápido de las 3 sedes: Manizales / Pereira / Armenia */}
        <div
          role="group"
          aria-label="Selector de sede en mapa 3D"
          className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1"
        >
          {bodegas.map((bodega) => {
            const active = bodega.id === selectedBodegaId
            return (
              <button
                key={bodega.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectBodega(bodega.id)}
                className={`pressable rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium ${
                  active
                    ? 'bg-[var(--color-surface-dark)] text-white'
                    : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)]'
                }`}
              >
                <span>{bodega.ciudad}</span>
                <span className="ml-1.5 font-mono-tabular text-[10px] opacity-75">
                  {bodega.codigo}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Barra de heatmap RF16 + controles de cámara isométrica */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {(['ok', 'warn', 'crit'] as StockEstado[]).map((estado) => {
            const meta = ESTADO_META[estado]
            return (
              <div key={estado} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span className="font-medium text-[var(--color-ink)]">{meta.shortLabel}</span>
                <span className="hidden font-mono-tabular text-[11px] text-[var(--color-ink-subtle)] sm:inline">
                  ({meta.hint})
                </span>
                <span className="font-mono-tabular rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-ink)]">
                  {counts[estado]}
                </span>
              </div>
            )
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Acercar vista"
            aria-label="Acercar vista"
            onClick={() => setZoomCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, factor: 1.18 }))}
            className="pressable inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Alejar vista"
            aria-label="Alejar vista"
            onClick={() => setZoomCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, factor: 0.85 }))}
            className="pressable inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Reiniciar vista isométrica"
            onClick={() => setResetTrigger((n) => n + 1)}
            className="pressable inline-flex h-7 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-[11px] font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reiniciar vista</span>
          </button>
        </div>
      </div>

      {/* Lienzo 3D ortográfico bajo demanda */}
      <div
        ref={viewportRef}
        onPointerMove={handleViewportPointerMove}
        className="relative h-[420px] w-full overflow-hidden bg-[var(--color-bg)] sm:h-[460px]"
      >
        {error ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="w-full max-w-md">
              <ErrorBanner mensaje={error} onRetry={onRetry} />
            </div>
          </div>
        ) : !loading && layout.slots.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              titulo="Sin existencias registradas en esta sede"
              descripcion="Alterna a otra bodega o registra entradas en Inventario para poblar las estanterías 3D."
              accion={
                <Link
                  to="/inventario"
                  className="pressable inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]"
                >
                  <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                  Ir a Inventario
                </Link>
              }
            />
          </div>
        ) : (
          <Canvas
            orthographic
            frameloop="demand"
            dpr={[1, 2]}
            shadows="percentage"
            camera={{ position: DEFAULT_CAM_POS, zoom: DEFAULT_CAM_ZOOM, near: -45, far: 140 }}
            onPointerMissed={() => onSelectProduct(null, false)}
          >
            <WarehouseScene
              layout={layout}
              highlightedProductId={highlightedProductId}
              hoveredProductId={hoveredId}
              focusTarget={activeFocusTarget}
              focusTrigger={effectiveFocusTrigger}
              resetTrigger={resetTrigger}
              zoomCommand={zoomCommand}
              reducedMotion={reducedMotion}
              onSelectSlot={(id) => onSelectProduct(id, true)}
              onHoverSlot={setHoveredId}
            />
          </Canvas>
        )}

        {/* Estado de sincronización no bloqueante */}
        {loading && (
          <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 font-mono-tabular text-[11px] text-[var(--color-ink-muted)] shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[var(--color-stock-ok)]" />
            Sincronizando planta 3D...
          </div>
        )}

        {/* Tooltip técnico limpio en hover (SKU, nombre, saldo vs mínimo) */}
        <div
          ref={tooltipRef}
          aria-hidden={!hoveredSlot}
          className={`pointer-events-none absolute left-0 top-0 z-10 w-[252px] rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs shadow-md transition-opacity duration-100 ${
            hoveredSlot ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ transform: 'translate3d(16px, 16px, 0)' }}
        >
          {hoveredSlot && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] font-bold text-[var(--color-ink)]">
                  {hoveredSlot.codigo}
                </span>
                <span className="inline-flex items-center gap-1 font-mono-tabular text-[10px] text-[var(--color-ink-muted)]">
                  <span
                    className="h-2 w-2 rounded-[2px]"
                    style={{ backgroundColor: ESTADO_META[hoveredSlot.estado].color }}
                  />
                  {hoveredSlot.slotCode}
                </span>
              </div>
              <p className="mt-0.5 truncate font-semibold text-[var(--color-ink)]">
                {hoveredSlot.nombre}
              </p>
              <div className="mt-1 flex items-center justify-between border-t border-[var(--color-border)] pt-1 font-mono-tabular text-[11px]">
                <span className="text-[var(--color-ink-muted)]">
                  Saldo <strong className="text-[var(--color-ink)]">{hoveredSlot.cantidad}</strong> /
                  Mín {hoveredSlot.stockMinimo} {hoveredSlot.unidadMedida}
                </span>
                <span
                  className="font-semibold"
                  style={{ color: ESTADO_META[hoveredSlot.estado].color }}
                >
                  {ESTADO_META[hoveredSlot.estado].shortLabel}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Pastilla de estante iluminado cuando el Drawer lateral está cerrado */}
        {highlightedProductId != null && !inspectorOpen && !loading && (
          <div className="enter-subtle absolute bottom-3 right-3 z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 shadow-md">
            <Crosshair
              className="h-4 w-4 shrink-0 text-[var(--color-stock-ok)]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-tabular text-[11px] font-bold text-[var(--color-ink)]">
                  {selectedSlot?.codigo ?? selectedProducto?.codigo ?? `#${highlightedProductId}`}
                </span>
                {selectedSlot && (
                  <Badge tone={ESTADO_META[selectedSlot.estado].badgeTone} className="text-[10px]">
                    {selectedSlot.slotCode}
                  </Badge>
                )}
              </div>
              <p className="max-w-[180px] truncate text-xs font-medium text-[var(--color-ink-muted)]">
                {selectedSlot?.nombre ?? selectedProducto?.nombre ?? 'Sin saldo en esta sede'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onInspectorOpenChange(true)}
              className="pressable inline-flex h-7 items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--color-surface-dark)] px-2.5 text-[11px] font-medium text-white hover:bg-slate-800"
            >
              <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Saldos y Kardex
            </button>
            <button
              type="button"
              aria-label="Limpiar enfoque 3D"
              onClick={() => onSelectProduct(null, false)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Pie de navegación rápida por pasillos / categorías */}
      {layout.aisles.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-[11px] text-[var(--color-ink-muted)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-mono-tabular uppercase tracking-wider text-[var(--color-ink-subtle)]">
              <Layers className="h-3 w-3" aria-hidden="true" />
              Pasillos:
            </span>
            {layout.aisles.map((a) => {
              const hasHighlight =
                selectedSlot != null && selectedSlot.aisleCode === a.aisleCode
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => handleFocusAisle(a.zCenter)}
                  className={`pressable inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[11px] ${
                    hasHighlight
                      ? 'border-[var(--color-surface-dark)] bg-[var(--color-surface-dark)] text-white'
                      : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <span className="font-mono-tabular font-bold">{a.aisleCode}</span>
                  <span>{a.categoria}</span>
                  <span
                    className={`font-mono-tabular ${
                      hasHighlight ? 'text-slate-300' : 'text-[var(--color-ink-subtle)]'
                    }`}
                  >
                    ({a.slots.length})
                  </span>
                </button>
              )
            })}
          </div>
          <span className="font-mono-tabular text-[10px] text-[var(--color-ink-subtle)]">
            Clic en estante → Saldos 3 sedes + Kardex
          </span>
        </div>
      )}

      {/* Drawer lateral con saldo en las 3 sedes + Kardex + enlaces a /inventario */}
      <SlotInspectorDrawer
        open={inspectorOpen && highlightedProductId != null}
        onOpenChange={onInspectorOpenChange}
        productoId={highlightedProductId}
        producto={selectedProducto}
        slot={selectedSlot}
        bodegas={bodegas}
        selectedBodegaId={selectedBodegaId}
        onSelectBodega={(bodId) => {
          onSelectBodega(bodId)
        }}
      />
    </section>
  )
}
