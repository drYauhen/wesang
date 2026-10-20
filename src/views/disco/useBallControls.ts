import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type RefObject } from 'react'
import { MathUtils, PerspectiveCamera, Quaternion, Vector2, Vector3, type Group } from 'three'

const X_AXIS = new Vector3(1, 0, 0)
const Y_AXIS = new Vector3(0, 1, 0)
const AUTO_AXIS = new Vector3(0.25, 1, 0.1).normalize()
const AUTO_SPEED = 0.25 // rad/s
const INERTIA_DAMPING = 2.5 // 1/s
const PAUSE_DAMPING = 10 // 1/s, stops inertia quickly while hovering a tile
/** Below this (rad/s) motion is snapped to a full stop. */
const STOP_SPEED = 0.005
const ZOOM_MIN = 2.4
const ZOOM_MAX = 9
const BALL_RADIUS = 1
/** Share of the visible half-size the ball fills by default. */
const FIT_FRACTION = 0.62
/** A pause longer than this before release means "no fling". */
const FLING_WINDOW_MS = 80

export interface BallControlsOptions {
  /** Slow auto-rotation when idle. */
  auto: boolean
  /** Stop smoothly (e.g. while a tile is hovered). */
  paused: boolean
}

/**
 * Free rotation of `group` in any direction: drag rotates around the camera
 * axes (no poles, unlike OrbitControls), with inertia. Wheel / pinch zooms.
 * Returns a ref that is true while the user is dragging.
 */
export function useBallControls(group: RefObject<Group | null>, { auto, paused }: BallControlsOptions) {
  const gl = useThree((state) => state.gl)
  // Three.js objects are mutated imperatively; read them via get() when used.
  const get = useThree((state) => state.get)
  const isDragging = useRef(false)
  const velocity = useRef(new Vector2()) // rad/s: x around Y axis, y around X axis
  const autoSpeed = useRef(0)
  const aspect = useThree((state) => state.size.width / state.size.height)

  // Fit the ball to the stage: on narrow (portrait) stages move the camera back.
  useEffect(() => {
    const { camera } = get()
    if (!(camera instanceof PerspectiveCamera)) return
    const halfFov = MathUtils.degToRad(camera.fov / 2)
    const fitWidth = BALL_RADIUS / (FIT_FRACTION * Math.tan(halfFov) * aspect)
    const fitHeight = BALL_RADIUS / (FIT_FRACTION * Math.tan(halfFov))
    camera.position.z = MathUtils.clamp(Math.max(fitWidth, fitHeight), ZOOM_MIN, ZOOM_MAX)
  }, [get, aspect])

  useEffect(() => {
    const element = gl.domElement
    const pointers = new Map<number, { x: number; y: number }>()
    const q = new Quaternion()
    let lastMoveTime = 0
    let pinchDistance: number | null = null

    const rotate = (aroundY: number, aroundX: number) => {
      const ball = group.current
      if (!ball) return
      ball.quaternion.premultiply(q.setFromAxisAngle(Y_AXIS, aroundY))
      ball.quaternion.premultiply(q.setFromAxisAngle(X_AXIS, aroundX))
    }

    const zoom = (factor: number) => {
      const { camera } = get()
      camera.position.z = MathUtils.clamp(camera.position.z * factor, ZOOM_MIN, ZOOM_MAX)
    }

    const currentPinchDistance = () => {
      const [a, b] = [...pointers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }

    const onPointerDown = (event: PointerEvent) => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 1) {
        isDragging.current = false
        velocity.current.set(0, 0)
        lastMoveTime = performance.now()
      } else if (pointers.size === 2) {
        pinchDistance = currentPinchDistance()
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      const pointer = pointers.get(event.pointerId)
      if (!pointer) return
      const dx = event.clientX - pointer.x
      const dy = event.clientY - pointer.y
      pointer.x = event.clientX
      pointer.y = event.clientY

      if (pointers.size === 2 && pinchDistance) {
        const distance = currentPinchDistance()
        zoom(pinchDistance / distance)
        pinchDistance = distance
        return
      }

      if (!isDragging.current && Math.hypot(dx, dy) < 1) return
      isDragging.current = true

      // Dragging across the full canvas height turns the ball by ~180°.
      const radiansPerPixel = Math.PI / element.clientHeight
      const aroundY = dx * radiansPerPixel
      const aroundX = dy * radiansPerPixel
      rotate(aroundY, aroundX)

      const now = performance.now()
      const dt = Math.max((now - lastMoveTime) / 1000, 1 / 240)
      lastMoveTime = now
      velocity.current.lerp(new Vector2(aroundY / dt, aroundX / dt), 0.5)
    }

    const onPointerUp = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId)) return
      if (pointers.size < 2) pinchDistance = null
      if (pointers.size === 0) {
        if (performance.now() - lastMoveTime > FLING_WINDOW_MS) velocity.current.set(0, 0)
        // Let R3F's click handler see the drag state of this gesture first.
        requestAnimationFrame(() => {
          isDragging.current = false
        })
      }
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      zoom(Math.exp(event.deltaY * 0.001))
    }

    element.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      element.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      element.removeEventListener('wheel', onWheel)
    }
  }, [gl, get, group])

  const q = useRef(new Quaternion())

  useFrame((_, delta) => {
    const ball = group.current
    if (!ball || isDragging.current) return

    const v = velocity.current
    if (v.lengthSq() < STOP_SPEED ** 2) v.set(0, 0)
    else {
      ball.quaternion.premultiply(q.current.setFromAxisAngle(Y_AXIS, v.x * delta))
      ball.quaternion.premultiply(q.current.setFromAxisAngle(X_AXIS, v.y * delta))
      v.multiplyScalar(Math.exp(-delta * (paused ? PAUSE_DAMPING : INERTIA_DAMPING)))
    }

    const target = auto && !paused ? AUTO_SPEED : 0
    autoSpeed.current = MathUtils.damp(autoSpeed.current, target, 4, delta)
    if (target === 0 && autoSpeed.current < STOP_SPEED) autoSpeed.current = 0
    if (autoSpeed.current > 0) {
      ball.quaternion.premultiply(q.current.setFromAxisAngle(AUTO_AXIS, autoSpeed.current * delta))
    }
  })

  return isDragging
}
