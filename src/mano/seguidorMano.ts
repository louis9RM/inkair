// Cámara + MediaPipe Hand Landmarker en el navegador. Devuelve la punta del dedo índice.
// Todo corre en la computadora del profesor: el video nunca se envía a ningún servidor.

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

const BASE = import.meta.env.BASE_URL
const PUNTA_INDICE = 8

/** Punta del índice normalizada (0–1) y ya en espejo, o null si no hay mano. */
export type Punta = { x: number; y: number } | null

export class SeguidorMano {
  private detector: HandLandmarker | null = null
  private video: HTMLVideoElement | null = null
  private flujo: MediaStream | null = null
  private activo = false
  private detenido = false
  private ultimoTiempo = -1
  private readonly alDetectar: (punta: Punta, tiempoMs: number) => void

  constructor(alDetectar: (punta: Punta, tiempoMs: number) => void) {
    this.alDetectar = alDetectar
  }

  /** Abre la cámara y la muestra en `video`. Lanza un error con mensaje en español si falla. */
  async abrirCamara(video: HTMLVideoElement): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Este navegador no permite usar la cámara. Usa Chrome o Edge actualizados.')
    }
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30 } },
        audio: false,
      })
    } catch (e) {
      const nombre = (e as DOMException).name
      if (nombre === 'NotAllowedError') throw new Error('Permiso de cámara denegado. Actívalo en el candado de la barra de direcciones.')
      if (nombre === 'NotFoundError') throw new Error('No se encontró ninguna cámara.')
      if (nombre === 'NotReadableError') throw new Error('La cámara está ocupada por otra aplicación (¿Zoom o Meet?). Ciérrala y vuelve a intentar.')
      throw new Error(`No se pudo abrir la cámara (${nombre}).`)
    }
    if (this.detenido) {
      this.liberarCamara()
      return
    }
    this.video = video
    video.srcObject = this.flujo
    video.muted = true
    video.playsInline = true
    await video.play()
  }

  /** Carga el modelo de la mano (archivos locales, sin CDN). */
  async cargarModelo(): Promise<void> {
    const archivos = await FilesetResolver.forVisionTasks(`${BASE}mediapipe-wasm`)
    const opciones = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: `${BASE}models/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO' as const,
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    })
    try {
      this.detector = await HandLandmarker.createFromOptions(archivos, opciones('GPU'))
    } catch {
      // Computadoras sin WebGL2 o con GPU bloqueada: el procesador basta para una mano.
      this.detector = await HandLandmarker.createFromOptions(archivos, opciones('CPU'))
    }
    if (this.detenido) this.detector.close()
  }

  /** Empieza o reanuda la detección cuadro a cuadro. */
  reanudar(): void {
    if (this.activo || !this.detector || !this.video || this.detenido) return
    this.activo = true
    this.siguienteCuadro()
  }

  pausar(): void {
    this.activo = false
  }

  detener(): void {
    this.detenido = true
    this.activo = false
    this.detector?.close()
    this.detector = null
    this.liberarCamara()
  }

  private liberarCamara() {
    this.flujo?.getTracks().forEach((t) => t.stop())
    this.flujo = null
  }

  private siguienteCuadro = () => {
    if (!this.activo || !this.video) return
    const video = this.video
    if ('requestVideoFrameCallback' in video) {
      video.requestVideoFrameCallback(() => this.procesar())
    } else {
      requestAnimationFrame(() => this.procesar())
    }
  }

  private procesar() {
    if (!this.activo || !this.detector || !this.video) return
    const ahora = performance.now()
    // MediaPipe exige tiempos estrictamente crecientes.
    if (ahora > this.ultimoTiempo && this.video.readyState >= 2) {
      this.ultimoTiempo = ahora
      const resultado = this.detector.detectForVideo(this.video, ahora)
      const mano = resultado.landmarks[0]
      const punta = mano ? { x: 1 - mano[PUNTA_INDICE].x, y: mano[PUNTA_INDICE].y } : null
      this.alDetectar(punta, ahora)
    }
    this.siguienteCuadro()
  }
}
