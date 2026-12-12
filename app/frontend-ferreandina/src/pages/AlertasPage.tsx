import { useCallback, useEffect, useMemo, useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import * as Dialog from '@radix-ui/react-dialog'
import { Bell, Check, CheckCheck, Eye, Mail, RefreshCw, Settings2, X } from 'lucide-react'
import { inventarioApi, notificacionesApi } from '../api/servicios'
import { ApiError } from '../api/client'
import type { Alerta, Bodega, EstadoAlerta, Paginado, Preferencias, TipoAlerta } from '../api/types'
import { Badge, Button, Card, EmptyState, ErrorBanner } from '../components/ui/Primitives'
import { formatFecha } from '../utils/format'

const INPUT_SM_CLS =
  'h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none'

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Ocurrió un error inesperado.'
}

function estadoAlertaTone(estado: EstadoAlerta): 'crit' | 'warn' | 'ok' {
  if (estado === 'PENDIENTE') return 'crit'
  if (estado === 'LEIDA') return 'warn'
  return 'ok'
}

function tipoAlertaLabel(tipo: TipoAlerta): string {
  if (tipo === 'STOCK_BAJO') return 'Stock bajo'
  if (tipo === 'TRASLADO_SUGERIDO') return 'Traslado sugerido'
  return 'Orden sugerida'
}

function envioTone(estado: 'PENDIENTE' | 'ENVIADO' | 'FALLIDO'): 'neutral' | 'ok' | 'crit' {
  if (estado === 'ENVIADO') return 'ok'
  if (estado === 'FALLIDO') return 'crit'
  return 'neutral'
}

