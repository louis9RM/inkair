// Franja sobre el letrero donde vuela el trineo de Papá Noel. No recibe clics.

import { useEffect, useRef } from 'react'

export function TrineoNavidad() {
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let quitar: (() => void) | null = null
    let cancelado = false
    // three.js pesa: se carga aparte, solo cuando el trineo está activo.
    import('./escena').then(({ crearEscena }) => {
      if (!cancelado && caja.current) quitar = crearEscena(caja.current, `${import.meta.env.BASE_URL}navidad/trineo.glb`)
    })
    return () => {
      cancelado = true
      quitar?.()
    }
  }, [])
  return <div ref={caja} className="trineo-navidad" aria-hidden />
}
