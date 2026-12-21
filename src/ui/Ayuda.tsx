// Guía corta para el profesor. Se muestra la primera vez y con el botón "?".

import { COLORES, HERRAMIENTAS } from '../pizarra/estilos'

export function Ayuda({ cerrar }: { cerrar: () => void }) {
  return (
    <div className="ayuda-fondo" onMouseDown={cerrar}>
      <div className="ayuda" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Cómo se usa Inkair">
        <h2>Cómo escribir en el aire</h2>
        <ol>
          <li>
            Pulsa <b>✋ Escribir en el aire</b> (o <kbd>F2</kbd>) y permite el uso de la cámara.
          </li>
          <li>Levanta la mano frente a la cámara: la punta de tu dedo índice mueve el cursor.</li>
          <li>
            Con la otra mano en el mouse: <b>mantén el clic izquierdo</b> para escribir y suéltalo para levantar el lápiz.
          </li>
        </ol>
        <table>
          <tbody>
            <tr>
              <td>Rueda del mouse</td>
              <td>Cambiar de color</td>
            </tr>
            <tr>
              <td>Clic derecho</td>
              <td>Menú junto a tu dedo: apunta con el dedo y haz clic izquierdo</td>
            </tr>
            <tr>
              <td>
                <kbd>Z</kbd> Escritura fina
              </td>
              <td>
                Aparece un recuadro donde está tu dedo: mueves la mano igual de grande, pero las letras salen de tamaño
                normal y sin temblor. Pulsa <kbd>Z</kbd> otra vez para quitarlo y llévalo a otro lugar.
              </td>
            </tr>
            <tr>
              <td>
                <kbd>Ctrl</kbd>+<kbd>Z</kbd>
              </td>
              <td>Deshacer</td>
            </tr>
            <tr>
              <td>
                <kbd>1</kbd>–<kbd>6</kbd>
              </td>
              <td>
                {COLORES.map((c, i) => (
                  <span key={c.hex} className="color-ayuda">
                    <span className="punto" style={{ background: c.hex }} /> {i + 1} {c.nombre}
                  </span>
                ))}
              </td>
            </tr>
            <tr>
              <td>Teclas</td>
              <td>
                {HERRAMIENTAS.map((h) => (
                  <span key={h.id} className="color-ayuda">
                    <kbd>{h.tecla}</kbd> {h.nombre}
                  </span>
                ))}
                <span className="color-ayuda">
                  <kbd>G</kbd> Grosor
                </span>
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          <b>Bloque, flecha, línea y círculo:</b> clic donde empieza, mueve el dedo y suelta donde termina.
        </p>
        <p>
          <b>∑ LaTeX:</b> selecciona con el mouse lo que escribiste a mano y pulsa <b>∑ LaTeX</b>: se convierte en una
          fórmula limpia. Selecciona una fórmula y vuelve a pulsarlo para editarla. Usa una clave gratuita de Gemini.
        </p>
        <p>
          <b>✍️ Mano con lápiz:</b> al escribir con el lápiz aparece una mano que sostiene el lápiz; la punta marca dónde
          sale el trazo. Se quita o pone con el botón ✍️.
        </p>
        <p>
          <b>Para clases online:</b> en Zoom o Meet comparte esta pestaña. Tu cara aparece en la burbuja (📷), así que no
          necesitas activar la cámara en Zoom.
        </p>
        <p className="nota">
          Para mover, seleccionar o editar con el mouse, vuelve a pulsar <kbd>F2</kbd>. Tu video no sale de esta computadora
          y las hojas se guardan en este navegador.
        </p>
        <button onClick={cerrar}>Entendido</button>
      </div>
    </div>
  )
}
