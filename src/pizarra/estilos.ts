// Herramientas, colores y grosores de Inkair.

export type Herramienta = 'lapiz' | 'bloque' | 'flecha' | 'linea' | 'circulo' | 'borrador'

export const HERRAMIENTAS: { id: Herramienta; nombre: string; icono: string; tecla: string }[] = [
  { id: 'lapiz', nombre: 'Lápiz', icono: '✎', tecla: 'P' },
  { id: 'bloque', nombre: 'Bloque', icono: '▭', tecla: 'R' },
  { id: 'flecha', nombre: 'Flecha', icono: '➚', tecla: 'F' },
  { id: 'linea', nombre: 'Línea', icono: '╱', tecla: 'L' },
  { id: 'circulo', nombre: 'Círculo', icono: '◯', tecla: 'C' },
  { id: 'borrador', nombre: 'Borrador', icono: '⌫', tecla: 'E' },
]

export interface ColorTinta {
  hex: string
  nombre: string
}

/** Colores libres: el profesor los usa para lo que quiera. Orden de las teclas 1–6 y de la rueda. */
export const COLORES: ColorTinta[] = [
  { hex: '#1e1e1e', nombre: 'Negro' },
  { hex: '#e03131', nombre: 'Rojo' },
  { hex: '#1971c2', nombre: 'Azul' },
  { hex: '#2f9e44', nombre: 'Verde' },
  { hex: '#e8590c', nombre: 'Naranja' },
  { hex: '#9c36b5', nombre: 'Morado' },
]

/** Grosores en unidades de Excalidraw (strokeWidth 1, 2 y 4 son los suyos). */
export const GROSORES = [
  { valor: 1, nombre: 'Fino' },
  { valor: 2, nombre: 'Medio' },
  { valor: 4, nombre: 'Grueso' },
] as const

export type Fondo = 'cuadriculado' | 'rayado' | 'blanco'

export const FONDOS: { id: Fondo; nombre: string; icono: string }[] = [
  { id: 'cuadriculado', nombre: 'Cuadriculado', icono: '▦' },
  { id: 'rayado', nombre: 'Rayado', icono: '☰' },
  { id: 'blanco', nombre: 'Blanco', icono: '□' },
]

export interface Estilo {
  color: string
  grosor: number
}
