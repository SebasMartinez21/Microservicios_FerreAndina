import { apiFetch, buildQuery } from './client'
import type {
  Alerta,
  Bodega,
  Categoria,
  Devolucion,
  EstadoAlerta,
  EstadoOrden,
  EstadoSugerencia,
  Existencia,
  Indicadores,
  LineaKardex,
  LoginResponse,
  Movimiento,
  OrdenCompra,
  OrdenCompraResumen,
  OrigenOrden,
  Paginado,
  Preferencias,
  Producto,
  Proveedor,
  ProveedorAsociado,
  Recepcion,
  Rol,
  Rotacion,
  Stock,
  StockPorProducto,
  Sugerencia,
  TipoAlerta,
  TipoDevolucion,
  TipoMovimiento,
  TipoReferencia,
  UnidadMedida,
  Usuario,
  Valorizacion,
} from './types'

export const authApi = {
  login: (email: string, password: string) =>
    apiFetch<LoginResponse>('/auth/login', { method: 'POST', body: { email, password }, skipAuth: true }),
  logout: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
  perfil: () => apiFetch<Usuario>('/auth/perfil'),
  recuperar: (email: string) =>
    apiFetch<void>('/auth/recuperar', { method: 'POST', body: { email }, skipAuth: true }),
  restablecer: (token: string, nuevaPassword: string) =>
    apiFetch<void>('/auth/restablecer', { method: 'POST', body: { token, nuevaPassword }, skipAuth: true }),
  cambiarPassword: (passwordActual: string, nuevaPassword: string) =>
    apiFetch<void>('/auth/cambiar-password', { method: 'POST', body: { passwordActual, nuevaPassword } }),
}

export const usuariosApi = {
  listar: (params?: { pagina?: number; limite?: number; q?: string; rolId?: number; activo?: boolean }) =>
    apiFetch<Paginado<Usuario>>(`/usuarios${buildQuery(params)}`),
  crear: (body: { nombre: string; email: string; password: string; rolId: number }) =>
    apiFetch<Usuario>('/usuarios', { method: 'POST', body }),
  actualizar: (id: number, body: { nombre?: string; email?: string; activo?: boolean }) =>
    apiFetch<Usuario>(`/usuarios/${id}`, { method: 'PUT', body }),
  desactivar: (id: number) => apiFetch<void>(`/usuarios/${id}`, { method: 'DELETE' }),
  asignarRol: (id: number, rolId: number) =>
    apiFetch<Usuario>(`/usuarios/${id}/rol`, { method: 'PUT', body: { rolId } }),
  roles: () => apiFetch<Rol[]>('/roles'),
}

export const catalogoApi = {
  listarProductos: (params?: {
    pagina?: number
    limite?: number
    q?: string
    codigo?: string
    categoriaId?: number
    incluirSubcategorias?: boolean
    proveedorId?: number
    activo?: boolean
  }) => apiFetch<Paginado<Producto>>(`/catalogo/productos${buildQuery(params)}`),
  consultarProducto: (id: number) => apiFetch<Producto>(`/catalogo/productos/${id}`),
  crearProducto: (body: {
    codigo: string
    nombre: string
    descripcion?: string
    categoriaId: number
    unidadMedida: UnidadMedida
    precio: number
    costoReferencia: number
    proveedores?: ProveedorAsociado[]
  }) => apiFetch<Producto>('/catalogo/productos', { method: 'POST', body }),
  actualizarProducto: (
    id: number,
    body: {
      nombre: string
      descripcion?: string
      categoriaId: number
      unidadMedida: UnidadMedida
      precio: number
      costoReferencia: number
      activo?: boolean
    },
  ) => apiFetch<Producto>(`/catalogo/productos/${id}`, { method: 'PUT', body }),
  darDeBajaProducto: (id: number) => apiFetch<void>(`/catalogo/productos/${id}`, { method: 'DELETE' }),
  listarProveedoresProducto: (id: number) =>
    apiFetch<ProveedorAsociado[]>(`/catalogo/productos/${id}/proveedores`),
  asociarProveedor: (id: number, body: ProveedorAsociado) =>
    apiFetch<ProveedorAsociado>(`/catalogo/productos/${id}/proveedores`, { method: 'POST', body }),
  marcarProveedorPrincipal: (productoId: number, proveedorId: number, esPrincipal: boolean) =>
    apiFetch<ProveedorAsociado>(`/catalogo/productos/${productoId}/proveedores/${proveedorId}`, {
      method: 'PUT',
      body: { esPrincipal },
    }),
  quitarProveedor: (productoId: number, proveedorId: number) =>
    apiFetch<void>(`/catalogo/productos/${productoId}/proveedores/${proveedorId}`, { method: 'DELETE' }),
  listarCategorias: (params?: { arbol?: boolean; activa?: boolean }) =>
    apiFetch<Categoria[]>(`/catalogo/categorias${buildQuery(params)}`),
  crearCategoria: (body: { nombre: string; descripcion?: string; padreId?: number | null }) =>
    apiFetch<Categoria>('/catalogo/categorias', { method: 'POST', body }),
  actualizarCategoria: (
    id: number,
    body: { nombre: string; descripcion?: string; padreId?: number | null; activa?: boolean },
  ) => apiFetch<Categoria>(`/catalogo/categorias/${id}`, { method: 'PUT', body }),
  darDeBajaCategoria: (id: number) => apiFetch<void>(`/catalogo/categorias/${id}`, { method: 'DELETE' }),
}

