import * as Dialog from '@radix-ui/react-dialog'
import * as Tabs from '@radix-ui/react-tabs'
import {
  Building2,
  CornerDownRight,
  FolderTree,
  Package,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { catalogoApi, comprasApi } from '../api/servicios'
import type { Categoria, Producto, Proveedor, ProveedorAsociado, UnidadMedida } from '../api/types'
import { Badge, Button, Card, EmptyState, ErrorBanner } from '../components/ui/Primitives'
import { useAuth } from '../context/useAuth'
import { formatCOP } from '../utils/format'

const UNIDADES: UnidadMedida[] = ['UND', 'KG', 'M', 'LT', 'GAL', 'CAJA']
const LIMITE_PAGINA = 10

interface CategoriaPlana {
  id: number
  label: string
  categoria: Categoria
}

function aplanarCategorias(lista: Categoria[], prefijo = ''): CategoriaPlana[] {
  const resultado: CategoriaPlana[] = []
  for (const cat of lista) {
    const label = prefijo ? `${prefijo} / ${cat.nombre}` : cat.nombre
    resultado.push({ id: cat.id, label, categoria: cat })
    if (cat.subcategorias && cat.subcategorias.length > 0) {
      resultado.push(...aplanarCategorias(cat.subcategorias, label))
    }
  }
  return resultado
}

function idsDescendientes(cat: Categoria): Set<number> {
  const ids = new Set<number>([cat.id])
  for (const sub of cat.subcategorias ?? []) {
    for (const id of idsDescendientes(sub)) ids.add(id)
  }
  return ids
}

function buscarEnArbol(lista: Categoria[], id: number): Categoria | null {
  for (const cat of lista) {
    if (cat.id === id) return cat
    const encontrada = buscarEnArbol(cat.subcategorias ?? [], id)
    if (encontrada) return encontrada
  }
  return null
}

function extraerMensajeError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return err.detalles?.length ? `${err.message}: ${err.detalles.join(', ')}` : err.message
  }
  return fallback
}

