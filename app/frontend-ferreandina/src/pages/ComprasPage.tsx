import * as Dialog from '@radix-ui/react-dialog'
import * as Tabs from '@radix-ui/react-tabs'
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Eye,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { catalogoApi, comprasApi, inventarioApi } from '../api/servicios'
import type {
  Bodega,
  EstadoOrden,
  OrdenCompra,
  OrdenCompraResumen,
  OrigenOrden,
  Producto,
  Proveedor,
  Recepcion,
} from '../api/types'
import { Badge, Button, Card, EmptyState, ErrorBanner } from '../components/ui/Primitives'
import { useAuth } from '../context/useAuth'
import { formatCOP, formatFecha } from '../utils/format'

const LIMITE_PAGINA = 10

const ESTADOS_ORDEN: EstadoOrden[] = [
  'BORRADOR',
  'ENVIADA',
  'RECIBIDA_PARCIAL',
  'RECIBIDA',
  'CANCELADA',
]

const ESTADO_BADGE: Record<EstadoOrden, { label: string; tone: 'neutral' | 'dark' | 'warn' | 'ok' | 'crit' }> = {
  BORRADOR: { label: 'Borrador', tone: 'neutral' },
  ENVIADA: { label: 'Enviada', tone: 'dark' },
  RECIBIDA_PARCIAL: { label: 'Recibida parcial', tone: 'warn' },
  RECIBIDA: { label: 'Recibida', tone: 'ok' },
  CANCELADA: { label: 'Cancelada', tone: 'crit' },
}

interface LineaForm {
  productoId: string
  cantidad: string
  costoUnitario: string
}

function extraerMensajeError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return err.detalles?.length ? `${err.message}: ${err.detalles.join(', ')}` : err.message
  }
  return fallback
}

