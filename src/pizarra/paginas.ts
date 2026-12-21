// Hojas del cuaderno guardadas en el navegador del profesor (localStorage).
// Nada sale de su computadora.

import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { Fondo } from './estilos'

export interface Hoja {
  fondo: Fondo
  elementos: readonly ExcalidrawElement[]
}

export interface Cuaderno {
  hojas: Hoja[]
  actual: number
}

const CLAVE = 'inkair.cuaderno.v1'

export function hojaNueva(fondo: Fondo = 'cuadriculado'): Hoja {
  return { fondo, elementos: [] }
}

export function cargarCuaderno(): Cuaderno {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (crudo) {
      const c = JSON.parse(crudo) as Cuaderno
      if (Array.isArray(c.hojas) && c.hojas.length > 0) {
        return { hojas: c.hojas, actual: Math.min(Math.max(0, c.actual | 0), c.hojas.length - 1) }
      }
    }
  } catch {
    // Datos dañados: se empieza un cuaderno nuevo.
  }
  return { hojas: [hojaNueva()], actual: 0 }
}

export function guardarCuaderno(c: Cuaderno): void {
  try {
    const limpio: Cuaderno = {
      actual: c.actual,
      hojas: c.hojas.map((h) => ({ fondo: h.fondo, elementos: h.elementos.filter((el) => !el.isDeleted) })),
    }
    localStorage.setItem(CLAVE, JSON.stringify(limpio))
  } catch (e) {
    console.warn('Inkair: no se pudo guardar el cuaderno', e)
  }
}
