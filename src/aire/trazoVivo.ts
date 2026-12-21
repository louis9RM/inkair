// Dibujo del trazo mientras el profesor escribe. Usa perfect-freehand con las mismas opciones
// que Excalidraw, así el trazo en vivo y el trazo guardado se ven idénticos.

import { getStroke } from 'perfect-freehand'
import type { Punto } from '../pizarra/pizarraApi'

/** Opciones de Excalidraw 0.18 para su lápiz (renderer: getFreeDrawSvgPath). */
export function opcionesTrazo(grosor: number, terminado: boolean) {
  return {
    simulatePressure: true,
    size: grosor * 4.25,
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.5,
    easing: (t: number) => Math.sin((t * Math.PI) / 2),
    last: terminado,
  }
}

/**
 * Suavizado gaussiano centrado sobre todo el trazo. A diferencia del filtro One Euro (que solo
 * mira hacia atrás), aquí cada punto se promedia con sus vecinos de ambos lados, así se quita el
 * temblor que queda sin agregar retraso. Los extremos se conservan para no acortar el trazo.
 */
export function suavizar(puntos: Punto[], radio = 4): Punto[] {
  if (puntos.length < 3) return puntos.slice()
  const sigma = radio / 2
  const pesos = Array.from({ length: radio * 2 + 1 }, (_, k) => Math.exp(-((k - radio) ** 2) / (2 * sigma * sigma)))
  return puntos.map((p, i) => {
    // Cerca de los extremos la ventana se encoge de forma simétrica.
    const r = Math.min(radio, i, puntos.length - 1 - i)
    if (r === 0) return p
    let x = 0
    let y = 0
    let total = 0
    for (let k = -r; k <= r; k++) {
      const w = pesos[k + radio]
      x += puntos[i + k].x * w
      y += puntos[i + k].y * w
      total += w
    }
    return { x: x / total, y: y / total }
  })
}

/** Cadena completa: suavizado centrado + interpolación para curvas redondas. */
export const pulirTrazo = (puntos: Punto[]) => interpolar(suavizar(puntos))

/**
 * Interpolación Catmull-Rom: rellena puntos entre las muestras de la cámara (~30 por segundo)
 * para que las curvas salgan redondas y no como una línea quebrada.
 */
export function interpolar(puntos: Punto[], separacion = 3): Punto[] {
  if (puntos.length < 3) return puntos.slice()
  const salida: Punto[] = [puntos[0]]
  for (let i = 0; i < puntos.length - 1; i++) {
    const p0 = puntos[Math.max(0, i - 1)]
    const p1 = puntos[i]
    const p2 = puntos[i + 1]
    const p3 = puntos[Math.min(puntos.length - 1, i + 2)]
    const pasos = Math.min(12, Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / separacion)))
    for (let s = 1; s <= pasos; s++) {
      const t = s / pasos
      const t2 = t * t
      const t3 = t2 * t
      salida.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      })
    }
  }
  return salida
}

/** Rellena en el canvas el contorno del trazo (coordenadas de escena; el canvas ya está transformado). */
export function pintarTrazo(ctx: CanvasRenderingContext2D, puntos: Punto[], color: string, grosor: number) {
  const contorno = getStroke(
    puntos.map((p) => [p.x, p.y]),
    opcionesTrazo(grosor, false),
  )
  if (contorno.length < 2) return
  ctx.beginPath()
  ctx.moveTo(contorno[0][0], contorno[0][1])
  for (let i = 1; i < contorno.length; i++) {
    const [x0, y0] = contorno[i]
    const [x1, y1] = contorno[(i + 1) % contorno.length]
    ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}
