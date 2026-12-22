import {
  CaptureUpdateAction,
  Excalidraw,
  getSceneVersion,
  restoreElements,
} from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { AppState, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CapaAire } from './aire/CapaAire'
import type { OpcionMenu } from './aire/MenuCircular'
import { FiltroPunto } from './mano/filtroOneEuro'
import { SeguidorMano, type Punta } from './mano/seguidorMano'
import { Senal } from './mano/senal'
import { aRecuadro, areaPizarra, camaraAPantalla, recuadroEn, type Recuadro } from './mano/zona'
import { COLORES, GROSORES, HERRAMIENTAS, type Fondo, type Herramienta } from './pizarra/estilos'
import { cargarCuaderno, guardarCuaderno, hojaNueva } from './pizarra/paginas'
import { DialogoLatex } from './latex/DialogoLatex'
import { PizarraApi, type Punto, type Seleccion } from './pizarra/pizarraApi'
import { Ayuda } from './ui/Ayuda'
import { Barra, type EstadoCamara } from './ui/Barra'
import { BurbujaCamara } from './ui/BurbujaCamara'
import { HojaCuaderno } from './ui/HojaCuaderno'
import { Letrero } from './universidades/Letrero'
import { ManoLapiz } from './ui/ManoLapiz'
import { PanelFijas } from './fijas/PanelFijas'
import { TrineoNavidad } from './navidad/TrineoNavidad'

const CLAVE_AYUDA = 'inkair.ayudaVista'
const CLAVE_MANO = 'inkair.manoLapiz'
const CLAVE_NAVIDAD = 'inkair.navidad'

const editable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

