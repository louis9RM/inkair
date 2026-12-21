// LaTeX → SVG con MathJax (Apache-2.0). Se carga solo al usar "Convertir a LaTeX".
// El SVG es autónomo (sin fuentes externas): se puede guardar como imagen en la hoja.

import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js'
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js'
import { TeX } from 'mathjax-full/js/input/tex.js'
import { mathjax } from 'mathjax-full/js/mathjax.js'
import { SVG } from 'mathjax-full/js/output/svg.js'

const adaptador = liteAdaptor()
RegisterHTMLHandler(adaptador)

// Sin 'html' (enlaces y estilos dentro de la fórmula) ni carga dinámica de extensiones.
const paquetes = AllPackages.filter((p) => !['html', 'require', 'autoload'].includes(p))

const documento = mathjax.document('', {
  InputJax: new TeX({ packages: paquetes }),
  OutputJax: new SVG({ fontCache: 'none' }),
})

export interface SvgFormula {
  svg: string
  /** Tamaño en unidades "ex" de MathJax. */
  anchoEx: number
  altoEx: number
  error: string | null
}

export function texASvg(latex: string): SvgFormula {
  const nodo = documento.convert(latex, { display: true })
  const html = adaptador.outerHTML(nodo)
  const svg = html.match(/<svg[\s\S]*<\/svg>/)?.[0] ?? ''
  const error = html.includes('data-mjx-error') ? (html.match(/data-mjx-error="([^"]*)"/)?.[1] ?? 'LaTeX no válido') : null
  const anchoEx = parseFloat(svg.match(/width="([\d.]+)ex"/)?.[1] ?? '0')
  const altoEx = parseFloat(svg.match(/height="([\d.]+)ex"/)?.[1] ?? '0')
  return { svg, anchoEx, altoEx, error }
}

/** Fórmula dentro de un texto (modo en línea): SVG que se alinea con la letra. */
export function texEnLinea(latex: string): string {
  const nodo = documento.convert(latex, { display: false })
  const html = adaptador.outerHTML(nodo)
  if (html.includes('data-mjx-error')) return ''
  return html.match(/<svg[\s\S]*<\/svg>/)?.[0] ?? ''
}
