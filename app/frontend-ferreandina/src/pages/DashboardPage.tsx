import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  Crosshair,
  DollarSign,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ApiError } from '../api/client'
import { catalogoApi, inventarioApi, notificacionesApi, reportesApi } from '../api/servicios'
import type {
  Alerta,
  Bodega,
  Indicadores,
  Paginado,
  Producto,
  Rotacion,
  Stock,
  TipoAlerta,
  Valorizacion,
} from '../api/types'
import { Badge, Card, EmptyState, ErrorBanner } from '../components/ui/Primitives'
import { WarehouseMap3D } from '../components/warehouse3d/WarehouseMap3D'
import { useAuth } from '../context/useAuth'
import { formatCOP, formatFecha } from '../utils/format'

const NUMBER_FMT = new Intl.NumberFormat('es-CO')
const DIAS_OPCIONES = [30, 60, 90] as const

const ALERTA_META: Record<TipoAlerta, { label: string; tone: 'crit' | 'warn' | 'dark' }> = {
  STOCK_BAJO: { label: 'Stock bajo', tone: 'crit' },
  TRASLADO_SUGERIDO: { label: 'Traslado RF16', tone: 'warn' },
  ORDEN_SUGERIDA: { label: 'OC sugerida RF16', tone: 'dark' },
}

interface ValorChartRow {
  grupoKey: string
  bodegaId: number | null
  label: string
  valor: number
  unidades: number
  sharePct: number
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error && err.message) return err.message
  return fallback
}

function formatCompactCOP(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `$${Math.round(value / 1_000)}k`
  return `$${value}`
}

async function fetchAllPages<T>(
  fetcher: (pagina: number) => Promise<Paginado<T>>,
  maxPages = 5,
): Promise<T[]> {
  const first = await fetcher(1)
  const acc = [...first.datos]
  let page = 2
  while (acc.length < first.total && page <= maxPages) {
    const next = await fetcher(page)
    acc.push(...next.datos)
    if (next.datos.length === 0) break
    page += 1
  }
  return acc
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return reduced
}

function ValorizacionTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ValorChartRow }>
}) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs shadow-md">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-[var(--color-ink)]">{row.label}</p>
        <span className="font-mono-tabular text-[11px] font-semibold text-[var(--color-ink-muted)]">
          {row.sharePct.toFixed(1)}%
        </span>
      </div>
      <p className="mt-1 font-mono-tabular font-bold text-[var(--color-ink)]">
        {formatCOP(row.valor)}
      </p>
      <p className="font-mono-tabular text-[11px] text-[var(--color-ink-muted)]">
        {NUMBER_FMT.format(row.unidades)} unidades
      </p>
    </div>
  )
}

