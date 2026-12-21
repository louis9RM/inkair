# Inkair — escribe en el aire

Pizarra para enseñar **física y matemáticas** escribiendo **en el aire con el dedo** frente a la
cámara, sobre una hoja de cuaderno. Pensada para profesores de habla hispana que dan clases
online: reemplaza la tableta y el lápiz digital por la cámara de la laptop.

- La punta del **dedo índice** mueve el cursor; el **clic izquierdo del mouse** baja el lápiz.
- **Rueda del mouse**: cambia de color. **Clic derecho**: menú circular junto al dedo.
- Seis colores libres (negro, rojo, azul, verde, naranja y morado) para usar en lo que quieras.
- **Escritura fina** (`Z`): la mano se mueve grande y cómoda, las letras salen de tamaño normal.
- Figuras limpias: **bloque, flecha, línea y círculo** (clic donde empieza, suelta donde termina).
- **∑ LaTeX**: selecciona lo escrito a mano y se convierte en una fórmula limpia (reconocimiento con
  Gemini, dibujo con MathJax). La fórmula se puede volver a editar. Requiere una clave gratuita de
  [Google AI Studio](https://aistudio.google.com/apikey); se guarda solo en tu navegador.
- **✍️ Mano con lápiz**: al escribir aparece una mano que sostiene el lápiz (la punta marca el trazo); se quita con ✍️.
- Letrero inferior con los escudos de universidades del Perú.
- Hoja **cuadriculada, rayada o en blanco**, varias hojas, guardado automático en el navegador.
- Burbuja con la cara del profesor dentro de la pizarra, lista para compartir en Zoom o Meet.
- Todo corre en el navegador: **el video nunca sale de la computadora**.

## Probar en tu computadora

Requisitos: [Node.js 20.19 o superior](https://nodejs.org/) y Chrome o Edge.

### Ubuntu

```bash
git clone https://github.com/louis9RM/inkair.git
cd inkair
npm install
npm run dev
```

### Windows (PowerShell)

```powershell
git clone https://github.com/louis9RM/inkair.git
cd inkair
npm install
npm run dev
```

Abre en Chrome la dirección que aparece (por ejemplo `http://localhost:5173`), pulsa
**✋ Escribir en el aire** (o `F2`) y permite la cámara.

## Controles

| Control | Acción |
|---|---|
| Clic izquierdo (mantener) | Escribir / dibujar con la herramienta activa |
| Rueda del mouse | Cambiar de color |
| Clic derecho | Menú circular: apunta con el dedo y haz clic izquierdo |
| `F2` | Activar o desactivar la escritura en el aire |
| `1`–`6` | Negro, Rojo, Azul, Verde, Naranja, Morado |
| `P` `R` `F` `L` `C` `E` | Lápiz, Bloque, Flecha, Línea, Círculo, Borrador |
| `G` | Grosor (fino, medio, grueso) |
| `Z` | Escritura fina: recuadro donde la mano escribe letras de tamaño normal |
| `Ctrl+Z` | Deshacer |

Con la escritura en el aire desactivada, Inkair es un Excalidraw normal: el mouse selecciona,
mueve y edita lo escrito.

## Cómo está hecho

Inkair usa librerías probadas y solo agrega la capa nueva (escribir con el dedo):

| Pieza | Librería |
|---|---|
| Pizarra | [Excalidraw](https://github.com/excalidraw/excalidraw) |
| Seguimiento de la mano | [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) |
| Trazo con aspecto de tinta | [perfect-freehand](https://github.com/steveruizok/perfect-freehand) |
| Fórmulas LaTeX → SVG | [MathJax](https://github.com/mathjax/MathJax-src) |
| Letra a mano → LaTeX | [Gemini API](https://ai.google.dev/) (con la clave de cada profesor) |

```
src/
  mano/      cámara, MediaPipe, filtro One Euro (anti-temblor), zona de escritura
  aire/      capa del dedo: trazo en vivo, figuras, borrador, menú circular
  pizarra/   API de la pizarra (dibujar, borrar, leer la hoja), colores y hojas
  latex/     letra a mano → LaTeX (Gemini) y LaTeX → SVG (MathJax)
  ui/        hoja de cuaderno, burbuja de la cámara, barra y ayuda
```

`src/pizarra/pizarraApi.ts` es la única puerta para modificar la hoja. La usan las herramientas
del profesor y está preparada para que un agente inteligente la use como herramientas.

**Suavidad del trazo:** filtro One Euro sobre la posición del dedo → suavizado gaussiano centrado
→ interpolación Catmull-Rom → perfect-freehand con las mismas opciones que el lápiz de Excalidraw.

## Licencia

[MIT](LICENSE). Licencias de terceros en [TERCEROS.md](TERCEROS.md).
