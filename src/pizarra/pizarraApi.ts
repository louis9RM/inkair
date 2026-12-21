// API de la pizarra: la única puerta para modificar la hoja.
// La usan las herramientas del profesor (dedo + mouse) y, más adelante, el agente inteligente
// como "tools". Todas las coordenadas están en unidades de escena de Excalidraw.

import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  newElementWith,
} from '@excalidraw/excalidraw'
import type { ExcalidrawElementSkeleton } from '@excalidraw/excalidraw/data/transform'
import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
  FractionalIndex,
} from '@excalidraw/excalidraw/element/types'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { generateNKeysBetween } from 'fractional-indexing'
import { elementoTocaCirculo } from './borrador'
import type { Estilo } from './estilos'

export type Punto = { x: number; y: number }

// "@excalidraw/math" no es importable desde fuera del paquete; se deriva el tipo del elemento.
type LocalPoint = ExcalidrawFreeDrawElement['points'][number]

/** Resumen legible de un elemento, pensado para que un agente entienda la hoja. */
export interface ElementoResumen {
  id: string
  tipo: string
  color: string
  x: number
  y: number
  ancho: number
  alto: number
  texto?: string
}

const azar = () => Math.floor(Math.random() * 2 ** 31)

export class PizarraApi {
  private readonly api: ExcalidrawImperativeAPI
  constructor(api: ExcalidrawImperativeAPI) {
    this.api = api
  }

  // ---------- Dibujo ----------

  /** Trazo a mano alzada. Se ve igual que el lápiz nativo de Excalidraw. */
  dibujarTrazo(puntos: Punto[], estilo: Estilo): void {
    if (puntos.length === 0) return
    const origen = puntos[0]
    const relativos = puntos.map((p) => [p.x - origen.x, p.y - origen.y] as LocalPoint)
    const xs = relativos.map((p) => p[0])
    const ys = relativos.map((p) => p[1])
    const trazo: ExcalidrawFreeDrawElement = {
      id: crypto.randomUUID(),
      type: 'freedraw',
      x: origen.x,
      y: origen.y,
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
      angle: 0 as ExcalidrawFreeDrawElement['angle'],
      strokeColor: estilo.color,
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: estilo.grosor,
      strokeStyle: 'solid',
      roughness: 0,
      opacity: 100,
      groupIds: [],
      frameId: null,
      index: null,
      roundness: null,
      seed: azar(),
      version: 1,
      versionNonce: azar(),
      isDeleted: false,
      boundElements: null,
      updated: Date.now(),
      link: null,
      locked: false,
      points: relativos,
      pressures: [],
      simulatePressure: true,
      // Con el último punto confirmado, perfect-freehand cierra el trazo con su punta final.
      lastCommittedPoint: relativos[relativos.length - 1],
    }
    this.agregar([trazo])
  }

  /** Bloque (rectángulo) entre dos esquinas cualesquiera. */
  dibujarBloque(a: Punto, b: Punto, estilo: Estilo): void {
    this.agregarFigura({
      type: 'rectangle',
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(b.x - a.x),
      height: Math.abs(b.y - a.y),
      ...this.estiloFigura(estilo),
    })
  }

  dibujarCirculo(a: Punto, b: Punto, estilo: Estilo): void {
    this.agregarFigura({
      type: 'ellipse',
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(b.x - a.x),
      height: Math.abs(b.y - a.y),
      ...this.estiloFigura(estilo),
    })
  }

  /** Flecha recta desde el origen hasta la punta (fuerzas, velocidades...). */
  dibujarFlecha(origen: Punto, punta: Punto, estilo: Estilo): void {
    this.agregarFigura({
      type: 'arrow',
      x: origen.x,
      y: origen.y,
      width: punta.x - origen.x,
      height: punta.y - origen.y,
      points: [
        [0, 0],
        [punta.x - origen.x, punta.y - origen.y],
      ] as LocalPoint[],
      endArrowhead: 'arrow',
      ...this.estiloFigura(estilo),
    })
  }

  dibujarLinea(a: Punto, b: Punto, estilo: Estilo): void {
    this.agregarFigura({
      type: 'line',
      x: a.x,
      y: a.y,
      width: b.x - a.x,
      height: b.y - a.y,
      points: [
        [0, 0],
        [b.x - a.x, b.y - a.y],
      ] as LocalPoint[],
      ...this.estiloFigura(estilo),
    })
  }

  escribirTexto(posicion: Punto, texto: string, estilo: Estilo, tamano = 28): void {
    this.agregarFigura({
      type: 'text',
      x: posicion.x,
      y: posicion.y,
      text: texto,
      fontSize: tamano,
      strokeColor: estilo.color,
    })
  }

  // ---------- Borrar y deshacer ----------

  /**
   * Borra los elementos que toca un círculo. Cada borrado es un paso de Ctrl+Z.
   * (Excalidraw no conserva de forma fiable los cambios "EVENTUALLY" durante un gesto:
   * su propio estado interno actualiza la instantánea y el borrado ya no se podría deshacer.)
   */
  borrarEn(centro: Punto, radio: number): number {
    const tocados = this.api
      .getSceneElements()
      .filter((el) => !el.locked && elementoTocaCirculo(el, centro, radio))
    if (tocados.length === 0) return 0
    const ids = new Set(tocados.map((el) => el.id))
    this.api.updateScene({
      elements: this.api
        .getSceneElementsIncludingDeleted()
        .map((el) => (ids.has(el.id) ? newElementWith(el, { isDeleted: true }) : el)),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    })
    return tocados.length
  }

  /** Igual que Ctrl+Z: usa el historial de Excalidraw. */
  deshacer(): void {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true }),
    )
  }

  // ---------- Lectura (para el agente) ----------

  leerHoja(): ElementoResumen[] {
    return this.api.getSceneElements().map((el) => ({
      id: el.id,
      tipo: el.type,
      color: el.strokeColor,
      x: Math.round(el.x),
      y: Math.round(el.y),
      ancho: Math.round(el.width),
      alto: Math.round(el.height),
      ...(el.type === 'text' ? { texto: el.text } : {}),
    }))
  }

  // ---------- Internos ----------

  private estiloFigura(estilo: Estilo) {
    return {
      strokeColor: estilo.color,
      strokeWidth: estilo.grosor,
      backgroundColor: 'transparent',
      roughness: 0, // trazo limpio, no "dibujado a mano"
      roundness: null,
    }
  }

  private agregarFigura(esqueleto: ExcalidrawElementSkeleton): void {
    this.agregar(convertToExcalidrawElements([esqueleto]))
  }

  /** Añade al final de la hoja con índices válidos y como un paso deshacible. */
  private agregar(nuevos: readonly ExcalidrawElement[]): void {
    const actuales = this.api.getSceneElementsIncludingDeleted()
    const ultimo = actuales.length ? actuales[actuales.length - 1].index : null
    const indices = generateNKeysBetween(ultimo, null, nuevos.length)
    const conIndice = nuevos.map((el, i) => ({ ...el, index: indices[i] as FractionalIndex }))
    this.api.updateScene({
      elements: [...actuales, ...conIndice],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    })
  }
}
