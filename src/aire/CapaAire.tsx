// Capa transparente sobre la hoja mientras está activo "Escribir en el aire".
// - El dedo mueve el cursor; el botón izquierdo del mouse baja el lápiz (como en AURA).
// - Rueda: cambia de color. Clic derecho: menú circular junto al dedo.
// - Atrapa los clics para que Excalidraw no los tome como suyos.

import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Senal } from '../mano/senal'
import { areaPizarra, type Recuadro } from '../mano/zona'
import { COLORES, GROSORES, HERRAMIENTAS, type Herramienta } from '../pizarra/estilos'
import type { PizarraApi, Punto } from '../pizarra/pizarraApi'
import { MenuCircular, RADIO_MENU, opcionEn, type OpcionMenu } from './MenuCircular'
import { pintarTrazo, pulirTrazo } from './trazoVivo'

const RADIO_BORRADOR = 16 // píxeles de pantalla
const ESPERA_MANO_MS = 250
const PASO_RUEDA = 60 // deltaY acumulado para cambiar un color (los touchpads envían pasos pequeños)

interface Props {
  api: ExcalidrawImperativeAPI
  pizarra: PizarraApi
  dedo: Senal<Punto | null>
  herramienta: Herramienta
  colorIndice: number
  grosorIndice: number
  elegir: (opcion: OpcionMenu) => void
  cambiarColor: (paso: number) => void
  menu: Punto | null
  setMenu: (m: Punto | null) => void
  /** Recuadro de escritura fina, en píxeles de pantalla. */
  fino: Recuadro | null
  /** La mano con lápiz ya marca la punta: no dibujar el ícono del lápiz. */
  sinIconoLapiz: boolean
}

type Gesto =
  | { tipo: 'ninguno' }
  | { tipo: 'trazo'; puntos: Punto[] } // puntos en escena
  | { tipo: 'figura'; inicio: Punto; fin: Punto }
  | { tipo: 'borrado' }