export const inventarioApi = {
  listarBodegas: (params?: { pagina?: number; limite?: number; activa?: boolean }) =>
    apiFetch<Paginado<Bodega>>(`/inventario/bodegas${buildQuery(params)}`),
  crearBodega: (body: { codigo: string; nombre: string; ciudad: string; direccion?: string }) =>
    apiFetch<Bodega>('/inventario/bodegas', { method: 'POST', body }),
  actualizarBodega: (
    id: number,
    body: { codigo: string; nombre: string; ciudad: string; direccion?: string; activa?: boolean },
  ) => apiFetch<Bodega>(`/inventario/bodegas/${id}`, { method: 'PUT', body }),
  darDeBajaBodega: (id: number) => apiFetch<void>(`/inventario/bodegas/${id}`, { method: 'DELETE' }),
  stockDeBodega: (bodegaId: number, params?: { pagina?: number; limite?: number; bajoMinimo?: boolean }) =>
    apiFetch<Paginado<Stock>>(`/inventario/bodegas/${bodegaId}/stock${buildQuery(params)}`),
  fijarStockMinimo: (bodegaId: number, productoId: number, stockMinimo: number) =>
    apiFetch<Stock>(`/inventario/bodegas/${bodegaId}/stock/${productoId}/minimo`, {
      method: 'PUT',
      body: { stockMinimo },
    }),
  stockDeProducto: (productoId: number) => apiFetch<StockPorProducto>(`/inventario/stock/${productoId}`),
  listarMovimientos: (params?: {
    pagina?: number
    limite?: number
    productoId?: number
    bodegaId?: number
    tipo?: TipoMovimiento
    desde?: string
    hasta?: string
  }) => apiFetch<Paginado<Movimiento>>(`/inventario/movimientos${buildQuery(params)}`),
  registrarMovimiento: (
    body: {
      tipo: TipoMovimiento
      productoId: number
      cantidad: number
      bodegaOrigenId?: number | null
      bodegaDestinoId?: number | null
      motivo?: string
      referencia?: { tipo: TipoReferencia; id: string } | null
    },
    idempotencyKey?: string,
  ) =>
    apiFetch<Movimiento>('/inventario/movimientos', {
      method: 'POST',
      body,
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    }),
  kardex: (params: {
    productoId: number
    bodegaId?: number
    desde?: string
    hasta?: string
    pagina?: number
    limite?: number
  }) => apiFetch<Paginado<LineaKardex>>(`/inventario/kardex${buildQuery(params)}`),
  listarDevoluciones: (params?: { pagina?: number; limite?: number; tipo?: TipoDevolucion }) =>
    apiFetch<Paginado<Devolucion>>(`/inventario/devoluciones${buildQuery(params)}`),
  registrarDevolucion: (body: {
    tipo: TipoDevolucion
    productoId: number
    bodegaId: number
    cantidad: number
    motivo: string
    referencia?: string
  }) => apiFetch<Devolucion>('/inventario/devoluciones', { method: 'POST', body }),
  listarSugerencias: (params?: { pagina?: number; limite?: number; estado?: EstadoSugerencia }) =>
    apiFetch<Paginado<Sugerencia>>(`/inventario/sugerencias-reabastecimiento${buildQuery(params)}`),
  aceptarSugerencia: (id: number) =>
    apiFetch<Movimiento>(`/inventario/sugerencias-reabastecimiento/${id}/aceptar`, { method: 'POST' }),
  rechazarSugerencia: (id: number) =>
    apiFetch<Sugerencia>(`/inventario/sugerencias-reabastecimiento/${id}/rechazar`, { method: 'POST' }),
}

