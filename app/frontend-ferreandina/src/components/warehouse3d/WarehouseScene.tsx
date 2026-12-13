import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import * as THREE from 'three'
import {
  createAisleLabelTexture,
  createCardboardSideTexture,
  createCardboardTopTexture,
  createHazardStripeTexture,
  createShelfDeckTexture,
  DEFAULT_CAM_POS,
  DEFAULT_CAM_ZOOM,
  DEFAULT_TARGET,
  ESTADO_META,
  type RackAisleLayout,
  type StockEstado,
  type WarehouseLayoutResult,
  type WarehouseSlot,
} from './warehouseLayout'

export interface ZoomCommand {
  seq: number
  factor: number
}

export interface WarehouseSceneProps {
  layout: WarehouseLayoutResult
  highlightedProductId: number | null
  hoveredProductId: number | null
  focusTarget: [number, number, number] | null
  focusTrigger: number
  resetTrigger: number
  zoomCommand: ZoomCommand | null
  reducedMotion: boolean
  onSelectSlot: (productoId: number) => void
  onHoverSlot: (productoId: number | null) => void
}

interface CardboardMaterialSet {
  normal: THREE.MeshStandardMaterial[]
  hovered: THREE.MeshStandardMaterial[]
  selected: THREE.MeshStandardMaterial[]
  textures: THREE.CanvasTexture[]
}

interface SharedRackAssets {
  palletTopSlatGeo: THREE.BoxGeometry
  palletRunnerGeo: THREE.BoxGeometry
  footPlateGeo: THREE.BoxGeometry
  bollardGeo: THREE.CylinderGeometry
  bollardCapGeo: THREE.CylinderGeometry
  beaconPoleGeo: THREE.CylinderGeometry
  beaconGemGeo: THREE.OctahedronGeometry
  bayPadGeo: THREE.PlaneGeometry
  postMat: THREE.MeshStandardMaterial
  braceMat: THREE.MeshStandardMaterial
  footPlateMat: THREE.MeshStandardMaterial
  shelfMat: THREE.MeshStandardMaterial
  beamMat: THREE.MeshStandardMaterial
  woodPalletMat: THREE.MeshStandardMaterial
  woodRunnerMat: THREE.MeshStandardMaterial
  bollardMat: THREE.MeshStandardMaterial
  bollardCapMat: THREE.MeshStandardMaterial
  plaqueMat: THREE.MeshStandardMaterial
  beaconPoleMat: THREE.MeshBasicMaterial
  beaconGemMat: THREE.MeshStandardMaterial
  bayPadMat: THREE.MeshBasicMaterial
  hazardMat: THREE.MeshBasicMaterial
  cardboard: Record<StockEstado, CardboardMaterialSet>
  shelfTexture: THREE.CanvasTexture
  hazardTexture: THREE.CanvasTexture
}

function buildCardboardSet(estado: StockEstado): CardboardMaterialSet {
  const topTex = createCardboardTopTexture(estado)
  const sideTex = createCardboardSideTexture(estado)
  const statusColor = ESTADO_META[estado].color

  const makeSix = (emissive: string, emissiveIntensity: number) => {
    const side = new THREE.MeshStandardMaterial({
      map: sideTex,
      roughness: 0.78,
      metalness: 0.04,
      emissive,
      emissiveIntensity,
    })
    const top = new THREE.MeshStandardMaterial({
      map: topTex,
      roughness: 0.72,
      metalness: 0.05,
      emissive,
      emissiveIntensity,
    })
    const bottom = new THREE.MeshStandardMaterial({
      color: '#9a754f',
      roughness: 0.88,
      metalness: 0.02,
    })
    // BoxGeometry face order: +x, -x, +y (top), -y (bottom), +z, -z
    return [side, side, top, bottom, side, side]
  }

  return {
    normal: makeSix('#000000', 0),
    hovered: makeSix(statusColor, 0.22),
    selected: makeSix(statusColor, 0.42),
    textures: [topTex, sideTex],
  }
}

