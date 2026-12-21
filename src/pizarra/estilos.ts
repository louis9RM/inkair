// Herramientas, colores y grosores de Inkair.
// Los colores tienen un significado fijo en física: el profesor elige "qué dibuja", no un tono.

export type Herramienta = 'lapiz' | 'bloque' | 'flecha' | 'linea' | 'circulo' | 'borrador'

export const HERRAMIENTAS: { id: Herramienta; nombre: string; icono: string; tecla: string }[] = [
  { id: 'lapiz', nombre: 'Lápiz', icono: '✎', tecla: 'P' },
  { id: 'bloque', nombre: 'Bloque', icono: '▭', tecla: 'R' },
  { id: 'flecha', nombre: 'Flecha', icono: '➚', tecla: 'F' },
  { id: 'linea', nombre: 'Línea', icono: '╱', tecla: 'L' },
  { id: 'circulo', nombre: 'Círculo', icono: '◯', tecla: 'C' },
  { id: 'borrador', nombre: 'Borrador', icono: '⌫', tecla: 'E' },
]

export interface ColorFisica {
  hex: string
  nombre: string
  uso: string
  /** Texto corto para el menú circular. */
  corto: string
}

/** Paleta con significado. El orden es el de las teclas 1–6 y el de la rueda del mouse. */
export const COLORES: ColorFisica[] = [
  { hex: '#1e1e1e', nombre: 'Negro', uso: 'Cuerpos y ejes', corto: 'Cuerpos' },
  { hex: '#e03131', nombre: 'Rojo', uso: 'Fuerzas', corto: 'Fuerzas' },
  { hex: '#1971c2', nombre: 'Azul', uso: 'Velocidad', corto: 'Velocidad' },
  { hex: '#2f9e44', nombre: 'Verde', uso: 'Aceleración', corto: 'Aceleración' },
  { hex: '#e8590c', nombre: 'Naranja', uso: 'Ángulos y medidas', corto: 'Ángulos' },
  { hex: '#9c36b5', nombre: 'Morado', uso: 'Resultado', corto: 'Resultado' },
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
