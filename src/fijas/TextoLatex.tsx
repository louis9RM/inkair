// Texto con matemática en línea entre $...$ (MathJax, se carga la primera vez).

import { useEffect, useState } from 'react'
import { cargarMathJax } from '../latex/formula'

const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function TextoLatex({ texto, className }: { texto: string; className?: string }) {
  const [html, setHtml] = useState(() => escapar(texto.replace(/\$/g, '')))
  useEffect(() => {
    let vivo = true
    cargarMathJax().then(({ texEnLinea }) => {
      // El modelo a veces olvida los $ en las alternativas (12\sqrt{3}): si hay LaTeX suelto, se trata como fórmula.
      const t = !texto.includes('$') && /\\[a-zA-Z]+|\^|_\{/.test(texto) ? `$${texto}$` : texto
      const partes = t.split(/(\$[^$]+\$)/g).map((p) => {
        if (p.length > 2 && p.startsWith('$') && p.endsWith('$')) {
          const svg = texEnLinea(p.slice(1, -1))
          return svg || escapar(p)
        }
        return escapar(p)
      })
      if (vivo) setHtml(partes.join(''))
    })
    return () => {
      vivo = false
    }
  }, [texto])
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
}
