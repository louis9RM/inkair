// Menú circular que se abre junto al dedo (clic derecho). Se apunta con el dedo y se elige
// con clic izquierdo. Anillo interior: colores de física. Anillo exterior: herramientas.

import { COLORES, GROSORES, HERRAMIENTAS, type Herramienta } from '../pizarra/estilos'

export type OpcionMenu =
  | { tipo: 'herramienta'; id: Herramienta }
  | { tipo: 'color'; indice: number }
  | { tipo: 'grosor' }
  | { tipo: 'deshacer' }
  | { tipo: 'fina' }
  | { tipo: 'cerrar' }

const R_CENTRO = 42
const R_INTERIOR = 112
const R_EXTERIOR = 186
export const RADIO_MENU = R_EXTERIOR

type Sector = { opcion: OpcionMenu; icono: string; texto: string; color?: string }

const EXTERIOR: Sector[] = [
  ...HERRAMIENTAS.map((h) => ({ opcion: { tipo: 'herramienta', id: h.id } as OpcionMenu, icono: h.icono, texto: h.nombre })),
  { opcion: { tipo: 'grosor' }, icono: '≡', texto: 'Grosor' },
  { opcion: { tipo: 'fina' }, icono: '🔍', texto: 'Fina' },
  { opcion: { tipo: 'deshacer' }, icono: '↶', texto: 'Deshacer' },
]

const INTERIOR: Sector[] = COLORES.map((c, i) => ({
  opcion: { tipo: 'color', indice: i },
  icono: '●',
  texto: c.nombre,
  color: c.hex,
}))

/** Ángulo 0 arriba, creciendo en sentido horario; devuelve el sector de un anillo de n. */
function sectorEn(dx: number, dy: number, n: number): number {
  const angulo = (Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI)
  const paso = (2 * Math.PI) / n
  return Math.floor(((angulo + paso / 2) % (2 * Math.PI)) / paso)
}

/** Qué opción queda bajo el dedo, según su distancia y ángulo respecto al centro del menú. */
export function opcionEn(dx: number, dy: number): OpcionMenu | null {
  const d = Math.hypot(dx, dy)
  if (d < R_CENTRO) return { tipo: 'cerrar' }
  if (d < R_INTERIOR) return INTERIOR[sectorEn(dx, dy, INTERIOR.length)].opcion
  if (d < R_EXTERIOR + 30) return EXTERIOR[sectorEn(dx, dy, EXTERIOR.length)].opcion
  return null
}

const igual = (a: OpcionMenu | null, b: OpcionMenu) =>
  !!a &&
  a.tipo === b.tipo &&
  (a.tipo !== 'herramienta' || a.id === (b as typeof a).id) &&
  (a.tipo !== 'color' || a.indice === (b as typeof a).indice)

function arco(r1: number, r2: number, i: number, n: number): string {
  const paso = (2 * Math.PI) / n
  const a0 = i * paso - paso / 2 - Math.PI / 2
  const a1 = a0 + paso
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
  return `M ${p(r1, a0)} L ${p(r2, a0)} A ${r2} ${r2} 0 0 1 ${p(r2, a1)} L ${p(r1, a1)} A ${r1} ${r1} 0 0 0 ${p(r1, a0)} Z`
}

function centroSector(r: number, i: number, n: number) {
  const a = i * ((2 * Math.PI) / n) - Math.PI / 2
  return { x: r * Math.cos(a), y: r * Math.sin(a) }
}

interface Props {
  x: number
  y: number
  apuntada: OpcionMenu | null
  herramienta: Herramienta
  colorIndice: number
  grosorIndice: number
  fino: boolean
}

export function MenuCircular({ x, y, apuntada, herramienta, colorIndice, grosorIndice, fino }: Props) {
  const anillo = (sectores: Sector[], r1: number, r2: number) =>
    sectores.map((s, i) => {
      const c = centroSector((r1 + r2) / 2, i, sectores.length)
      const actual =
        (s.opcion.tipo === 'herramienta' && s.opcion.id === herramienta) ||
        (s.opcion.tipo === 'color' && s.opcion.indice === colorIndice) ||
        (s.opcion.tipo === 'fina' && fino)
      const texto = s.opcion.tipo === 'grosor' ? GROSORES[grosorIndice].nombre : s.texto
      return (
        <g key={i} className={`sector${igual(apuntada, s.opcion) ? ' apuntado' : ''}${actual ? ' actual' : ''}`}>
          <path d={arco(r1, r2, i, sectores.length)} />
          <text x={c.x} y={c.y - 5} className="icono" style={s.color ? { fill: s.color } : undefined}>
            {s.icono}
          </text>
          <text x={c.x} y={c.y + 14} className="texto">
            {texto}
          </text>
        </g>
      )
    })

  const t = R_EXTERIOR + 4
  return (
    <svg className="menu-circular" style={{ left: x - t, top: y - t }} width={t * 2} height={t * 2} viewBox={`${-t} ${-t} ${t * 2} ${t * 2}`}>
      {anillo(EXTERIOR, R_INTERIOR + 4, R_EXTERIOR)}
      {anillo(INTERIOR, R_CENTRO + 4, R_INTERIOR)}
      <g className={`sector centro${apuntada?.tipo === 'cerrar' ? ' apuntado' : ''}`}>
        <circle r={R_CENTRO} />
        <text y={5} className="texto">
          Cerrar
        </text>
      </g>
    </svg>
  )
}