export function ComprasPage() {
  const { esAdmin, usuario } = useAuth()
  const puedeRecibir = esAdmin || usuario?.rol.nombre === 'OPERADOR'
  const [tab, setTab] = useState<'ordenes' | 'proveedores'>('ordenes')

  // Catálogos auxiliares compartidos
  const [proveedoresRef, setProveedoresRef] = useState<Proveedor[]>([])
  const [bodegasRef, setBodegasRef] = useState<Bodega[]>([])
  const [productosRef, setProductosRef] = useState<Producto[]>([])

  const cargarReferencias = useCallback(async () => {
    try {
      const [provsRes, bodsRes, prodsRes] = await Promise.all([
        comprasApi.listarProveedores({ limite: 100 }),
        inventarioApi.listarBodegas({ limite: 100 }),
        catalogoApi.listarProductos({ limite: 100 }),
      ])
      setProveedoresRef(provsRes.datos)
      setBodegasRef(bodsRes.datos)
      setProductosRef(prodsRes.datos)
    } catch {
      // Las listas principales muestran su propio error si falla la red
    }
  }, [])

  useEffect(() => {
    let activo = true
    void Promise.resolve().then(() => {
      if (activo) void cargarReferencias()
    })
    return () => {
      activo = false
    }
  }, [cargarReferencias])

  const bodegasMap = useMemo(() => new Map(bodegasRef.map((b) => [b.id, b])), [bodegasRef])
  const productosMap = useMemo(() => new Map(productosRef.map((p) => [p.id, p])), [productosRef])

  // === TAB 1: ÓRDENES DE COMPRA ===
  const [ordenes, setOrdenes] = useState<OrdenCompraResumen[]>([])
  const [totalOrdenes, setTotalOrdenes] = useState(0)
  const [paginaOrdenes, setPaginaOrdenes] = useState(1)
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoOrden | ''>('')
  const [origenFiltro, setOrigenFiltro] = useState<OrigenOrden | ''>('')
  const [proveedorFiltro, setProveedorFiltro] = useState('')
  const [bodegaFiltro, setBodegaFiltro] = useState('')
  const [cargandoOrdenes, setCargandoOrdenes] = useState(false)
  const [errorOrdenes, setErrorOrdenes] = useState<string | null>(null)

  const cargarOrdenes = useCallback(async () => {
    setCargandoOrdenes(true)
    setErrorOrdenes(null)
    try {
      const res = await comprasApi.listarOrdenes({
        pagina: paginaOrdenes,
        limite: LIMITE_PAGINA,
        estado: estadoFiltro || undefined,
        origen: origenFiltro || undefined,
        proveedorId: proveedorFiltro ? Number(proveedorFiltro) : undefined,
        bodegaId: bodegaFiltro ? Number(bodegaFiltro) : undefined,
      })
      setOrdenes(res.datos)
      setTotalOrdenes(res.total)
    } catch (err) {
      setErrorOrdenes(extraerMensajeError(err, 'No se pudieron cargar las órdenes de compra.'))
    } finally {
      setCargandoOrdenes(false)
    }
  }, [paginaOrdenes, estadoFiltro, origenFiltro, proveedorFiltro, bodegaFiltro])

  useEffect(() => {
    let activo = true
    void Promise.resolve().then(() => {
      if (activo) void cargarOrdenes()
    })
    return () => {
      activo = false
    }
  }, [cargarOrdenes])

  // Modal Crear / Editar Orden
  const [ordenModalOpen, setOrdenModalOpen] = useState(false)
  const [ordenEditandoId, setOrdenEditandoId] = useState<number | null>(null)
  const [ordenProvId, setOrdenProvId] = useState('')
  const [ordenBodId, setOrdenBodId] = useState('')
  const [ordenFechaEsp, setOrdenFechaEsp] = useState('')
  const [ordenLineas, setOrdenLineas] = useState<LineaForm[]>([{ productoId: '', cantidad: '1', costoUnitario: '' }])
  const [ordenGuardando, setOrdenGuardando] = useState(false)
  const [ordenFormError, setOrdenFormError] = useState<string | null>(null)

  const abrirCrearOrden = () => {
    setOrdenEditandoId(null)
    setOrdenProvId(proveedoresRef.find((p) => p.activo)?.id.toString() ?? '')
    setOrdenBodId(bodegasRef.find((b) => b.activa)?.id.toString() ?? '')
    setOrdenFechaEsp('')
    setOrdenLineas([{ productoId: productosRef[0]?.id.toString() ?? '', cantidad: '1', costoUnitario: '' }])
    setOrdenFormError(null)
    setOrdenModalOpen(true)
  }

  const abrirEditarOrden = async (ordenId: number) => {
    setOrdenFormError(null)
    try {
      const detalle = await comprasApi.consultarOrden(ordenId)
      setOrdenEditandoId(detalle.id)
      setOrdenProvId(String(detalle.proveedor.id))
      setOrdenBodId(String(detalle.bodegaId))
      setOrdenFechaEsp(detalle.fechaEsperada ? detalle.fechaEsperada.slice(0, 10) : '')
      setOrdenLineas(
        detalle.lineas.length > 0
          ? detalle.lineas.map((l) => ({
              productoId: String(l.productoId),
              cantidad: String(l.cantidad),
              costoUnitario: String(l.costoUnitario),
            }))
          : [{ productoId: '', cantidad: '1', costoUnitario: '' }],
      )
      setOrdenModalOpen(true)
    } catch (err) {
      setErrorOrdenes(extraerMensajeError(err, 'No se pudo cargar la orden para edición.'))
    }
  }

  const agregarLinea = () => {
    setOrdenLineas((prev) => [...prev, { productoId: productosRef[0]?.id.toString() ?? '', cantidad: '1', costoUnitario: '' }])
  }

  const quitarLinea = (idx: number) => {
    setOrdenLineas((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
  }

  const actualizarLinea = (idx: number, campo: keyof LineaForm, valor: string) => {
    setOrdenLineas((prev) => prev.map((l, i) => (i === idx ? { ...l, [campo]: valor } : l)))
  }

  const totalEstimadoOrden = useMemo(() => {
    return ordenLineas.reduce((acc, l) => {
      const cant = Number(l.cantidad) || 0
      const prod = productosMap.get(Number(l.productoId))
      const costo = l.costoUnitario.trim() !== '' ? Number(l.costoUnitario) : (prod?.costoReferencia ?? 0)
      if (Number.isNaN(cant) || Number.isNaN(costo)) return acc
      return acc + cant * costo
    }, 0)
  }, [ordenLineas, productosMap])

  const guardarOrden = async (e: FormEvent) => {
    e.preventDefault()
    setOrdenFormError(null)

    if (!ordenProvId || !ordenBodId) {
      setOrdenFormError('Selecciona un proveedor y una bodega destino.')
      return
    }

    const lineasPayload: Array<{ productoId: number; cantidad: number; costoUnitario?: number }> = []
    for (let i = 0; i < ordenLineas.length; i++) {
      const l = ordenLineas[i]
      const productoId = Number(l.productoId)
      const cantidad = Number(l.cantidad)
      if (!productoId || !Number.isFinite(cantidad) || cantidad <= 0) {
        setOrdenFormError(`La línea ${i + 1} debe tener un producto válido y cantidad mayor a 0.`)
        return
      }
      const item: { productoId: number; cantidad: number; costoUnitario?: number } = { productoId, cantidad }
      if (l.costoUnitario.trim() !== '') {
        const costo = Number(l.costoUnitario)
        if (!Number.isFinite(costo) || costo < 0) {
          setOrdenFormError(`El costo unitario en la línea ${i + 1} es inválido.`)
          return
        }
        item.costoUnitario = costo
      }
      lineasPayload.push(item)
    }

    setOrdenGuardando(true)
    try {
      const body = {
        proveedorId: Number(ordenProvId),
        bodegaId: Number(ordenBodId),
        fechaEsperada: ordenFechaEsp || undefined,
        lineas: lineasPayload,
      }
      if (ordenEditandoId !== null) {
        await comprasApi.actualizarOrden(ordenEditandoId, body)
      } else {
        await comprasApi.crearOrden(body)
      }
      setOrdenModalOpen(false)
      await cargarOrdenes()
      if (detalleOrden && detalleOrden.id === ordenEditandoId) {
        await abrirDetalleOrden(ordenEditandoId)
      }
    } catch (err) {
      setOrdenFormError(extraerMensajeError(err, 'No se pudo guardar la orden de compra.'))
    } finally {
      setOrdenGuardando(false)
    }
  }

  // Modal Detalle de Orden + Recepciones
  const [detalleModalOpen, setDetalleModalOpen] = useState(false)
  const [detalleOrden, setDetalleOrden] = useState<OrdenCompra | null>(null)
  const [recepciones, setRecepciones] = useState<Recepcion[]>([])
  const [cargandoDetalle, setCargandoDetalle] = useState(false)
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null)
  const [accionOrdenEnviando, setAccionOrdenEnviando] = useState(false)
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)

  // Formulario de recepción integrado
  const [cantidadesRecibir, setCantidadesRecibir] = useState<Record<number, string>>({})
  const [obsRecepcion, setObsRecepcion] = useState('')
  const [recibiendo, setRecibiendo] = useState(false)
  const [errorRecepcion, setErrorRecepcion] = useState<string | null>(null)

  const abrirDetalleOrden = async (ordenId: number) => {
    setDetalleModalOpen(true)
    setCargandoDetalle(true)
    setErrorDetalle(null)
    setErrorRecepcion(null)
    setConfirmarCancelar(false)
    try {
      const [orden, recs] = await Promise.all([
        comprasApi.consultarOrden(ordenId),
        comprasApi.listarRecepciones(ordenId),
      ])
      setDetalleOrden(orden)
      setRecepciones(recs)
      const iniciales: Record<number, string> = {}
      for (const l of orden.lineas) {
        const pendiente = Math.max(0, l.cantidad - l.cantidadRecibida)
        iniciales[l.id] = pendiente > 0 ? String(pendiente) : '0'
      }
      setCantidadesRecibir(iniciales)
      setObsRecepcion('')
    } catch (err) {
      setErrorDetalle(extraerMensajeError(err, 'No se pudo cargar el detalle de la orden.'))
    } finally {
      setCargandoDetalle(false)
    }
  }

  const handleEnviarOrden = async () => {
    if (!detalleOrden) return
    setAccionOrdenEnviando(true)
    setErrorDetalle(null)
    try {
      await comprasApi.enviarOrden(detalleOrden.id)
      await Promise.all([abrirDetalleOrden(detalleOrden.id), cargarOrdenes()])
    } catch (err) {
      setErrorDetalle(extraerMensajeError(err, 'No se pudo aprobar y enviar la orden.'))
    } finally {
      setAccionOrdenEnviando(false)
    }
  }

  const handleCancelarOrden = async () => {
    if (!detalleOrden) return
    setAccionOrdenEnviando(true)
    setErrorDetalle(null)
    try {
      await comprasApi.cancelarOrden(detalleOrden.id)
      setConfirmarCancelar(false)
      await Promise.all([abrirDetalleOrden(detalleOrden.id), cargarOrdenes()])
    } catch (err) {
      setErrorDetalle(extraerMensajeError(err, 'No se pudo cancelar la orden.'))
    } finally {
      setAccionOrdenEnviando(false)
    }
  }

  const handleRegistrarRecepcion = async (e: FormEvent) => {
    e.preventDefault()
    if (!detalleOrden) return
    setErrorRecepcion(null)

    const lineas: Array<{ detalleOrdenId: number; cantidad: number }> = []
    for (const l of detalleOrden.lineas) {
      const pendiente = Math.max(0, l.cantidad - l.cantidadRecibida)
      if (pendiente <= 0) continue
      const val = Number(cantidadesRecibir[l.id] ?? 0)
      if (!Number.isFinite(val) || val < 0) {
        setErrorRecepcion(`Cantidad inválida para ${l.productoNombre}.`)
        return
      }
      if (val > pendiente) {
        setErrorRecepcion(`No puedes recibir más de ${pendiente} unidades pendientes para ${l.productoNombre}.`)
        return
      }
      if (val > 0) {
        lineas.push({ detalleOrdenId: l.id, cantidad: val })
      }
    }

    if (lineas.length === 0) {
      setErrorRecepcion('Indica al menos una línea con cantidad a recibir mayor a 0.')
      return
    }

    setRecibiendo(true)
    try {
      await comprasApi.registrarRecepcion(detalleOrden.id, {
        observaciones: obsRecepcion.trim() || undefined,
        lineas,
      })
      await Promise.all([abrirDetalleOrden(detalleOrden.id), cargarOrdenes()])
    } catch (err) {
      setErrorRecepcion(extraerMensajeError(err, 'No se pudo registrar la recepción.'))
    } finally {
      setRecibiendo(false)
    }
  }

  const puedeCancelarDetalle =
    esAdmin &&
    detalleOrden !== null &&
    (detalleOrden.estado === 'BORRADOR' || (detalleOrden.estado === 'ENVIADA' && recepciones.length === 0))

  const puedeRecibirDetalle =
    puedeRecibir &&
    detalleOrden !== null &&
    (detalleOrden.estado === 'ENVIADA' || detalleOrden.estado === 'RECIBIDA_PARCIAL')

  // === TAB 2: PROVEEDORES ===
  const [proveedores, setProveedores] = useState<Proveedor[]>([])
  const [totalProveedores, setTotalProveedores] = useState(0)
  const [paginaProvs, setPaginaProvs] = useState(1)
  const [busquedaProvInput, setBusquedaProvInput] = useState('')
  const [qProv, setQProv] = useState('')
  const [activoProvFiltro, setActivoProvFiltro] = useState<'true' | 'false'>('true')
  const [cargandoProvs, setCargandoProvs] = useState(false)
  const [errorProvs, setErrorProvs] = useState<string | null>(null)

  const cargarProveedores = useCallback(async () => {
    setCargandoProvs(true)
    setErrorProvs(null)
    try {
      const res = await comprasApi.listarProveedores({
        pagina: paginaProvs,
        limite: LIMITE_PAGINA,
        q: qProv || undefined,
        activo: activoProvFiltro === 'true',
      })
      setProveedores(res.datos)
      setTotalProveedores(res.total)
    } catch (err) {
      setErrorProvs(extraerMensajeError(err, 'No se pudieron cargar los proveedores.'))
    } finally {
      setCargandoProvs(false)
    }
  }, [paginaProvs, qProv, activoProvFiltro])

  useEffect(() => {
    let activo = true
    void Promise.resolve().then(() => {
      if (activo) void cargarProveedores()
    })
    return () => {
      activo = false
    }
  }, [cargarProveedores])

  // Modal Crear / Editar Proveedor
  const [provModalOpen, setProvModalOpen] = useState(false)
  const [provEditando, setProvEditando] = useState<Proveedor | null>(null)
  const [provNit, setProvNit] = useState('')
  const [provNombre, setProvNombre] = useState('')
  const [provContacto, setProvContacto] = useState('')
  const [provEmail, setProvEmail] = useState('')
  const [provTelefono, setProvTelefono] = useState('')
  const [provActivo, setProvActivo] = useState(true)
  const [provGuardando, setProvGuardando] = useState(false)
  const [provFormError, setProvFormError] = useState<string | null>(null)

  // Modal Baja lógica Proveedor
  const [provBajaTarget, setProvBajaTarget] = useState<Proveedor | null>(null)
  const [provBajaEnviando, setProvBajaEnviando] = useState(false)
  const [provBajaError, setProvBajaError] = useState<string | null>(null)

  const abrirCrearProveedor = () => {
    setProvEditando(null)
    setProvNit('')
    setProvNombre('')
    setProvContacto('')
    setProvEmail('')
    setProvTelefono('')
    setProvActivo(true)
    setProvFormError(null)
    setProvModalOpen(true)
  }

  const abrirEditarProveedor = (p: Proveedor) => {
    setProvEditando(p)
    setProvNit(p.nit)
    setProvNombre(p.nombre)
    setProvContacto(p.contacto ?? '')
    setProvEmail(p.email ?? '')
    setProvTelefono(p.telefono ?? '')
    setProvActivo(p.activo)
    setProvFormError(null)
    setProvModalOpen(true)
  }

  const guardarProveedor = async (e: FormEvent) => {
    e.preventDefault()
    setProvFormError(null)
    if (!provNit.trim() || !provNombre.trim()) {
      setProvFormError('El NIT y la razón social son obligatorios.')
      return
    }
    setProvGuardando(true)
    try {
      const payload = {
        nit: provNit.trim(),
        nombre: provNombre.trim(),
        contacto: provContacto.trim() || undefined,
        email: provEmail.trim() || undefined,
        telefono: provTelefono.trim() || undefined,
      }
      if (provEditando) {
        await comprasApi.actualizarProveedor(provEditando.id, { ...payload, activo: provActivo })
      } else {
        await comprasApi.crearProveedor(payload)
      }
      setProvModalOpen(false)
      await Promise.all([cargarProveedores(), cargarReferencias()])
    } catch (err) {
      setProvFormError(extraerMensajeError(err, 'No se pudo guardar el proveedor.'))
    } finally {
      setProvGuardando(false)
    }
  }

  const confirmarBajaProveedor = async () => {
    if (!provBajaTarget) return
    setProvBajaEnviando(true)
    setProvBajaError(null)
    try {
      await comprasApi.darDeBajaProveedor(provBajaTarget.id)
      setProvBajaTarget(null)
      await Promise.all([cargarProveedores(), cargarReferencias()])
    } catch (err) {
      setProvBajaError(
        extraerMensajeError(err, 'No se pudo dar de baja el proveedor. Verifica si tiene órdenes abiertas.'),
      )
    } finally {
      setProvBajaEnviando(false)
    }
  }

  const totalPaginasOrdenes = Math.max(1, Math.ceil(totalOrdenes / LIMITE_PAGINA))
  const totalPaginasProvs = Math.max(1, Math.ceil(totalProveedores / LIMITE_PAGINA))

  return (
    <div className="space-y-5 enter-subtle">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-xl font-bold tracking-tight text-[var(--color-ink)]">
            Compras y Proveedores
          </h1>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Gestión de órdenes de compra (manuales y sugeridas RF16), recepciones y directorio de proveedores.
          </p>
        </div>
      </div>

      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as 'ordenes' | 'proveedores')}>
        <Tabs.List className="flex border-b border-[var(--color-border)] gap-1">
          <Tabs.Trigger
            value="ordenes"
            className="pressable inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] data-[state=active]:border-[var(--color-primary)] data-[state=active]:text-[var(--color-ink)]"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            Órdenes de Compra
          </Tabs.Trigger>
          <Tabs.Trigger
            value="proveedores"
            className="pressable inline-flex items-center gap-2 border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] data-[state=active]:border-[var(--color-primary)] data-[state=active]:text-[var(--color-ink)]"
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            Proveedores
          </Tabs.Trigger>
        </Tabs.List>

        {/* TAB 1: ÓRDENES DE COMPRA */}
        <Tabs.Content value="ordenes" className="pt-4 space-y-4">
          <Card className="p-3.5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Estado
                  <select
                    value={estadoFiltro}
                    onChange={(e) => {
                      setEstadoFiltro(e.target.value as EstadoOrden | '')
                      setPaginaOrdenes(1)
                    }}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  >
                    <option value="">Todos los estados</option>
                    {ESTADOS_ORDEN.map((est) => (
                      <option key={est} value={est}>
                        {ESTADO_BADGE[est].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Origen
                  <select
                    value={origenFiltro}
                    onChange={(e) => {
                      setOrigenFiltro(e.target.value as OrigenOrden | '')
                      setPaginaOrdenes(1)
                    }}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  >
                    <option value="">Todos</option>
                    <option value="MANUAL">Manual</option>
                    <option value="SUGERIDA">Sugerida (RF16)</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Proveedor
                  <select
                    value={proveedorFiltro}
                    onChange={(e) => {
                      setProveedorFiltro(e.target.value)
                      setPaginaOrdenes(1)
                    }}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  >
                    <option value="">Todos los proveedores</option>
                    {proveedoresRef.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Bodega destino
                  <select
                    value={bodegaFiltro}
                    onChange={(e) => {
                      setBodegaFiltro(e.target.value)
                      setPaginaOrdenes(1)
                    }}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  >
                    <option value="">Todas las bodegas</option>
                    {bodegasRef.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.codigo} — {b.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {esAdmin && (
                <Button onClick={abrirCrearOrden} className="shrink-0">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Nueva Orden
                </Button>
              )}
            </div>
          </Card>

          {errorOrdenes && <ErrorBanner mensaje={errorOrdenes} onRetry={() => void cargarOrdenes()} />}

          {!cargandoOrdenes && ordenes.length === 0 ? (
            <EmptyState
              titulo="Sin órdenes de compra"
              descripcion="No hay órdenes que coincidan con los filtros actuales."
              accion={
                esAdmin ? (
                  <Button size="sm" onClick={abrirCrearOrden}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Crear primera orden
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                    <tr>
                      <th className="px-3.5 py-2.5">Número</th>
                      <th className="px-3.5 py-2.5">Proveedor</th>
                      <th className="px-3.5 py-2.5">Bodega</th>
                      <th className="px-3.5 py-2.5">Origen</th>
                      <th className="px-3.5 py-2.5">Estado</th>
                      <th className="px-3.5 py-2.5">Esperada</th>
                      <th className="px-3.5 py-2.5 text-right">Total</th>
                      <th className="px-3.5 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {cargandoOrdenes ? (
                      <tr>
                        <td colSpan={8} className="px-3.5 py-8 text-center text-xs text-[var(--color-ink-muted)]">
                          Cargando órdenes de compra...
                        </td>
                      </tr>
                    ) : (
                      ordenes.map((o) => {
                        const bod = bodegasMap.get(o.bodegaId)
                        const est = ESTADO_BADGE[o.estado]
                        return (
                          <tr key={o.id} className="hover:bg-[var(--color-surface-muted)]/60">
                            <td className="px-3.5 py-2.5 font-mono-tabular font-semibold text-[var(--color-ink)]">
                              {o.numero}
                            </td>
                            <td className="px-3.5 py-2.5 text-[var(--color-ink)]">{o.proveedor.nombre}</td>
                            <td className="px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">
                              {bod ? `${bod.codigo} · ${bod.nombre}` : `Bodega #${o.bodegaId}`}
                            </td>
                            <td className="px-3.5 py-2.5">
                              {o.origen === 'SUGERIDA' ? (
                                <Badge tone="warn">
                                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  Sugerida RF16
                                </Badge>
                              ) : (
                                <Badge tone="neutral">Manual</Badge>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <Badge tone={est.tone}>{est.label}</Badge>
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">
                              {o.fechaEsperada ? formatFecha(o.fechaEsperada) : '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-tabular font-medium text-[var(--color-ink)]">
                              {formatCOP(o.total)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => void abrirDetalleOrden(o.id)}
                                  title="Ver detalle"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  Detalle
                                </Button>
                                {esAdmin && o.estado === 'BORRADOR' && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => void abrirEditarOrden(o.id)}
                                    title="Editar borrador"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--color-border)] px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">
                <span>
                  Página <span className="font-mono-tabular font-medium">{paginaOrdenes}</span> de{' '}
                  <span className="font-mono-tabular font-medium">{totalPaginasOrdenes}</span> ({totalOrdenes} órdenes)
                </span>
                <div className="flex gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={paginaOrdenes <= 1}
                    onClick={() => setPaginaOrdenes((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={paginaOrdenes >= totalPaginasOrdenes}
                    onClick={() => setPaginaOrdenes((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </Tabs.Content>

        {/* TAB 2: PROVEEDORES */}
        <Tabs.Content value="proveedores" className="pt-4 space-y-4">
          <Card className="p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  setQProv(busquedaProvInput.trim())
                  setPaginaProvs(1)
                }}
                className="flex flex-1 flex-wrap items-center gap-2"
              >
                <div className="relative min-w-[220px] flex-1 max-w-sm">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--color-ink-subtle)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={busquedaProvInput}
                    onChange={(e) => setBusquedaProvInput(e.target.value)}
                    placeholder="Buscar por nombre o NIT..."
                    className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] pl-8 pr-3 text-sm text-[var(--color-ink)]"
                  />
                </div>
                <Button type="submit" variant="secondary" size="md">
                  Buscar
                </Button>

                <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setActivoProvFiltro('true')
                      setPaginaProvs(1)
                    }}
                    className={`rounded-[var(--radius-sm)] px-2.5 py-1 font-medium ${
                      activoProvFiltro === 'true'
                        ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                        : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    Activos
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActivoProvFiltro('false')
                      setPaginaProvs(1)
                    }}
                    className={`rounded-[var(--radius-sm)] px-2.5 py-1 font-medium ${
                      activoProvFiltro === 'false'
                        ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                        : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    Dados de baja
                  </button>
                </div>
              </form>

              {esAdmin && (
                <Button onClick={abrirCrearProveedor}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Nuevo Proveedor
                </Button>
              )}
            </div>
          </Card>

          {errorProvs && <ErrorBanner mensaje={errorProvs} onRetry={() => void cargarProveedores()} />}

          {!cargandoProvs && proveedores.length === 0 ? (
            <EmptyState
              titulo="Sin proveedores"
              descripcion="No se encontraron proveedores con los criterios seleccionados."
              accion={
                esAdmin && activoProvFiltro === 'true' ? (
                  <Button size="sm" onClick={abrirCrearProveedor}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Registrar proveedor
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                    <tr>
                      <th className="px-3.5 py-2.5">NIT</th>
                      <th className="px-3.5 py-2.5">Razón Social</th>
                      <th className="px-3.5 py-2.5">Contacto</th>
                      <th className="px-3.5 py-2.5">Correo</th>
                      <th className="px-3.5 py-2.5">Teléfono</th>
                      <th className="px-3.5 py-2.5">Estado</th>
                      {esAdmin && <th className="px-3.5 py-2.5 text-right">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {cargandoProvs ? (
                      <tr>
                        <td
                          colSpan={esAdmin ? 7 : 6}
                          className="px-3.5 py-8 text-center text-xs text-[var(--color-ink-muted)]"
                        >
                          Cargando proveedores...
                        </td>
                      </tr>
                    ) : (
                      proveedores.map((p) => (
                        <tr key={p.id} className="hover:bg-[var(--color-surface-muted)]/60">
                          <td className="px-3.5 py-2.5 font-mono-tabular font-medium text-[var(--color-ink)]">
                            {p.nit}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-[var(--color-ink)]">{p.nombre}</td>
                          <td className="px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">{p.contacto || '—'}</td>
                          <td className="px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">{p.email || '—'}</td>
                          <td className="px-3.5 py-2.5 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                            {p.telefono || '—'}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge tone={p.activo ? 'ok' : 'crit'}>{p.activo ? 'Activo' : 'Inactivo'}</Badge>
                          </td>
                          {esAdmin && (
                            <td className="px-3.5 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => abrirEditarProveedor(p)}
                                  title="Editar o reactivar"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                                {p.activo && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setProvBajaError(null)
                                      setProvBajaTarget(p)
                                    }}
                                    title="Dar de baja"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-stock-crit)]" aria-hidden="true" />
                                  </Button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--color-border)] px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">
                <span>
                  Página <span className="font-mono-tabular font-medium">{paginaProvs}</span> de{' '}
                  <span className="font-mono-tabular font-medium">{totalPaginasProvs}</span> ({totalProveedores}{' '}
                  proveedores)
                </span>
                <div className="flex gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={paginaProvs <= 1}
                    onClick={() => setPaginaProvs((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={paginaProvs >= totalPaginasProvs}
                    onClick={() => setPaginaProvs((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </Tabs.Content>
      </Tabs.Root>

      {/* MODAL CREAR / EDITAR ORDEN DE COMPRA */}
      <Dialog.Root open={ordenModalOpen} onOpenChange={setOrdenModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[95vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <Dialog.Title className="font-brand text-base font-bold text-[var(--color-ink)]">
                {ordenEditandoId !== null ? 'Editar Orden de Compra (Borrador)' : 'Nueva Orden de Compra'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="rounded-[var(--radius-sm)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={(e) => void guardarOrden(e)} className="mt-4 space-y-4">
              {ordenFormError && <ErrorBanner mensaje={ordenFormError} />}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Proveedor *
                  <select
                    required
                    value={ordenProvId}
                    onChange={(e) => setOrdenProvId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  >
                    <option value="">Seleccionar...</option>
                    {proveedoresRef
                      .filter((p) => p.activo || String(p.id) === ordenProvId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre} ({p.nit})
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Bodega destino *
                  <select
                    required
                    value={ordenBodId}
                    onChange={(e) => setOrdenBodId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  >
                    <option value="">Seleccionar...</option>
                    {bodegasRef
                      .filter((b) => b.activa || String(b.id) === ordenBodId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.codigo} — {b.nombre}
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Fecha esperada
                  <input
                    type="date"
                    value={ordenFechaEsp}
                    onChange={(e) => setOrdenFechaEsp(e.target.value)}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Líneas de producto
                  </span>
                  <Button type="button" variant="secondary" size="sm" onClick={agregarLinea}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Agregar línea
                  </Button>
                </div>

                <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-2.5">
                  {ordenLineas.map((linea, idx) => {
                    const prod = productosMap.get(Number(linea.productoId))
                    return (
                      <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                        <label className="sm:col-span-6 block text-xs text-[var(--color-ink-muted)]">
                          Producto
                          <select
                            required
                            value={linea.productoId}
                            onChange={(e) => actualizarLinea(idx, 'productoId', e.target.value)}
                            className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 text-sm text-[var(--color-ink)]"
                          >
                            <option value="">Seleccionar producto...</option>
                            {productosRef.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.codigo} — {p.nombre} ({p.unidadMedida})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="sm:col-span-2 block text-xs text-[var(--color-ink-muted)]">
                          Cantidad
                          <input
                            type="number"
                            min={1}
                            required
                            value={linea.cantidad}
                            onChange={(e) => actualizarLinea(idx, 'cantidad', e.target.value)}
                            className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 text-sm font-mono-tabular text-[var(--color-ink)]"
                          />
                        </label>

                        <label className="sm:col-span-3 block text-xs text-[var(--color-ink-muted)]">
                          Costo unit. (opc.)
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder={prod ? `Ref: ${formatCOP(prod.costoReferencia)}` : 'Referencia'}
                            value={linea.costoUnitario}
                            onChange={(e) => actualizarLinea(idx, 'costoUnitario', e.target.value)}
                            className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 text-sm font-mono-tabular text-[var(--color-ink)]"
                          />
                        </label>

                        <div className="sm:col-span-1 flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={ordenLineas.length <= 1}
                            onClick={() => quitarLinea(idx)}
                            title="Quitar línea"
                          >
                            <Trash2 className="h-4 w-4 text-[var(--color-stock-crit)]" aria-hidden="true" />
                          </Button>
                        </div>

                        {prod && (
                          <div className="sm:col-span-12 text-[11px] text-[var(--color-ink-subtle)]">
                            Costo de referencia: <span className="font-mono-tabular">{formatCOP(prod.costoReferencia)}</span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="flex justify-end text-sm text-[var(--color-ink)]">
                  <span>
                    Total estimado:{' '}
                    <strong className="font-mono-tabular">{formatCOP(totalEstimadoOrden)}</strong>
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
                <Button type="button" variant="secondary" onClick={() => setOrdenModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={ordenGuardando}>
                  {ordenGuardando ? 'Guardando...' : ordenEditandoId !== null ? 'Guardar cambios' : 'Crear orden'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* MODAL DETALLE DE ORDEN Y RECEPCIÓN */}
      <Dialog.Root open={detalleModalOpen} onOpenChange={setDetalleModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[95vw] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <div className="flex items-center gap-2.5">
                <Dialog.Title className="font-brand text-base font-bold text-[var(--color-ink)]">
                  Orden{' '}
                  <span className="font-mono-tabular">{detalleOrden?.numero ?? '...'}</span>
                </Dialog.Title>
                {detalleOrden && (
                  <Badge tone={ESTADO_BADGE[detalleOrden.estado].tone}>
                    {ESTADO_BADGE[detalleOrden.estado].label}
                  </Badge>
                )}
                {detalleOrden?.origen === 'SUGERIDA' && (
                  <Badge tone="warn">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Sugerida RF16
                  </Badge>
                )}
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="rounded-[var(--radius-sm)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            {cargandoDetalle ? (
              <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">Cargando detalle...</p>
            ) : errorDetalle && !detalleOrden ? (
              <div className="mt-4">
                <ErrorBanner mensaje={errorDetalle} />
              </div>
            ) : detalleOrden ? (
              <div className="mt-4 space-y-5">
                {errorDetalle && <ErrorBanner mensaje={errorDetalle} />}

                <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-[var(--color-ink-subtle)]">Proveedor</span>
                    <p className="mt-0.5 font-medium text-[var(--color-ink)]">{detalleOrden.proveedor.nombre}</p>
                  </div>
                  <div>
                    <span className="text-[var(--color-ink-subtle)]">Bodega</span>
                    <p className="mt-0.5 font-medium text-[var(--color-ink)]">
                      {bodegasMap.get(detalleOrden.bodegaId)?.nombre ?? `Bodega #${detalleOrden.bodegaId}`}
                    </p>
                  </div>
                  <div>
                    <span className="text-[var(--color-ink-subtle)]">Creada / Esperada</span>
                    <p className="mt-0.5 font-medium text-[var(--color-ink)]">
                      {formatFecha(detalleOrden.creadaEn)}
                    </p>
                    <p className="text-[11px] text-[var(--color-ink-muted)]">
                      Esp: {detalleOrden.fechaEsperada ? formatFecha(detalleOrden.fechaEsperada) : '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[var(--color-ink-subtle)]">Total Orden</span>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-[var(--color-ink)]">
                      {formatCOP(detalleOrden.total)}
                    </p>
                  </div>
                </div>

                {/* Acciones de flujo de estado (ADMIN) */}
                {(esAdmin && detalleOrden.estado === 'BORRADOR') || puedeCancelarDetalle ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-2.5">
                    <span className="text-xs font-medium text-[var(--color-ink-muted)]">Acciones de orden</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {esAdmin && detalleOrden.estado === 'BORRADOR' && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setDetalleModalOpen(false)
                              void abrirEditarOrden(detalleOrden.id)
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Editar
                          </Button>
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={accionOrdenEnviando}
                            onClick={() => void handleEnviarOrden()}
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            Aprobar y Enviar
                          </Button>
                        </>
                      )}

                      {puedeCancelarDetalle &&
                        (!confirmarCancelar ? (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={accionOrdenEnviando}
                            onClick={() => setConfirmarCancelar(true)}
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Cancelar Orden
                          </Button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-[var(--fa-red-700)] font-medium">¿Confirmar?</span>
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={accionOrdenEnviando}
                              onClick={() => void handleCancelarOrden()}
                            >
                              Sí, cancelar
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmarCancelar(false)}
                            >
                              No
                            </Button>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : null}

                {/* Líneas de la orden */}
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Líneas solicitadas
                  </h3>
                  <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-border)]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-ink-muted)]">
                        <tr>
                          <th className="px-3 py-2">Producto</th>
                          <th className="px-3 py-2 text-right">Solicitada</th>
                          <th className="px-3 py-2 text-right">Recibida</th>
                          <th className="px-3 py-2 text-right">Pendiente</th>
                          <th className="px-3 py-2 text-right">Costo Unit.</th>
                          <th className="px-3 py-2 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {detalleOrden.lineas.map((l) => {
                          const pendiente = Math.max(0, l.cantidad - l.cantidadRecibida)
                          return (
                            <tr key={l.id}>
                              <td className="px-3 py-2 font-medium text-[var(--color-ink)]">{l.productoNombre}</td>
                              <td className="px-3 py-2 text-right font-mono-tabular">{l.cantidad}</td>
                              <td className="px-3 py-2 text-right font-mono-tabular text-[var(--color-stock-ok)]">
                                {l.cantidadRecibida}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-tabular">
                                {pendiente > 0 ? (
                                  <span className="text-[var(--color-stock-warn)] font-medium">{pendiente}</span>
                                ) : (
                                  '0'
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-tabular">{formatCOP(l.costoUnitario)}</td>
                              <td className="px-3 py-2 text-right font-mono-tabular font-medium">
                                {formatCOP(l.cantidad * l.costoUnitario)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Formulario integrado de recepción */}
                {puedeRecibirDetalle && (
                  <form
                    onSubmit={(e) => void handleRegistrarRecepcion(e)}
                    className="space-y-3 rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--color-stock-ok-bg)]/50 p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <PackageCheck className="h-4 w-4 text-[var(--color-stock-ok)]" aria-hidden="true" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fa-emerald-700)]">
                        Registrar Recepción de Mercancía
                      </h3>
                    </div>

                    {errorRecepcion && <ErrorBanner mensaje={errorRecepcion} />}

                    <div className="space-y-2">
                      {detalleOrden.lineas
                        .filter((l) => l.cantidad - l.cantidadRecibida > 0)
                        .map((l) => {
                          const pendiente = l.cantidad - l.cantidadRecibida
                          return (
                            <div
                              key={l.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-medium text-[var(--color-ink)]">{l.productoNombre}</span>
                                <span className="ml-2 text-[var(--color-ink-muted)]">
                                  Pendiente: <strong className="font-mono-tabular">{pendiente}</strong>
                                </span>
                              </div>
                              <label className="flex items-center gap-2 text-[var(--color-ink-muted)]">
                                Recibir:
                                <input
                                  type="number"
                                  min={0}
                                  max={pendiente}
                                  value={cantidadesRecibir[l.id] ?? '0'}
                                  onChange={(e) =>
                                    setCantidadesRecibir((prev) => ({ ...prev, [l.id]: e.target.value }))
                                  }
                                  className="h-8 w-24 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] px-2 text-right font-mono-tabular text-sm text-[var(--color-ink)]"
                                />
                              </label>
                            </div>
                          )
                        })}
                    </div>

                    <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                      Observaciones (opcional)
                      <input
                        type="text"
                        value={obsRecepcion}
                        onChange={(e) => setObsRecepcion(e.target.value)}
                        placeholder="Ej: Recibido completo en muelle 2, remisión #441"
                        className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                      />
                    </label>

                    <div className="flex justify-end">
                      <Button type="submit" variant="accent" size="sm" disabled={recibiendo}>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        {recibiendo ? 'Registrando...' : 'Confirmar Recepción'}
                      </Button>
                    </div>
                  </form>
                )}

                {/* Historial de recepciones */}
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Historial de recepciones ({recepciones.length})
                  </h3>
                  {recepciones.length === 0 ? (
                    <p className="text-xs text-[var(--color-ink-subtle)]">Aún no se han registrado recepciones.</p>
                  ) : (
                    <div className="space-y-2">
                      {recepciones.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-tabular font-semibold text-[var(--color-ink)]">
                              Recepción #{r.id}
                            </span>
                            <span className="text-[var(--color-ink-muted)]">{formatFecha(r.recibidaEn)}</span>
                          </div>
                          {r.observaciones && (
                            <p className="mt-1 text-[var(--color-ink-muted)]">{r.observaciones}</p>
                          )}
                          <ul className="mt-2 space-y-0.5 text-[11px] text-[var(--color-ink-subtle)]">
                            {r.lineas.map((rl, i) => {
                              const prodNombre =
                                detalleOrden.lineas.find((dl) => dl.id === rl.detalleOrdenId)?.productoNombre ??
                                `Producto #${rl.productoId}`
                              return (
                                <li key={i}>
                                  • {prodNombre}:{' '}
                                  <span className="font-mono-tabular font-medium text-[var(--color-ink)]">
                                    +{rl.cantidad}
                                  </span>{' '}
                                  (Mov. #{rl.movimientoId})
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* MODAL CREAR / EDITAR PROVEEDOR */}
      <Dialog.Root open={provModalOpen} onOpenChange={setProvModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <Dialog.Title className="font-brand text-base font-bold text-[var(--color-ink)]">
                {provEditando ? 'Editar Proveedor' : 'Nuevo Proveedor'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="rounded-[var(--radius-sm)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={(e) => void guardarProveedor(e)} className="mt-4 space-y-3">
              {provFormError && <ErrorBanner mensaje={provFormError} />}

              <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                NIT *
                <input
                  type="text"
                  required
                  value={provNit}
                  onChange={(e) => setProvNit(e.target.value)}
                  placeholder="900123456-7"
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm font-mono-tabular text-[var(--color-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                Razón Social *
                <input
                  type="text"
                  required
                  value={provNombre}
                  onChange={(e) => setProvNombre(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                Persona de contacto
                <input
                  type="text"
                  value={provContacto}
                  onChange={(e) => setProvContacto(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Correo
                  <input
                    type="email"
                    value={provEmail}
                    onChange={(e) => setProvEmail(e.target.value)}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                  />
                </label>

                <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                  Teléfono
                  <input
                    type="text"
                    value={provTelefono}
                    onChange={(e) => setProvTelefono(e.target.value)}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm font-mono-tabular text-[var(--color-ink)]"
                  />
                </label>
              </div>

              {provEditando && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={provActivo}
                    onChange={(e) => setProvActivo(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--color-border-strong)]"
                  />
                  Proveedor activo
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
                <Button type="button" variant="secondary" onClick={() => setProvModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={provGuardando}>
                  {provGuardando ? 'Guardando...' : provEditando ? 'Actualizar' : 'Crear'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* MODAL BAJA LÓGICA PROVEEDOR */}
      <Dialog.Root open={provBajaTarget !== null} onOpenChange={(open) => !open && setProvBajaTarget(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <Dialog.Title className="font-brand text-base font-bold text-[var(--color-ink)]">
              Dar de baja proveedor
            </Dialog.Title>
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              ¿Confirmas la baja lógica de <strong>{provBajaTarget?.nombre}</strong> (NIT{' '}
              <span className="font-mono-tabular">{provBajaTarget?.nit}</span>)?
            </p>
            {provBajaError && (
              <div className="mt-3">
                <ErrorBanner mensaje={provBajaError} />
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setProvBajaTarget(null)}>
                Cancelar
              </Button>
              <Button variant="danger" disabled={provBajaEnviando} onClick={() => void confirmarBajaProveedor()}>
                {provBajaEnviando ? 'Procesando...' : 'Dar de baja'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
