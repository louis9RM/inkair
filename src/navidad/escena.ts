// Trineo de Papá Noel en 3D que vuela de ida y vuelta sobre el letrero (como la alpaca de Qaway).
// Modelo: «Santa´s sleigh (WIP)» de UlissesVinicios (Sketchfab, CC BY 4.0). Se carga solo si está activo.

import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// Partes de Papá Noel dentro del modelo (vienen de pie junto al trineo: se suben al asiento).
const PAPA_NOEL = ['base_animacao005', 'base_animacao004', 'BOOTS', 'Circle009', 'Circle008', 'Cube013', 'PERSONAGEM_CHIBI002']
const LARGO = 6.5 // largo del conjunto en unidades de escena
const VELOCIDAD = 2.6 // unidades por segundo

export function crearEscena(contenedor: HTMLElement, url: string): () => void {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * 1.5, 3))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  contenedor.appendChild(renderer.domElement)

  const escena = new THREE.Scene()
  const camara = new THREE.PerspectiveCamera(22, 1, 0.1, 100)
  camara.position.set(0, 0.9, 9)
  camara.lookAt(0, 0.9, 0)

  escena.add(new THREE.HemisphereLight(0xf2f6ff, 0x8a6a4a, 1.15))
  const sol = new THREE.DirectionalLight(0xfff1dc, 2.0)
  sol.position.set(3, 6, 5)
  escena.add(sol)
  const contraluz = new THREE.DirectionalLight(0xbfd6ff, 0.8)
  contraluz.position.set(-4, 3, -4)
  escena.add(contraluz)

  const viajero = new THREE.Group() // se desplaza en X
  const cuerpo = new THREE.Group() // gira según la dirección y se balancea
  viajero.add(cuerpo)
  escena.add(viajero)

  // Estela de estrellitas doradas.
  const MAX_CHISPAS = 140
  const posiciones = new Float32Array(MAX_CHISPAS * 3)
  const vidas = new Float32Array(MAX_CHISPAS)
  const geoChispas = new THREE.BufferGeometry()
  geoChispas.setAttribute('position', new THREE.BufferAttribute(posiciones, 3))
  const lienzo = document.createElement('canvas')
  lienzo.width = lienzo.height = 64
  const c2 = lienzo.getContext('2d')!
  const grad = c2.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,250,200,1)')
  grad.addColorStop(0.35, 'rgba(245,180,20,1)')
  grad.addColorStop(1, 'rgba(220,130,0,0)')
  c2.fillStyle = grad
  c2.fillRect(0, 0, 64, 64)
  const chispas = new THREE.Points(
    geoChispas,
    new THREE.PointsMaterial({
      size: 0.3,
      map: new THREE.CanvasTexture(lienzo),
      transparent: true,
      depthWrite: false,
    }),
  )
  escena.add(chispas)
  let siguienteChispa = 0
  const velChispas: THREE.Vector3[] = Array.from({ length: MAX_CHISPAS }, () => new THREE.Vector3())

  let modelo: THREE.Object3D | null = null
  let renos: THREE.Object3D[] = []
  let colaX = 0 // posición local (en el cuerpo) de la parte trasera del trineo
  let ancho = 1
  let alto = 1
  let rango = 6
  let x = -99
  let dir = 1
  let vivo = true

  const medir = () => {
    ancho = contenedor.clientWidth || 800
    alto = contenedor.clientHeight || 160
    renderer.setSize(ancho, alto, false)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    camara.aspect = ancho / alto
    camara.updateProjectionMatrix()
    const mitad = camara.position.z * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * camara.aspect
    rango = mitad + LARGO / 2 + 0.5 // entra y sale por completo de la pantalla
  }
  medir()
  const observador = new ResizeObserver(medir)
  observador.observe(contenedor)

  new GLTFLoader().load(url, (gltf) => {
    if (!vivo) return
    const m = gltf.scene
    m.rotation.y = Math.PI / 2 // el modelo mira hacia +Z; así mira hacia +X
    m.updateMatrixWorld(true)
    let caja = new THREE.Box3().setFromObject(m)
    const k = LARGO / caja.getSize(new THREE.Vector3()).x
    m.scale.setScalar(k)
    m.updateMatrixWorld(true)
    caja = new THREE.Box3().setFromObject(m)
    const centro = caja.getCenter(new THREE.Vector3())
    m.position.set(-centro.x, -caja.min.y, -centro.z)
    m.updateMatrixWorld(true)

    // Papá Noel: de pie al lado → sentado en el banco del trineo.
    const banco = m.getObjectByName('bench')
    const partes = PAPA_NOEL.map((n) => m.getObjectByName(n)).filter(Boolean) as THREE.Object3D[]
    if (banco && partes.length) {
      const cb = new THREE.Box3().setFromObject(banco)
      const cajaNoel = new THREE.Box3()
      partes.forEach((p) => cajaNoel.expandByObject(p))
      const destino = new THREE.Vector3(
        cb.getCenter(new THREE.Vector3()).x + 0.05,
        cb.min.y - 0.12, // las piernas quedan dentro del trineo
        cb.getCenter(new THREE.Vector3()).z,
      )
      const desde = new THREE.Vector3(cajaNoel.getCenter(new THREE.Vector3()).x, cajaNoel.min.y, cajaNoel.getCenter(new THREE.Vector3()).z)
      const delta = destino.sub(desde)
      partes.forEach((p) => {
        const w = p.getWorldPosition(new THREE.Vector3()).add(delta)
        p.position.copy(p.parent!.worldToLocal(w))
      })
    }

    // Materiales: texturas nítidas y algo de brillo en lo dorado.
    m.traverse((o) => {
      const malla = o as THREE.Mesh
      if (!malla.isMesh) return
      const mats = Array.isArray(malla.material) ? malla.material : [malla.material]
      mats.forEach((mat) => {
        const s = mat as THREE.MeshStandardMaterial
        if (s.map) s.map.anisotropy = renderer.capabilities.getMaxAnisotropy()
      })
    })

    // Renos: cada uno es un grupo «Circle…» del modelo (cuerpo); se agrupan por posición para mecerlos.
    const raiz = m.getObjectByName('RootNode')
    if (raiz) {
      const trineoX = new THREE.Box3().setFromObject(m.getObjectByName('sleigh')!).max.x
      renos = raiz.children.filter((h) => {
        if (PAPA_NOEL.includes(h.name) || ['skids', 'sleigh', 'bench', 'gift_package', 'lamps'].includes(h.name)) return false
        return new THREE.Box3().setFromObject(h).getCenter(new THREE.Vector3()).x > trineoX
      })
      renos.forEach((r) => (r.userData.y0 = r.position.y))
      colaX = new THREE.Box3().setFromObject(m.getObjectByName('sleigh')!).min.x
    }

    cuerpo.add(m)
    modelo = m
    x = -rango
  })

  let antes = performance.now()
  let t = 0
  let espera = 0
  const cuadro = () => {
    if (!vivo) return
    requestAnimationFrame(cuadro)
    if (document.hidden) return
    const ahora = performance.now()
    const dt = Math.min(0.05, (ahora - antes) / 1000)
    antes = ahora
    t += dt
    if (modelo) {
      if (espera > 0) {
        espera -= dt
        viajero.visible = false
      } else {
        viajero.visible = true
        x += dir * VELOCIDAD * dt
        if (Math.abs(x) > rango) {
          // Sale de la pantalla: pausa breve y vuelve en sentido contrario.
          dir = -dir
          x = -dir * rango
          espera = 2.5
        }
      }
      viajero.position.set(x, 0.55 + Math.sin(t * 1.6) * 0.12, 0)
      cuerpo.rotation.y = dir > 0 ? 0 : Math.PI
      cuerpo.rotation.z = Math.sin(t * 1.6 + 0.6) * 0.035 * dir // vaivén de vuelo
      // Galope en el aire: cada reno sube y baja con su propio ritmo.
      renos.forEach((r, i) => {
        r.position.y = r.userData.y0 + Math.sin(t * 7 + i * 0.9) * (0.06 / (modelo!.scale.x || 1))
      })
      // Estela desde la parte trasera del trineo.
      if (viajero.visible && t > siguienteChispa) {
        siguienteChispa = t + 0.03
        const i = Math.floor(Math.random() * MAX_CHISPAS)
        const cola = new THREE.Vector3(colaX, 0.35, 0).applyMatrix4(cuerpo.matrixWorld)
        posiciones.set([cola.x, cola.y + (Math.random() - 0.5) * 0.3, cola.z + (Math.random() - 0.5) * 0.4], i * 3)
        velChispas[i].set(-dir * (0.4 + Math.random() * 0.6), -0.25 - Math.random() * 0.3, 0)
        vidas[i] = 1.2 + Math.random() * 0.8
      }
      for (let i = 0; i < MAX_CHISPAS; i++) {
        if (vidas[i] <= 0) {
          posiciones[i * 3 + 1] = -99
          continue
        }
        vidas[i] -= dt
        posiciones[i * 3] += velChispas[i].x * dt
        posiciones[i * 3 + 1] += velChispas[i].y * dt
      }
      geoChispas.attributes.position.needsUpdate = true
    }
    renderer.render(escena, camara)
  }
  cuadro()

  return () => {
    vivo = false
    observador.disconnect()
    renderer.dispose()
    renderer.domElement.remove()
  }
}
