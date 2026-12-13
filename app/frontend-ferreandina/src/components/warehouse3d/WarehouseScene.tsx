import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import * as THREE from 'three'
import {
  createAisleLabelTexture,
  DEFAULT_CAM_POS,
  DEFAULT_CAM_ZOOM,
  DEFAULT_TARGET,
  ESTADO_META,
  type RackAisleLayout,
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

interface SharedRackAssets {
  palletGeo: THREE.BoxGeometry
  beaconPoleGeo: THREE.CylinderGeometry
  beaconGemGeo: THREE.OctahedronGeometry
  bayPadGeo: THREE.PlaneGeometry
  postMat: THREE.MeshStandardMaterial
  shelfMat: THREE.MeshStandardMaterial
  beamMat: THREE.MeshStandardMaterial
  palletMat: THREE.MeshStandardMaterial
  plaqueMat: THREE.MeshStandardMaterial
  beaconPoleMat: THREE.MeshBasicMaterial
  beaconGemMat: THREE.MeshStandardMaterial
  bayPadMat: THREE.MeshBasicMaterial
}

function useSharedRackAssets(): SharedRackAssets {
  const assets = useMemo<SharedRackAssets>(() => {
    return {
      palletGeo: new THREE.BoxGeometry(0.98, 0.06, 0.88),
      beaconPoleGeo: new THREE.CylinderGeometry(0.024, 0.024, 0.92, 8),
      beaconGemGeo: new THREE.OctahedronGeometry(0.14, 0),
      bayPadGeo: new THREE.PlaneGeometry(1.26, 1.12),
      postMat: new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.45, roughness: 0.48 }),
      shelfMat: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.15, roughness: 0.78 }),
      beamMat: new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.35, roughness: 0.52 }),
      palletMat: new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.1, roughness: 0.85 }),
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
        opacity: 0.18,
        depthWrite: false,
      }),
    }
  }, [])

  useEffect(() => {
    return () => {
      assets.palletGeo.dispose()
      assets.beaconPoleGeo.dispose()
      assets.beaconGemGeo.dispose()
      assets.bayPadGeo.dispose()
      assets.postMat.dispose()
      assets.shelfMat.dispose()
      assets.beamMat.dispose()
      assets.palletMat.dispose()
      assets.plaqueMat.dispose()
      assets.beaconPoleMat.dispose()
      assets.beaconGemMat.dispose()
      assets.bayPadMat.dispose()
    }
  }, [assets])

  return assets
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
  const rackHeight = aisle.tiers * tierStepY + 0.36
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
        <planeGeometry args={[aisle.width + 0.85, aisle.depth + 0.72]} />
        <meshStandardMaterial color={isActiveAisle ? '#dbeafe' : '#e2e8f0'} roughness={0.95} />
      </mesh>

      {/* Postes verticales estructurales */}
      {postPositions.map((px, i) =>
        [-halfD + 0.06, halfD - 0.06].map((pz, j) => (
          <mesh
            key={`post-${i}-${j}`}
            position={[px, rackHeight / 2, pz]}
            material={assets.postMat}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.075, rackHeight, 0.075]} />
          </mesh>
        )),
      )}

      {/* Niveles y vigas transversales */}
      {Array.from({ length: aisle.tiers }, (_, t) => {
        const y = 0.1 + t * tierStepY
        return (
          <group key={`tier-${t}`} position={[0, y, 0]}>
            <mesh material={assets.shelfMat} receiveShadow>
              <boxGeometry args={[aisle.width - 0.08, 0.055, aisle.depth - 0.06]} />
            </mesh>
            <mesh position={[0, 0, halfD - 0.04]} material={assets.beamMat} castShadow>
              <boxGeometry args={[aisle.width - 0.04, 0.06, 0.045]} />
            </mesh>
            <mesh position={[0, 0, -halfD + 0.04]} material={assets.beamMat} castShadow>
              <boxGeometry args={[aisle.width - 0.04, 0.06, 0.045]} />
            </mesh>
          </group>
        )
      })}

      {/* Placa de señalización de pasillo */}
      <group position={[halfW + 0.1, rackHeight - 0.24, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={assets.plaqueMat} castShadow>
          <boxGeometry args={[1.34, 0.36, 0.045]} />
        </mesh>
        <mesh position={[0, 0, 0.026]}>
          <planeGeometry args={[1.28, 0.31]} />
          <meshBasicMaterial map={labelTexture} />
        </mesh>
      </group>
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
  const color = ESTADO_META[slot.estado].color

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
        {/* Estiba / base técnica bajo cada unidad de carga */}
        <mesh
          position={[0, -slot.crateHeight / 2 - 0.02, 0]}
          geometry={assets.palletGeo}
          material={assets.palletMat}
          receiveShadow
        />

        {/* Contenedor volumétrico con color térmico RF09/RF16 */}
        <mesh
          onClick={handleClick}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
          castShadow
          receiveShadow
          scale={selected ? [1.06, 1.04, 1.06] : hovered ? [1.03, 1.02, 1.03] : [1, 1, 1]}
        >
          <boxGeometry args={[0.92, slot.crateHeight, 0.82]} />
          <meshStandardMaterial
            color={color}
            emissive={selected || hovered ? color : '#000000'}
            emissiveIntensity={selected ? 0.45 : hovered ? 0.22 : 0}
            roughness={0.44}
            metalness={0.12}
          />
        </mesh>

        {/* Tapa de alerta visual para quiebres o selección activa */}
        {(slot.estado === 'crit' || selected) && (
          <mesh position={[0, slot.crateHeight / 2 + 0.025, 0]}>
            <boxGeometry args={[0.94, 0.038, 0.84]} />
            <meshBasicMaterial color={selected ? '#f8fafc' : '#fecaca'} />
          </mesh>
        )}

        {/* Jaula técnica + baliza de localización cuando el estante está enfocado */}
        {selected && (
          <>
            <mesh>
              <boxGeometry args={[1.05, slot.crateHeight + 0.14, 0.95]} />
              <meshBasicMaterial color="#0f172a" wireframe />
            </mesh>
            <mesh
              position={[0, slot.crateHeight / 2 + 0.52, 0]}
              geometry={assets.beaconPoleGeo}
              material={assets.beaconPoleMat}
            />
            <mesh
              position={[0, slot.crateHeight / 2 + 1.04, 0]}
              geometry={assets.beaconGemGeo}
              material={assets.beaconGemMat}
            />
          </>
        )}
      </group>
    </>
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
      <color attach="background" args={['#f8fafc']} />
      <hemisphereLight args={['#ffffff', '#cbd5e1', 0.85]} />
      <directionalLight
        position={[11, 18, 9]}
        intensity={1.25}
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
      <directionalLight position={[-10, 8, -9]} intensity={0.35} />

      {/* Losa industrial de concreto + borde perimetral técnico */}
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <boxGeometry args={[layout.floorWidth, 0.08, layout.floorDepth]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.96} />
      </mesh>
      <mesh position={[0, -0.052, 0]}>
        <boxGeometry args={[layout.floorWidth + 0.18, 0.06, layout.floorDepth + 0.18]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.9} />
      </mesh>
      {/* Franja amarilla/ámbar de zona de despacho frontal */}
      <mesh position={[0, 0.003, layout.floorDepth / 2 - 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[layout.floorWidth - 0.4, 0.12]} />
        <meshBasicMaterial color="#d97706" />
      </mesh>
      <gridHelper
        args={[gridSize + 2, gridSize + 2, '#cbd5e1', '#e2e8f0']}
        position={[0, 0.002, 0]}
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

      {/* Unidades de carga interactivas */}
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