function disposeCardboardSet(set: CardboardMaterialSet) {
  const uniqueMats = new Set([...set.normal, ...set.hovered, ...set.selected])
  uniqueMats.forEach((m) => m.dispose())
  set.textures.forEach((t) => t.dispose())
}

function useSharedRackAssets(): SharedRackAssets {
  const assets = useMemo<SharedRackAssets>(() => {
    const shelfTexture = createShelfDeckTexture()
    const hazardTexture = createHazardStripeTexture()

    return {
      palletTopSlatGeo: new THREE.BoxGeometry(0.98, 0.022, 0.22),
      palletRunnerGeo: new THREE.BoxGeometry(0.08, 0.048, 0.86),
      footPlateGeo: new THREE.BoxGeometry(0.14, 0.024, 0.14),
      bollardGeo: new THREE.CylinderGeometry(0.045, 0.045, 0.42, 10),
      bollardCapGeo: new THREE.CylinderGeometry(0.047, 0.047, 0.07, 10),
      beaconPoleGeo: new THREE.CylinderGeometry(0.022, 0.022, 0.86, 8),
      beaconGemGeo: new THREE.OctahedronGeometry(0.13, 0),
      bayPadGeo: new THREE.PlaneGeometry(1.26, 1.12),
      // Acero azul industrial clásico de estantería selectiva
      postMat: new THREE.MeshStandardMaterial({ color: '#1e3a5f', metalness: 0.5, roughness: 0.42 }),
      braceMat: new THREE.MeshStandardMaterial({ color: '#2b4c78', metalness: 0.45, roughness: 0.48 }),
      footPlateMat: new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.38 }),
      // Entrepaño galvanizado con textura de malla/listones
      shelfMat: new THREE.MeshStandardMaterial({
        map: shelfTexture,
        metalness: 0.28,
        roughness: 0.68,
      }),
      // Vigas horizontales naranja seguridad industrial
      beamMat: new THREE.MeshStandardMaterial({ color: '#ea580c', metalness: 0.28, roughness: 0.45 }),
      // Estiba de madera (Euro-pallet)
      woodPalletMat: new THREE.MeshStandardMaterial({ color: '#b68d5c', metalness: 0.04, roughness: 0.86 }),
      woodRunnerMat: new THREE.MeshStandardMaterial({ color: '#9c7547', metalness: 0.04, roughness: 0.9 }),
      // Protectores de columna amarillo/negro
      bollardMat: new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.2, roughness: 0.42 }),
      bollardCapMat: new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.35, roughness: 0.5 }),
      plaqueMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55 }),
      beaconPoleMat: new THREE.MeshBasicMaterial({ color: '#0f172a' }),
      beaconGemMat: new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
      bayPadMat: new THREE.MeshBasicMaterial({
        color: '#0284c7',
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
      hazardMat: new THREE.MeshBasicMaterial({ map: hazardTexture }),
      cardboard: {
        ok: buildCardboardSet('ok'),
        warn: buildCardboardSet('warn'),
        crit: buildCardboardSet('crit'),
      },
      shelfTexture,
      hazardTexture,
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.palletTopSlatGeo.dispose()
      assets.palletRunnerGeo.dispose()
      assets.footPlateGeo.dispose()
      assets.bollardGeo.dispose()
      assets.bollardCapGeo.dispose()
      assets.beaconPoleGeo.dispose()
      assets.beaconGemGeo.dispose()
      assets.bayPadGeo.dispose()
      assets.postMat.dispose()
      assets.braceMat.dispose()
      assets.footPlateMat.dispose()
      assets.shelfMat.dispose()
      assets.beamMat.dispose()
      assets.woodPalletMat.dispose()
      assets.woodRunnerMat.dispose()
      assets.bollardMat.dispose()
      assets.bollardCapMat.dispose()
      assets.plaqueMat.dispose()
      assets.beaconPoleMat.dispose()
      assets.beaconGemMat.dispose()
      assets.bayPadMat.dispose()
      assets.hazardMat.dispose()
      assets.shelfTexture.dispose()
      assets.hazardTexture.dispose()
      disposeCardboardSet(assets.cardboard.ok)
      disposeCardboardSet(assets.cardboard.warn)
      disposeCardboardSet(assets.cardboard.crit)
    }
  }, [assets])

  return assets
}

