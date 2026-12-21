// Burbuja con la cara del profesor. Es el mismo video que usa el seguimiento de la mano:
// así Zoom o Meet no necesitan la cámara (en Windows solo una aplicación puede usarla a la vez)
// y los alumnos ven al profesor dentro de la pantalla compartida.

import { forwardRef, useEffect, useRef } from 'react'
import type { Senal } from '../mano/senal'
import { ZONA } from '../mano/zona'

type PuntaCamara = { x: number; y: number } | null

interface Props {
  visible: boolean
  punta: Senal<PuntaCamara>
}

export const BurbujaCamara = forwardRef<HTMLVideoElement, Props>(function BurbujaCamara({ visible, punta }, videoRef) {
  const guia = useRef<HTMLCanvasElement>(null)

  // Rectángulo de la zona de escritura y punto del dedo, para que el profesor se ubique.
  useEffect(
    () =>
      punta.escuchar((q) => {
        const c = guia.current
        if (!c) return
        const ctx = c.getContext('2d')!
        const w = c.width
        const h = c.height
        ctx.clearRect(0, 0, w, h)
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'
        ctx.setLineDash([6, 4])
        ctx.lineWidth = 1.5
        ctx.strokeRect(ZONA.izquierda * w, ZONA.arriba * h, (ZONA.derecha - ZONA.izquierda) * w, (ZONA.abajo - ZONA.arriba) * h)
        ctx.setLineDash([])
        if (q) {
          ctx.beginPath()
          ctx.arc(q.x * w, q.y * h, 5, 0, Math.PI * 2)
          ctx.fillStyle = '#ffd43b'
          ctx.fill()
          ctx.strokeStyle = '#1e1e1e'
          ctx.stroke()
        }
      }),
    [punta],
  )

  return (
    <div className="burbuja-camara" style={{ opacity: visible ? 1 : 0 }} aria-hidden={!visible}>
      <video ref={videoRef} muted playsInline />
      <canvas ref={guia} width={320} height={180} />
    </div>
  )
})