function AlertasListaTab({
  bodegas,
  bodegaMap,
}: {
  bodegas: Bodega[]
  bodegaMap: Map<number, Bodega>
}) {
  const [estado, setEstado] = useState<string>('')
  const [tipo, setTipo] = useState<string>('')
  const [bodegaId, setBodegaId] = useState<string>('')
  const [misBodegas, setMisBodegas] = useState(false)
  const [pagina, setPagina] = useState(1)

  const [data, setData] = useState<Paginado<Alerta> | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accionId, setAccionId] = useState<string | null>(null)
  const [detalleAlerta, setDetalleAlerta] = useState<Alerta | null>(null)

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
        const res = await notificacionesApi.listarAlertas({
          pagina,
          limite: 15,
          estado: estado ? (estado as EstadoAlerta) : undefined,
          tipo: tipo ? (tipo as TipoAlerta) : undefined,
          bodegaId: bodegaId ? Number(bodegaId) : undefined,
          misBodegas: misBodegas ? true : undefined,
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
  }, [pagina, estado, tipo, bodegaId, misBodegas, refreshTick])

  async function handleLeer(alerta: Alerta) {
    setAccionId(alerta.id)
    setError(null)
    try {
      const updated = await notificacionesApi.leerAlerta(alerta.id)
      setData((prev) =>
        prev ? { ...prev, datos: prev.datos.map((a) => (a.id === updated.id ? updated : a)) } : prev,
      )
      if (detalleAlerta?.id === updated.id) setDetalleAlerta(updated)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setAccionId(null)
    }
  }

  async function handleAtender(alerta: Alerta) {
    setAccionId(alerta.id)
    setError(null)
    try {
      const updated = await notificacionesApi.atenderAlerta(alerta.id)
      setData((prev) =>
        prev ? { ...prev, datos: prev.datos.map((a) => (a.id === updated.id ? updated : a)) } : prev,
      )
      if (detalleAlerta?.id === updated.id) setDetalleAlerta(updated)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setAccionId(null)
    }
  }

  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / data.limite)) : 1

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label="Filtrar por estado"
            value={estado}
            onChange={(e) => {
              setEstado(e.target.value)
              setPagina(1)
            }}
            className={INPUT_SM_CLS}
          >
            <option value="">Todos los estados</option>
            <option value="PENDIENTE">PENDIENTE</option>
            <option value="LEIDA">LEIDA</option>
            <option value="ATENDIDA">ATENDIDA</option>
          </select>

          <select
            aria-label="Filtrar por tipo"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value)
              setPagina(1)
            }}
            className={INPUT_SM_CLS}
          >
            <option value="">Todos los tipos</option>
            <option value="STOCK_BAJO">STOCK_BAJO</option>
            <option value="TRASLADO_SUGERIDO">TRASLADO_SUGERIDO</option>
            <option value="ORDEN_SUGERIDA">ORDEN_SUGERIDA</option>
          </select>

          <select
            aria-label="Filtrar por bodega"
            value={bodegaId}
            onChange={(e) => {
              setBodegaId(e.target.value)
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

          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] px-3 text-sm font-medium text-[var(--color-ink)]">
            <input
              type="checkbox"
              checked={misBodegas}
              onChange={(e) => {
                setMisBodegas(e.target.checked)
                setPagina(1)
              }}
              className="h-4 w-4 accent-[var(--color-primary)]"
            />
            <span>Mis bodegas</span>
          </label>

          <div className="flex justify-end">
            <Button type="button" variant="secondary" size="sm" onClick={recargar} className="w-full lg:w-auto">
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar
            </Button>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner mensaje={error} onRetry={recargar} />}

      <Card className="overflow-hidden">
        {cargando ? (
          <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">Cargando alertas...</div>
        ) : !data || data.datos.length === 0 ? (
          <div className="p-6">
            <EmptyState
              titulo="Sin alertas registradas"
              descripcion="No hay alertas operativas que coincidan con los filtros seleccionados."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3">Bodega</th>
                    <th className="px-4 py-3 text-right">Stock / Mín</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Envíos</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {data.datos.map((alerta) => {
                    const busy = accionId === alerta.id
                    return (
                      <tr key={alerta.id} className="hover:bg-[var(--color-surface-muted)]/60">
                        <td className="px-4 py-3 font-mono-tabular text-xs whitespace-nowrap">
                          {formatFecha(alerta.creadaEn)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="dark">{tipoAlertaLabel(alerta.tipo)}</Badge>
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--color-ink)]">
                          {alerta.productoNombre}
                          <span className="ml-1.5 font-mono-tabular text-xs text-[var(--color-ink-subtle)]">
                            #{alerta.productoId}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--color-ink-muted)]">
                          {bodegaMap.get(alerta.bodegaId)?.nombre ?? `Bodega #${alerta.bodegaId}`}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-xs">
                          {alerta.stockActual !== null && alerta.stockMinimo !== null
                            ? `${alerta.stockActual} / ${alerta.stockMinimo}`
                            : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={estadoAlertaTone(alerta.estado)}>{alerta.estado}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetalleAlerta(alerta)}
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span className="font-mono-tabular">{alerta.envios.length}</span>
                          </Button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {alerta.estado === 'PENDIENTE' && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={busy}
                                onClick={() => void handleLeer(alerta)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Marcar leída
                              </Button>
                            )}
                            {alerta.estado !== 'ATENDIDA' && (
                              <Button
                                type="button"
                                variant="accent"
                                size="sm"
                                disabled={busy}
                                onClick={() => void handleAtender(alerta)}
                              >
                                <CheckCheck className="h-3.5 w-3.5" />
                                Marcar atendida
                              </Button>
                            )}
                            {alerta.estado === 'ATENDIDA' && (
                              <span className="text-xs text-[var(--color-ink-subtle)]">Atendida</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {data.total > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] px-4 py-3 text-xs text-[var(--color-ink-muted)]">
                <span className="font-mono-tabular">
                  Página {data.pagina} de {totalPaginas} · {data.total} alertas
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pagina <= 1}
                    onClick={() => setPagina(pagina - 1)}
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pagina >= totalPaginas}
                    onClick={() => setPagina(pagina + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Modal detalle de envíos de correo */}
      <Dialog.Root
        open={Boolean(detalleAlerta)}
        onOpenChange={(open) => {
          if (!open) setDetalleAlerta(null)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">
                  Detalle de envíos de correo
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-xs text-[var(--color-ink-muted)]">
                  {detalleAlerta
                    ? `${tipoAlertaLabel(detalleAlerta.tipo)} · ${detalleAlerta.productoNombre}`
                    : ''}
                </Dialog.Description>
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

            <div className="mt-4 space-y-2.5 max-h-[60vh] overflow-y-auto">
              {!detalleAlerta || detalleAlerta.envios.length === 0 ? (
                <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] p-4 text-center text-xs text-[var(--color-ink-muted)]">
                  Esta alerta no tiene envíos de correo registrados.
                </p>
              ) : (
                detalleAlerta.envios.map((envio, idx) => (
                  <div
                    key={`${envio.destinatario}-${idx}`}
                    className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-semibold text-[var(--color-ink)]">
                        {envio.destinatario}
                      </span>
                      <Badge tone={envioTone(envio.estado)}>{envio.estado}</Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[var(--color-ink-muted)]">
                      <span className="font-mono-tabular">Intentos: {envio.intentos}</span>
                      <span>Enviado: {formatFecha(envio.enviadoEn)}</span>
                    </div>
                    {envio.ultimoError && (
                      <p className="mt-1.5 rounded bg-[var(--color-stock-crit-bg)] px-2 py-1 font-mono-tabular text-[var(--fa-red-700)]">
                        Error: {envio.ultimoError}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}

function PreferenciasTab({ bodegas }: { bodegas: Bodega[] }) {
  const [cargando, setCargando] = useState(true)
  const [noConfiguradas, setNoConfiguradas] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [guardadoOk, setGuardadoOk] = useState(false)

  const [email, setEmail] = useState<string | null>(null)
  const [canalInterfaz, setCanalInterfaz] = useState(true)
  const [canalCorreo, setCanalCorreo] = useState(false)
  const [activa, setActiva] = useState(true)
  const [bodegasSel, setBodegasSel] = useState<number[]>([])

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
      setNoConfiguradas(false)
      try {
        const pref: Preferencias = await notificacionesApi.obtenerPreferencias()
        if (cancelado) return
        setEmail(pref.email)
        setCanalInterfaz(pref.canalInterfaz)
        setCanalCorreo(pref.canalCorreo)
        setActiva(pref.activa)
        setBodegasSel(pref.bodegas)
      } catch (err) {
        if (cancelado) return
        if (err instanceof ApiError && err.status === 404) {
          setNoConfiguradas(true)
          setCanalInterfaz(true)
          setCanalCorreo(false)
          setActiva(true)
          setBodegasSel([])
        } else {
          setError(getErrorMessage(err))
        }
      } finally {
        if (!cancelado) setCargando(false)
      }
    })
    return () => {
      cancelado = true
    }
  }, [refreshTick])

  function toggleBodega(id: number) {
    setBodegasSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function handleGuardar(e: React.FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError(null)
    setGuardadoOk(false)
    try {
      const saved = await notificacionesApi.guardarPreferencias({
        canalInterfaz,
        canalCorreo,
        activa,
        bodegas: bodegasSel,
      })
      setEmail(saved.email)
      setNoConfiguradas(false)
      setGuardadoOk(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) {
    return <Card className="p-8 text-center text-sm text-[var(--color-ink-muted)]">Cargando preferencias...</Card>
  }

  return (
    <Card className="p-5">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-[var(--color-ink)]">Mis Preferencias de Notificación</h2>
        <p className="text-xs text-[var(--color-ink-muted)]">
          Define los canales de aviso y las bodegas que deseas monitorear.
          {email && <span className="ml-1 font-mono-tabular">({email})</span>}
        </p>
      </div>

      {noConfiguradas && (
        <div className="mb-4 rounded-[var(--radius-md)] border border-amber-200 bg-[var(--color-stock-warn-bg)] px-3.5 py-2.5 text-sm text-[var(--fa-amber-700)]">
          Tus preferencias aún no han sido configuradas. Ajusta las opciones y guarda para activarlas.
        </div>
      )}

      {error && (
        <div className="mb-4">
          <ErrorBanner mensaje={error} onRetry={recargar} />
        </div>
      )}

      {guardadoOk && (
        <div className="mb-4 flex items-center gap-2 rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--color-stock-ok-bg)] px-3.5 py-2.5 text-sm text-[var(--fa-emerald-700)]">
          <Check className="h-4 w-4" />
          Preferencias guardadas correctamente.
        </div>
      )}

      <form onSubmit={(e) => void handleGuardar(e)} className="space-y-5">
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
            Canales y estado
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] p-3 text-sm">
              <input
                type="checkbox"
                checked={canalInterfaz}
                onChange={(e) => setCanalInterfaz(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>Canal en interfaz</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] p-3 text-sm">
              <input
                type="checkbox"
                checked={canalCorreo}
                onChange={(e) => setCanalCorreo(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>Canal por correo</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] p-3 text-sm">
              <input
                type="checkbox"
                checked={activa}
                onChange={(e) => setActiva(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>Suscripción activa</span>
            </label>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
            Bodegas de interés ({bodegasSel.length} seleccionadas)
          </p>
          {bodegas.length === 0 ? (
            <p className="text-xs text-[var(--color-ink-muted)]">No hay bodegas disponibles.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {bodegas.map((b) => {
                const checked = bodegasSel.includes(b.id)
                return (
                  <label
                    key={b.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border p-3 text-sm transition-colors ${
                      checked
                        ? 'border-[var(--color-primary)] bg-[var(--color-surface-muted)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBodega(b.id)}
                      className="h-4 w-4 accent-[var(--color-primary)]"
                    />
                    <div>
                      <div className="font-medium text-[var(--color-ink)]">{b.nombre}</div>
                      <div className="font-mono-tabular text-xs text-[var(--color-ink-subtle)]">
                        {b.codigo} · {b.ciudad}
                      </div>
                    </div>
                  </label>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="lg" disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar preferencias'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function AlertasPage() {
  const [bodegas, setBodegas] = useState<Bodega[]>([])

  useEffect(() => {
    void inventarioApi
      .listarBodegas({ limite: 100 })
      .then((res) => setBodegas(res.datos))
      .catch(() => setBodegas([]))
  }, [])

  const bodegaMap = useMemo(() => new Map(bodegas.map((b) => [b.id, b])), [bodegas])

  const tabTriggerCls =
    'pressable inline-flex items-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] data-[state=active]:bg-[var(--color-surface-dark)] data-[state=active]:text-white'

  return (
    <div className="enter-subtle space-y-5">
      <div>
        <h1 className="font-brand text-2xl font-bold text-[var(--color-ink)]">Alertas y Notificaciones</h1>
        <p className="text-sm text-[var(--color-ink-muted)]">
          Monitoreo de stock bajo, sugerencias de reabastecimiento y preferencias de notificación.
        </p>
      </div>

      <Tabs.Root defaultValue="alertas" className="space-y-4">
        <Tabs.List
          aria-label="Secciones de alertas"
          className="flex gap-1 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5"
        >
          <Tabs.Trigger value="alertas" className={tabTriggerCls}>
            <Bell className="h-4 w-4" />
            Alertas
          </Tabs.Trigger>
          <Tabs.Trigger value="preferencias" className={tabTriggerCls}>
            <Settings2 className="h-4 w-4" />
            Mis Preferencias
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="alertas">
          <AlertasListaTab bodegas={bodegas} bodegaMap={bodegaMap} />
        </Tabs.Content>

        <Tabs.Content value="preferencias">
          <PreferenciasTab bodegas={bodegas} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
