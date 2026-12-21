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
