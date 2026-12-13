// Tipos alineados a los 6 contratos OpenAPI 3.0.3 de FerreAndina S.A.S.

export interface ErrorApi {
  codigo: string
  mensaje: string
  detalles?: string[]
}

export interface Paginado<T> {
  pagina: number
  limite: number
  total: number
  datos: T[]
}

// === Gateway (RF07, RF08) ===
export type RolNombre = 'ADMIN' | 'OPERADOR'

export interface Rol {
  id: number
  nombre: RolNombre
  descripcion?: string
}

export interface Usuario {
  id: number
  nombre: string
  email: string
  rol: Rol
  activo: boolean
  creadoEn: string
}

export interface LoginResponse {
  token: string
  tipo: string
  expiraEn: number
  usuario: Usuario
}

// === Catálogo (RF01, RF02, RF12) ===
export type UnidadMedida = 'UND' | 'KG' | 'M' | 'LT' | 'GAL' | 'CAJA'

export interface Categoria {
  id: number
  nombre: string
  descripcion?: string | null
  padreId: number | null
  activa: boolean
  subcategorias?: Categoria[]
}

export interface ProveedorAsociado {
  proveedorId: number
  esPrincipal: boolean
}

export interface Producto {
  id: number
  codigo: string
  nombre: string
  descripcion?: string | null
  categoria: { id: number; nombre: string }
  unidadMedida: UnidadMedida
  precio: number
  costoReferencia: number
  activo: boolean
  proveedores?: ProveedorAsociado[]
  creadoEn: string
  actualizadoEn: string
}

// === Inventario (RF04, RF05, RF10, RF13, RF15, RF16) ===
export interface Bodega {
  id: number
  codigo: string
  nombre: string
  ciudad: string
  direccion?: string | null
  activa: boolean
}

export interface Stock {
  productoId: number
  bodegaId: number
  cantidad: number
  stockMinimo: number
}

export interface StockPorProducto {
  productoId: number
  total: number
  bodegas: Stock[]
}

export type TipoMovimiento =
  | 'ENTRADA'
  | 'SALIDA'
  | 'AJUSTE'
  | 'TRASLADO'
  | 'DEVOLUCION_CLIENTE'
  | 'DEVOLUCION_PROVEEDOR'

export type TipoReferencia = 'ORDEN_COMPRA' | 'FACTURA' | 'SUGERENCIA'

export interface Movimiento {
  id: number
  tipo: TipoMovimiento
  productoId: number
  cantidad: number
  bodegaOrigenId: number | null
  bodegaDestinoId: number | null
  motivo?: string | null
  referencia?: { tipo: TipoReferencia | null; id: string } | null
  usuarioId: number | null
  fecha: string
  saldoOrigen: number | null
  saldoDestino: number | null
}

export interface LineaKardex {
  movimientoId: number
  fecha: string
  tipo: TipoMovimiento
  bodegaId: number
  entrada: number
  salida: number
  saldo: number
  usuarioId: number | null
}

export type TipoDevolucion = 'CLIENTE' | 'PROVEEDOR'

export interface Devolucion {
  id: number
  tipo: TipoDevolucion
  productoId: number
  bodegaId: number
  cantidad: number
  motivo: string
  referencia?: string | null
  usuarioId: number | null
  fecha: string
}

export type EstadoSugerencia = 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'DERIVADA'

export interface Sugerencia {
  id: number
  tipo: 'TRASLADO' | 'COMPRA'
  productoId: number
  bodegaDestinoId: number
  bodegaOrigenId: number | null
  cantidad: number
  estado: EstadoSugerencia
  movimientoId: number | null
  creadaEn: string
  usuarioId: number | null
  atendidaEn: string | null
}

// === Compras (RF03, RF06, RF16) ===
export interface Proveedor {
  id: number
  nit: string
  nombre: string
  contacto?: string | null
  email?: string | null
  telefono?: string | null
  activo: boolean
}

export type EstadoOrden = 'BORRADOR' | 'ENVIADA' | 'RECIBIDA_PARCIAL' | 'RECIBIDA' | 'CANCELADA'
export type OrigenOrden = 'MANUAL' | 'SUGERIDA'

export interface LineaOrden {
  id: number
  productoId: number
  productoNombre: string
  cantidad: number
  cantidadRecibida: number
  costoUnitario: number
}

export interface OrdenCompraResumen {
  id: number
  numero: string
  proveedor: { id: number; nombre: string }
  bodegaId: number
  usuarioId: number | null
  estado: EstadoOrden
  origen: OrigenOrden
  sugerenciaId: number | null
  creadaEn: string
  fechaEsperada: string | null
  total: number
}

export interface OrdenCompra extends OrdenCompraResumen {
  lineas: LineaOrden[]
}

export interface Recepcion {
  id: number
  ordenId: number
  usuarioId: number | null
  recibidaEn: string
  observaciones?: string | null
  lineas: Array<{
    detalleOrdenId: number
    productoId: number
    cantidad: number
    movimientoId: number
  }>
}

// === Notificaciones (RF09, RF16) ===
export type TipoAlerta = 'STOCK_BAJO' | 'TRASLADO_SUGERIDO' | 'ORDEN_SUGERIDA'
export type EstadoAlerta = 'PENDIENTE' | 'LEIDA' | 'ATENDIDA'

export interface EnvioAlerta {
  destinatario: string
  estado: 'PENDIENTE' | 'ENVIADO' | 'FALLIDO'
  intentos: number
  ultimoError: string | null
  enviadoEn: string | null
}

export interface Alerta {
  id: string
  tipo: TipoAlerta
  productoId: number
  productoNombre: string
  bodegaId: number
  stockActual: number | null
  stockMinimo: number | null
  estado: EstadoAlerta
  referencia: { tipo: 'SUGERENCIA' | 'ORDEN_COMPRA'; id: number } | null
  envios: EnvioAlerta[]
  creadaEn: string
  atendidaEn: string | null
}

export interface Preferencias {
  usuarioId: number
  email: string
  canalInterfaz: boolean
  canalCorreo: boolean
  bodegas: number[]
  activa: boolean
}

// === Reportes (RF11, RF14) ===
export interface ProductoResumen {
  codigo: string
  nombre: string
  categoria: string
}

export interface Existencia {
  productoId: number
  producto: ProductoResumen
  bodegaId: number
  cantidad: number
  stockMinimo: number
  costoReferencia: number
  valor: number
  actualizadoEn: string
}

export interface Valorizacion {
  agruparPor: 'BODEGA' | 'CATEGORIA'
  valorTotal: number
  grupos: Array<{ grupo: string; unidades: number; valor: number }>
  actualizadoEn: string
}

export interface ItemRotacion {
  productoId: number
  producto: ProductoResumen
  unidadesSalidas: number
  stockPromedio: number
  indiceRotacion: number
}

export interface Rotacion {
  desde: string
  hasta: string
  orden: 'MAYOR' | 'MENOR'
  datos: ItemRotacion[]
}

export interface Indicadores {
  valorTotal: number
  totalUnidades: number
  productosEnQuiebre: number
  rotacionPromedio: number
  periodoRotacion: { desde: string; hasta: string }
  porBodega: Array<{ bodegaId: number; valor: number; productosEnQuiebre: number }>
  actualizadoEn: string
}