export default function App() {
  const [inicio] = useState(cargarCuaderno)
  const cuaderno = useRef(inicio)
  const inicial = inicio.hojas[inicio.actual]

  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null)
  const pizarra = useMemo(() => (api ? new PizarraApi(api) : null), [api])

  const [modoAire, setModoAire] = useState(false)
  const [estado, setEstado] = useState<EstadoCamara>({ tipo: 'apagada' })
  const [herramienta, setHerramienta] = useState<Herramienta>('lapiz')
  const [colorIndice, setColorIndice] = useState(0)
  const [grosorIndice, setGrosorIndice] = useState(1)
  const [menu, setMenu] = useState<Punto | null>(null)
  const [fondo, setFondoEstado] = useState<Fondo>(inicial.fondo)
  const [hoja, setHoja] = useState(inicio.actual)
  const [totalHojas, setTotalHojas] = useState(inicio.hojas.length)
  const [caraVisible, setCaraVisible] = useState(true)
  const [ayuda, setAyuda] = useState(() => !localStorage.getItem(CLAVE_AYUDA))
  const [fino, setFino] = useState<Recuadro | null>(null)
  const [haySeleccion, setHaySeleccion] = useState(false)
  const [manoActiva, setManoActiva] = useState(() => localStorage.getItem(CLAVE_MANO) !== '0')
  const [lapizRaton, setLapizRaton] = useState(false)
  const [buscarFija, setBuscarFija] = useState(false)
  const [navidad, setNavidad] = useState(() => localStorage.getItem(CLAVE_NAVIDAD) !== '0')
  const [formula, setFormula] = useState<Seleccion | null>(null) // diálogo "Convertir a LaTeX"

  // ---------- Cámara y mano ----------
  const dedo = useMemo(() => new Senal<Punto | null>(), [])
  const puntaCamara = useMemo(() => new Senal<Punta>(), [])
  const videoRef = useRef<HTMLVideoElement>(null)
  const seguidor = useRef<SeguidorMano | null>(null)
  const filtro = useRef(new FiltroPunto())
  const hayMano = useRef(false)
  const finoRef = useRef<Recuadro | null>(null) // recuadro de escritura fina (leído ~30 veces por segundo)
  const ultimoDedo = useRef<Punto | null>(null) // dedo en pantalla completa, antes del recuadro
  // Con el menú abierto en escritura fina, la mano se mueve a escala completa desde donde se abrió
  // (si no, las opciones fuera del recuadro serían inalcanzables).
  const anclaMenu = useRef<{ cursor: Punto; dedo: Punto } | null>(null)
  const aireActivo = useRef(false)
  useEffect(() => {
    aireActivo.current = modoAire
  }, [modoAire])

  const alDetectar = useCallback(
    (punta: Punta, tiempoMs: number) => {
      puntaCamara.emitir(punta)
      if (!!punta !== hayMano.current) {
        hayMano.current = !!punta
        setEstado({ tipo: 'lista', mano: !!punta })
      }
      if (!punta) {
        filtro.current.reiniciar()
        ultimoDedo.current = null
        dedo.emitir(null)
        return
      }
      const { ancho: w, alto: h } = areaPizarra()
      const s = camaraAPantalla(punta.x, punta.y, w, h)
      const f = filtro.current.filtrar(s.x, s.y, tiempoMs / 1000)
      ultimoDedo.current = f
      const a = anclaMenu.current
      if (a) dedo.emitir({ x: a.cursor.x + f.x - a.dedo.x, y: a.cursor.y + f.y - a.dedo.y })
      else dedo.emitir(finoRef.current ? aRecuadro(f, finoRef.current, w, h) : f)
    },
    [dedo, puntaCamara],
  )

  const encenderCamara = useCallback(async () => {
    const s = new SeguidorMano(alDetectar)
    seguidor.current = s
    setEstado({ tipo: 'cargando' })
    try {
      await s.abrirCamara(videoRef.current!)
      await s.cargarModelo()
      hayMano.current = false
      setEstado({ tipo: 'lista', mano: false })
      if (aireActivo.current) s.reanudar()
    } catch (e) {
      s.detener()
      seguidor.current = null
      setEstado({ tipo: 'error', mensaje: e instanceof Error ? e.message : String(e) })
      setModoAire(false)
    }
  }, [alDetectar])

  const alternarAire = useCallback(() => {
    const ahora = !aireActivo.current
    aireActivo.current = ahora
    anclaMenu.current = null
    setMenu(null)
    setModoAire(ahora)
    if (ahora) {
      if (!seguidor.current) void encenderCamara()
      else seguidor.current.reanudar()
    } else {
      seguidor.current?.pausar()
      finoRef.current = null
      setFino(null)
    }
  }, [encenderCamara])

  useEffect(() => () => seguidor.current?.detener(), [])

  /** Activa o quita el recuadro de escritura fina donde está el dedo. */
  const alternarFino = useCallback(() => {
    const { ancho: w, alto: h } = areaPizarra()
    const r = finoRef.current ? null : recuadroEn(ultimoDedo.current ?? { x: w / 2, y: h / 2 }, w, h)
    finoRef.current = r
    setFino(r)
    if (ultimoDedo.current) dedo.emitir(r ? aRecuadro(ultimoDedo.current, r, w, h) : ultimoDedo.current)
  }, [dedo])

  const cambiarMenu = useCallback((m: Punto | null) => {
    const r = finoRef.current
    const f = ultimoDedo.current
    anclaMenu.current = m && r && f ? { cursor: aRecuadro(f, r, areaPizarra().ancho, areaPizarra().alto), dedo: f } : null
    setMenu(m)
  }, [])

  // ---------- Herramientas ----------
  const cambiarColor = useCallback((paso: number) => {
    setColorIndice((i) => (i + paso + COLORES.length) % COLORES.length)
  }, [])

  const elegir = useCallback(
    (o: OpcionMenu) => {
      if (o.tipo === 'herramienta') setHerramienta(o.id)
      else if (o.tipo === 'color') setColorIndice(o.indice)
      else if (o.tipo === 'grosor') setGrosorIndice((i) => (i + 1) % GROSORES.length)
      else if (o.tipo === 'deshacer') pizarra?.deshacer()
      else if (o.tipo === 'fina') alternarFino()
    },
    [pizarra, alternarFino],
  )

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (editable(e.target)) return
      if (e.key === 'F2') {
        e.preventDefault()
        alternarAire()
        return
      }
      if (e.key === 'F4') {
        e.preventDefault()
        setBuscarFija((b) => !b)
        return
      }
      if (!aireActivo.current || e.ctrlKey || e.metaKey || e.altKey) return
      const tecla = e.key.toUpperCase()
      let usada = true
      if (e.key === 'Escape') cambiarMenu(null)
      else if (tecla === 'Z') alternarFino()
      else if (tecla >= '1' && tecla <= String(COLORES.length)) setColorIndice(Number(tecla) - 1)
      else if (tecla === 'G') setGrosorIndice((i) => (i + 1) % GROSORES.length)
      else {
        const h = HERRAMIENTAS.find((x) => x.tecla === tecla)
        if (h) setHerramienta(h.id)
        else usada = false
      }
      // Que Excalidraw no interprete la tecla como su propio atajo.
      if (usada) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('keydown', alTeclear, true)
    return () => window.removeEventListener('keydown', alTeclear, true)
  }, [alternarAire, alternarFino, cambiarMenu])

  // ---------- Hojas del cuaderno ----------
  const versionGuardada = useRef(-1)
  const temporizador = useRef<number | undefined>(undefined)

  const guardarAhora = useCallback(() => {
    window.clearTimeout(temporizador.current)
    if (!api) return
    const c = cuaderno.current
    c.hojas[c.actual] = { ...c.hojas[c.actual], elementos: api.getSceneElements(), archivos: api.getFiles() }
    guardarCuaderno(c)
  }, [api])

  const alCambiar = useCallback(
    (elementos: readonly ExcalidrawElement[], estadoApp: AppState) => {
      // La hoja de cuaderno se ve a través del lienzo de Excalidraw: su fondo debe ser transparente.
      if (estadoApp.viewBackgroundColor !== 'transparent') {
        api?.updateScene({ appState: { viewBackgroundColor: 'transparent' }, captureUpdate: CaptureUpdateAction.NEVER })
      }
      const esLapiz = estadoApp.activeTool.type === 'freedraw'
      setLapizRaton((antes) => (antes === esLapiz ? antes : esLapiz))
      const marcados = Object.values(estadoApp.selectedElementIds).some(Boolean)
      setHaySeleccion((antes) => (antes === marcados ? antes : marcados))
      const v = getSceneVersion(elementos)
      if (v !== versionGuardada.current) {
        versionGuardada.current = v
        window.clearTimeout(temporizador.current)
        temporizador.current = window.setTimeout(guardarAhora, 800)
      }
    },
    [api, guardarAhora],
  )

  useEffect(() => {
    const alOcultar = () => document.visibilityState === 'hidden' && guardarAhora()
    window.addEventListener('beforeunload', guardarAhora)
    document.addEventListener('visibilitychange', alOcultar)
    return () => {
      window.removeEventListener('beforeunload', guardarAhora)
      document.removeEventListener('visibilitychange', alOcultar)
    }
  }, [guardarAhora])

  const irAHoja = useCallback(
    (i: number) => {
      const c = cuaderno.current
      if (!api || i < 0 || i >= c.hojas.length || i === c.actual) return
      guardarAhora()
      c.actual = i
      api.addFiles(Object.values(c.hojas[i].archivos ?? {}))
      api.updateScene({
        elements: restoreElements(c.hojas[i].elementos, null),
        appState: { scrollX: 0, scrollY: 0 },
        captureUpdate: CaptureUpdateAction.NEVER,
      })
      api.history.clear() // deshacer no debe traer trazos de otra hoja
      setHoja(i)
      setFondoEstado(c.hojas[i].fondo)
      guardarCuaderno(c)
    },
    [api, guardarAhora],
  )

  const nuevaHoja = useCallback(() => {
    const c = cuaderno.current
    c.hojas.push(hojaNueva(c.hojas[c.actual].fondo))
    setTotalHojas(c.hojas.length)
    irAHoja(c.hojas.length - 1)
  }, [irAHoja])

  const setFondo = useCallback((f: Fondo) => {
    const c = cuaderno.current
    c.hojas[c.actual] = { ...c.hojas[c.actual], fondo: f }
    guardarCuaderno(c)
    setFondoEstado(f)
  }, [])

  // Solo en desarrollo: acceso desde la consola del navegador para pruebas.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __inkair: { api, pizarra, dedo, seguidor, alDetectar } })
  }, [api, pizarra, dedo, alDetectar])

  const cerrarAyuda = () => {
    localStorage.setItem(CLAVE_AYUDA, '1')
    setAyuda(false)
  }

  return (
    <div className="inkair">
      <HojaCuaderno api={api} fondo={fondo} />
      <div className="lienzo">
        <Excalidraw
          excalidrawAPI={setApi}
          langCode="es-ES"
          handleKeyboardGlobally
          onChange={alCambiar}
          initialData={{
            elements: inicial.elementos,
            files: inicial.archivos,
            appState: { viewBackgroundColor: 'transparent', currentItemRoughness: 0 },
          }}
          UIOptions={{ canvasActions: { changeViewBackgroundColor: false, toggleTheme: false } }}
        />
      </div>

      {modoAire && api && pizarra && (
        <CapaAire
          api={api}
          pizarra={pizarra}
          dedo={dedo}
          herramienta={herramienta}
          colorIndice={colorIndice}
          grosorIndice={grosorIndice}
          elegir={elegir}
          cambiarColor={cambiarColor}
          menu={menu}
          setMenu={cambiarMenu}
          fino={fino}
          sinIconoLapiz={manoActiva}
        />
      )}

      <ManoLapiz
        activa={manoActiva}
        modoAire={modoAire}
        lapizAire={herramienta === 'lapiz' && !menu}
        lapizRaton={lapizRaton}
        dedo={dedo}
      />

      <BurbujaCamara ref={videoRef} visible={caraVisible && estado.tipo === 'lista'} punta={puntaCamara} />

      <Barra
        modoAire={modoAire}
        alternarAire={alternarAire}
        fino={!!fino}
        alternarFino={alternarFino}
        estado={estado}
        herramienta={herramienta}
        colorIndice={colorIndice}
        grosorIndice={grosorIndice}
        fondo={fondo}
        setFondo={setFondo}
        hoja={hoja}
        totalHojas={totalHojas}
        irAHoja={irAHoja}
        nuevaHoja={nuevaHoja}
        haySeleccion={haySeleccion}
        convertirLatex={() => {
          const sel = pizarra?.seleccion()
          if (sel) setFormula(sel)
        }}
        caraVisible={caraVisible}
        alternarCara={() => setCaraVisible((v) => !v)}
        abrirAyuda={() => setAyuda(true)}
        abrirFijas={() => setBuscarFija((b) => !b)}
        navidad={navidad}
        alternarNavidad={() =>
          setNavidad((v) => {
            localStorage.setItem(CLAVE_NAVIDAD, v ? '0' : '1')
            return !v
          })
        }
        manoActiva={manoActiva}
        alternarMano={() =>
          setManoActiva((v) => {
            localStorage.setItem(CLAVE_MANO, v ? '0' : '1')
            return !v
          })
        }
      />

      <PanelFijas abierto={buscarFija} cerrar={() => setBuscarFija(false)} pizarra={pizarra} />

      {navidad && <TrineoNavidad />}
      <Letrero />

      {ayuda && <Ayuda cerrar={cerrarAyuda} />}
      {formula && pizarra && <DialogoLatex pizarra={pizarra} seleccion={formula} cerrar={() => setFormula(null)} />}
    </div>
  )
}
