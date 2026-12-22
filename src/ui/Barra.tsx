// Barra inferior de Inkair: modo aire, estado de la cámara, herramienta actual, fondo y hojas.

import { COLORES, FONDOS, GROSORES, HERRAMIENTAS, type Fondo, type Herramienta } from '../pizarra/estilos'

export type EstadoCamara =
  | { tipo: 'apagada' }
  | { tipo: 'cargando' }
  | { tipo: 'lista'; mano: boolean }
  | { tipo: 'error'; mensaje: string }

interface Props {
  modoAire: boolean
  alternarAire: () => void
  fino: boolean
  alternarFino: () => void
  estado: EstadoCamara
  herramienta: Herramienta
  colorIndice: number
  grosorIndice: number
  fondo: Fondo
  setFondo: (f: Fondo) => void
  hoja: number
  totalHojas: number
  irAHoja: (i: number) => void
  nuevaHoja: () => void
  haySeleccion: boolean
  convertirLatex: () => void
  caraVisible: boolean
  alternarCara: () => void
  abrirAyuda: () => void
  abrirFijas: () => void
  navidad: boolean
  alternarNavidad: () => void
  manoActiva: boolean
  alternarMano: () => void
}

function textoEstado(e: EstadoCamara): string {
  switch (e.tipo) {
    case 'apagada':
      return 'Cámara apagada'
    case 'cargando':
      return 'Abriendo cámara…'
    case 'lista':
      return e.mano ? 'Mano ✓' : 'Muestra tu mano'
    case 'error':
      return e.mensaje
  }
}

export function Barra(p: Props) {
  const h = HERRAMIENTAS.find((x) => x.id === p.herramienta)!
  const c = COLORES[p.colorIndice]
  return (
    <div className="barra" role="toolbar" aria-label="Inkair">
      <button className={`boton-aire${p.modoAire ? ' activo' : ''}`} onClick={p.alternarAire} title="Escribir en el aire (F2)">
        ✋ {p.modoAire ? 'En el aire' : 'Escribir en el aire'}
      </button>

      {(p.modoAire || p.estado.tipo === 'error') && (
        <span className={`estado estado-${p.estado.tipo}${p.estado.tipo === 'lista' && !p.estado.mano ? ' sin-mano' : ''}`}>
          {textoEstado(p.estado)}
        </span>
      )}
      {p.modoAire && (
        <>
          <span className="actual" title="Herramienta, color y grosor actuales (clic derecho: menú; rueda: color)">
            <span className="punto" style={{ background: c.hex }} />
            {h.icono} {h.nombre} · {c.nombre} · <small>{GROSORES[p.grosorIndice].nombre}</small>
          </span>
          <button className={p.fino ? 'activo' : ''} onClick={p.alternarFino} title="Escritura fina: letras de tamaño normal (Z)">
            🔍 Fina
          </button>
        </>
      )}

      <span className="separador" />
      <span className="grupo" aria-label="Fondo de la hoja">
        {FONDOS.map((f) => (
          <button key={f.id} className={p.fondo === f.id ? 'activo' : ''} onClick={() => p.setFondo(f.id)} title={f.nombre}>
            {f.icono}
          </button>
        ))}
      </span>

      <span className="separador" />
      <button
        onClick={p.convertirLatex}
        disabled={!p.haySeleccion}
        title={p.haySeleccion ? 'Convertir lo seleccionado en fórmula LaTeX' : 'Selecciona con el mouse lo escrito a mano'}
      >
        ∑ LaTeX
      </button>

      <button className="boton-fijas" onClick={p.abrirFijas} title="Pedir una fija (F4)">
        🎯 Fijas
      </button>

      <span className="separador" />
      <span className="grupo" aria-label="Hojas">
        <button onClick={() => p.irAHoja(p.hoja - 1)} disabled={p.hoja === 0} title="Hoja anterior">
          ◀
        </button>
        <span className="hoja">
          Hoja {p.hoja + 1}/{p.totalHojas}
        </span>
        <button onClick={() => p.irAHoja(p.hoja + 1)} disabled={p.hoja === p.totalHojas - 1} title="Hoja siguiente">
          ▶
        </button>
        <button onClick={p.nuevaHoja} title="Hoja nueva">
          ＋
        </button>
      </span>

      <span className="separador" />
      <button onClick={p.alternarNavidad} className={p.navidad ? 'activo' : ''} title="Trineo de Papá Noel">
        🎅
      </button>
      <button onClick={p.alternarMano} className={p.manoActiva ? 'activo' : ''} title="Mano con lápiz al escribir">
        ✍️
      </button>
      <button onClick={p.alternarCara} className={p.caraVisible ? 'activo' : ''} title="Mostrar u ocultar tu cara">
        📷
      </button>
      <button onClick={p.abrirAyuda} title="Cómo se usa">
        ?
      </button>
    </div>
  )
}
