// Letrero electrónico inferior con los escudos de las universidades del Perú.
// Recorre en bucle continuo; se pausa al pasar el mouse.

import universidades from './universidades.json'

export interface Universidad {
  sigla: string
  nombre: string
  tipo: 'publica' | 'privada'
  sede: string
  escudo: string
}

const BASE = import.meta.env.BASE_URL
const lista = universidades as Universidad[]

function Item({ u }: { u: Universidad }) {
  return (
    <span className="letrero-item" title={`${u.nombre} · ${u.sede}`}>
      <span className="medalla">
        <img src={`${BASE}${u.escudo}`} alt="" loading="lazy" draggable={false} />
      </span>
      <span className="sigla">{u.sigla}</span>
    </span>
  )
}

export function Letrero() {
  // La pista se duplica para que el desplazamiento de -50 % sea un bucle sin salto.
  return (
    <div className="letrero" aria-label="Universidades del Perú">
      <div className="letrero-etiqueta">
        FIJAS
        <small>ADMISIÓN</small>
      </div>
      <div className="letrero-mascara">
        <div className="letrero-pista" style={{ animationDuration: `${lista.length * 2.4}s` }}>
          {[0, 1].map((copia) => (
            <span key={copia} className="letrero-copia" aria-hidden={copia === 1}>
              {lista.map((u) => (
                <Item key={`${copia}-${u.sigla}-${u.nombre}`} u={u} />
              ))}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
