// Zona de escritura: la parte del cuadro de la cámara que se estira a toda la pantalla.
// Así el profesor llega a las esquinas de la hoja sin estirar el brazo fuera de la cámara.
// Coordenadas normalizadas 0–1 sobre la imagen ya en espejo (como un espejo real).

export const ZONA = { izquierda: 0.15, derecha: 0.85, arriba: 0.1, abajo: 0.75 }

const limitar = (v: number) => Math.min(1, Math.max(0, v))

/** Punto normalizado de la cámara (en espejo) → píxeles de la ventana. */
export function camaraAPantalla(nx: number, ny: number, ancho: number, alto: number) {
  const u = limitar((nx - ZONA.izquierda) / (ZONA.derecha - ZONA.izquierda))
  const v = limitar((ny - ZONA.arriba) / (ZONA.abajo - ZONA.arriba))
  return { x: u * ancho, y: v * alto }
}

// ---------- Escritura fina ----------
// Toda la zona de escritura de la cámara se dibuja dentro de un recuadro más pequeño que la
// pantalla. La mano se mueve igual de grande (cómodo para el brazo), pero las letras salen de
// tamaño normal y el temblor de la mano se reduce en la misma proporción.

export const ESCALA_FINA = 0.4

export type Recuadro = { x: number; y: number; ancho: number; alto: number }

/**
 * Crea el recuadro de modo que el punto donde está el dedo quede en el mismo lugar:
 * al activar la escritura fina el cursor no salta.
 */
export function recuadroEn(dedo: { x: number; y: number }, ancho: number, alto: number): Recuadro {
  const w = ancho * ESCALA_FINA
  const h = alto * ESCALA_FINA
  return { x: dedo.x - (dedo.x / ancho) * w, y: dedo.y - (dedo.y / alto) * h, ancho: w, alto: h }
}

/** Punto de pantalla completa → punto dentro del recuadro. */
export function aRecuadro(p: { x: number; y: number }, r: Recuadro, ancho: number, alto: number) {
  return { x: r.x + (p.x / ancho) * r.ancho, y: r.y + (p.y / alto) * r.alto }
}

/** Alto del letrero inferior (igual a --alto-letrero en index.css). */
export const ALTO_LETRERO = 128

/** Área donde se escribe: toda la ventana menos el letrero de abajo. */
export const areaPizarra = () => ({ ancho: window.innerWidth, alto: Math.max(1, window.innerHeight - ALTO_LETRERO) })
