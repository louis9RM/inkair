// Filtro One Euro (Casiez, Roussel y Vogel, CHI 2012): quita el temblor cuando la mano va
// lenta y casi no agrega retraso cuando va rápida. Es el estándar para seguimiento de manos.

class FiltroPasaBajo {
  private previo: number | null = null
  filtrar(valor: number, alfa: number): number {
    this.previo = this.previo === null ? valor : alfa * valor + (1 - alfa) * this.previo
    return this.previo
  }
  reiniciar() {
    this.previo = null
  }
  get ultimo() {
    return this.previo
  }
}

const alfa = (corte: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * corte)
  return 1 / (1 + tau / dt)
}

export class FiltroOneEuro {
  private readonly x = new FiltroPasaBajo()
  private readonly dx = new FiltroPasaBajo()
  private tAnterior: number | null = null
  private readonly corteMin: number
  private readonly beta: number
  private readonly corteDerivada: number

  /**
   * @param corteMin  Hz. Más bajo = menos temblor en reposo (pero más retraso).
   * @param beta      Cuánto sube el corte con la velocidad. Más alto = menos retraso al moverse rápido.
   */
  constructor(corteMin = 2.0, beta = 0.01, corteDerivada = 1.0) {
    this.corteMin = corteMin
    this.beta = beta
    this.corteDerivada = corteDerivada
  }

  filtrar(valor: number, tiempoSeg: number): number {
    const anteriorX = this.x.ultimo
    if (this.tAnterior === null || anteriorX === null) {
      this.tAnterior = tiempoSeg
      this.dx.filtrar(0, 1)
      return this.x.filtrar(valor, 1)
    }
    const dt = Math.max(tiempoSeg - this.tAnterior, 1e-3)
    this.tAnterior = tiempoSeg
    const derivada = this.dx.filtrar((valor - anteriorX) / dt, alfa(this.corteDerivada, dt))
    const corte = this.corteMin + this.beta * Math.abs(derivada)
    return this.x.filtrar(valor, alfa(corte, dt))
  }

  reiniciar() {
    this.x.reiniciar()
    this.dx.reiniciar()
    this.tAnterior = null
  }
}

/** Filtro para un punto 2D (x e y por separado). */
export class FiltroPunto {
  private readonly fx: FiltroOneEuro
  private readonly fy: FiltroOneEuro
  constructor(corteMin?: number, beta?: number) {
    this.fx = new FiltroOneEuro(corteMin, beta)
    this.fy = new FiltroOneEuro(corteMin, beta)
  }
  filtrar(x: number, y: number, tiempoSeg: number) {
    return { x: this.fx.filtrar(x, tiempoSeg), y: this.fy.filtrar(y, tiempoSeg) }
  }
  reiniciar() {
    this.fx.reiniciar()
    this.fy.reiniciar()
  }
}
