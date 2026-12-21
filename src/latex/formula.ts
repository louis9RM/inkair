// Prepara una fórmula para la hoja: SVG con el color y el tamaño finales, como data URL.

export interface FormulaLista {
  dataURL: string
  ancho: number
  alto: number
}

let modulo: Promise<typeof import('./mathjax')> | null = null
/** MathJax pesa ~2 MB: se carga la primera vez que se usa. */
export const cargarMathJax = () => (modulo ??= import('./mathjax'))

const aDataURL = (svg: string) => {
  const bytes = new TextEncoder().encode(svg)
  let binario = ''
  bytes.forEach((b) => (binario += String.fromCharCode(b)))
  return `data:image/svg+xml;base64,${btoa(binario)}`
}

/**
 * @param caja Tamaño de lo escrito a mano: la fórmula se ajusta dentro, sin deformarse.
 */
export async function prepararFormula(latex: string, color: string, caja: { ancho: number; alto: number }) {
  const { texASvg } = await cargarMathJax()
  const r = texASvg(latex)
  if (r.error || !r.anchoEx || !r.altoEx) return { error: r.error ?? 'Fórmula vacía' as string, formula: null }
  // Píxeles por "ex": que quepa en la caja, sin letra menor a ~14 px ni mayor a ~90 px.
  const pxPorEx = Math.min(45, Math.max(7, Math.min(caja.ancho / r.anchoEx, caja.alto / r.altoEx)))
  const ancho = r.anchoEx * pxPorEx
  const alto = r.altoEx * pxPorEx
  const svg = r.svg
    .replace(/width="[\d.]+ex"/, `width="${ancho.toFixed(1)}"`)
    .replace(/height="[\d.]+ex"/, `height="${alto.toFixed(1)}"`)
    .replace(/currentColor/g, color)
  const conXmlns = svg.includes('xmlns="http://www.w3.org/2000/svg"') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  if (new DOMParser().parseFromString(conXmlns, 'image/svg+xml').querySelector('parsererror')) {
    return { error: 'No se pudo dibujar la fórmula', formula: null }
  }
  const formula: FormulaLista = { dataURL: aDataURL(conXmlns), ancho, alto }
  return { error: null, formula }
}
