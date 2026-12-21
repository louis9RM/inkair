// Fondo de hoja de cuaderno detrás de Excalidraw. Las líneas están "pegadas" a la hoja:
// se mueven y se agrandan con el desplazamiento y el zoom, como papel real.

import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { useEffect, useRef } from 'react'
import type { Fondo } from '../pizarra/estilos'

const PAPEL = '#fdfdf8'
const CUADRO = 22 // lado del cuadradito (unidades de escena)
const RENGLON = 34 // separación entre renglones
const MARGEN_X = 72 // margen rojo del cuaderno rayado

export function HojaCuaderno({ api, fondo }: { api: ExcalidrawImperativeAPI | null; fondo: Fondo }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const pintar = () => {
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr)
      if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr)
      const ctx = canvas.getContext('2d')!
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = PAPEL
      ctx.fillRect(0, 0, w, h)
      if (fondo === 'blanco' || !api) return

      const s = api.getAppState()
      const z = s.zoom.value
      const aPantallaX = (x: number) => (x + s.scrollX) * z
      const aPantallaY = (y: number) => (y + s.scrollY) * z
      // Rango visible en escena.
      const x0 = -s.scrollX
      const x1 = w / z - s.scrollX
      const y0 = -s.scrollY
      const y1 = h / z - s.scrollY

      const linea = (ax: number, ay: number, bx: number, by: number) => {
        ctx.beginPath()
        ctx.moveTo(Math.round(ax) + 0.5, Math.round(ay) + 0.5)
        ctx.lineTo(Math.round(bx) + 0.5, Math.round(by) + 0.5)
        ctx.stroke()
      }

      if (fondo === 'cuadriculado') {
        const paso = CUADRO
        if (paso * z < 4) return // demasiado lejos: el cuadriculado sería solo ruido
        ctx.lineWidth = 1
        ctx.strokeStyle = 'rgba(70,130,190,0.28)'
        for (let x = Math.floor(x0 / paso) * paso; x <= x1; x += paso) linea(aPantallaX(x), 0, aPantallaX(x), h)
        for (let y = Math.floor(y0 / paso) * paso; y <= y1; y += paso) linea(0, aPantallaY(y), w, aPantallaY(y))
      } else {
        if (RENGLON * z >= 4) {
          ctx.lineWidth = 1
          ctx.strokeStyle = 'rgba(70,130,190,0.38)'
          for (let y = Math.floor(y0 / RENGLON) * RENGLON; y <= y1; y += RENGLON) linea(0, aPantallaY(y), w, aPantallaY(y))
        }
        // Margen rojo doble, como el cuaderno escolar.
        ctx.strokeStyle = 'rgba(224,49,49,0.55)'
        ctx.lineWidth = 1
        linea(aPantallaX(MARGEN_X), 0, aPantallaX(MARGEN_X), h)
        linea(aPantallaX(MARGEN_X) + 3, 0, aPantallaX(MARGEN_X) + 3, h)
      }
    }

    pintar()
    window.addEventListener('resize', pintar)
    const quitar = api?.onScrollChange(pintar)
    return () => {
      window.removeEventListener('resize', pintar)
      quitar?.()
    }
  }, [api, fondo])

  return <canvas ref={ref} className="hoja-cuaderno" aria-hidden />
}
