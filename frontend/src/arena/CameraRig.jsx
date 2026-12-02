import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { CameraControls, CameraControlsImpl } from '@react-three/drei'

const { ACTION } = CameraControlsImpl

// Общий план подбираем под форму экрана: на широком смотрим с длинной трибуны,
// на телефоне с торца, чтобы длинная сторона арены шла вдоль экрана.
export function overviewFor(aspect) {
  const tanHalfFov = Math.tan((50 / 2) * (Math.PI / 180))
  if (aspect < 0.9) {
    const d = Math.max(105, 42 / (tanHalfFov * aspect))
    return { position: [d * 0.435, -2 + d * 0.9, 0], target: [0, -2, 0] }
  }
  const k = Math.max(1, 1.4 / aspect)
  return { position: [0, -4 + 78 * k, -6 + 68 * k], target: [0, -4, -6] }
}

// Две камеры в одной:
//   overview: крутишь арену вокруг центра, колёсико приближает, правая кнопка двигает;
//   seat:     камера стоит в глазах зрителя, тянешь мышкой и «вертишь головой».
// Для режима «с места» камера стоит в 8 см от точки, вокруг которой вращается,
// а скорости вращения отрицательные. Получается ощущение поворота головы.
export default function CameraRig({ mode, view }) {
  const ref = useRef()
  const aspectKey = useThree((state) => Math.round((state.size.width / Math.max(1, state.size.height)) * 10) / 10)
  const overview = useMemo(() => overviewFor(aspectKey), [aspectKey])

  useEffect(() => {
    const c = ref.current
    if (!c) return

    if (mode === 'seat' && view) {
      const [ex, ey, ez] = view.eye
      const [tx, ty, tz] = view.target
      const dx = tx - ex
      const dy = ty - ey
      const dz = tz - ez
      const len = Math.hypot(dx, dy, dz) || 1
      const k = 0.08 / len

      c.smoothTime = 0.55
      c.minDistance = 0
      c.maxDistance = 0.2
      c.minPolarAngle = 0.15
      c.maxPolarAngle = Math.PI - 0.15
      c.azimuthRotateSpeed = -0.35
      c.polarRotateSpeed = -0.35
      c.minZoom = 1
      c.maxZoom = 4
      c.mouseButtons.left = ACTION.ROTATE
      c.mouseButtons.right = ACTION.NONE
      c.mouseButtons.middle = ACTION.NONE
      c.mouseButtons.wheel = ACTION.ZOOM
      c.touches.one = ACTION.TOUCH_ROTATE
      c.touches.two = ACTION.TOUCH_ZOOM
      c.touches.three = ACTION.NONE
      c.zoomTo(1, false)
      c.setLookAt(ex, ey, ez, ex + dx * k, ey + dy * k, ez + dz * k, true)
    } else {
      c.smoothTime = 0.45
      c.azimuthRotateSpeed = 1
      c.polarRotateSpeed = 1
      c.minPolarAngle = 0.05
      c.maxPolarAngle = Math.PI / 2 - 0.06
      c.minZoom = 1
      c.maxZoom = 1
      c.mouseButtons.left = ACTION.ROTATE
      c.mouseButtons.right = ACTION.TRUCK
      c.mouseButtons.middle = ACTION.DOLLY
      c.mouseButtons.wheel = ACTION.DOLLY
      c.touches.one = ACTION.TOUCH_ROTATE
      c.touches.two = ACTION.TOUCH_DOLLY_TRUCK
      c.touches.three = ACTION.TOUCH_TRUCK
      c.zoomTo(1, true)
      c.minDistance = 12
      c.maxDistance = 260
      const [px, py, pz] = overview.position
      const [tx, ty, tz] = overview.target
      c.setLookAt(px, py, pz, tx, ty, tz, true)
    }
  }, [mode, view, overview])

  return <CameraControls ref={ref} makeDefault dollyToCursor={false} />
}