/**
 * Riostras diagonales laterales tipo "Z" en los bastidores extremos del rack industrial.
 */
function RackEndBracing({
  x,
  depth,
  tiers,
  tierStepY,
  braceMat,
}: {
  x: number
  depth: number
  tiers: number
  tierStepY: number
  braceMat: THREE.MeshStandardMaterial
}) {
  const spanZ = depth - 0.14
  const segH = tierStepY
  const diagLen = Math.hypot(spanZ, segH)
  const diagAngle = Math.atan2(spanZ, segH)

  return (
    <group position={[x, 0, 0]}>
      {Array.from({ length: tiers }, (_, t) => {
        const centerY = 0.14 + t * tierStepY + segH / 2
        const sign = t % 2 === 0 ? 1 : -1
        return (
          <group key={`brace-${t}`}>
            {/* Travesaño horizontal lateral */}
            <mesh position={[0, 0.14 + (t + 1) * tierStepY, 0]} material={braceMat} castShadow>
              <boxGeometry args={[0.036, 0.036, spanZ]} />
            </mesh>
            {/* Riostra diagonal */}
            <mesh
              position={[0, centerY, 0]}
              rotation={[sign * diagAngle, 0, 0]}
              material={braceMat}
              castShadow
            >
              <boxGeometry args={[0.032, diagLen, 0.032]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

function RackAisleMesh({
  aisle,
  assets,
  isActiveAisle,
}: {
  aisle: RackAisleLayout
  assets: SharedRackAssets
  isActiveAisle: boolean
}) {
  const tierStepY = 1.16
  const rackHeight = aisle.tiers * tierStepY + 0.38
  const halfW = aisle.width / 2
  const halfD = aisle.depth / 2

  const postPositions = useMemo(() => {
    const xs: number[] = []
    for (let c = 0; c <= aisle.cols; c++) {
      xs.push(-halfW + 0.08 + (c * (aisle.width - 0.16)) / aisle.cols)
    }
    return xs
  }, [aisle.cols, aisle.width, halfW])

  const labelTexture = useMemo(
    () => createAisleLabelTexture(aisle.aisleCode, aisle.categoria, aisle.slots.length),
    [aisle.aisleCode, aisle.categoria, aisle.slots.length],
  )

  useEffect(() => {
    return () => {
      labelTexture.dispose()
    }
  }, [labelTexture])

  return (
    <group position={[0, 0, aisle.zCenter]}>
      {/* Demarcación de pasillo industrial en piso */}
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[aisle.width + 0.9, aisle.depth + 0.76]} />
        <meshStandardMaterial color={isActiveAisle ? '#dbeafe' : '#e2e8f0'} roughness={0.94} />
      </mesh>

      {/* Postes verticales estructurales + placas base atornilladas */}
      {postPositions.map((px, i) =>
        [-halfD + 0.06, halfD - 0.06].map((pz, j) => (
          <group key={`post-${i}-${j}`} position={[px, 0, pz]}>
            <mesh
              position={[0, rackHeight / 2, 0]}
              material={assets.postMat}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.072, rackHeight, 0.072]} />
            </mesh>
            <mesh
              position={[0, 0.012, 0]}
              geometry={assets.footPlateGeo}
              material={assets.footPlateMat}
              receiveShadow
            />
          </group>
        )),
      )}

      {/* Riostras diagonales industriales en ambos extremos del rack */}
      <RackEndBracing
        x={postPositions[0]}
        depth={aisle.depth}
        tiers={aisle.tiers}
        tierStepY={tierStepY}
        braceMat={assets.braceMat}
      />
      <RackEndBracing
        x={postPositions[postPositions.length - 1]}
        depth={aisle.depth}
        tiers={aisle.tiers}
        tierStepY={tierStepY}
        braceMat={assets.braceMat}
      />

      {/* Protectores de columna (bolardos amarillos de seguridad) en esquinas del pasillo */}
      {[
        [-halfW - 0.09, halfD + 0.07],
        [halfW + 0.09, halfD + 0.07],
        [-halfW - 0.09, -halfD - 0.07],
        [halfW + 0.09, -halfD - 0.07],
      ].map(([bx, bz], idx) => (
        <group key={`bollard-${idx}`} position={[bx, 0, bz]}>
          <mesh
            position={[0, 0.21, 0]}
            geometry={assets.bollardGeo}
            material={assets.bollardMat}
            castShadow
          />
          <mesh
            position={[0, 0.42, 0]}
            geometry={assets.bollardCapGeo}
            material={assets.bollardCapMat}
          />
        </group>
      ))}

      {/* Niveles: parrilla metálica galvanizada + vigas frontales/traseras naranja seguridad */}
      {Array.from({ length: aisle.tiers }, (_, t) => {
        const y = 0.1 + t * tierStepY
        return (
          <group key={`tier-${t}`} position={[0, y, 0]}>
            <mesh material={assets.shelfMat} receiveShadow>
              <boxGeometry args={[aisle.width - 0.1, 0.044, aisle.depth - 0.12]} />
            </mesh>
            <mesh position={[0, -0.008, halfD - 0.04]} material={assets.beamMat} castShadow>
              <boxGeometry args={[aisle.width - 0.02, 0.074, 0.052]} />
            </mesh>
            <mesh position={[0, -0.008, -halfD + 0.04]} material={assets.beamMat} castShadow>
              <boxGeometry args={[aisle.width - 0.02, 0.074, 0.052]} />
            </mesh>
          </group>
        )
      })}

      {/* Placa de señalización de pasillo con brazo de montaje */}
      <group position={[halfW + 0.14, rackHeight - 0.24, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0, -0.05]} material={assets.postMat}>
          <boxGeometry args={[0.12, 0.08, 0.1]} />
        </mesh>
        <mesh material={assets.plaqueMat} castShadow>
          <boxGeometry args={[1.38, 0.36, 0.048]} />
        </mesh>
        <mesh position={[0, 0, 0.026]}>
          <planeGeometry args={[1.32, 0.31]} />
          <meshBasicMaterial map={labelTexture} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * Estiba de madera realista (3 largueros inferiores + 3 tablas superiores)
 * para dar lectura auténtica de bodega ferretera.
 */
function WoodenEuroPallet({ y, assets }: { y: number; assets: SharedRackAssets }) {
  return (
    <group position={[0, y, 0]}>
      {/* 3 largueros base */}
      {[-0.41, 0, 0.41].map((rx, idx) => (
        <mesh
          key={`run-${idx}`}
          position={[rx, 0, 0]}
          geometry={assets.palletRunnerGeo}
          material={assets.woodRunnerMat}
          castShadow
          receiveShadow
        />
      ))}
      {/* 3 tablas superiores */}
      {[-0.31, 0, 0.31].map((sz, idx) => (
        <mesh
          key={`slat-${idx}`}
          position={[0, 0.035, sz]}
          geometry={assets.palletTopSlatGeo}
          material={assets.woodPalletMat}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}

function ProductSlotMesh({
  slot,
  assets,
  selected,
  hovered,
  onSelect,
  onHover,
}: {
  slot: WarehouseSlot
  assets: SharedRackAssets
  selected: boolean
  hovered: boolean
  onSelect: (productoId: number) => void
  onHover: (productoId: number | null) => void
}) {
  const matSet = assets.cardboard[slot.estado]
  const boxMaterials = selected ? matSet.selected : hovered ? matSet.hovered : matSet.normal
  const statusColor = ESTADO_META[slot.estado].color

  // Apilado realista: SKUs con stock medio/alto muestran una segunda caja más pequeña encima
  const hasTopBox = slot.fillRatio >= 0.52 && slot.crateHeight >= 0.46
  const baseBoxH = hasTopBox ? slot.crateHeight * 0.62 : slot.crateHeight
  const topBoxH = hasTopBox ? slot.crateHeight * 0.38 : 0
  const microRotY = ((slot.productoId % 7) - 3) * 0.018
  const topRotY = ((slot.productoId % 5) - 2) * 0.045

  const baseBoxY = -slot.crateHeight / 2 + baseBoxH / 2 + 0.02
  const topBoxY = baseBoxY + baseBoxH / 2 + topBoxH / 2 + 0.002
  const liftY = selected ? 0.045 : hovered ? 0.025 : 0

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 5) return
    onSelect(slot.productoId)
  }

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    onHover(slot.productoId)
  }

  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    onHover(null)
  }

  return (
    <>
      {selected && (
        <mesh
          position={slot.bayFloorPosition}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={assets.bayPadGeo}
          material={assets.bayPadMat}
        />
      )}

      <group position={slot.position}>
        {/* Estiba de madera bajo cada unidad de carga */}
        <WoodenEuroPallet y={-slot.crateHeight / 2 - 0.022} assets={assets} />

        {/* Grupo interactivo de cajas corrugadas */}
        <group
          position={[0, liftY, 0]}
          rotation={[0, microRotY, 0]}
          scale={selected ? [1.05, 1.03, 1.05] : hovered ? [1.025, 1.015, 1.025] : [1, 1, 1]}
        >
          {/* Caja principal de cartón corrugado con cortes de solapas, cinta y etiqueta */}
          <mesh
            position={[0, baseBoxY, 0]}
            material={boxMaterials}
            onClick={handleClick}
            onPointerOver={handleOver}
            onPointerOut={handleOut}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.9, baseBoxH, 0.8]} />
          </mesh>

          {/* Segunda caja apilada cuando el SKU tiene buena ocupación */}
          {hasTopBox && (
            <mesh
              position={[0.02, topBoxY, -0.02]}
              rotation={[0, topRotY, 0]}
              material={boxMaterials}
              onClick={handleClick}
              onPointerOver={handleOver}
              onPointerOut={handleOut}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.66, topBoxH, 0.58]} />
            </mesh>
          )}

          {/* Cinta superior luminosa sutil cuando el SKU está en quiebre o seleccionado */}
          {(slot.estado === 'crit' || selected) && (
            <mesh position={[0, slot.crateHeight / 2 + 0.032, 0]}>
              <boxGeometry args={[hasTopBox ? 0.68 : 0.92, 0.024, hasTopBox ? 0.6 : 0.82]} />
              <meshBasicMaterial color={selected ? '#38bdf8' : statusColor} />
            </mesh>
          )}
        </group>

        {/* Jaula técnica + baliza de localización cuando el estante está enfocado */}
        {selected && (
          <>
            <mesh position={[0, 0.03, 0]}>
              <boxGeometry args={[1.04, slot.crateHeight + 0.14, 0.94]} />
              <meshBasicMaterial color="#0f172a" wireframe />
            </mesh>
            <mesh
              position={[0, slot.crateHeight / 2 + 0.52, 0]}
              geometry={assets.beaconPoleGeo}
              material={assets.beaconPoleMat}
            />
            <mesh
              position={[0, slot.crateHeight / 2 + 1.02, 0]}
              geometry={assets.beaconGemGeo}
              material={assets.beaconGemMat}
            />
          </>
        )}
      </group>
    </>
  )
}

/**
 * Acento arquitectónico: montacargas compacto estacionado en el carril frontal de despacho.
 * Aporta escala real de bodega ferretera sin interferir con el raycasting de los racks.
 */
function MiniForkliftAccent({
  position,
  assets,
}: {
  position: [number, number, number]
  assets: SharedRackAssets
}) {
  return (
    <group position={position} rotation={[0, Math.PI / 5, 0]}>
      {/* Chasis industrial amarillo */}
      <mesh position={[0, 0.24, 0]} material={assets.bollardMat} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.34, 1.05]} />
      </mesh>
      {/* Contrapeso trasero oscuro */}
      <mesh position={[0, 0.28, -0.44]} material={assets.bollardCapMat} castShadow>
        <boxGeometry args={[0.74, 0.38, 0.24]} />
      </mesh>
      {/* 4 ruedas */}
      {[
        [-0.36, 0.12, 0.34],
        [0.36, 0.12, 0.34],
        [-0.36, 0.12, -0.34],
        [0.36, 0.12, -0.34],
      ].map(([wx, wy, wz], idx) => (
        <mesh
          key={`wheel-${idx}`}
          position={[wx, wy, wz]}
          rotation={[0, 0, Math.PI / 2]}
          material={assets.bollardCapMat}
          castShadow
        >
          <cylinderGeometry args={[0.12, 0.12, 0.1, 12]} />
        </mesh>
      ))}
      {/* Techo protector (jaula ROPS) */}
      {[
        [-0.3, 0.66, 0.22],
        [0.3, 0.66, 0.22],
        [-0.3, 0.66, -0.32],
        [0.3, 0.66, -0.32],
      ].map(([px, py, pz], idx) => (
        <mesh key={`cage-${idx}`} position={[px, py, pz]} material={assets.bollardCapMat} castShadow>
          <boxGeometry args={[0.04, 0.56, 0.04]} />
        </mesh>
      ))}
      <mesh position={[0, 0.95, -0.05]} material={assets.bollardCapMat} castShadow>
        <boxGeometry args={[0.66, 0.04, 0.62]} />
      </mesh>
      {/* Mástil vertical */}
      {[-0.2, 0.2].map((mx, idx) => (
        <mesh key={`mast-${idx}`} position={[mx, 0.68, 0.58]} material={assets.postMat} castShadow>
          <boxGeometry args={[0.06, 1.24, 0.06]} />
        </mesh>
      ))}
      {/* Uñas metálicas */}
      {[-0.18, 0.18].map((fx, idx) => (
        <mesh key={`fork-${idx}`} position={[fx, 0.12, 0.88]} material={assets.footPlateMat} castShadow>
          <boxGeometry args={[0.08, 0.03, 0.58]} />
        </mesh>
      ))}
      {/* Caja cargada sobre las uñas */}
      <mesh position={[0, 0.34, 0.9]} material={assets.cardboard.ok.normal} castShadow>
        <boxGeometry args={[0.52, 0.38, 0.48]} />
      </mesh>
    </group>
  )
}

