import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  EARTH_RADIUS, MARKER_RADIUS, latLngToPosition, createEarthTexture,
  createStarfield, createAtmosphere, markerColor,
} from './globe-geometry'

export interface GlobePlace {
  id: string
  name: string
  city: string
  lng: number
  lat: number
  type: string
  visitCount: number
}

export interface TGlobeSceneDeps {
  places: () => GlobePlace[]
  emitFocus: (id: string) => void
  containerRef: Ref<HTMLDivElement | undefined>
  focusedPlace: Ref<GlobePlace | null>
  webglFailed: Ref<boolean>
}

/** Three.js 地球仪场景生命周期：初始化 / 标记 / 拾取 / 渲染循环 / 销毁 */
export function useGlobeScene(deps: TGlobeSceneDeps) {
  const { places, emitFocus, containerRef, focusedPlace, webglFailed } = deps

  let scene: THREE.Scene
  let camera: THREE.PerspectiveCamera
  let renderer: THREE.WebGLRenderer
  let controls: OrbitControls
  let earth: THREE.Mesh
  let markers: THREE.Mesh[] = []
  let labelSprites: THREE.Sprite[] = []
  let animFrameId: number
  let raycaster: THREE.Raycaster
  let mouse: THREE.Vector2

  function initScene() {
    const container = containerRef.value
    if (!container) return
    const w = container.clientWidth || 400
    const h = container.clientHeight || 400

    scene = new THREE.Scene()
    camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 200)
    camera.position.set(0, 3, 18)

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      webglFailed.value = true
      return
    }
    renderer.setSize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setClearColor(0x000000, 0)
    container.appendChild(renderer.domElement)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.rotateSpeed = 0.5
    controls.minDistance = 8
    controls.maxDistance = 30
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.8
    controls.enablePan = false

    scene.add(createStarfield())
    const texture = createEarthTexture()
    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 64, 64)
    const earthMat = new THREE.MeshPhongMaterial({ map: texture, specular: new THREE.Color(0x222244), shininess: 15 })
    earth = new THREE.Mesh(earthGeo, earthMat)
    scene.add(earth)
    scene.add(createAtmosphere())

    const ambient = new THREE.AmbientLight(0x334466, 0.6)
    scene.add(ambient)
    const sun = new THREE.DirectionalLight(0xffffff, 1.2)
    sun.position.set(10, 10, 10)
    scene.add(sun)
    const back = new THREE.DirectionalLight(0x4488ff, 0.3)
    back.position.set(-10, -5, -10)
    scene.add(back)

    raycaster = new THREE.Raycaster()
    mouse = new THREE.Vector2()

    renderer.domElement.addEventListener('click', onCanvasClick)
    window.addEventListener('resize', onResize)
    animate()
  }

  function updateMarkers() {
    for (const m of markers) {
      earth.remove(m)
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    }
    for (const s of labelSprites) {
      earth.remove(s)
      s.material.map?.dispose()
      ;(s.material as THREE.Material).dispose()
    }
    markers = []
    labelSprites = []

    for (const place of places()) {
      const pos = latLngToPosition(place.lat, place.lng, EARTH_RADIUS)
      const markerGeo = new THREE.SphereGeometry(MARKER_RADIUS * (1 + Math.min(place.visitCount, 5) * 0.15), 12, 12)
      const markerMat = new THREE.MeshBasicMaterial({ color: markerColor(place.type) })
      const marker = new THREE.Mesh(markerGeo, markerMat)
      marker.position.copy(pos)
      marker.userData = { placeId: place.id }
      earth.add(marker)
      markers.push(marker)

      const glowGeo = new THREE.SphereGeometry(MARKER_RADIUS * 2 * (1 + Math.min(place.visitCount, 5) * 0.15), 12, 12)
      const glowMat = new THREE.MeshBasicMaterial({ color: markerColor(place.type), transparent: true, opacity: 0.2 })
      const glow = new THREE.Mesh(glowGeo, glowMat)
      glow.position.copy(pos)
      earth.add(glow)
      markers.push(glow)
    }
  }

  function onCanvasClick(event: MouseEvent) {
    const rect = renderer.domElement.getBoundingClientRect()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(mouse, camera)
    const intersects = raycaster.intersectObjects(markers)
    if (intersects.length > 0) {
      const hit = intersects[0].object
      const placeId = hit.userData.placeId as string | undefined
      if (placeId) {
        const place = places().find(p => p.id === placeId)
        if (place) {
          focusedPlace.value = place
          emitFocus(placeId)
          return
        }
      }
    }
    focusedPlace.value = null
  }

  function onResize() {
    const container = containerRef.value
    if (!container) return
    const w = container.clientWidth
    const h = container.clientHeight
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }

  function animate() {
    animFrameId = requestAnimationFrame(animate)
    controls.update()
    renderer.render(scene, camera)
  }

  watch(() => places().length, () => { if (earth) updateMarkers() })
  onMounted(() => { initScene() })
  onBeforeUnmount(() => {
    cancelAnimationFrame(animFrameId)
    controls?.dispose()
    renderer?.dispose()
    window.removeEventListener('resize', onResize)
  })
}