export function CapaAire(props: Props) {
  const { api, pizarra, dedo, menu, setMenu } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [apuntada, setApuntada] = useState<OpcionMenu | null>(null)

  // Las referencias permiten leer el valor actual dentro de los oyentes sin re-suscribirlos.
  const p = useRef(props)
  useLayoutEffect(() => {
    p.current = props
  })
  const pantalla = useRef<Punto | null>(null) // dedo en píxeles de la ventana
  const boton = useRef(false) // botón izquierdo presionado (lápiz abajo)
  const gesto = useRef<Gesto>({ tipo: 'ninguno' })
  const rueda = useRef(0)
  const sucio = useRef(true)
  const perdida = useRef(0) // temporizador mientras la cámara no ve la mano

  const aEscena = (q: Punto): Punto => {
    const s = api.getAppState()
    return { x: q.x / s.zoom.value - s.scrollX, y: q.y / s.zoom.value - s.scrollY }
  }

  const estilo = () => ({ color: COLORES[p.current.colorIndice].hex, grosor: GROSORES[p.current.grosorIndice].valor })

  /** Guarda en la hoja lo que se estaba dibujando. */
  const terminarGesto = () => {
    const g = gesto.current
    gesto.current = { tipo: 'ninguno' }
    sucio.current = true
    if (g.tipo === 'trazo' && g.puntos.length > 0) {
      pizarra.dibujarTrazo(pulirTrazo(g.puntos), estilo())
    } else if (g.tipo === 'figura') {
      const zoom = api.getAppState().zoom.value
      if (Math.hypot(g.fin.x - g.inicio.x, g.fin.y - g.inicio.y) * zoom < 6) return // clic sin arrastre
      const herramienta = p.current.herramienta
      if (herramienta === 'bloque') pizarra.dibujarBloque(g.inicio, g.fin, estilo())
      else if (herramienta === 'circulo') pizarra.dibujarCirculo(g.inicio, g.fin, estilo())
      else if (herramienta === 'flecha') pizarra.dibujarFlecha(g.inicio, g.fin, estilo())
      else if (herramienta === 'linea') pizarra.dibujarLinea(g.inicio, g.fin, estilo())
    }
  }

  /** Empieza a dibujar en la posición actual del dedo (si la mano está a la vista). */
  const empezarGesto = () => {
    const q = pantalla.current
    if (!q) return
    const s = aEscena(q)
    const h = p.current.herramienta
    if (h === 'lapiz') gesto.current = { tipo: 'trazo', puntos: [s] }
    else if (h === 'borrador') {
      gesto.current = { tipo: 'borrado' }
      pizarra.borrarEn(s, RADIO_BORRADOR / api.getAppState().zoom.value)
    } else gesto.current = { tipo: 'figura', inicio: s, fin: s }
    sucio.current = true
  }

  // ---- El dedo se mueve ----
  useEffect(
    () =>
      dedo.escuchar((q) => {
        pantalla.current = q
        sucio.current = true
        const m = p.current.menu
        if (m) {
          setApuntada(q ? opcionEn(q.x - m.x, q.y - m.y) : null)
          return
        }
        if (!q) {
          // La cámara puede perder la mano un instante (movimiento rápido, mala luz). Se espera un
          // poco antes de cortar el trazo; si la mano no vuelve, se guarda lo escrito y, si el
          // botón sigue abajo, se empieza un trazo nuevo cuando reaparezca.
          if ((gesto.current.tipo === 'trazo' || gesto.current.tipo === 'borrado') && !perdida.current) {
            perdida.current = window.setTimeout(() => {
              perdida.current = 0
              if (!pantalla.current) terminarGesto()
            }, ESPERA_MANO_MS)
          }
          return
        }
        window.clearTimeout(perdida.current)
        perdida.current = 0
        if (boton.current && gesto.current.tipo === 'ninguno') {
          empezarGesto()
          return
        }
        const g = gesto.current
        const s = aEscena(q)
        if (g.tipo === 'trazo') {
          const u = g.puntos[g.puntos.length - 1]
          if (Math.hypot(s.x - u.x, s.y - u.y) > 0.3) g.puntos.push(s)
        } else if (g.tipo === 'figura') {
          g.fin = s
        } else if (g.tipo === 'borrado') {
          pizarra.borrarEn(s, RADIO_BORRADOR / api.getAppState().zoom.value)
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dedo, api, pizarra],
  )

  // ---- Soltar el botón en cualquier parte de la ventana termina el gesto ----
  useEffect(() => {
    const soltar = (e: MouseEvent) => {
      if (e.button !== 0 || !boton.current) return
      boton.current = false
      terminarGesto()
    }
    window.addEventListener('mouseup', soltar)
    return () => {
      window.removeEventListener('mouseup', soltar)
      window.clearTimeout(perdida.current)
      // Al salir del modo aire no se pierde lo que se estaba dibujando.
      if (gesto.current.tipo !== 'ninguno') terminarGesto()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- Dibujo de la capa (cursor y vista previa), solo cuando algo cambió ----
  useEffect(() => {
    let id = 0
    const dibujar = () => {
      id = requestAnimationFrame(dibujar)
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      const ancho = Math.round(canvas.clientWidth * dpr)
      const alto = Math.round(canvas.clientHeight * dpr)
      if (canvas.width !== ancho || canvas.height !== alto) {
        canvas.width = ancho
        canvas.height = alto
        sucio.current = true
      }
      if (!sucio.current) return
      sucio.current = false
      const ctx = canvas.getContext('2d')!
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, ancho, alto)

      const s = api.getAppState()
      const z = s.zoom.value
      const { color, grosor } = estilo()
      const g = gesto.current

      // Vista previa en coordenadas de escena.
      ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * z * s.scrollX, dpr * z * s.scrollY)
      if (g.tipo === 'trazo') {
        pintarTrazo(ctx, pulirTrazo(g.puntos), color, grosor)
      } else if (g.tipo === 'figura') {
        dibujarFigura(ctx, p.current.herramienta, g.inicio, g.fin, color, grosor)
      }

      // Recuadro de escritura fina.
      const r = p.current.fino
      if (r) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.beginPath()
        ctx.roundRect(r.x, r.y, r.ancho, r.alto, 10)
        ctx.fillStyle = 'rgba(25,113,194,0.05)'
        ctx.fill()
        ctx.setLineDash([8, 6])
        ctx.lineWidth = 1.5
        ctx.strokeStyle = 'rgba(25,113,194,0.7)'
        ctx.stroke()
        ctx.setLineDash([])
        ctx.font = '600 12px system-ui, sans-serif'
        ctx.textBaseline = 'bottom'
        ctx.fillStyle = 'rgba(25,113,194,0.85)'
        ctx.fillText('🔍 Escritura fina (Z)', r.x + 8, r.y - 4)
      }

      // Cursor del dedo en píxeles de pantalla.
      const q = pantalla.current
      if (!q || p.current.menu) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const h = p.current.herramienta
      if (h === 'borrador') {
        ctx.beginPath()
        ctx.arc(q.x, q.y, RADIO_BORRADOR, 0, Math.PI * 2)
        ctx.fillStyle = g.tipo === 'borrado' ? 'rgba(224,49,49,0.18)' : 'rgba(255,255,255,0.6)'
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#495057'
        ctx.stroke()
      } else {
        const r = Math.max(3, (grosor * 4.25 * z) / 2)
        ctx.beginPath()
        ctx.arc(q.x, q.y, r, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()
        ctx.beginPath()
        ctx.arc(q.x, q.y, r + 5, 0, Math.PI * 2)
        ctx.lineWidth = 2
        ctx.strokeStyle = boton.current ? color : 'rgba(73,80,87,0.55)'
        ctx.stroke()
      }
      // Ícono de la herramienta junto al cursor.
      if (h === 'lapiz' && p.current.sinIconoLapiz) return
      const icono = HERRAMIENTAS.find((x) => x.id === h)!.icono
      ctx.font = '600 18px system-ui, sans-serif'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 4
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.strokeText(icono, q.x + 16, q.y - 16)
      ctx.fillStyle = h === 'borrador' ? '#495057' : color
      ctx.fillText(icono, q.x + 16, q.y - 16)
    }
    id = requestAnimationFrame(dibujar)
    // Zoom o desplazamiento de la hoja: hay que redibujar la vista previa.
    const quitar = api.onScrollChange(() => {
      sucio.current = true
    })
    return () => {
      cancelAnimationFrame(id)
      quitar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api])

  // Cambios de herramienta, color o menú: redibujar el cursor.
  useEffect(() => {
    sucio.current = true
  }, [props.herramienta, props.colorIndice, props.grosorIndice, menu, props.fino])

  // ---- Eventos del mouse ----
  const alPresionar = (e: React.MouseEvent) => {
    e.preventDefault()
    if (e.button === 2) {
      // Clic derecho: abre o cierra el menú junto al dedo.
      if (menu) {
        setMenu(null)
      } else if (pantalla.current && !boton.current) {
        const m = {
          x: Math.min(Math.max(pantalla.current.x, RADIO_MENU), areaPizarra().ancho - RADIO_MENU),
          y: Math.min(Math.max(pantalla.current.y, RADIO_MENU), areaPizarra().alto - RADIO_MENU),
        }
        setApuntada(opcionEn(pantalla.current.x - m.x, pantalla.current.y - m.y))
        setMenu(m)
      }
      return
    }
    if (e.button !== 0) return
    if (menu) {
      const q = pantalla.current
      const opcion = q ? opcionEn(q.x - menu.x, q.y - menu.y) : null
      if (opcion) {
        setMenu(null)
        if (opcion.tipo !== 'cerrar') p.current.elegir(opcion)
      }
      return
    }
    boton.current = true
    empezarGesto()
  }

  const alRueda = (e: React.WheelEvent) => {
    if (menu) return
    rueda.current += e.deltaY
    if (Math.abs(rueda.current) >= PASO_RUEDA) {
      p.current.cambiarColor(rueda.current > 0 ? 1 : -1)
      rueda.current = 0
    }
  }

  return (
    <div className="capa-aire" onMouseDown={alPresionar} onWheel={alRueda} onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvasRef} />
      {menu && (
        <MenuCircular
          x={menu.x}
          y={menu.y}
          apuntada={apuntada}
          herramienta={props.herramienta}
          colorIndice={props.colorIndice}
          grosorIndice={props.grosorIndice}
          fino={!!props.fino}
        />
      )}
    </div>
  )
}

function dibujarFigura(
  ctx: CanvasRenderingContext2D,
  herramienta: Herramienta,
  a: Punto,
  b: Punto,
  color: string,
  grosor: number,
) {
  ctx.strokeStyle = color
  ctx.lineWidth = grosor
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (herramienta === 'bloque') {
    ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
  } else if (herramienta === 'circulo') {
    ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2)
  } else {
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    if (herramienta === 'flecha') {
      const largo = Math.hypot(b.x - a.x, b.y - a.y)
      if (largo > 1) {
        const ang = Math.atan2(b.y - a.y, b.x - a.x)
        const punta = Math.min(30, largo * 0.4)
        for (const d of [-0.45, 0.45]) {
          ctx.moveTo(b.x, b.y)
          ctx.lineTo(b.x - punta * Math.cos(ang + d), b.y - punta * Math.sin(ang + d))
        }
      }
    }
  }
  ctx.stroke()
}
