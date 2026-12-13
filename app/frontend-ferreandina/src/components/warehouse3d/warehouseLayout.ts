import * as THREE from 'three'
import type { Producto, Stock } from '../../api/types'

export type StockEstado = 'ok' | 'warn' | 'crit'

export interface WarehouseSlot {
  productoId: number
  codigo: string
  nombre: string
  categoria: string
  unidadMedida: string
  cantidad: number
  stockMinimo: number
  costoReferencia: number
  valor: number
  estado: StockEstado
  fillRatio: number
  aisleCode: string
  slotCode: string
  colIndex: number
  tierIndex: number
  position: [number, number, number]
  bayFloorPosition: [number, number, number]
  crateHeight: number
}

export interface RackAisleLayout {
  id: string
  aisleCode: string
  categoria: string
  zCenter: number
  width: number
  depth: number
  cols: number
  tiers: number
  slots: WarehouseSlot[]
}

export interface WarehouseLayoutResult {
  aisles: RackAisleLayout[]
  slots: WarehouseSlot[]
  floorWidth: number
  floorDepth: number
}

export const ESTADO_META: Record<
  StockEstado,
  {
    label: string
    shortLabel: string
    color: string
    badgeTone: 'ok' | 'warn' | 'crit'
    hint: string
  }
> = {
  ok: {
    label: 'Excedente RF16',
    shortLabel: 'Excedente',
    color: '#059669',
    badgeTone: 'ok',
    hint: '≥ 1.5× mín.',
  },
  warn: {
    label: 'Stock justo',
    shortLabel: 'Justo',
    color: '#D97706',
    badgeTone: 'warn',
    hint: '1× – 1.5× mín.',
  },
  crit: {
    label: 'Quiebre',
    shortLabel: 'Quiebre',
    color: '#DC2626',
    badgeTone: 'crit',
    hint: '< mínimo',
  },
}

export const DEFAULT_CAM_POS: [number, number, number] = [12.5, 11.5, 12.5]
export const DEFAULT_CAM_ZOOM = 42
export const DEFAULT_TARGET: [number, number, number] = [0, 0.55, 0]

/**
 * Clasifica el estado térmico del stock alineado a RF09 y RF16:
 * - Rojo (crit): cantidad < stockMinimo (quiebre)
 * - Ámbar (warn): entre 1.0x y < 1.5x del mínimo (stock justo)
 * - Verde (ok): >= 1.5x del mínimo (excedente trasladable RF16)
 */
export function getStockEstado(cantidad: number, stockMinimo: number): StockEstado {
  if (cantidad < stockMinimo) return 'crit'
  if (stockMinimo <= 0) return cantidad > 0 ? 'ok' : 'warn'
  if (cantidad < stockMinimo * 1.5) return 'warn'
  return 'ok'
}

if (import.meta.env.DEV) {
  console.assert(getStockEstado(4, 10) === 'crit', 'getStockEstado: < min debe ser crit')
  console.assert(getStockEstado(10, 10) === 'warn', 'getStockEstado: 1.0x min debe ser warn')
  console.assert(getStockEstado(14, 10) === 'warn', 'getStockEstado: 1.4x min debe ser warn')
  console.assert(getStockEstado(15, 10) === 'ok', 'getStockEstado: 1.5x min debe ser ok (RF16)')
}

export function createAisleLabelTexture(
  aisleCode: string,
  categoria: string,
  skuCount: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 6
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6)

    ctx.fillStyle = '#059669'
    ctx.fillRect(18, 20, 10, canvas.height - 40)

    ctx.fillStyle = '#94a3b8'
    ctx.font = '600 22px "Fira Code", monospace'
    ctx.fillText(`PASILLO ${aisleCode} · ${skuCount} SKU`, 42, 46)

    ctx.fillStyle = '#f8fafc'
    ctx.font = '700 32px "Chakra Petch", sans-serif'
    const clean = categoria.trim()
    const label = clean.length > 21 ? `${clean.slice(0, 20)}…` : clean
    ctx.fillText(label.toUpperCase(), 42, 95)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

type DraftSlot = Omit<
  WarehouseSlot,
  'aisleCode' | 'slotCode' | 'colIndex' | 'tierIndex' | 'position' | 'bayFloorPosition' | 'crateHeight'
>

