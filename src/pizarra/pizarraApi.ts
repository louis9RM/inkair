// API de la pizarra: la única puerta para modificar la hoja.
// La usan las herramientas del profesor (dedo + mouse) y, más adelante, el agente inteligente
// como "tools". Todas las coordenadas están en unidades de escena de Excalidraw.

import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  exportToBlob,
  getCommonBounds,
  newElementWith,
} from '@excalidraw/excalidraw'
import type { ExcalidrawElementSkeleton } from '@excalidraw/excalidraw/data/transform'
import type {
  ExcalidrawElement,
  ExcalidrawFreeDrawElement,
  FractionalIndex,
} from '@excalidraw/excalidraw/element/types'
import type { BinaryFileData, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { generateNKeysBetween } from 'fractional-indexing'
import { elementoTocaCirculo } from './borrador'
import type { Estilo } from './estilos'

export type Punto = { x: number; y: number }

// "@excalidraw/math" no es importable desde fuera del paquete; se deriva el tipo del elemento.
type LocalPoint = ExcalidrawFreeDrawElement['points'][number]

/** Lo seleccionado con el mouse, listo para convertirlo en fórmula. */
export interface Seleccion {
  ids: string[]
  x: number
  y: number
  ancho: number
  alto: number
  color: string
  /** Si lo seleccionado es una fórmula ya convertida, su LaTeX (para editarla sin volver a reconocer). */
  latex: string | null
}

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

  // ---------- Fórmulas LaTeX ----------

  seleccion(): Seleccion | null {
    const marcados = this.api.getAppState().selectedElementIds
    const els = this.api.getSceneElements().filter((el) => marcados[el.id])
    if (els.length === 0) return null
    const [x1, y1, x2, y2] = getCommonBounds(els)
    const latex = els.length === 1 && els[0].type === 'image' ? ((els[0].customData?.latex as string) ?? null) : null
    // Color: el más usado entre los trazos seleccionados.
    const cuenta = new Map<string, number>()
    els.forEach((el) => cuenta.set(el.strokeColor, (cuenta.get(el.strokeColor) ?? 0) + 1))
    const color = (els.length === 1 && (els[0].customData?.color as string)) || [...cuenta].sort((a, b) => b[1] - a[1])[0][0]
    return { ids: els.map((el) => el.id), x: x1, y: y1, ancho: x2 - x1, alto: y2 - y1, color, latex }
  }

  /** Imagen PNG de lo seleccionado sobre fondo blanco, ampliada para que la IA la lea bien. */
  async imagenDeSeleccion(sel: Seleccion): Promise<Blob> {
    const ids = new Set(sel.ids)
    const lado = Math.max(sel.ancho, sel.alto, 1)
    const escala = Math.min(4, Math.max(1, 1200 / lado))
    return exportToBlob({
      elements: this.api.getSceneElements().filter((el) => ids.has(el.id)),
      appState: { ...this.api.getAppState(), exportBackground: true, viewBackgroundColor: '#ffffff', exportWithDarkMode: false },
      files: this.api.getFiles(),
      mimeType: 'image/png',
      exportPadding: 24,
      getDimensions: (w: number, h: number) => ({ width: w * escala, height: h * escala, scale: escala }),
    })
  }

  /** Reemplaza lo seleccionado por la fórmula (un solo paso de Ctrl+Z) y la deja seleccionada. */
  reemplazarConFormula(
    sel: Seleccion,
    formula: { dataURL: string; ancho: number; alto: number },
    latex: string,
    color: string,
  ): void {
    const fileId = crypto.randomUUID()
    this.api.addFiles([
      { id: fileId, dataURL: formula.dataURL, mimeType: 'image/svg+xml', created: Date.now() } as BinaryFileData,
    ])
    const [imagen] = convertToExcalidrawElements([
      {
        type: 'image',
        fileId: fileId as BinaryFileData['id'],
        x: sel.x,
        y: sel.y + Math.max(0, (sel.alto - formula.alto) / 2),
        width: formula.ancho,
        height: formula.alto,
      },
    ])
    const nueva = { ...imagen, customData: { latex, color } }
    const quitar = new Set(sel.ids)
    const actuales = this.api.getSceneElementsIncludingDeleted()
    const [indice] = generateNKeysBetween(actuales.length ? actuales[actuales.length - 1].index : null, null, 1)
    this.api.updateScene({
      elements: [
        ...actuales.map((el) => (quitar.has(el.id) ? newElementWith(el, { isDeleted: true }) : el)),
        { ...nueva, index: indice as FractionalIndex },
      ],
      appState: { selectedElementIds: { [nueva.id]: true } },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    })
  }

  /** Imagen en el centro de la vista (p. ej. la figura de una fija), seleccionada para moverla. */
  insertarImagen(dataURL: string, ancho: number, alto: number): void {
    const fileId = crypto.randomUUID()
    this.api.addFiles([{ id: fileId, dataURL, mimeType: 'image/svg+xml', created: Date.now() } as BinaryFileData])
    const { scrollX, scrollY, zoom, width, height } = this.api.getAppState()
    const cx = width / 2 / zoom.value - scrollX
    const cy = height / 2 / zoom.value - scrollY
    const [imagen] = convertToExcalidrawElements([
      { type: 'image', fileId: fileId as BinaryFileData['id'], x: cx - ancho / 2, y: cy - alto / 2, width: ancho, height: alto },
    ])
    const actuales = this.api.getSceneElementsIncludingDeleted()
    const [indice] = generateNKeysBetween(actuales.length ? actuales[actuales.length - 1].index : null, null, 1)
    this.api.updateScene({
      elements: [...actuales, { ...imagen, index: indice as FractionalIndex }],
      appState: { selectedElementIds: { [imagen.id]: true } },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    })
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
