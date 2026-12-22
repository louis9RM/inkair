# Software de terceros

Inkair usa estas librerías sin modificarlas (se instalan con `npm install`):

| Componente | Versión | Licencia | Uso |
|---|---|---|---|
| [@excalidraw/excalidraw](https://github.com/excalidraw/excalidraw) | 0.18.1 | MIT | Pizarra |
| [@mediapipe/tasks-vision](https://github.com/google-ai-edge/mediapipe) | 1.5.0 | Apache-2.0 | Seguimiento de la mano (WebAssembly) |
| [perfect-freehand](https://github.com/steveruizok/perfect-freehand) | 1.2.0 | MIT | Trazo en vivo |
| [fractional-indexing](https://github.com/rocicorp/fractional-indexing) | 3.2.0 | CC0-1.0 | Orden de los elementos en la hoja |
| [mathjax-full](https://github.com/mathjax/MathJax-src) | 3.2.2 | Apache-2.0 | Fórmulas LaTeX → SVG |
| [React](https://react.dev) | 19 | MIT | Interfaz |
| [three.js](https://threejs.org) | 0.188.0 | MIT | Trineo de Papá Noel en 3D |

Archivo incluido en el repositorio:

- `public/models/hand_landmarker.task`: modelo **MediaPipe Hand Landmarker** (float16) de Google,
  licencia Apache-2.0, descargado de
  `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task`.

- `public/navidad/trineo.glb`: «[Santa´s sleigh (WIP)](https://sketchfab.com/3d-models/83d87df1b937)»
  de **UlissesVinicios**, licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Cambio: Papá Noel se sienta en el trineo y el conjunto se anima al volar.

El filtro One Euro (`src/mano/filtroOneEuro.ts`) es una implementación propia del algoritmo de
Casiez, Roussel y Vogel (CHI 2012).

Servicio externo opcional: **Gemini API** de Google, solo al pulsar «∑ LaTeX» y con la clave del
propio profesor. Se envía la imagen de lo seleccionado; nada más sale del navegador.
