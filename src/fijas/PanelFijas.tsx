// Fijas: se escribe «unmsm geo», el servidor crea una pregunta nueva y aparece en un recuadro arriba.
// Solo la sigla, el curso, el enunciado, la figura y las alternativas.

import { useEffect, useRef, useState } from 'react'
import type { PizarraApi } from '../pizarra/pizarraApi'
import { guardarServidor, pedirFija, servidorFijas, type Fija } from './clienteFijas'
import { TextoLatex } from './TextoLatex'

type Estado = { tipo: 'nada' } | { tipo: 'creando'; consulta: string } | { tipo: 'lista'; fija: Fija } | { tipo: 'error'; mensaje: string }

interface Props {
  abierto: boolean
  cerrar: () => void
  pizarra: PizarraApi | null
}

const aDataURL = (svg: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`

export function PanelFijas({ abierto, cerrar, pizarra }: Props) {
  const [consulta, setConsulta] = useState('')
  const [estado, setEstado] = useState<Estado>({ tipo: 'nada' })
  const [segundos, setSegundos] = useState(0)
  const [minimizada, setMinimizada] = useState(false)
  const [figuraGrande, setFiguraGrande] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const ultima = useRef('')
  const turno = useRef(0)

  useEffect(() => {
    if (abierto) setTimeout(() => entrada.current?.focus(), 0)
  }, [abierto])

  useEffect(() => {
    if (estado.tipo !== 'creando') return
    const t0 = Date.now()
    setSegundos(0)
    const id = window.setInterval(() => setSegundos(Math.round((Date.now() - t0) / 1000)), 500)
    return () => window.clearInterval(id)
  }, [estado.tipo])

  const pedir = async (q: string) => {
    if (!q.trim()) return
    ultima.current = q
    const yo = ++turno.current
    setEstado({ tipo: 'creando', consulta: q })
    setMinimizada(false)
    setFiguraGrande(false)
    cerrar()
    try {
      const fija = await pedirFija(q)
      if (yo === turno.current) setEstado({ tipo: 'lista', fija })
    } catch (e) {
      if (yo === turno.current) setEstado({ tipo: 'error', mensaje: (e as Error).message })
    }
  }

  const arrastrar = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    const tarjeta = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect()
    const dx = e.clientX - tarjeta.left
    const dy = e.clientY - tarjeta.top
    const mover = (ev: PointerEvent) => setPos({ x: ev.clientX - dx, y: Math.max(0, ev.clientY - dy) })
    const soltar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  }

  const llevarFigura = (f: Fija) => {
    const img = new Image()
    img.onload = () => pizarra?.insertarImagen(aDataURL(f.figura), img.naturalWidth * 1.5, img.naturalHeight * 1.5)
    img.src = aDataURL(f.figura)
  }

  const cambiarServidor = () => {
    const url = window.prompt('Dirección del servidor de fijas (en la laptop: la IP de Tailscale de tu PC)', servidorFijas())
    if (url) guardarServidor(url)
  }

  const estiloPos = pos ? { left: pos.x, top: pos.y, right: 'auto' } : undefined

  return (
    <>
      {abierto && (
        <div className="fijas-buscador" onKeyDown={(e) => e.stopPropagation()}>
          <span>🎯</span>
          <input
            ref={entrada}
            value={consulta}
            placeholder="unmsm geo · san marcos física · decana trigo"
            onChange={(e) => setConsulta(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') pedir(consulta)
              if (e.key === 'Escape') cerrar()
            }}
          />
          <button onClick={() => pedir(consulta)}>Pedir fija</button>
        </div>
      )}

      {estado.tipo !== 'nada' && (
        <div className={`fija-tarjeta${minimizada ? ' minimizada' : ''}`} style={estiloPos}>
          <div className="fija-cabecera" onPointerDown={arrastrar}>
            <b>
              {estado.tipo === 'lista'
                ? `${estado.fija.universidad} · ${estado.fija.curso}`
                : estado.tipo === 'creando'
                  ? 'Creando fija…'
                  : 'Fija'}
            </b>
            <span className="fija-botones">
              {(estado.tipo === 'lista' || estado.tipo === 'error') && (
                <button title="Otra fija del mismo curso" onClick={() => pedir(ultima.current)}>
                  ↻
                </button>
              )}
              <button title={minimizada ? 'Mostrar' : 'Minimizar'} onClick={() => setMinimizada((m) => !m)}>
                {minimizada ? '▢' : '—'}
              </button>
              <button title="Cerrar" onClick={() => setEstado({ tipo: 'nada' })}>
                ✕
              </button>
            </span>
          </div>

          {!minimizada && estado.tipo === 'creando' && (
            <div className="fija-creando">
              <span className="fija-girando" /> {estado.consulta} · {segundos} s
            </div>
          )}

          {!minimizada && estado.tipo === 'error' && (
            <div className="fija-error">
              {estado.mensaje}
              <button onClick={cambiarServidor}>Cambiar servidor</button>
            </div>
          )}

          {!minimizada && estado.tipo === 'lista' && (
            <div className="fija-cuerpo">
              <div className={`fija-texto${estado.fija.figura ? ' con-figura' : ''}`}>
                <TextoLatex texto={estado.fija.enunciado} className="fija-enunciado" />
                {estado.fija.figura && (
                  <figure className={figuraGrande ? 'grande' : ''}>
                    <img
                      src={aDataURL(estado.fija.figura)}
                      alt="Figura"
                      title="Clic: ampliar"
                      onClick={() => setFiguraGrande((g) => !g)}
                    />
                    <button title="Llevar la figura a la hoja para trazar encima" onClick={() => llevarFigura(estado.fija)}>
                      ⤓ a la hoja
                    </button>
                  </figure>
                )}
              </div>
              <ol className="fija-alternativas">
                {(Object.entries(estado.fija.alternativas) as [string, string][]).map(([letra, texto]) => (
                  <li key={letra}>
                    <b>{letra})</b> <TextoLatex texto={texto} />
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </>
  )
}
