import { useEffect, useRef } from 'react'

interface GraphNode {
  anchorX: number
  anchorY: number
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  phase: number
  freqX: number
  freqY: number
  driftAmp: number
  accent: 'blue' | 'sky' | 'emerald'
}

interface Ripple {
  x: number
  y: number
  radius: number
  alpha: number
}

const ACCENT_RGB: Record<GraphNode['accent'], string> = {
  blue: '37, 99, 235',
  sky: '14, 165, 233',
  emerald: '5, 150, 105',
}

/**
 * Fondo interactivo de grafos / red distribuida con física magnética e inercia
 * inspirado en antigravity.google. Escucha eventos de puntero en su contenedor padre
 * sin bloquear ningún clic ni input del formulario.
 */
export function InteractiveNetworkBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0
    let height = 0
    let dpr = 1
    let nodes: GraphNode[] = []
    const ripples: Ripple[] = []

    const pointer = {
      active: false,
      targetX: 0,
      targetY: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    }

    const buildNodes = (w: number, h: number) => {
      // Malla orgánica jittered para cubrir todo el fondo sin huecos ni aglomeraciones
      const area = w * h
      const targetCount = Math.max(48, Math.min(96, Math.round(area / 10500)))
      const aspect = w / Math.max(1, h)
      const cols = Math.max(6, Math.round(Math.sqrt(targetCount * aspect)))
      const rows = Math.max(6, Math.round(targetCount / cols))
      const cellW = w / cols
      const cellH = h / rows

      const list: GraphNode[] = []
      const accents: GraphNode['accent'][] = ['blue', 'blue', 'sky', 'emerald']

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const jitterX = (Math.random() - 0.5) * cellW * 0.82
          const jitterY = (Math.random() - 0.5) * cellH * 0.82
          const ax = (c + 0.5) * cellW + jitterX
          const ay = (r + 0.5) * cellH + jitterY
          list.push({
            anchorX: ax,
            anchorY: ay,
            x: ax,
            y: ay,
            vx: 0,
            vy: 0,
            radius: 1.7 + Math.random() * 1.4,
            phase: Math.random() * Math.PI * 2,
            freqX: 0.35 + Math.random() * 0.45,
            freqY: 0.3 + Math.random() * 0.45,
            driftAmp: 10 + Math.random() * 14,
            accent: accents[(r * cols + c) % accents.length],
          })
        }
      }
      nodes = list
    }

    const handleResize = () => {
      const rect = parent.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      buildNodes(width, height)
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = parent.getBoundingClientRect()
      const nx = e.clientX - rect.left
      const ny = e.clientY - rect.top
      if (!pointer.active) {
        pointer.x = nx
        pointer.y = ny
      }
      pointer.targetX = nx
      pointer.targetY = ny
      pointer.active = true
    }

    const onPointerLeave = () => {
      pointer.active = false
    }

    const onPointerDown = (e: PointerEvent) => {
      if (reducedMotionQuery.matches) return
      const rect = parent.getBoundingClientRect()
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        radius: 8,
        alpha: 0.55,
      })
      if (ripples.length > 4) ripples.shift()
    }

    handleResize()

    const resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(parent)
    parent.addEventListener('pointermove', onPointerMove, { passive: true })
    parent.addEventListener('pointerleave', onPointerLeave, { passive: true })
    parent.addEventListener('pointerdown', onPointerDown, { passive: true })

    let rafId = 0
    const startTime = performance.now()

    const renderFrame = (now: number) => {
      const t = (now - startTime) * 0.001
      const isReduced = reducedMotionQuery.matches

      ctx.clearRect(0, 0, width, height)

      // Suavizado inercial del puntero
      const prevX = pointer.x
      const prevY = pointer.y
      pointer.x += (pointer.targetX - pointer.x) * 0.16
      pointer.y += (pointer.targetY - pointer.y) * 0.16
      pointer.vx = pointer.x - prevX
      pointer.vy = pointer.y - prevY

      const influenceRadius = 215
      const influenceSq = influenceRadius * influenceRadius
      const linkDist = 136
      const linkDistSq = linkDist * linkDist

      // Halo ambiental muy sutil siguiendo el cursor
      if (pointer.active && !isReduced) {
        const grad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          influenceRadius * 1.05,
        )
        grad.addColorStop(0, 'rgba(37, 99, 235, 0.075)')
        grad.addColorStop(0.55, 'rgba(14, 165, 233, 0.03)')
        grad.addColorStop(1, 'rgba(37, 99, 235, 0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(pointer.x, pointer.y, influenceRadius * 1.05, 0, Math.PI * 2)
        ctx.fill()
      }

      // Avance de ondas al hacer clic
      for (let r = ripples.length - 1; r >= 0; r--) {
        const rp = ripples[r]
        rp.radius += 4.2
        rp.alpha *= 0.962
        if (rp.alpha < 0.02) {
          ripples.splice(r, 1)
          continue
        }
        ctx.strokeStyle = `rgba(37, 99, 235, ${rp.alpha * 0.35})`
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Actualizar física de cada nodo (deriva orgánica + campo magnético Antigravity + resorte)
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]
        const restX = isReduced
          ? n.anchorX
          : n.anchorX + Math.sin(t * n.freqX + n.phase) * n.driftAmp
        const restY = isReduced
          ? n.anchorY
          : n.anchorY + Math.cos(t * n.freqY + n.phase) * n.driftAmp

        if (!isReduced) {
          // Fuerza de resorte suave hacia su órbita natural
          n.vx += (restX - n.x) * 0.038
          n.vy += (restY - n.y) * 0.038

          if (pointer.active) {
            const dx = pointer.x - n.x
            const dy = pointer.y - n.y
            const dSq = dx * dx + dy * dy
            if (dSq < influenceSq && dSq > 0.01) {
              const dist = Math.sqrt(dSq)
              const norm = 1 - dist / influenceRadius
              const smooth = norm * norm

              // Anillo magnético: abre espacio justo bajo la punta del cursor y atrae suavemente alrededor
              const dirX = dx / dist
              const dirY = dy / dist
              if (dist < 46) {
                const push = (1 - dist / 46) * 0.65
                n.vx -= dirX * push
                n.vy -= dirY * push
              } else {
                const pull = smooth * 0.24
                // Ligero componente tangencial (remolino sutil) + arrastre de estela del mouse
                n.vx += dirX * pull - dirY * smooth * 0.08 + pointer.vx * smooth * 0.085
                n.vy += dirY * pull + dirX * smooth * 0.08 + pointer.vy * smooth * 0.085
              }
            }
          }

          // Impulso radial suave al paso de una onda de clic
          for (let r = 0; r < ripples.length; r++) {
            const rp = ripples[r]
            const rdx = n.x - rp.x
            const rdy = n.y - rp.y
            const rDist = Math.hypot(rdx, rdy)
            const band = Math.abs(rDist - rp.radius)
            if (band < 28 && rDist > 1) {
              const kick = (1 - band / 28) * rp.alpha * 0.55
              n.vx += (rdx / rDist) * kick
              n.vy += (rdy / rDist) * kick
            }
          }

          n.vx *= 0.87
          n.vy *= 0.87
          n.x += n.vx
          n.y += n.vy
        } else {
          n.x = restX
          n.y = restY
        }
      }

      // Dibujar aristas del grafo y paquetes de datos en subgrafos energizados
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i]
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const dSq = dx * dx + dy * dy
          if (dSq > linkDistSq) continue

          const dist = Math.sqrt(dSq)
          const proximity = 1 - dist / linkDist

          // Calcular cercanía de la arista al puntero para iluminar el subgrafo local
          let energy = 0
          if (pointer.active) {
            const midX = (a.x + b.x) * 0.5
            const midY = (a.y + b.y) * 0.5
            const pDist = Math.hypot(midX - pointer.x, midY - pointer.y)
            if (pDist < influenceRadius) {
              const e = 1 - pDist / influenceRadius
              energy = e * e
            }
          }

          if (energy > 0.04) {
            const alpha = Math.min(0.52, proximity * (0.14 + energy * 0.44))
            ctx.strokeStyle = `rgba(${ACCENT_RGB[a.accent]}, ${alpha})`
            ctx.lineWidth = 0.85 + energy * 0.85
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()

            // Pulso / paquete viajando sobre las aristas activas cerca del cursor
            if (!isReduced && energy > 0.24 && (i + j) % 3 === 0) {
              const progress = (t * 0.75 + ((i * 7 + j) % 10) * 0.1) % 1
              const px = a.x + dx * progress
              const py = a.y + dy * progress
              ctx.fillStyle = `rgba(${ACCENT_RGB[b.accent]}, ${Math.min(0.85, energy * 0.95)})`
              ctx.beginPath()
              ctx.arc(px, py, 1.7, 0, Math.PI * 2)
              ctx.fill()
            }
          } else {
            ctx.strokeStyle = `rgba(100, 116, 139, ${proximity * 0.14})`
            ctx.lineWidth = 0.8
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
        }
      }

      // Hilos sutiles desde el puntero hacia los nodos más cercanos
      if (pointer.active && !isReduced) {
        const cursorLinkRadius = 135
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i]
          const dist = Math.hypot(n.x - pointer.x, n.y - pointer.y)
          if (dist < cursorLinkRadius) {
            const alpha = (1 - dist / cursorLinkRadius) * 0.26
            ctx.strokeStyle = `rgba(37, 99, 235, ${alpha})`
            ctx.lineWidth = 0.75
            ctx.beginPath()
            ctx.moveTo(pointer.x, pointer.y)
            ctx.lineTo(n.x, n.y)
            ctx.stroke()
          }
        }
      }

      // Dibujar nodos del grafo
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]
        let energy = 0
        if (pointer.active) {
          const pDist = Math.hypot(n.x - pointer.x, n.y - pointer.y)
          if (pDist < influenceRadius) {
            const e = 1 - pDist / influenceRadius
            energy = e * e
          }
        }

        const r = n.radius + energy * 1.35
        if (energy > 0.08) {
          // Halo exterior suave del nodo activo
          ctx.fillStyle = `rgba(${ACCENT_RGB[n.accent]}, ${energy * 0.22})`
          ctx.beginPath()
          ctx.arc(n.x, n.y, r + 3.2, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = `rgba(${ACCENT_RGB[n.accent]}, ${0.35 + energy * 0.58})`
        } else {
          ctx.fillStyle = 'rgba(100, 116, 139, 0.32)'
        }

        ctx.beginPath()
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2)
        ctx.fill()
      }

      if (!isReduced && !document.hidden) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const startLoop = () => {
      window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(renderFrame)
    }

    const onVisibilityChange = () => {
      if (!document.hidden) startLoop()
      else window.cancelAnimationFrame(rafId)
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    startLoop()

    return () => {
      window.cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      parent.removeEventListener('pointermove', onPointerMove)
      parent.removeEventListener('pointerleave', onPointerLeave)
      parent.removeEventListener('pointerdown', onPointerDown)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}