interface CameraAnimState {
  mode: 'focus' | 'reset'
  targetX: number
  targetY: number
  targetZ: number
  desiredZoom: number
}

const SCRATCH_NEXT = new THREE.Vector3()
const SCRATCH_STEP = new THREE.Vector3()
const SCRATCH_CAM_GOAL = new THREE.Vector3(...DEFAULT_CAM_POS)

function CameraRig({
  focusTarget,
  focusTrigger,
  resetTrigger,
  zoomCommand,
  reducedMotion,
}: {
  focusTarget: [number, number, number] | null
  focusTrigger: number
  resetTrigger: number
  zoomCommand: ZoomCommand | null
  reducedMotion: boolean
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null)
  const animRef = useRef<CameraAnimState | null>(null)
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => {
    if (!zoomCommand) return
    const ctrl = controlsRef.current
    if (!ctrl) return
    const cam = ctrl.object
    if (!(cam instanceof THREE.OrthographicCamera)) return
    animRef.current = null
    cam.zoom = THREE.MathUtils.clamp(cam.zoom * zoomCommand.factor, 20, 95)
    cam.updateProjectionMatrix()
    ctrl.update()
    invalidate()
  }, [zoomCommand, invalidate])

  useEffect(() => {
    if (resetTrigger === 0) return
    const ctrl = controlsRef.current
    if (!ctrl) return
    const cam = ctrl.object

    if (reducedMotion) {
      animRef.current = null
      cam.position.set(...DEFAULT_CAM_POS)
      if (cam instanceof THREE.OrthographicCamera) {
        cam.zoom = DEFAULT_CAM_ZOOM
        cam.updateProjectionMatrix()
      }
      ctrl.target.set(...DEFAULT_TARGET)
      ctrl.update()
      invalidate()
      return
    }

    animRef.current = {
      mode: 'reset',
      targetX: DEFAULT_TARGET[0],
      targetY: DEFAULT_TARGET[1],
      targetZ: DEFAULT_TARGET[2],
      desiredZoom: DEFAULT_CAM_ZOOM,
    }
    invalidate()
  }, [resetTrigger, reducedMotion, invalidate])

  useEffect(() => {
    if (focusTrigger === 0 || !focusTarget) return
    const ctrl = controlsRef.current
    if (!ctrl) return
    const cam = ctrl.object

    const desiredZoom =
      cam instanceof THREE.OrthographicCamera ? Math.max(cam.zoom, 50) : DEFAULT_CAM_ZOOM

    if (reducedMotion) {
      animRef.current = null
      SCRATCH_STEP.set(
        focusTarget[0] - ctrl.target.x,
        focusTarget[1] - ctrl.target.y,
        focusTarget[2] - ctrl.target.z,
      )
      ctrl.target.set(focusTarget[0], focusTarget[1], focusTarget[2])
      cam.position.add(SCRATCH_STEP)
      if (cam instanceof THREE.OrthographicCamera) {
        cam.zoom = desiredZoom
        cam.updateProjectionMatrix()
      }
      ctrl.update()
      invalidate()
      return
    }

    animRef.current = {
      mode: 'focus',
      targetX: focusTarget[0],
      targetY: focusTarget[1],
      targetZ: focusTarget[2],
      desiredZoom,
    }
    invalidate()
  }, [focusTrigger, focusTarget, reducedMotion, invalidate])

  useFrame((state, delta) => {
    const anim = animRef.current
    const ctrl = controlsRef.current
    if (!anim || !ctrl) return

    const dt = Math.min(delta, 0.05)
    const lambda = 12

    SCRATCH_NEXT.set(
      THREE.MathUtils.damp(ctrl.target.x, anim.targetX, lambda, dt),
      THREE.MathUtils.damp(ctrl.target.y, anim.targetY, lambda, dt),
      THREE.MathUtils.damp(ctrl.target.z, anim.targetZ, lambda, dt),
    )

    if (anim.mode === 'focus') {
      SCRATCH_STEP.subVectors(SCRATCH_NEXT, ctrl.target)
      state.camera.position.add(SCRATCH_STEP)
    } else {
      state.camera.position.set(
        THREE.MathUtils.damp(state.camera.position.x, SCRATCH_CAM_GOAL.x, lambda, dt),
        THREE.MathUtils.damp(state.camera.position.y, SCRATCH_CAM_GOAL.y, lambda, dt),
        THREE.MathUtils.damp(state.camera.position.z, SCRATCH_CAM_GOAL.z, lambda, dt),
      )
    }

    ctrl.target.copy(SCRATCH_NEXT)

    let zoomRem = 0
    if (state.camera instanceof THREE.OrthographicCamera) {
      state.camera.zoom = THREE.MathUtils.damp(state.camera.zoom, anim.desiredZoom, lambda, dt)
      state.camera.updateProjectionMatrix()
      zoomRem = Math.abs(state.camera.zoom - anim.desiredZoom)
    }

    ctrl.update()

    const dx = anim.targetX - ctrl.target.x
    const dy = anim.targetY - ctrl.target.y
    const dz = anim.targetZ - ctrl.target.z
    const distSq = dx * dx + dy * dy + dz * dz
    const camDistSq =
      anim.mode === 'reset' ? state.camera.position.distanceToSquared(SCRATCH_CAM_GOAL) : 0

    if (distSq < 0.0004 && camDistSq < 0.001 && zoomRem < 0.15) {
      if (anim.mode === 'reset') {
        state.camera.position.set(...DEFAULT_CAM_POS)
      }
      ctrl.target.set(anim.targetX, anim.targetY, anim.targetZ)
      if (state.camera instanceof THREE.OrthographicCamera) {
        state.camera.zoom = anim.desiredZoom
        state.camera.updateProjectionMatrix()
      }
      ctrl.update()
      animRef.current = null
    } else {
      state.invalidate()
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      target={DEFAULT_TARGET}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2 - 0.08}
      minZoom={20}
      maxZoom={95}
      onStart={() => {
        animRef.current = null
      }}
    />
  )
}