export function buildWarehouseLayout(stocks: Stock[], productos: Producto[]): WarehouseLayoutResult {
  if (stocks.length === 0) {
    return { aisles: [], slots: [], floorWidth: 10, floorDepth: 8 }
  }

  const prodMap = new Map<number, Producto>()
  for (const p of productos) {
    prodMap.set(p.id, p)
  }

  const grouped = new Map<string, DraftSlot[]>()

  for (const st of stocks) {
    const prod = prodMap.get(st.productoId)
    const categoria = prod?.categoria?.nombre || 'Sin categoría'
    const estado = getStockEstado(st.cantidad, st.stockMinimo)
    const fillRatio =
      st.stockMinimo > 0
        ? Math.min(st.cantidad / (st.stockMinimo * 2), 1)
        : st.cantidad > 0
          ? 0.78
          : 0.12
    const costo = prod?.costoReferencia ?? 0

    const entry: DraftSlot = {
      productoId: st.productoId,
      codigo: prod?.codigo || `SKU-${st.productoId}`,
      nombre: prod?.nombre || `Producto #${st.productoId}`,
      categoria,
      unidadMedida: prod?.unidadMedida || 'UND',
      cantidad: st.cantidad,
      stockMinimo: st.stockMinimo,
      costoReferencia: costo,
      valor: st.cantidad * costo,
      estado,
      fillRatio,
    }

    const bucket = grouped.get(categoria)
    if (bucket) bucket.push(entry)
    else grouped.set(categoria, [entry])
  }

  const sortedCategories = Array.from(grouped.keys()).sort((a, b) => a.localeCompare(b, 'es'))

  const slotStepX = 1.42
  const tierStepY = 1.16
  const aisleStepZ = 2.75
  const rackDepth = 1.16

  const rawAisles: RackAisleLayout[] = []
  let maxRackWidth = 0

  sortedCategories.forEach((categoria, idx) => {
    const items = (grouped.get(categoria) ?? [])
      .slice()
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es'))

    const tiers = items.length > 8 ? 3 : 2
    const cols = Math.max(2, Math.ceil(items.length / tiers))
    const width = cols * slotStepX + 0.32
    maxRackWidth = Math.max(maxRackWidth, width)

    const aisleCode =
      String.fromCharCode(65 + (idx % 26)) + (idx >= 26 ? String(Math.floor(idx / 26)) : '')
    const zCenter = idx * aisleStepZ

    const placedSlots: WarehouseSlot[] = items.map((item, itemIdx) => {
      const col = itemIdx % cols
      const tier = Math.floor(itemIdx / cols)
      const x = (col - (cols - 1) / 2) * slotStepX
      const crateHeight = 0.24 + item.fillRatio * 0.56
      const shelfTopY = 0.17 + tier * tierStepY
      const y = shelfTopY + crateHeight / 2
      const colStr = String(col + 1).padStart(2, '0')

      return {
        ...item,
        aisleCode,
        slotCode: `${aisleCode}-${colStr}·N${tier + 1}`,
        colIndex: col + 1,
        tierIndex: tier + 1,
        crateHeight,
        position: [x, y, zCenter],
        bayFloorPosition: [x, 0.014, zCenter],
      }
    })

    rawAisles.push({
      id: `${aisleCode}-${categoria}`,
      aisleCode,
      categoria,
      zCenter,
      width,
      depth: rackDepth,
      cols,
      tiers,
      slots: placedSlots,
    })
  })

  const zOffset = ((sortedCategories.length - 1) * aisleStepZ) / 2
  const aisles: RackAisleLayout[] = rawAisles.map((aisle) => ({
    ...aisle,
    zCenter: aisle.zCenter - zOffset,
    slots: aisle.slots.map((slot) => ({
      ...slot,
      position: [slot.position[0], slot.position[1], slot.position[2] - zOffset],
      bayFloorPosition: [
        slot.bayFloorPosition[0],
        slot.bayFloorPosition[1],
        slot.bayFloorPosition[2] - zOffset,
      ],
    })),
  }))

  const slots = aisles.flatMap((a) => a.slots)
  const floorWidth = Math.max(10, maxRackWidth + 3.6)
  const floorDepth = Math.max(8, sortedCategories.length * aisleStepZ + 2.5)

  return { aisles, slots, floorWidth, floorDepth }
}
