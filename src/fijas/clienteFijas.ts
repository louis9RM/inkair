// Pide fijas al servidor de fijas (en esta PC o en la PC del profesor por Tailscale).

export interface Fija {
  universidad: string
  curso: string
  tema: string
  enunciado: string
  alternativas: Record<'A' | 'B' | 'C' | 'D' | 'E', string>
  figura: string // SVG; vacío si la pregunta no tiene figura
  segundos: number
}

const CLAVE = 'inkair.servidorFijas'
export const servidorFijas = () => localStorage.getItem(CLAVE) || 'http://localhost:8790'
export const guardarServidor = (url: string) => localStorage.setItem(CLAVE, url.trim().replace(/\/$/, ''))

export async function pedirFija(consulta: string): Promise<Fija> {
  let r: Response
  try {
    r = await fetch(`${servidorFijas()}/fija`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consulta }),
      signal: AbortSignal.timeout(420_000) // el modelo local puede tardar varios minutos,
    })
  } catch {
    throw new Error(`No hay conexión con el servidor de fijas (${servidorFijas()}). ¿Está prendido?`)
  }
  const datos = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(datos.detail || `Error ${r.status}`)
  return datos as Fija
}
