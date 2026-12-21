// ¿Toca el círculo del borrador a un elemento? Geometría simple por tipo de elemento.

import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'

type P = { x: number; y: number }

function distanciaASegmento(p: P, a: P, b: P): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const largo2 = dx * dx + dy * dy
  const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / largo2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Lleva el punto al sistema del elemento sin rotar (gira alrededor de su centro). */
function aLocal(el: ExcalidrawElement, p: P): P {
  if (!el.angle) return p
  const cx = el.x + el.width / 2
  const cy = el.y + el.height / 2
  const c = Math.cos(-el.angle)
  const s = Math.sin(-el.angle)
  const dx = p.x - cx
  const dy = p.y - cy
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c }
}

export function elementoTocaCirculo(el: ExcalidrawElement, centro: P, radio: number): boolean {
  const p = aLocal(el, centro)
  const r = radio + el.strokeWidth
  switch (el.type) {
    case 'freedraw':
    case 'line':
    case 'arrow': {
      const pts = el.points.map(([x, y]) => ({ x: el.x + x, y: el.y + y }))
      if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= r
      for (let i = 1; i < pts.length; i++) {
        if (distanciaASegmento(p, pts[i - 1], pts[i]) <= r) return true
      }
      return false
    }
    case 'ellipse': {
      const a = el.width / 2
      const b = el.height / 2
      if (a < 1 || b < 1) return Math.hypot(p.x - (el.x + a), p.y - (el.y + b)) <= r
      const dx = (p.x - (el.x + a)) / a
      const dy = (p.y - (el.y + b)) / b
      // Distancia aproximada al contorno de la elipse.
      return Math.abs(Math.hypot(dx, dy) - 1) * Math.min(a, b) <= r
    }
    case 'rectangle':
    case 'diamond': {
      const esquinas = [
        { x: el.x, y: el.y },
        { x: el.x + el.width, y: el.y },
        { x: el.x + el.width, y: el.y + el.height },
        { x: el.x, y: el.y + el.height },
      ]
      return esquinas.some((a, i) => distanciaASegmento(p, a, esquinas[(i + 1) % 4]) <= r)
    }
    default:
      // Texto, imágenes y demás: basta con tocar su caja.
      return (
        p.x >= el.x - r && p.x <= el.x + el.width + r && p.y >= el.y - r && p.y <= el.y + el.height + r
      )
  }
}
