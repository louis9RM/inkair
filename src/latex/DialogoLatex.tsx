// Convertir lo escrito a mano en una fórmula LaTeX limpia.
// 1) Gemini lee la imagen de lo seleccionado  2) el profesor revisa o corrige el LaTeX
// 3) se reemplazan los trazos por la fórmula (o se edita una fórmula ya convertida).

import { useEffect, useRef, useState } from 'react'
import type { PizarraApi, Seleccion } from '../pizarra/pizarraApi'
import { prepararFormula, type FormulaLista } from './formula'
import { URL_CLAVE, guardarClave, leerClave, reconocerLatex } from './gemini'

type Fase = 'clave' | 'reconociendo' | 'editar' | 'error'

interface Props {
  pizarra: PizarraApi
  seleccion: Seleccion
  cerrar: () => void
}

export function DialogoLatex({ pizarra, seleccion, cerrar }: Props) {
  const editando = seleccion.latex !== null
  const [fase, setFase] = useState<Fase>(editando ? 'editar' : leerClave() ? 'reconociendo' : 'clave')
  const [clave, setClave] = useState(leerClave)
  const [latex, setLatex] = useState(seleccion.latex ?? '')
  const [mensaje, setMensaje] = useState('')
  const [vista, setVista] = useState<{ formula: FormulaLista | null; error: string | null }>({ formula: null, error: null })
  const cancelar = useRef<AbortController | null>(null)
  const caja = { ancho: Math.max(seleccion.ancho, 40), alto: Math.max(seleccion.alto, 24) }

  const reconocer = async () => {
    cancelar.current?.abort()
    const control = new AbortController()
    cancelar.current = control
    setFase('reconociendo')
    try {
      const imagen = await pizarra.imagenDeSeleccion(seleccion)
      const texto = await reconocerLatex(imagen, leerClave(), control.signal)
      setLatex(texto)
      setFase('editar')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setMensaje((e as Error).message)
      setFase('error')
    }
  }

  // Al abrir: reconocer de inmediato si ya hay clave.
  useEffect(() => {
    if (fase === 'reconociendo') void reconocer()
    return () => cancelar.current?.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Vista previa mientras se edita el LaTeX.
  useEffect(() => {
    if (fase !== 'editar') return
    let vigente = true
    const t = window.setTimeout(async () => {
      const r = await prepararFormula(latex, seleccion.color, caja)
      if (vigente) setVista(r)
    }, 150)
    return () => {
      vigente = false
      window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latex, fase])

  const insertar = async () => {
    const r = await prepararFormula(latex, seleccion.color, caja)
    if (!r.formula) {
      setVista(r)
      return
    }
    pizarra.reemplazarConFormula(seleccion, r.formula, latex, seleccion.color)
    cerrar()
  }

  const guardarYConvertir = () => {
    guardarClave(clave)
    if (clave.trim()) void reconocer()
  }

  return (
    <div className="ayuda-fondo" onMouseDown={cerrar}>
      <div
        className="ayuda dialogo-latex"
        role="dialog"
        aria-label="Convertir a LaTeX"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cerrar()
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && fase === 'editar') void insertar()
        }}
      >
        <h2>{editando ? 'Editar fórmula' : 'Convertir a LaTeX'}</h2>

        {fase === 'clave' && (
          <>
            <p>
              Para leer tu letra, Inkair usa la IA de Google (Gemini). Necesitas una <b>clave gratuita</b>: entra a{' '}
              <a href={URL_CLAVE} target="_blank" rel="noreferrer">
                Google AI Studio
              </a>
              , pulsa «Create API key» y pégala aquí.
            </p>
            <input
              className="campo"
              type="password"
              autoFocus
              placeholder="Clave de Gemini"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && guardarYConvertir()}
            />
            <p className="nota">
              La clave se guarda solo en este navegador. La imagen de lo que seleccionaste se envía a Google para
              reconocerla.
            </p>
            <div className="botones">
              <button onClick={guardarYConvertir} disabled={!clave.trim()}>
                Guardar y convertir
              </button>
              <button className="secundario" onClick={cerrar}>
                Cancelar
              </button>
            </div>
          </>
        )}

        {fase === 'reconociendo' && <p className="esperando">Leyendo lo que escribiste…</p>}

        {fase === 'error' && (
          <>
            <p className="error">{mensaje}</p>
            <div className="botones">
              <button onClick={() => void reconocer()}>Reintentar</button>
              <button className="secundario" onClick={() => setFase('clave')}>
                Cambiar clave
              </button>
              <button className="secundario" onClick={cerrar}>
                Cancelar
              </button>
            </div>
          </>
        )}

        {fase === 'editar' && (
          <>
            <div className="vista-formula">
              {vista.formula ? (
                <img src={vista.formula.dataURL} alt={latex} style={{ maxWidth: '100%', maxHeight: 220 }} />
              ) : (
                <span className="error">{vista.error ?? '…'}</span>
              )}
            </div>
            <label className="nota" htmlFor="latex">
              LaTeX (puedes corregirlo):
            </label>
            <textarea
              id="latex"
              className="campo"
              rows={3}
              autoFocus
              spellCheck={false}
              value={latex}
              onChange={(e) => setLatex(e.target.value)}
            />
            <div className="botones">
              <button onClick={() => void insertar()} disabled={!vista.formula}>
                {editando ? 'Actualizar' : 'Insertar'} <small>(Ctrl+Enter)</small>
              </button>
              {!editando && (
                <button className="secundario" onClick={() => void reconocer()}>
                  Volver a leer
                </button>
              )}
              <button className="secundario" onClick={cerrar}>
                Cancelar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
