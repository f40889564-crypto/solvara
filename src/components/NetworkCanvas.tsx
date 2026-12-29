import { useEffect, useRef } from 'react'

interface Node {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  gold: boolean
}

// Animated "network of ideas" background. Pauses when off-screen and respects reduced motion.
export function NetworkCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const context = ctx
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0
    let h = 0
    let raf = 0
    let visible = true
    let nodes: Node[] = []
    const mouse = { x: -9999, y: -9999 }
    const LINK = 140

    function resize() {
      const rect = canvas!.getBoundingClientRect()
      w = rect.width
      h = rect.height
      canvas!.width = Math.max(1, Math.floor(w * dpr))
      canvas!.height = Math.max(1, Math.floor(h * dpr))
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.round(Math.min(95, Math.max(26, (w * h) / 15000)))
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        r: Math.random() * 1.9 + 0.8,
        gold: Math.random() < 0.08,
      }))
    }

    function frame() {
      context.clearRect(0, 0, w, h)
      for (const n of nodes) {
        if (!reduce) {
          const dx = n.x - mouse.x
          const dy = n.y - mouse.y
          const d2 = dx * dx + dy * dy
          if (d2 < 16000) {
            const d = Math.sqrt(d2) || 1
            n.vx += (dx / d) * 0.04
            n.vy += (dy / d) * 0.04
          }
          n.vx *= 0.985
          n.vy *= 0.985
          if (Math.abs(n.vx) < 0.06) n.vx += (Math.random() - 0.5) * 0.02
          if (Math.abs(n.vy) < 0.06) n.vy += (Math.random() - 0.5) * 0.02
          n.x += n.vx
          n.y += n.vy
          if (n.x < -10) n.x = w + 10
          if (n.x > w + 10) n.x = -10
          if (n.y < -10) n.y = h + 10
          if (n.y > h + 10) n.y = -10
        }
      }
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i]
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d < LINK) {
            context.strokeStyle = `rgba(147, 197, 253, ${(1 - d / LINK) * 0.35})`
            context.lineWidth = 1
            context.beginPath()
            context.moveTo(a.x, a.y)
            context.lineTo(b.x, b.y)
            context.stroke()
          }
        }
      }
      for (const n of nodes) {
        context.beginPath()
        context.arc(n.x, n.y, n.r, 0, Math.PI * 2)
        context.fillStyle = n.gold ? 'rgba(250, 204, 21, 0.95)' : 'rgba(191, 219, 254, 0.9)'
        context.shadowColor = n.gold ? 'rgba(250, 204, 21, 0.8)' : 'rgba(96, 165, 250, 0.9)'
        context.shadowBlur = 8
        context.fill()
        context.shadowBlur = 0
      }
    }

    function loop() {
      if (visible) frame()
      raf = requestAnimationFrame(loop)
    }

    function onMove(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect()
      mouse.x = e.clientX - rect.left
      mouse.y = e.clientY - rect.top
    }
    function onLeave() {
      mouse.x = -9999
      mouse.y = -9999
    }

    resize()
    frame()
    if (!reduce) raf = requestAnimationFrame(loop)
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    io.observe(canvas)
    const ro = new ResizeObserver(() => {
      resize()
      frame()
    })
    ro.observe(canvas)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerleave', onLeave)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return <canvas ref={ref} className="net-canvas" aria-hidden="true" />
}