export function DashboardPage() {
  const { esAdmin, cargando: authCargando } = useAuth()
  const reducedMotion = usePrefersReducedMotion()

  // Filtros ejecutivos globales para analítica RF11 / RF14
  const [reporteBodegaId, setReporteBodegaId] = useState<number | undefined>(undefined)
  const [diasRotacion, setDiasRotacion] = useState<number>(30)

  // 1. KPIs consolidados
  const [indicadores, setIndicadores] = useState<Indicadores | null>(null)
  const [loadingIndicadores, setLoadingIndicadores] = useState(true)
  const [errorIndicadores, setErrorIndicadores] = useState<string | null>(null)

  // 2. Bodegas, catálogo y stock para el Mapa 3D
  const [bodegas, setBodegas] = useState<Bodega[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [selectedBodegaId, setSelectedBodegaId] = useState<number | null>(null)
  const [stocks, setStocks] = useState<Stock[]>([])
  const [highlightedProductId, setHighlightedProductId] = useState<number | null>(null)
  const [focusNonce, setFocusNonce] = useState(0)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [loadingBase3D, setLoadingBase3D] = useState(true)
  const [loadingStock, setLoadingStock] = useState(false)
  const [error3D, setError3D] = useState<string | null>(null)

  // 3. Alertas críticas pendientes
  const [alertas, setAlertas] = useState<Alerta[]>([])
  const [alertasTotal, setAlertasTotal] = useState(0)
  const [loadingAlertas, setLoadingAlertas] = useState(true)
  const [errorAlertas, setErrorAlertas] = useState<string | null>(null)

  // 4. Valorización (BODEGA vs CATEGORIA)
  const [agruparPor, setAgruparPor] = useState<'BODEGA' | 'CATEGORIA'>('BODEGA')
  const [valorizacion, setValorizacion] = useState<Valorizacion | null>(null)
  const [loadingValor, setLoadingValor] = useState(true)
  const [errorValor, setErrorValor] = useState<string | null>(null)

  // 5. Rotación (MAYOR vs MENOR, límite 8)
  const [ordenRotacion, setOrdenRotacion] = useState<'MAYOR' | 'MENOR'>('MAYOR')
  const [rotacion, setRotacion] = useState<Rotacion | null>(null)
  const [loadingRotacion, setLoadingRotacion] = useState(true)
  const [errorRotacion, setErrorRotacion] = useState<string | null>(null)

  const [refreshing, setRefreshing] = useState(false)
  const indicadoresSeq = useRef(0)
  const stockRequestSeq = useRef(0)
  const valorRequestSeq = useRef(0)
  const rotacionRequestSeq = useRef(0)

  const fetchIndicadores = useCallback(
    async (bodId: number | undefined, dias: number, isCancelled?: () => boolean) => {
      const seq = ++indicadoresSeq.current
      try {
        const res = await reportesApi.indicadores({ bodegaId: bodId, dias })
        if (!isCancelled?.() && seq === indicadoresSeq.current) {
          setIndicadores(res)
          setErrorIndicadores(null)
        }
      } catch (err) {
        if (!isCancelled?.() && seq === indicadoresSeq.current) {
          setErrorIndicadores(getErrorMessage(err, 'No se pudieron cargar los indicadores ejecutivos'))
        }
      } finally {
        if (!isCancelled?.() && seq === indicadoresSeq.current) {
          setLoadingIndicadores(false)
        }
      }
    },
    [],
  )

  const fetchStockBodega = useCallback(async (bodegaId: number, isCancelled?: () => boolean) => {
    const seq = ++stockRequestSeq.current
    try {
      const lista = await fetchAllPages((pagina) =>
        inventarioApi.stockDeBodega(bodegaId, { pagina, limite: 100 }),
      )
      if (!isCancelled?.() && seq === stockRequestSeq.current) {
        setStocks(lista)
        setError3D(null)
      }
    } catch (err) {
      if (!isCancelled?.() && seq === stockRequestSeq.current) {
        setError3D(getErrorMessage(err, 'No se pudo consultar el stock de la bodega seleccionada'))
      }
    } finally {
      if (!isCancelled?.() && seq === stockRequestSeq.current) {
        setLoadingStock(false)
      }
    }
  }, [])

  const fetchBase3D = useCallback(
    async (preferredBodegaId: number | null, isCancelled?: () => boolean) => {
      try {
        const [bodegasRes, productosList] = await Promise.all([
          inventarioApi.listarBodegas({ activa: true, limite: 50 }),
          fetchAllPages((pagina) => catalogoApi.listarProductos({ activo: true, pagina, limite: 100 })),
        ])
        if (isCancelled?.()) return
        setBodegas(bodegasRes.datos)
        setProductos(productosList)
        setError3D(null)
        const nextBodegaId =
          preferredBodegaId != null && bodegasRes.datos.some((b) => b.id === preferredBodegaId)
            ? preferredBodegaId
            : (bodegasRes.datos[0]?.id ?? null)
        setSelectedBodegaId(nextBodegaId)
        if (nextBodegaId != null) {
          setLoadingStock(true)
          await fetchStockBodega(nextBodegaId, isCancelled)
        }
      } catch (err) {
        if (isCancelled?.()) return
        setError3D(getErrorMessage(err, 'No se pudo cargar la configuración de bodegas y catálogo'))
      } finally {
        if (!isCancelled?.()) setLoadingBase3D(false)
      }
    },
    [fetchStockBodega],
  )

  const fetchAlertas = useCallback(async (isCancelled?: () => boolean) => {
    try {
      const res = await notificacionesApi.listarAlertas({ estado: 'PENDIENTE', limite: 6 })
      if (isCancelled?.()) return
      setAlertas(res.datos)
      setAlertasTotal(res.total)
      setErrorAlertas(null)
    } catch (err) {
      if (isCancelled?.()) return
      setErrorAlertas(getErrorMessage(err, 'No se pudieron consultar las alertas pendientes'))
    } finally {
      if (!isCancelled?.()) setLoadingAlertas(false)
    }
  }, [])

  const fetchValorizacion = useCallback(
    async (
      grupo: 'BODEGA' | 'CATEGORIA',
      bodId: number | undefined,
      isCancelled?: () => boolean,
    ) => {
      const seq = ++valorRequestSeq.current
      try {
        const res = await reportesApi.valorizacion({ agruparPor: grupo, bodegaId: bodId })
        if (!isCancelled?.() && seq === valorRequestSeq.current) {
          setValorizacion(res)
          setErrorValor(null)
        }
      } catch (err) {
        if (!isCancelled?.() && seq === valorRequestSeq.current) {
          setErrorValor(getErrorMessage(err, 'No se pudo cargar la valorización de inventario'))
        }
      } finally {
        if (!isCancelled?.() && seq === valorRequestSeq.current) setLoadingValor(false)
      }
    },
    [],
  )

  const fetchRotacion = useCallback(
    async (
      orden: 'MAYOR' | 'MENOR',
      bodId: number | undefined,
      isCancelled?: () => boolean,
    ) => {
      const seq = ++rotacionRequestSeq.current
      try {
        const res = await reportesApi.rotacion({ orden, limite: 8, bodegaId: bodId })
        if (!isCancelled?.() && seq === rotacionRequestSeq.current) {
          setRotacion(res)
          setErrorRotacion(null)
        }
      } catch (err) {
        if (!isCancelled?.() && seq === rotacionRequestSeq.current) {
          setErrorRotacion(getErrorMessage(err, 'No se pudo calcular la rotación de inventario'))
        }
      } finally {
        if (!isCancelled?.() && seq === rotacionRequestSeq.current) setLoadingRotacion(false)
      }
    },
    [],
  )

  // Carga inicial paralela de todos los bloques del Bento Grid
  useEffect(() => {
    if (!esAdmin) return
    let cancelado = false
    const isCancelled = () => cancelado

    void Promise.resolve().then(() => {
      if (cancelado) return
      void Promise.allSettled([
        fetchIndicadores(undefined, 30, isCancelled),
        fetchBase3D(null, isCancelled),
        fetchAlertas(isCancelled),
        fetchValorizacion('BODEGA', undefined, isCancelled),
        fetchRotacion('MAYOR', undefined, isCancelled),
      ])
    })

    return () => {
      cancelado = true
    }
  }, [esAdmin, fetchIndicadores, fetchBase3D, fetchAlertas, fetchValorizacion, fetchRotacion])

  const bodegaMap = useMemo(() => new Map(bodegas.map((b) => [b.id, b])), [bodegas])

  const chartData = useMemo<ValorChartRow[]>(() => {
    if (!valorizacion) return []
    const denom = valorizacion.valorTotal > 0 ? valorizacion.valorTotal : 1
    return valorizacion.grupos.map((g) => {
      if (valorizacion.agruparPor === 'BODEGA') {
        const numericId = Number(g.grupo)
        const bodId = Number.isNaN(numericId) ? null : numericId
        const bodega = bodId != null ? bodegaMap.get(bodId) : undefined
        return {
          grupoKey: g.grupo,
          bodegaId: bodId,
          label: bodega ? `${bodega.codigo} · ${bodega.ciudad}` : `Sede #${g.grupo}`,
          valor: g.valor,
          unidades: g.unidades,
          sharePct: (g.valor / denom) * 100,
        }
      }
      return {
        grupoKey: g.grupo,
        bodegaId: null,
        label: g.grupo || 'Sin categoría',
        valor: g.valor,
        unidades: g.unidades,
        sharePct: (g.valor / denom) * 100,
      }
    })
  }, [valorizacion, bodegaMap])

  const maxRotacionIndice = useMemo(() => {
    if (!rotacion || rotacion.datos.length === 0) return 1
    let max = 0
    for (const r of rotacion.datos) {
      if (r.indiceRotacion > max) max = r.indiceRotacion
    }
    return max > 0 ? max : 1
  }, [rotacion])

  const sedesConQuiebre = useMemo(
    () => (indicadores ? indicadores.porBodega.filter((b) => b.productosEnQuiebre > 0).length : 0),
    [indicadores],
  )

  const handleSelectBodega3D = (bodegaId: number) => {
    if (bodegaId === selectedBodegaId && stocks.length > 0 && !error3D) return
    setSelectedBodegaId(bodegaId)
    setLoadingStock(true)
    setError3D(null)
    void fetchStockBodega(bodegaId)
  }

  const handleSelectProduct3D = (productoId: number | null, openDrawer = false) => {
    setHighlightedProductId(productoId)
    if (productoId != null) {
      setFocusNonce((n) => n + 1)
      if (openDrawer) setInspectorOpen(true)
    } else {
      setInspectorOpen(false)
    }
  }

  const handleSelectAlerta = (alerta: Alerta) => {
    setHighlightedProductId(alerta.productoId)
    setFocusNonce((n) => n + 1)
    setInspectorOpen(true)
    if (alerta.bodegaId !== selectedBodegaId) {
      setSelectedBodegaId(alerta.bodegaId)
      setLoadingStock(true)
      setError3D(null)
      void fetchStockBodega(alerta.bodegaId)
    }
  }

  const handleChangeScopeBodega = (val: string) => {
    const nextBodId = val ? Number(val) : undefined
    setReporteBodegaId(nextBodId)
    setLoadingIndicadores(true)
    setLoadingValor(true)
    setLoadingRotacion(true)
    setErrorIndicadores(null)
    setErrorValor(null)
    setErrorRotacion(null)

    void Promise.allSettled([
      fetchIndicadores(nextBodId, diasRotacion),
      fetchValorizacion(agruparPor, nextBodId),
      fetchRotacion(ordenRotacion, nextBodId),
    ])

    if (nextBodId != null && nextBodId !== selectedBodegaId) {
      handleSelectBodega3D(nextBodId)
    }
  }

  const handleChangeDias = (dias: number) => {
    if (dias === diasRotacion && !errorIndicadores) return
    setDiasRotacion(dias)
    setLoadingIndicadores(true)
    setErrorIndicadores(null)
    void fetchIndicadores(reporteBodegaId, dias)
  }

  const handleChangeAgruparPor = (modo: 'BODEGA' | 'CATEGORIA') => {
    if (modo === agruparPor && !errorValor) return
    setAgruparPor(modo)
    setLoadingValor(true)
    setErrorValor(null)
    void fetchValorizacion(modo, reporteBodegaId)
  }

  const handleChangeOrdenRotacion = (orden: 'MAYOR' | 'MENOR') => {
    if (orden === ordenRotacion && !errorRotacion) return
    setOrdenRotacion(orden)
    setLoadingRotacion(true)
    setErrorRotacion(null)
    void fetchRotacion(orden, reporteBodegaId)
  }

  const handleRefreshAll = async () => {
    setRefreshing(true)
    setLoadingIndicadores(true)
    setLoadingBase3D(true)
    setLoadingAlertas(true)
    setLoadingValor(true)
    setLoadingRotacion(true)
    try {
      await Promise.allSettled([
        fetchIndicadores(reporteBodegaId, diasRotacion),
        fetchBase3D(selectedBodegaId),
        fetchAlertas(),
        fetchValorizacion(agruparPor, reporteBodegaId),
        fetchRotacion(ordenRotacion, reporteBodegaId),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  if (!authCargando && !esAdmin) {
    return <Navigate to="/inventario" replace />
  }

  return (
    <div className="enter-subtle space-y-4">
      {/* Encabezado ejecutivo con identidad técnica de FerreAndina */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/logo-isotipo.png"
            alt="FerreAndina"
            className="hidden h-9 w-auto shrink-0 object-contain sm:block"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="dark">ADMIN</Badge>
              <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--color-ink-subtle)]">
                RF11 · RF14 · RF16 · EJE CAFETERO
              </span>
            </div>
            <h2 className="font-brand mt-0.5 truncate text-lg font-bold tracking-tight text-[var(--color-ink)]">
              Centro de Control Multi-Bodega
            </h2>
          </div>
        </div>

        {/* Filtros de alcance para indicadores, valorización y rotación */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
            <span className="hidden font-mono-tabular text-[11px] uppercase sm:inline">Alcance:</span>
            <select
              aria-label="Filtrar indicadores por sede"
              value={reporteBodegaId != null ? String(reporteBodegaId) : ''}
              onChange={(e) => handleChangeScopeBodega(e.target.value)}
              className="h-8 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs font-medium text-[var(--color-ink)]"
            >
              <option value="">Consolidado (3 sedes)</option>
              {bodegas.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.codigo} · {b.ciudad}
                </option>
              ))}
            </select>
          </label>

          <div
            role="group"
            aria-label="Ventana de días para rotación"
            className="inline-flex rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5"
          >
            {DIAS_OPCIONES.map((d) => {
              const active = diasRotacion === d
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleChangeDias(d)}
                  className={`pressable font-mono-tabular rounded-[var(--radius-sm)] px-2 py-1 text-[11px] font-medium ${
                    active
                      ? 'bg-[var(--color-surface-dark)] text-white'
                      : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {d}d
                </button>
              )
            })}
          </div>

          {indicadores && (
            <span className="hidden font-mono-tabular rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[11px] text-[var(--color-ink-muted)] md:inline-block">
              Corte: {formatFecha(indicadores.actualizadoEn)}
            </span>
          )}

          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            disabled={refreshing}
            className="pressable inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${!reducedMotion && refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Actualizar
          </button>
        </div>
      </header>

      {/* FILA 1 DEL BENTO GRID: 4 KPIs ejecutivos */}
      <section aria-label="Indicadores ejecutivos de inventario">
        {errorIndicadores ? (
          <ErrorBanner
            mensaje={errorIndicadores}
            onRetry={() => {
              setLoadingIndicadores(true)
              setErrorIndicadores(null)
              void fetchIndicadores(reporteBodegaId, diasRotacion)
            }}
          />
        ) : loadingIndicadores ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Card key={i} className="h-[116px] p-4">
                <div className="h-3 w-24 rounded bg-[var(--color-surface-muted)]" />
                <div className="mt-4 h-7 w-36 rounded bg-[var(--color-surface-muted)]" />
                <div className="mt-3 h-3 w-28 rounded bg-[var(--color-surface-muted)]" />
              </Card>
            ))}
          </div>
        ) : !indicadores ? (
          <EmptyState
            titulo="Sin indicadores disponibles"
            descripcion="El microservicio de Reportes aún no registra existencias agregadas."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* KPI 1: Valor total en COP */}
            <Card className="min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-subtle)]">
                  Valor total COP
                </span>
                <DollarSign className="h-4 w-4 text-[var(--color-ink-subtle)]" aria-hidden="true" />
              </div>
              <p className="font-mono-tabular mt-2 truncate text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                {formatCOP(indicadores.valorTotal)}
              </p>
              <p className="mt-1.5 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                {reporteBodegaId != null
                  ? `Sede ${bodegaMap.get(reporteBodegaId)?.ciudad ?? `#${reporteBodegaId}`}`
                  : `${indicadores.porBodega.length} sedes consolidadas`}
              </p>
            </Card>

            {/* KPI 2: Total unidades */}
            <Card className="min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-subtle)]">
                  Total unidades
                </span>
                <Boxes className="h-4 w-4 text-[var(--color-ink-subtle)]" aria-hidden="true" />
              </div>
              <p className="font-mono-tabular mt-2 text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                {NUMBER_FMT.format(indicadores.totalUnidades)}
              </p>
              <p className="mt-1.5 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                {productos.length} referencias activas en catálogo
              </p>
            </Card>

            {/* KPI 3: Productos en quiebre */}
            <Card
              className={`min-w-0 p-4 ${
                indicadores.productosEnQuiebre > 0
                  ? 'border-l-[3px] border-l-[var(--color-stock-crit)]'
                  : 'border-l-[3px] border-l-[var(--color-stock-ok)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-subtle)]">
                  Productos en quiebre
                </span>
                <AlertTriangle
                  className={`h-4 w-4 ${
                    indicadores.productosEnQuiebre > 0
                      ? 'text-[var(--color-stock-crit)]'
                      : 'text-[var(--color-stock-ok)]'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <p className="font-mono-tabular text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                  {NUMBER_FMT.format(indicadores.productosEnQuiebre)}
                </p>
                <Badge tone={indicadores.productosEnQuiebre > 0 ? 'crit' : 'ok'}>
                  {indicadores.productosEnQuiebre > 0 ? 'Atención RF16' : 'Operación óptima'}
                </Badge>
              </div>
              <p className="mt-1.5 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                {sedesConQuiebre} sede(s) con saldo bajo mínimo
              </p>
            </Card>

            {/* KPI 4: Rotación promedio */}
            <Card className="min-w-0 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-subtle)]">
                  Rotación promedio ({diasRotacion}d)
                </span>
                <Activity className="h-4 w-4 text-[var(--color-ink-subtle)]" aria-hidden="true" />
              </div>
              <p className="font-mono-tabular mt-2 text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                {indicadores.rotacionPromedio.toFixed(2)}×
              </p>
              <p className="mt-1.5 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                {indicadores.periodoRotacion.desde} → {indicadores.periodoRotacion.hasta}
              </p>
            </Card>
          </div>
        )}
      </section>

      {/* FILA 2 DEL BENTO GRID: Mapa 3D Isométrico (8 cols) + Alertas críticas pendientes (4 cols) */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <WarehouseMap3D
            bodegas={bodegas}
            selectedBodegaId={selectedBodegaId}
            onSelectBodega={handleSelectBodega3D}
            stocks={stocks}
            productos={productos}
            highlightedProductId={highlightedProductId}
            focusNonce={focusNonce}
            inspectorOpen={inspectorOpen}
            onInspectorOpenChange={setInspectorOpen}
            onSelectProduct={handleSelectProduct3D}
            loading={loadingBase3D || loadingStock}
            error={error3D}
            onRetry={() => {
              setLoadingBase3D(true)
              setError3D(null)
              void fetchBase3D(selectedBodegaId)
            }}
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Lista compacta de alertas críticas conectada al Mapa 3D */}
        <Card className="flex min-w-0 flex-col xl:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-brand text-sm font-bold tracking-tight text-[var(--color-ink)]">
                  Alertas Críticas Pendientes
                </h2>
                <span className="font-mono-tabular rounded-[var(--radius-sm)] bg-[var(--color-stock-crit-bg)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--fa-red-700)]">
                  {alertasTotal}
                </span>
              </div>
              <p className="text-[11px] text-[var(--color-ink-muted)]">
                Clic en alerta para seleccionar sede e iluminar estante 3D
              </p>
            </div>
            <Link
              to="/alertas"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            >
              Ver todas
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex-1 p-3">
            {errorAlertas ? (
              <ErrorBanner
                mensaje={errorAlertas}
                onRetry={() => {
                  setLoadingAlertas(true)
                  setErrorAlertas(null)
                  void fetchAlertas()
                }}
              />
            ) : loadingAlertas ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }, (_, i) => (
                  <div
                    key={i}
                    className="h-[78px] rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-3"
                  />
                ))}
              </div>
            ) : alertas.length === 0 ? (
              <div className="flex h-full min-h-[280px] items-center justify-center">
                <EmptyState
                  titulo="Sin alertas pendientes"
                  descripcion="Todas las sedes se mantienen sobre el umbral mínimo de operación."
                />
              </div>
            ) : (
              <ul className="space-y-2" aria-label="Alertas críticas de stock y reabastecimiento">
                {alertas.map((alerta) => {
                  const bodega = bodegaMap.get(alerta.bodegaId)
                  const meta = ALERTA_META[alerta.tipo]
                  const isFocused =
                    alerta.bodegaId === selectedBodegaId && alerta.productoId === highlightedProductId

                  return (
                    <li key={alerta.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectAlerta(alerta)}
                        className={`pressable w-full rounded-[var(--radius-md)] border p-3 text-left ${
                          isFocused
                            ? 'border-[var(--color-surface-dark)] bg-[var(--color-surface-muted)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)] hover:bg-[var(--color-bg)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <span className="font-mono-tabular text-[11px] font-semibold text-[var(--color-ink-muted)]">
                            {bodega ? `${bodega.codigo} · ${bodega.ciudad}` : `Sede #${alerta.bodegaId}`}
                          </span>
                        </div>

                        <p className="mt-1.5 truncate text-sm font-semibold text-[var(--color-ink)]">
                          {alerta.productoNombre}
                        </p>

                        <div className="mt-1.5 flex items-center justify-between gap-2 font-mono-tabular text-[11px] text-[var(--color-ink-muted)]">
                          <span>
                            {alerta.stockActual != null && alerta.stockMinimo != null
                              ? `Saldo ${alerta.stockActual} / Mín ${alerta.stockMinimo}`
                              : formatFecha(alerta.creadaEn)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[var(--color-ink)]">
                            <Crosshair className="h-3 w-3 text-[var(--color-stock-crit)]" aria-hidden="true" />
                            Enfocar 3D
                          </span>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Card>
      </section>

      {/* FILA 3 DEL BENTO GRID: Valorización Recharts (7 cols) + Rotación Top 8 (5 cols) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Valorización por BODEGA / CATEGORIA */}
        <Card className="flex min-w-0 flex-col lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3">
            <div>
              <h2 className="font-brand text-sm font-bold tracking-tight text-[var(--color-ink)]">
                Valorización de Inventario (RF11)
              </h2>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Capital valorizado:{' '}
                <span className="font-mono-tabular font-semibold text-[var(--color-ink)]">
                  {valorizacion ? formatCOP(valorizacion.valorTotal) : '—'}
                </span>
              </p>
            </div>

            <div
              role="group"
              aria-label="Agrupación de valorización"
              className="inline-flex rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1"
            >
              {(['BODEGA', 'CATEGORIA'] as const).map((modo) => {
                const active = agruparPor === modo
                return (
                  <button
                    key={modo}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleChangeAgruparPor(modo)}
                    className={`pressable rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium ${
                      active
                        ? 'bg-[var(--color-surface-dark)] text-white'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {modo === 'BODEGA' ? 'Por bodega' : 'Por categoría'}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="p-4">
            {errorValor ? (
              <ErrorBanner
                mensaje={errorValor}
                onRetry={() => {
                  setLoadingValor(true)
                  setErrorValor(null)
                  void fetchValorizacion(agruparPor, reporteBodegaId)
                }}
              />
            ) : loadingValor ? (
              <div className="h-[280px] rounded-[var(--radius-md)] bg-[var(--color-surface-muted)]" />
            ) : chartData.length === 0 ? (
              <EmptyState
                titulo="Sin datos de valorización"
                descripcion="Registra existencias con costo de referencia para graficar el capital por sede o categoría."
              />
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#334155', fontSize: 11, fontFamily: 'var(--fa-font-sans)' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      tickFormatter={formatCompactCOP}
                      tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'var(--fa-font-mono)' }}
                      axisLine={false}
                      tickLine={false}
                      width={66}
                    />
                    <Tooltip content={<ValorizacionTooltip />} cursor={{ fill: '#f1f5f9' }} />
                    <Bar
                      dataKey="valor"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={56}
                      isAnimationActive={!reducedMotion}
                      onClick={(_data, idx) => {
                        const row = chartData[idx]
                        if (row?.bodegaId != null) {
                          handleSelectBodega3D(row.bodegaId)
                        }
                      }}
                    >
                      {chartData.map((entry) => {
                        const isSelectedSede =
                          entry.bodegaId != null && entry.bodegaId === selectedBodegaId
                        return (
                          <Cell
                            key={entry.grupoKey}
                            fill={isSelectedSede ? '#059669' : '#1e293b'}
                            cursor={entry.bodegaId != null ? 'pointer' : 'default'}
                          />
                        )
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </Card>

        {/* Rotación MAYOR / MENOR (límite 8) */}
        <Card className="flex min-w-0 flex-col lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-3">
            <div>
              <h2 className="font-brand text-sm font-bold tracking-tight text-[var(--color-ink)]">
                Rotación de Productos (RF14)
              </h2>
              <p className="font-mono-tabular text-[11px] text-[var(--color-ink-muted)]">
                {rotacion ? `${rotacion.desde} → ${rotacion.hasta} · Top 8` : 'Top 8 referencias'}
              </p>
            </div>

            <div
              role="group"
              aria-label="Orden de rotación"
              className="inline-flex rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1"
            >
              <button
                type="button"
                aria-pressed={ordenRotacion === 'MAYOR'}
                onClick={() => handleChangeOrdenRotacion('MAYOR')}
                className={`pressable inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium ${
                  ordenRotacion === 'MAYOR'
                    ? 'bg-[var(--color-surface-dark)] text-white'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                Mayor
              </button>
              <button
                type="button"
                aria-pressed={ordenRotacion === 'MENOR'}
                onClick={() => handleChangeOrdenRotacion('MENOR')}
                className={`pressable inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium ${
                  ordenRotacion === 'MENOR'
                    ? 'bg-[var(--color-surface-dark)] text-white'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
                Menor
              </button>
            </div>
          </div>

          <div className="flex-1 p-4">
            {errorRotacion ? (
              <ErrorBanner
                mensaje={errorRotacion}
                onRetry={() => {
                  setLoadingRotacion(true)
                  setErrorRotacion(null)
                  void fetchRotacion(ordenRotacion, reporteBodegaId)
                }}
              />
            ) : loadingRotacion ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="h-9 rounded bg-[var(--color-surface-muted)]" />
                ))}
              </div>
            ) : !rotacion || rotacion.datos.length === 0 ? (
              <EmptyState
                titulo="Sin movimientos en el periodo"
                descripcion="Registra salidas de inventario para calcular el índice de rotación por referencia."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--color-ink-subtle)]">
                      <th className="pb-2 pr-2 font-semibold">SKU / Referencia</th>
                      <th className="px-2 pb-2 text-right font-semibold">Salidas</th>
                      <th className="px-2 pb-2 text-right font-semibold">Prom.</th>
                      <th className="pb-2 pl-2 text-right font-semibold">Índice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {rotacion.datos.map((item) => {
                      const active = item.productoId === highlightedProductId
                      const barPct = Math.min(
                        100,
                        Math.max(4, Math.round((item.indiceRotacion / maxRotacionIndice) * 100)),
                      )
                      return (
                        <tr
                          key={item.productoId}
                          onClick={() => handleSelectProduct3D(item.productoId, true)}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-[var(--color-surface-muted)]' : 'hover:bg-[var(--color-bg)]'
                          }`}
                        >
                          <td className="py-2 pr-2">
                            <p className="max-w-[180px] truncate font-medium text-[var(--color-ink)]">
                              {item.producto.nombre}
                            </p>
                            <p className="font-mono-tabular text-[10px] text-[var(--color-ink-subtle)]">
                              {item.producto.codigo} · {item.producto.categoria}
                            </p>
                          </td>
                          <td className="font-mono-tabular px-2 py-2 text-right text-[var(--color-ink)]">
                            {NUMBER_FMT.format(item.unidadesSalidas)}
                          </td>
                          <td className="font-mono-tabular px-2 py-2 text-right text-[var(--color-ink-muted)]">
                            {item.stockPromedio.toFixed(1)}
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <div className="inline-flex flex-col items-end gap-1">
                              <span
                                className={`font-mono-tabular font-bold ${
                                  item.indiceRotacion >= 1
                                    ? 'text-[var(--color-stock-ok)]'
                                    : item.indiceRotacion === 0
                                      ? 'text-[var(--color-stock-warn)]'
                                      : 'text-[var(--color-ink)]'
                                }`}
                              >
                                {item.indiceRotacion.toFixed(2)}×
                              </span>
                              <span className="h-1 w-14 overflow-hidden rounded-full bg-[var(--color-border)]">
                                <span
                                  className="block h-full rounded-full"
                                  style={{
                                    width: `${item.indiceRotacion === 0 ? 0 : barPct}%`,
                                    backgroundColor:
                                      item.indiceRotacion >= 1 ? '#059669' : '#475569',
                                  }}
                                />
                              </span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      </section>
    </div>
  )
}