export function WarehouseScene({
  layout,
  highlightedProductId,
  hoveredProductId,
  focusTarget,
  focusTrigger,
  resetTrigger,
  zoomCommand,
  reducedMotion,
  onSelectSlot,
  onHoverSlot,
}: WarehouseSceneProps) {
  const assets = useSharedRackAssets()
  const gridSize = Math.ceil(Math.max(layout.floorWidth, layout.floorDepth))
  const shadowExtent = Math.max(12, Math.ceil(gridSize * 0.72))

  const activeAisleCode = useMemo(() => {
    if (highlightedProductId == null) return null
    return layout.slots.find((s) => s.productoId === highlightedProductId)?.aisleCode ?? null
  }, [layout.slots, highlightedProductId])

  return (
    <>
      <color attach="background" args={['#f4f6f9']} />
      <hemisphereLight args={['#fffaf0', '#cbd5e1', 0.9]} />
      <directionalLight
        position={[11, 18, 9]}
        intensity={1.3}
        color="#fff8ee"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={52}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-10, 9, -9]} intensity={0.42} color="#dbeafe" />

      {/* Losa industrial de concreto pulido + zócalo perimetral */}
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <boxGeometry args={[layout.floorWidth, 0.08, layout.floorDepth]} />
        <meshStandardMaterial color="#e8edf3" roughness={0.94} />
      </mesh>
      <mesh position={[0, -0.055, 0]}>
        <boxGeometry args={[layout.floorWidth + 0.22, 0.06, layout.floorDepth + 0.22]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.85} />
      </mesh>

      {/* Franja industrial de seguridad (amarillo/negro) en zona de despacho frontal */}
      <mesh
        position={[0, 0.004, layout.floorDepth / 2 - 0.22]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={assets.hazardMat}
      >
        <planeGeometry args={[layout.floorWidth - 0.36, 0.16]} />
      </mesh>
      <gridHelper
        args={[gridSize + 2, gridSize + 2, '#cbd5e1', '#dce3ec']}
        position={[0, 0.002, 0]}
      />

      {/* Montacargas compacto decorativo en carril frontal */}
      <MiniForkliftAccent
        position={[-layout.floorWidth / 2 + 1.15, 0, layout.floorDepth / 2 - 0.85]}
        assets={assets}
      />

      {/* Pasillos agrupados por categoría real */}
      {layout.aisles.map((aisle) => (
        <RackAisleMesh
          key={aisle.id}
          aisle={aisle}
          assets={assets}
          isActiveAisle={aisle.aisleCode === activeAisleCode}
        />
      ))}

      {/* Unidades de carga interactivas (estiba + cajas corrugadas) */}
      {layout.slots.map((slot) => (
        <ProductSlotMesh
          key={slot.productoId}
          slot={slot}
          assets={assets}
          selected={slot.productoId === highlightedProductId}
          hovered={slot.productoId === hoveredProductId}
          onSelect={onSelectSlot}
          onHover={onHoverSlot}
        />
      ))}

      <CameraRig
        focusTarget={focusTarget}
        focusTrigger={focusTrigger}
        resetTrigger={resetTrigger}
        zoomCommand={zoomCommand}
        reducedMotion={reducedMotion}
      />
    </>
  )
}