export function CatalogoPage() {
  const { esAdmin } = useAuth()
  const [tab, setTab] = useState<'productos' | 'categorias'>('productos')

  // Categorías compartidas (para filtros, formularios y árbol)
  const [arbolCategorias, setArbolCategorias] = useState<Categoria[]>([])
  const [filtroActivaCat, setFiltroActivaCat] = useState<'' | 'true' | 'false'>('')
  const [cargandoCats, setCargandoCats] = useState(false)
  const [errorCats, setErrorCats] = useState<string | null>(null)

  // Productos
  const [productos, setProductos] = useState<Producto[]>([])
  const [totalProductos, setTotalProductos] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [busquedaInput, setBusquedaInput] = useState('')
  const [q, setQ] = useState('')
  const [categoriaIdFiltro, setCategoriaIdFiltro] = useState<string>('')
  const [activoFiltro, setActivoFiltro] = useState<'true' | 'false' | ''>('true')
  const [cargandoProds, setCargandoProds] = useState(false)
  const [errorProds, setErrorProds] = useState<string | null>(null)

  // Modal Producto (crear / editar)
  const [prodModalOpen, setProdModalOpen] = useState(false)
  const [prodEditando, setProdEditando] = useState<Producto | null>(null)
  const [prodCodigo, setProdCodigo] = useState('')
  const [prodNombre, setProdNombre] = useState('')
  const [prodDesc, setProdDesc] = useState('')
  const [prodCatId, setProdCatId] = useState<string>('')
  const [prodUnidad, setProdUnidad] = useState<UnidadMedida>('UND')
  const [prodPrecio, setProdPrecio] = useState('')
  const [prodCosto, setProdCosto] = useState('')
  const [prodActivo, setProdActivo] = useState(true)
  const [prodGuardando, setProdGuardando] = useState(false)
  const [prodFormError, setProdFormError] = useState<string | null>(null)

  // Modal Confirmación baja lógica Producto
  const [prodBajaTarget, setProdBajaTarget] = useState<Producto | null>(null)
  const [prodBajaEnviando, setProdBajaEnviando] = useState(false)

  // Modal Proveedores del producto
  const [provModalProd, setProvModalProd] = useState<Producto | null>(null)
  const [provsAsociados, setProvsAsociados] = useState<ProveedorAsociado[]>([])
  const [catalogoProvs, setCatalogoProvs] = useState<Proveedor[]>([])
  const [cargandoProvs, setCargandoProvs] = useState(false)
  const [errorProvsModal, setErrorProvsModal] = useState<string | null>(null)
  const [nuevoProvId, setNuevoProvId] = useState<string>('')
  const [nuevoProvPrincipal, setNuevoProvPrincipal] = useState(false)
  const [guardandoProv, setGuardandoProv] = useState(false)

  // Modal Categoría (crear / editar)
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [catEditando, setCatEditando] = useState<Categoria | null>(null)
  const [catNombre, setCatNombre] = useState('')
  const [catDesc, setCatDesc] = useState('')
  const [catPadreId, setCatPadreId] = useState<string>('')
  const [catActiva, setCatActiva] = useState(true)
  const [catGuardando, setCatGuardando] = useState(false)
  const [catFormError, setCatFormError] = useState<string | null>(null)

  // Modal Confirmación baja lógica Categoría
  const [catBajaTarget, setCatBajaTarget] = useState<Categoria | null>(null)
  const [catBajaEnviando, setCatBajaEnviando] = useState(false)

  const categoriasPlanas = useMemo(() => aplanarCategorias(arbolCategorias), [arbolCategorias])

  const cargarCategorias = useCallback(async (activaParam?: '' | 'true' | 'false') => {
    setCargandoCats(true)
    setErrorCats(null)
    try {
      const activa = activaParam === 'true' ? true : activaParam === 'false' ? false : undefined
      const res = await catalogoApi.listarCategorias({ arbol: true, activa })
      setArbolCategorias(res)
    } catch (err) {
      setErrorCats(extraerMensajeError(err, 'No se pudieron cargar las categorías'))
    } finally {
      setCargandoCats(false)
    }
  }, [])

  const cargarProductos = useCallback(async () => {
    setCargandoProds(true)
    setErrorProds(null)
    try {
      const res = await catalogoApi.listarProductos({
        pagina,
        limite: LIMITE_PAGINA,
        q: q || undefined,
        categoriaId: categoriaIdFiltro ? Number(categoriaIdFiltro) : undefined,
        incluirSubcategorias: categoriaIdFiltro ? true : undefined,
        activo: activoFiltro === 'true' ? true : activoFiltro === 'false' ? false : undefined,
      })
      setProductos(res.datos)
      setTotalProductos(res.total)
    } catch (err) {
      setErrorProds(extraerMensajeError(err, 'No se pudo cargar el catálogo de productos'))
    } finally {
      setCargandoProds(false)
    }
  }, [pagina, q, categoriaIdFiltro, activoFiltro])

  useEffect(() => {
    let activo = true
    void Promise.resolve().then(() => {
      if (activo) void cargarCategorias(tab === 'categorias' ? filtroActivaCat : '')
    })
    return () => {
      activo = false
    }
  }, [cargarCategorias, tab, filtroActivaCat])

  useEffect(() => {
    let activo = true
    void Promise.resolve().then(() => {
      if (activo) void cargarProductos()
    })
    return () => {
      activo = false
    }
  }, [cargarProductos])

  const totalPaginas = Math.max(1, Math.ceil(totalProductos / LIMITE_PAGINA))

  const handleBuscarSubmit = (e: FormEvent) => {
    e.preventDefault()
    setPagina(1)
    setQ(busquedaInput.trim())
  }

  const abrirCrearProducto = () => {
    setProdEditando(null)
    setProdCodigo('')
    setProdNombre('')
    setProdDesc('')
    setProdCatId(categoriasPlanas[0] ? String(categoriasPlanas[0].id) : '')
    setProdUnidad('UND')
    setProdPrecio('')
    setProdCosto('')
    setProdActivo(true)
    setProdFormError(null)
    setProdModalOpen(true)
  }

  const abrirEditarProducto = (p: Producto) => {
    setProdEditando(p)
    setProdCodigo(p.codigo)
    setProdNombre(p.nombre)
    setProdDesc(p.descripcion ?? '')
    setProdCatId(String(p.categoria.id))
    setProdUnidad(p.unidadMedida)
    setProdPrecio(String(p.precio))
    setProdCosto(String(p.costoReferencia))
    setProdActivo(p.activo)
    setProdFormError(null)
    setProdModalOpen(true)
  }

  const handleGuardarProducto = async (e: FormEvent) => {
    e.preventDefault()
    setProdFormError(null)
    const precioNum = Number(prodPrecio)
    const costoNum = Number(prodCosto)
    if (!prodCatId) {
      setProdFormError('Selecciona una categoría válida.')
      return
    }
    if (Number.isNaN(precioNum) || precioNum < 0 || Number.isNaN(costoNum) || costoNum < 0) {
      setProdFormError('Precio y costo de referencia deben ser valores numéricos mayores o iguales a 0.')
      return
    }

    setProdGuardando(true)
    try {
      if (prodEditando) {
        await catalogoApi.actualizarProducto(prodEditando.id, {
          nombre: prodNombre.trim(),
          descripcion: prodDesc.trim() || undefined,
          categoriaId: Number(prodCatId),
          unidadMedida: prodUnidad,
          precio: precioNum,
          costoReferencia: costoNum,
          activo: prodActivo,
        })
      } else {
        await catalogoApi.crearProducto({
          codigo: prodCodigo.trim().toUpperCase(),
          nombre: prodNombre.trim(),
          descripcion: prodDesc.trim() || undefined,
          categoriaId: Number(prodCatId),
          unidadMedida: prodUnidad,
          precio: precioNum,
          costoReferencia: costoNum,
        })
      }
      setProdModalOpen(false)
      await cargarProductos()
    } catch (err) {
      setProdFormError(extraerMensajeError(err, 'No se pudo guardar el producto'))
    } finally {
      setProdGuardando(false)
    }
  }

  const handleConfirmarBajaProducto = async () => {
    if (!prodBajaTarget) return
    setProdBajaEnviando(true)
    setErrorProds(null)
    try {
      await catalogoApi.darDeBajaProducto(prodBajaTarget.id)
      setProdBajaTarget(null)
      await cargarProductos()
    } catch (err) {
      setErrorProds(extraerMensajeError(err, 'No se pudo dar de baja el producto'))
      setProdBajaTarget(null)
    } finally {
      setProdBajaEnviando(false)
    }
  }

  // Proveedores del producto
  const cargarDatosProveedoresProducto = useCallback(async (productoId: number) => {
    setCargandoProvs(true)
    setErrorProvsModal(null)
    try {
      const [asociados, provsRes] = await Promise.all([
        catalogoApi.listarProveedoresProducto(productoId),
        comprasApi.listarProveedores({ limite: 100 }),
      ])
      setProvsAsociados(asociados)
      setCatalogoProvs(provsRes.datos)
      const idsYaAsociados = new Set(asociados.map((a) => a.proveedorId))
      const primeroDisponible = provsRes.datos.find((p) => p.activo && !idsYaAsociados.has(p.id))
      setNuevoProvId(primeroDisponible ? String(primeroDisponible.id) : '')
    } catch (err) {
      setErrorProvsModal(extraerMensajeError(err, 'No se pudieron cargar los proveedores del producto'))
    } finally {
      setCargandoProvs(false)
    }
  }, [])

  const abrirModalProveedores = (p: Producto) => {
    setProvModalProd(p)
    setNuevoProvPrincipal(false)
    void cargarDatosProveedoresProducto(p.id)
  }

  const mapaProveedores = useMemo(() => {
    const map = new Map<number, Proveedor>()
    for (const pr of catalogoProvs) map.set(pr.id, pr)
    return map
  }, [catalogoProvs])

  const proveedoresDisponibles = useMemo(() => {
    const asociadosIds = new Set(provsAsociados.map((a) => a.proveedorId))
    return catalogoProvs.filter((pr) => pr.activo && !asociadosIds.has(pr.id))
  }, [catalogoProvs, provsAsociados])

  const handleAsociarProveedor = async (e: FormEvent) => {
    e.preventDefault()
    if (!provModalProd || !nuevoProvId) return
    setGuardandoProv(true)
    setErrorProvsModal(null)
    try {
      await catalogoApi.asociarProveedor(provModalProd.id, {
        proveedorId: Number(nuevoProvId),
        esPrincipal: nuevoProvPrincipal,
      })
      setNuevoProvPrincipal(false)
      await cargarDatosProveedoresProducto(provModalProd.id)
    } catch (err) {
      setErrorProvsModal(extraerMensajeError(err, 'No se pudo asociar el proveedor'))
    } finally {
      setGuardandoProv(false)
    }
  }

  const handleTogglePrincipal = async (asoc: ProveedorAsociado) => {
    if (!provModalProd) return
    setGuardandoProv(true)
    setErrorProvsModal(null)
    try {
      await catalogoApi.marcarProveedorPrincipal(provModalProd.id, asoc.proveedorId, !asoc.esPrincipal)
      await cargarDatosProveedoresProducto(provModalProd.id)
    } catch (err) {
      setErrorProvsModal(extraerMensajeError(err, 'No se pudo actualizar el proveedor principal'))
    } finally {
      setGuardandoProv(false)
    }
  }

  const handleQuitarProveedor = async (proveedorId: number) => {
    if (!provModalProd) return
    setGuardandoProv(true)
    setErrorProvsModal(null)
    try {
      await catalogoApi.quitarProveedor(provModalProd.id, proveedorId)
      await cargarDatosProveedoresProducto(provModalProd.id)
    } catch (err) {
      setErrorProvsModal(extraerMensajeError(err, 'No se pudo desvincular el proveedor'))
    } finally {
      setGuardandoProv(false)
    }
  }

  // Categorías CRUD
  const abrirCrearCategoria = (padreIdPreset: number | null = null) => {
    setCatEditando(null)
    setCatNombre('')
    setCatDesc('')
    setCatPadreId(padreIdPreset ? String(padreIdPreset) : '')
    setCatActiva(true)
    setCatFormError(null)
    setCatModalOpen(true)
  }

  const abrirEditarCategoria = (cat: Categoria) => {
    setCatEditando(cat)
    setCatNombre(cat.nombre)
    setCatDesc(cat.descripcion ?? '')
    setCatPadreId(cat.padreId ? String(cat.padreId) : '')
    setCatActiva(cat.activa)
    setCatFormError(null)
    setCatModalOpen(true)
  }

  const padresPermitidos = useMemo(() => {
    if (!catEditando) return categoriasPlanas
    const nodo = buscarEnArbol(arbolCategorias, catEditando.id)
    const bloqueados = nodo ? idsDescendientes(nodo) : new Set([catEditando.id])
    return categoriasPlanas.filter((c) => !bloqueados.has(c.id))
  }, [arbolCategorias, categoriasPlanas, catEditando])

  const handleGuardarCategoria = async (e: FormEvent) => {
    e.preventDefault()
    setCatFormError(null)
    setCatGuardando(true)
    try {
      const padreId = catPadreId ? Number(catPadreId) : null
      if (catEditando) {
        await catalogoApi.actualizarCategoria(catEditando.id, {
          nombre: catNombre.trim(),
          descripcion: catDesc.trim() || undefined,
          padreId,
          activa: catActiva,
        })
      } else {
        await catalogoApi.crearCategoria({
          nombre: catNombre.trim(),
          descripcion: catDesc.trim() || undefined,
          padreId,
        })
      }
      setCatModalOpen(false)
      await cargarCategorias(filtroActivaCat)
    } catch (err) {
      setCatFormError(extraerMensajeError(err, 'No se pudo guardar la categoría'))
    } finally {
      setCatGuardando(false)
    }
  }

  const handleConfirmarBajaCategoria = async () => {
    if (!catBajaTarget) return
    setCatBajaEnviando(true)
    setErrorCats(null)
    try {
      await catalogoApi.darDeBajaCategoria(catBajaTarget.id)
      setCatBajaTarget(null)
      await cargarCategorias(filtroActivaCat)
    } catch (err) {
      setErrorCats(extraerMensajeError(err, 'No se pudo dar de baja la categoría'))
      setCatBajaTarget(null)
    } finally {
      setCatBajaEnviando(false)
    }
  }

  const renderNodoCategoria = (cat: Categoria, nivel = 0) => (
    <div key={cat.id} className="border-b border-[var(--color-border)] last:border-b-0">
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--color-surface-muted)]/60"
        style={{ paddingLeft: `${16 + nivel * 24}px` }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {nivel > 0 ? (
            <CornerDownRight className="h-4 w-4 shrink-0 text-[var(--color-ink-subtle)]" aria-hidden="true" />
          ) : (
            <FolderTree className="h-4 w-4 shrink-0 text-[var(--color-ink-muted)]" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-sm text-[var(--color-ink)]">{cat.nombre}</span>
              <span className="font-mono-tabular text-[11px] text-[var(--color-ink-subtle)]">#{cat.id}</span>
              <Badge tone={cat.activa ? 'ok' : 'neutral'}>{cat.activa ? 'Activa' : 'Inactiva'}</Badge>
            </div>
            {cat.descripcion && <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{cat.descripcion}</p>}
          </div>
        </div>

        {esAdmin && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => abrirCrearCategoria(cat.id)}
              title="Crear subcategoría"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Subcategoría
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => abrirEditarCategoria(cat)}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Editar
            </Button>
            {cat.activa && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCatBajaTarget(cat)}
                aria-label={`Dar de baja ${cat.nombre}`}
                className="text-[var(--color-stock-crit)] hover:bg-[var(--color-stock-crit-bg)] hover:text-[var(--fa-red-700)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </div>
      {(cat.subcategorias ?? []).map((sub) => renderNodoCategoria(sub, nivel + 1))}
    </div>
  )

  return (
    <div className="enter-subtle space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[var(--color-ink)]">
            Catálogo Maestro de Productos y Categorías
          </h2>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Referencias SKU, unidades de medida, precios de venta, costos de referencia y proveedores asociados.
          </p>
        </div>
      </div>

      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as 'productos' | 'categorias')}>
        <Tabs.List
          aria-label="Secciones de catálogo"
          className="inline-flex rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-1"
        >
          <Tabs.Trigger
            value="productos"
            className="pressable inline-flex items-center gap-2 rounded-[var(--radius-sm)] px-3.5 py-1.5 text-sm font-medium text-[var(--color-ink-muted)] data-[state=active]:bg-[var(--color-surface-dark)] data-[state=active]:text-white"
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            Productos
          </Tabs.Trigger>
          <Tabs.Trigger
            value="categorias"
            className="pressable inline-flex items-center gap-2 rounded-[var(--radius-sm)] px-3.5 py-1.5 text-sm font-medium text-[var(--color-ink-muted)] data-[state=active]:bg-[var(--color-surface-dark)] data-[state=active]:text-white"
          >
            <FolderTree className="h-4 w-4" aria-hidden="true" />
            Categorías
          </Tabs.Trigger>
        </Tabs.List>

        {/* === PESTAÑA PRODUCTOS === */}
        <Tabs.Content value="productos" className="mt-4 space-y-4">
          <Card className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <form onSubmit={handleBuscarSubmit} className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="cat-q" className="block text-xs font-medium text-[var(--color-ink-muted)]">
                    Buscar por nombre o SKU
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      id="cat-q"
                      type="search"
                      value={busquedaInput}
                      onChange={(e) => {
                        setBusquedaInput(e.target.value)
                        if (e.target.value === '') {
                          setPagina(1)
                          setQ('')
                        }
                      }}
                      placeholder="Ej. FER-001, cemento..."
                      className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                    <Button type="submit" variant="secondary" size="md" aria-label="Buscar productos">
                      <Search className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div>
                  <label htmlFor="cat-filtro-cat" className="block text-xs font-medium text-[var(--color-ink-muted)]">
                    Categoría
                  </label>
                  <select
                    id="cat-filtro-cat"
                    value={categoriaIdFiltro}
                    onChange={(e) => {
                      setPagina(1)
                      setCategoriaIdFiltro(e.target.value)
                    }}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
                  >
                    <option value="">Todas las categorías</option>
                    {categoriasPlanas.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cat-filtro-activo"
                    className="block text-xs font-medium text-[var(--color-ink-muted)]"
                  >
                    Estado
                  </label>
                  <select
                    id="cat-filtro-activo"
                    value={activoFiltro}
                    onChange={(e) => {
                      setPagina(1)
                      setActivoFiltro(e.target.value as 'true' | 'false' | '')
                    }}
                    className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
                  >
                    <option value="true">Activos</option>
                    <option value="false">Dados de baja</option>
                    <option value="">Todos</option>
                  </select>
                </div>

                <div className="flex items-end">
                  {esAdmin && (
                    <Button type="button" onClick={abrirCrearProducto} className="w-full sm:w-auto">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Nuevo producto
                    </Button>
                  )}
                </div>
              </form>
            </div>
          </Card>

          {errorProds && <ErrorBanner mensaje={errorProds} onRetry={() => void cargarProductos()} />}

          {!cargandoProds && productos.length === 0 ? (
            <EmptyState
              titulo="Sin productos para mostrar"
              descripcion="No hay referencias que coincidan con los filtros seleccionados."
              accion={
                esAdmin ? (
                  <Button type="button" onClick={abrirCrearProducto}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Crear primer producto
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                      <th className="px-4 py-2.5">Código</th>
                      <th className="px-4 py-2.5">Producto</th>
                      <th className="px-4 py-2.5">Categoría</th>
                      <th className="px-4 py-2.5">Unidad</th>
                      <th className="px-4 py-2.5 text-right">Precio venta</th>
                      <th className="px-4 py-2.5 text-right">Costo ref.</th>
                      <th className="px-4 py-2.5">Estado</th>
                      <th className="px-4 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {cargandoProds ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-8 text-center font-mono-tabular text-xs text-[var(--color-ink-subtle)]"
                        >
                          Cargando productos...
                        </td>
                      </tr>
                    ) : (
                      productos.map((p) => (
                        <tr key={p.id} className="hover:bg-[var(--color-surface-muted)]/50">
                          <td className="px-4 py-3 font-mono-tabular text-xs font-semibold text-[var(--color-ink)]">
                            {p.codigo}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[var(--color-ink)]">{p.nombre}</p>
                            {p.descripcion && (
                              <p className="max-w-xs truncate text-xs text-[var(--color-ink-subtle)]">
                                {p.descripcion}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--color-ink-muted)]">{p.categoria.nombre}</td>
                          <td className="px-4 py-3">
                            <Badge tone="neutral" className="font-mono-tabular">
                              {p.unidadMedida}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-tabular text-xs font-medium text-[var(--color-ink)]">
                            {formatCOP(p.precio)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                            {formatCOP(p.costoReferencia)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={p.activo ? 'ok' : 'neutral'}>{p.activo ? 'Activo' : 'Inactivo'}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => abrirModalProveedores(p)}
                              >
                                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Proveedores
                              </Button>
                              {esAdmin && (
                                <>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => abrirEditarProducto(p)}
                                    aria-label={`Editar ${p.nombre}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                  {p.activo && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setProdBajaTarget(p)}
                                      aria-label={`Dar de baja ${p.nombre}`}
                                      className="text-[var(--color-stock-crit)] hover:bg-[var(--color-stock-crit-bg)] hover:text-[var(--fa-red-700)]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 px-4 py-2.5 text-xs text-[var(--color-ink-muted)]">
                <span className="font-mono-tabular">
                  Página {pagina} de {totalPaginas} · {totalProductos} registros
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pagina <= 1 || cargandoProds}
                    onClick={() => setPagina((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pagina >= totalPaginas || cargandoProds}
                    onClick={() => setPagina((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </Tabs.Content>

        {/* === PESTAÑA CATEGORÍAS === */}
        <Tabs.Content value="categorias" className="mt-4 space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <label htmlFor="cat-arbol-activa" className="text-xs font-medium text-[var(--color-ink-muted)]">
                Estado del árbol:
              </label>
              <select
                id="cat-arbol-activa"
                value={filtroActivaCat}
                onChange={(e) => setFiltroActivaCat(e.target.value as '' | 'true' | 'false')}
                className="h-9 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
              >
                <option value="">Todas</option>
                <option value="true">Solo activas</option>
                <option value="false">Solo inactivas</option>
              </select>
            </div>

            {esAdmin && (
              <Button type="button" onClick={() => abrirCrearCategoria(null)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nueva categoría raíz
              </Button>
            )}
          </Card>

          {errorCats && (
            <ErrorBanner mensaje={errorCats} onRetry={() => void cargarCategorias(filtroActivaCat)} />
          )}

          {!cargandoCats && arbolCategorias.length === 0 ? (
            <EmptyState
              titulo="Sin categorías registradas"
              descripcion="Crea una categoría raíz para organizar los productos de FerreAndina."
              accion={
                esAdmin ? (
                  <Button type="button" onClick={() => abrirCrearCategoria(null)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Nueva categoría
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden">
              {cargandoCats ? (
                <div className="px-4 py-8 text-center font-mono-tabular text-xs text-[var(--color-ink-subtle)]">
                  Cargando árbol de categorías...
                </div>
              ) : (
                <div>{arbolCategorias.map((cat) => renderNodoCategoria(cat, 0))}</div>
              )}
            </Card>
          )}
        </Tabs.Content>
      </Tabs.Root>

      {/* === MODAL CREAR / EDITAR PRODUCTO === */}
      <Dialog.Root open={prodModalOpen} onOpenChange={setProdModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]" />
          <Dialog.Content className="enter-subtle fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">
                {prodEditando ? 'Editar producto' : 'Nuevo producto'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="mt-1 text-xs text-[var(--color-ink-muted)]">
              {prodEditando
                ? 'Actualiza la ficha técnica, precios o estado del producto.'
                : 'Registra una nueva referencia en el catálogo maestro.'}
            </Dialog.Description>

            <form onSubmit={handleGuardarProducto} className="mt-4 space-y-3">
              {prodFormError && <ErrorBanner mensaje={prodFormError} />}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prod-codigo" className="block text-xs font-medium text-[var(--color-ink)]">
                    Código SKU
                  </label>
                  <input
                    id="prod-codigo"
                    type="text"
                    required
                    disabled={Boolean(prodEditando)}
                    value={prodCodigo}
                    onChange={(e) => setProdCodigo(e.target.value)}
                    placeholder="FER-001"
                    className="font-mono-tabular mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm disabled:bg-[var(--color-surface-muted)] disabled:text-[var(--color-ink-muted)]"
                  />
                  {prodEditando && (
                    <p className="mt-1 text-[11px] text-[var(--color-ink-subtle)]">
                      El código no es editable después de crear el producto.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="prod-unidad" className="block text-xs font-medium text-[var(--color-ink)]">
                    Unidad de medida
                  </label>
                  <select
                    id="prod-unidad"
                    value={prodUnidad}
                    onChange={(e) => setProdUnidad(e.target.value as UnidadMedida)}
                    className="font-mono-tabular mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
                  >
                    {UNIDADES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prod-nombre" className="block text-xs font-medium text-[var(--color-ink)]">
                  Nombre del producto
                </label>
                <input
                  id="prod-nombre"
                  type="text"
                  required
                  value={prodNombre}
                  onChange={(e) => setProdNombre(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="prod-categoria" className="block text-xs font-medium text-[var(--color-ink)]">
                  Categoría
                </label>
                <select
                  id="prod-categoria"
                  required
                  value={prodCatId}
                  onChange={(e) => setProdCatId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="">Selecciona una categoría</option>
                  {categoriasPlanas.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-medium text-[var(--color-ink)]">
                  Descripción (opcional)
                </label>
                <textarea
                  id="prod-desc"
                  rows={2}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className="mt-1 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prod-precio" className="block text-xs font-medium text-[var(--color-ink)]">
                    Precio de venta (COP)
                  </label>
                  <input
                    id="prod-precio"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={prodPrecio}
                    onChange={(e) => setProdPrecio(e.target.value)}
                    className="font-mono-tabular mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prod-costo" className="block text-xs font-medium text-[var(--color-ink)]">
                    Costo de referencia (COP)
                  </label>
                  <input
                    id="prod-costo"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={prodCosto}
                    onChange={(e) => setProdCosto(e.target.value)}
                    className="font-mono-tabular mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                  />
                </div>
              </div>

              {prodEditando && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={prodActivo}
                    onChange={(e) => setProdActivo(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--color-border-strong)]"
                  />
                  Producto activo en catálogo (desmarcar o usar baja lógica para inactivar)
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="secondary">
                    Cancelar
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={prodGuardando}>
                  {prodGuardando ? 'Guardando...' : prodEditando ? 'Guardar cambios' : 'Crear producto'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* === MODAL PROVEEDORES DEL PRODUCTO === */}
      <Dialog.Root open={Boolean(provModalProd)} onOpenChange={(open) => !open && setProvModalProd(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]" />
          <Dialog.Content className="enter-subtle fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[94vw] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">
                Proveedores asociados
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="mt-1 text-xs text-[var(--color-ink-muted)]">
              {provModalProd && (
                <>
                  <span className="font-mono-tabular font-semibold text-[var(--color-ink)]">
                    {provModalProd.codigo}
                  </span>{' '}
                  · {provModalProd.nombre}
                </>
              )}
            </Dialog.Description>

            <div className="mt-4 space-y-4">
              {errorProvsModal && <ErrorBanner mensaje={errorProvsModal} />}

              {cargandoProvs ? (
                <p className="py-6 text-center font-mono-tabular text-xs text-[var(--color-ink-subtle)]">
                  Cargando proveedores...
                </p>
              ) : provsAsociados.length === 0 ? (
                <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-5 text-center text-xs text-[var(--color-ink-muted)]">
                  Este producto aún no tiene proveedores asociados.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-md)] border border-[var(--color-border)]">
                  {provsAsociados.map((asoc) => {
                    const info = mapaProveedores.get(asoc.proveedorId)
                    return (
                      <li key={asoc.proveedorId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[var(--color-ink)]">
                              {info?.nombre ?? `Proveedor #${asoc.proveedorId}`}
                            </span>
                            {asoc.esPrincipal && <Badge tone="ok">Principal</Badge>}
                          </div>
                          <p className="font-mono-tabular text-[11px] text-[var(--color-ink-subtle)]">
                            {info ? `NIT ${info.nit}` : `ID ${asoc.proveedorId}`}
                          </p>
                        </div>

                        {esAdmin && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant={asoc.esPrincipal ? 'secondary' : 'ghost'}
                              size="sm"
                              disabled={guardandoProv}
                              onClick={() => void handleTogglePrincipal(asoc)}
                              title={asoc.esPrincipal ? 'Quitar marca principal' : 'Marcar como principal'}
                            >
                              <Star className="h-3.5 w-3.5" aria-hidden="true" />
                              {asoc.esPrincipal ? 'Quitar principal' : 'Hacer principal'}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={guardandoProv}
                              onClick={() => void handleQuitarProveedor(asoc.proveedorId)}
                              aria-label={`Quitar proveedor ${info?.nombre ?? asoc.proveedorId}`}
                              className="text-[var(--color-stock-crit)] hover:bg-[var(--color-stock-crit-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}

              {esAdmin && (
                <form
                  onSubmit={handleAsociarProveedor}
                  className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 p-3.5"
                >
                  <p className="text-xs font-semibold text-[var(--color-ink)]">Asociar nuevo proveedor</p>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <select
                      aria-label="Seleccionar proveedor"
                      value={nuevoProvId}
                      onChange={(e) => setNuevoProvId(e.target.value)}
                      disabled={proveedoresDisponibles.length === 0 || guardandoProv}
                      className="h-9 flex-1 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
                    >
                      {proveedoresDisponibles.length === 0 ? (
                        <option value="">No hay más proveedores activos disponibles</option>
                      ) : (
                        proveedoresDisponibles.map((pr) => (
                          <option key={pr.id} value={String(pr.id)}>
                            {pr.nit} · {pr.nombre}
                          </option>
                        ))
                      )}
                    </select>
                    <Button
                      type="submit"
                      size="md"
                      disabled={!nuevoProvId || proveedoresDisponibles.length === 0 || guardandoProv}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Asociar
                    </Button>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                    <input
                      type="checkbox"
                      checked={nuevoProvPrincipal}
                      onChange={(e) => setNuevoProvPrincipal(e.target.checked)}
                      className="h-4 w-4 rounded border-[var(--color-border-strong)]"
                    />
                    Marcar como proveedor principal para órdenes sugeridas (RF16)
                  </label>
                </form>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* === MODAL CREAR / EDITAR CATEGORÍA === */}
      <Dialog.Root open={catModalOpen} onOpenChange={setCatModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]" />
          <Dialog.Content className="enter-subtle fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">
                {catEditando ? 'Editar categoría' : 'Nueva categoría'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={handleGuardarCategoria} className="mt-4 space-y-3">
              {catFormError && <ErrorBanner mensaje={catFormError} />}

              <div>
                <label htmlFor="cat-nombre" className="block text-xs font-medium text-[var(--color-ink)]">
                  Nombre
                </label>
                <input
                  id="cat-nombre"
                  type="text"
                  required
                  value={catNombre}
                  onChange={(e) => setCatNombre(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="cat-padre" className="block text-xs font-medium text-[var(--color-ink)]">
                  Categoría padre (opcional)
                </label>
                <select
                  id="cat-padre"
                  value={catPadreId}
                  onChange={(e) => setCatPadreId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="">Sin categoría padre (raíz)</option>
                  {padresPermitidos.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cat-desc" className="block text-xs font-medium text-[var(--color-ink)]">
                  Descripción (opcional)
                </label>
                <textarea
                  id="cat-desc"
                  rows={2}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="mt-1 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                />
              </div>

              {catEditando && (
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={catActiva}
                    onChange={(e) => setCatActiva(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--color-border-strong)]"
                  />
                  Categoría activa
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="secondary">
                    Cancelar
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={catGuardando}>
                  {catGuardando ? 'Guardando...' : catEditando ? 'Guardar cambios' : 'Crear categoría'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* === CONFIRMACIÓN BAJA LÓGICA PRODUCTO === */}
      <Dialog.Root open={Boolean(prodBajaTarget)} onOpenChange={(open) => !open && setProdBajaTarget(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]" />
          <Dialog.Content className="enter-subtle fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-lg">
            <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">
              Dar de baja producto
            </Dialog.Title>
            <Dialog.Description className="mt-1.5 text-sm text-[var(--color-ink-muted)]">
              ¿Confirmas dar de baja lógica el producto{' '}
              <span className="font-mono-tabular font-semibold text-[var(--color-ink)]">{prodBajaTarget?.codigo}</span>{' '}
              ({prodBajaTarget?.nombre})? Podrás reactivarlo luego editando el registro.
            </Dialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  Cancelar
                </Button>
              </Dialog.Close>
              <Button
                type="button"
                variant="danger"
                disabled={prodBajaEnviando}
                onClick={() => void handleConfirmarBajaProducto()}
              >
                {prodBajaEnviando ? 'Procesando...' : 'Dar de baja'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* === CONFIRMACIÓN BAJA LÓGICA CATEGORÍA === */}
      <Dialog.Root open={Boolean(catBajaTarget)} onOpenChange={(open) => !open && setCatBajaTarget(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]" />
          <Dialog.Content className="enter-subtle fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-lg">
            <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">
              Dar de baja categoría
            </Dialog.Title>
            <Dialog.Description className="mt-1.5 text-sm text-[var(--color-ink-muted)]">
              ¿Confirmas dar de baja lógica la categoría{' '}
              <span className="font-semibold text-[var(--color-ink)]">{catBajaTarget?.nombre}</span>?
            </Dialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  Cancelar
                </Button>
              </Dialog.Close>
              <Button
                type="button"
                variant="danger"
                disabled={catBajaEnviando}
                onClick={() => void handleConfirmarBajaCategoria()}
              >
                {catBajaEnviando ? 'Procesando...' : 'Dar de baja'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