export const comprasApi = {
  listarProveedores: (params?: { pagina?: number; limite?: number; q?: string; activo?: boolean }) =>
    apiFetch<Paginado<Proveedor>>(`/compras/proveedores${buildQuery(params)}`),
  crearProveedor: (body: {
    nit: string
    nombre: string
    contacto?: string
    email?: string
    telefono?: string
  }) => apiFetch<Proveedor>('/compras/proveedores', { method: 'POST', body }),
  actualizarProveedor: (
    id: number,
    body: {
      nit: string
      nombre: string
      contacto?: string
      email?: string
      telefono?: string
      activo?: boolean
    },
  ) => apiFetch<Proveedor>(`/compras/proveedores/${id}`, { method: 'PUT', body }),
  darDeBajaProveedor: (id: number) => apiFetch<void>(`/compras/proveedores/${id}`, { method: 'DELETE' }),
  listarOrdenes: (params?: {
    pagina?: number
    limite?: number
    estado?: EstadoOrden
    origen?: OrigenOrden
    proveedorId?: number
    bodegaId?: number
    desde?: string
    hasta?: string
  }) => apiFetch<Paginado<OrdenCompraResumen>>(`/compras/ordenes-compra${buildQuery(params)}`),
  consultarOrden: (id: number) => apiFetch<OrdenCompra>(`/compras/ordenes-compra/${id}`),
  crearOrden: (body: {
    proveedorId: number
    bodegaId: number
    fechaEsperada?: string
    lineas: Array<{ productoId: number; cantidad: number; costoUnitario?: number }>
  }) => apiFetch<OrdenCompra>('/compras/ordenes-compra', { method: 'POST', body }),
  actualizarOrden: (
    id: number,
    body: {
      proveedorId: number
      bodegaId: number
      fechaEsperada?: string
      lineas: Array<{ productoId: number; cantidad: number; costoUnitario?: number }>
    },
  ) => apiFetch<OrdenCompra>(`/compras/ordenes-compra/${id}`, { method: 'PUT', body }),
  enviarOrden: (id: number) => apiFetch<OrdenCompra>(`/compras/ordenes-compra/${id}/enviar`, { method: 'POST' }),
  cancelarOrden: (id: number) =>
    apiFetch<OrdenCompra>(`/compras/ordenes-compra/${id}/cancelar`, { method: 'POST' }),
  listarRecepciones: (ordenId: number) =>
    apiFetch<Recepcion[]>(`/compras/ordenes-compra/${ordenId}/recepciones`),
  registrarRecepcion: (
    ordenId: number,
    body: { observaciones?: string; lineas: Array<{ detalleOrdenId: number; cantidad: number }> },
  ) => apiFetch<Recepcion>(`/compras/ordenes-compra/${ordenId}/recepciones`, { method: 'POST', body }),
}

export const notificacionesApi = {
  listarAlertas: (params?: {
    pagina?: number
    limite?: number
    estado?: EstadoAlerta
    tipo?: TipoAlerta
    bodegaId?: number
    misBodegas?: boolean
  }) => apiFetch<Paginado<Alerta>>(`/notificaciones/alertas${buildQuery(params)}`),
  resumen: () => apiFetch<{ pendientes: number }>('/notificaciones/alertas/resumen'),
  consultarAlerta: (id: string) => apiFetch<Alerta>(`/notificaciones/alertas/${id}`),
  leerAlerta: (id: string) => apiFetch<Alerta>(`/notificaciones/alertas/${id}/leer`, { method: 'POST' }),
  atenderAlerta: (id: string) => apiFetch<Alerta>(`/notificaciones/alertas/${id}/atender`, { method: 'POST' }),
  obtenerPreferencias: () => apiFetch<Preferencias>('/notificaciones/preferencias'),
  guardarPreferencias: (body: {
    canalInterfaz?: boolean
    canalCorreo?: boolean
    bodegas?: number[]
    activa?: boolean
  }) => apiFetch<Preferencias>('/notificaciones/preferencias', { method: 'PUT', body }),
}

export const reportesApi = {
  existencias: (params?: {
    pagina?: number
    limite?: number
    bodegaId?: number
    categoria?: string
    q?: string
    bajoMinimo?: boolean
  }) => apiFetch<Paginado<Existencia>>(`/reportes/reportes/existencias${buildQuery(params)}`),
  valorizacion: (params?: { agruparPor?: 'BODEGA' | 'CATEGORIA'; bodegaId?: number }) =>
    apiFetch<Valorizacion>(`/reportes/reportes/valorizacion${buildQuery(params)}`),
  rotacion: (params?: {
    desde?: string
    hasta?: string
    bodegaId?: number
    orden?: 'MAYOR' | 'MENOR'
    limite?: number
  }) => apiFetch<Rotacion>(`/reportes/reportes/rotacion${buildQuery(params)}`),
  indicadores: (params?: { bodegaId?: number; dias?: number }) =>
    apiFetch<Indicadores>(`/reportes/indicadores${buildQuery(params)}`),
}
