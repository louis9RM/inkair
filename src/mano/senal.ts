// Emisor mínimo de eventos: la posición del dedo llega ~30 veces por segundo y no debe
// pasar por el estado de React (re-renderizar toda la app en cada cuadro sería lento).

export class Senal<T> {
  private oyentes = new Set<(valor: T) => void>()
  emitir(valor: T) {
    this.oyentes.forEach((f) => f(valor))
  }
  escuchar(f: (valor: T) => void): () => void {
    this.oyentes.add(f)
    return () => {
      this.oyentes.delete(f)
    }
  }
}
