// Copia los archivos WebAssembly de MediaPipe a public/ para que la app funcione
// sin depender de un CDN (también sin internet). Se ejecuta antes de dev y build.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const origen = join(raiz, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const destino = join(raiz, 'public', 'mediapipe-wasm')
mkdirSync(destino, { recursive: true })
for (const archivo of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(join(origen, archivo), join(destino, archivo))
}
console.log('MediaPipe wasm copiado a public/mediapipe-wasm')
