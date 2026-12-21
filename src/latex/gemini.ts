// Reconocimiento de escritura matemática a mano con Gemini (imagen → LaTeX).
// La imagen va directo del navegador del profesor a Google con SU clave; Inkair no tiene servidor.

const CLAVE = 'inkair.claveGemini'
export const MODELO_GEMINI = 'gemini-flash-latest'
export const URL_CLAVE = 'https://aistudio.google.com/apikey'

export const leerClave = () => localStorage.getItem(CLAVE) ?? ''
export const guardarClave = (c: string) =>
  c.trim() ? localStorage.setItem(CLAVE, c.trim()) : localStorage.removeItem(CLAVE)

const INSTRUCCION = `Transcribe to LaTeX the handwritten mathematics or physics in this image.
Rules:
- Reply with ONLY the LaTeX code: no $ or \\[ \\] delimiters, no markdown, no explanation.
- A single line: plain LaTeX, without any environment.
- Several lines: wrap them in \\begin{aligned} ... \\end{aligned}, one line per row separated by \\\\, aligned at the = sign with &.
- Words (usually Spanish) go inside \\text{...}.
- Use standard notation: \\cdot for products, \\theta, \\alpha..., subscripts and superscripts, \\vec{F} only if an arrow is drawn above the letter, \\frac for fractions.
- Transcribe exactly what is written; do not solve, simplify or correct it.`

function limpiar(texto: string): string {
  let t = texto.trim()
  t = t.replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '')
  t = t.replace(/^\$\$?|\$\$?$/g, '').replace(/^\\\[|\\\]$/g, '')
  // aligned con una sola fila: se deja como fórmula simple.
  const unaFila = t.match(/^\\begin\{aligned\}([\s\S]*)\\end\{aligned\}$/)
  if (unaFila && !unaFila[1].includes('\\\\')) t = unaFila[1].replace(/&/g, '')
  return t.trim()
}

async function aBase64(blob: Blob): Promise<string> {
  const datos = await new Promise<string>((ok, mal) => {
    const lector = new FileReader()
    lector.onload = () => ok(lector.result as string)
    lector.onerror = () => mal(lector.error)
    lector.readAsDataURL(blob)
  })
  return datos.slice(datos.indexOf(',') + 1)
}

/** Intentos en orden: si Google está saturado (503) se reintenta y luego se usa un modelo más liviano. */
const INTENTOS = [MODELO_GEMINI, MODELO_GEMINI, 'gemini-flash-lite-latest']
const ESPERA_MAXIMA_MS = 45_000

class Reintentable extends Error {}

async function pedir(modelo: string, cuerpo: string, clave: string, señal?: AbortSignal): Promise<string> {
  const tiempo = AbortSignal.timeout(ESPERA_MAXIMA_MS)
  let r: Response
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      signal: señal ? AbortSignal.any([señal, tiempo]) : tiempo,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: cuerpo,
    })
  } catch (e) {
    if (señal?.aborted) throw e
    if (tiempo.aborted) throw new Reintentable('Gemini tardó demasiado en responder.')
    throw new Error('Sin conexión con Gemini. Revisa tu internet.')
  }
  if (!r.ok) {
    const detalle = await r.text().catch(() => '')
    if (r.status === 400 && /API key|API_KEY/i.test(detalle)) throw new Error('La clave de Gemini no es válida.')
    if (r.status === 403) throw new Error('La clave de Gemini no tiene permiso para este modelo.')
    if (r.status === 429) throw new Error('Llegaste al límite gratuito de Gemini. Espera un minuto y vuelve a intentar.')
    if (r.status >= 500 || r.status === 404) throw new Reintentable(`Gemini no está disponible ahora (${r.status}).`)
    throw new Error(`Gemini respondió con un error (${r.status}).`)
  }
  const datos = await r.json()
  return (datos?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : (p.text ?? '')))
    .join('')
}

export async function reconocerLatex(imagen: Blob, clave: string, señal?: AbortSignal): Promise<string> {
  const cuerpo = JSON.stringify({
    contents: [{ parts: [{ text: INSTRUCCION }, { inline_data: { mime_type: 'image/png', data: await aBase64(imagen) } }] }],
    generationConfig: { temperature: 0 },
  })
  let ultimo: Error = new Error('Gemini no está disponible ahora.')
  for (const [i, modelo] of INTENTOS.entries()) {
    if (i > 0) await new Promise((ok) => setTimeout(ok, 1500))
    try {
      const latex = limpiar(await pedir(modelo, cuerpo, clave, señal))
      if (!latex) throw new Error('Gemini no reconoció ninguna fórmula. Prueba seleccionando solo lo escrito.')
      return latex
    } catch (e) {
      if (!(e instanceof Reintentable)) throw e
      ultimo = e
    }
  }
  throw new Error(`${ultimo.message} Vuelve a intentar en un momento.`)
}
