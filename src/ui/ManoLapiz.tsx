// Mano con lápiz (como en Qaway) que sigue al puntero: la punta del lápiz es el punto donde
// sale el trazo. Con el mouse aparece solo sobre la hoja y con el lápiz de Excalidraw;
// en el aire sigue al cursor del dedo cuando la herramienta es el lápiz.

import { useEffect, useRef } from 'react'
import type { Punto } from '../pizarra/pizarraApi'
import type { Senal } from '../mano/senal'

const TAMANO = 200 // ancho en pantalla (px)
const PUNTA = { x: (127 / 1254) * TAMANO, y: (166 / 1254) * TAMANO } // punta del lápiz en la imagen

interface Props {
  activa: boolean
  modoAire: boolean
  /** Modo aire: la herramienta elegida es el lápiz y el menú está cerrado. */
  lapizAire: boolean
  /** Modo mouse: la herramienta activa de Excalidraw es el lápiz (freedraw). */
  lapizRaton: boolean
  dedo: Senal<Punto | null>
}

export function ManoLapiz({ activa, modoAire, lapizAire, lapizRaton, dedo }: Props) {
  const img = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const el = img.current
    if (!el) return
    const mostrar = (q: Punto | null) => {
      el.classList.toggle('visible', !!q)
      document.body.classList.toggle('mano-lapiz', !!q && !modoAire)
      if (q) el.style.transform = `translate(${q.x - PUNTA.x}px, ${q.y - PUNTA.y}px)`
    }
    mostrar(null)
    if (!activa) return

    const abajo = () => el.classList.add('presiona')
    const arriba = () => el.classList.remove('presiona')
    window.addEventListener('pointerdown', abajo)
    window.addEventListener('pointerup', arriba)
    const quitarBotones = () => {
      window.removeEventListener('pointerdown', abajo)
      window.removeEventListener('pointerup', arriba)
    }

    if (modoAire) {
      if (!lapizAire) return quitarBotones
      const quitar = dedo.escuchar(mostrar)
      return () => {
        quitar()
        quitarBotones()
        mostrar(null)
      }
    }

    if (!lapizRaton) return quitarBotones
    // Solo sobre el lienzo de Excalidraw; sobre la barra, menús o diálogos vuelve la flecha.
    const mover = (e: PointerEvent) => {
      const sobreHoja = e.pointerType === 'mouse' && (e.target as Element | null)?.matches?.('.lienzo canvas.interactive')
      mostrar(sobreHoja ? { x: e.clientX, y: e.clientY } : null)
    }
    const salir = (e: PointerEvent) => !e.relatedTarget && mostrar(null)
    window.addEventListener('pointermove', mover)
    document.addEventListener('pointerout', salir)
    return () => {
      window.removeEventListener('pointermove', mover)
      document.removeEventListener('pointerout', salir)
      quitarBotones()
      mostrar(null)
    }
  }, [activa, modoAire, lapizAire, lapizRaton, dedo])

  return <img ref={img} className="mano-lapiz-img" src={`${import.meta.env.BASE_URL}mano-lapiz.webp`} width={TAMANO} height={TAMANO} alt="" draggable={false} />
}
