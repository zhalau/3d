import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

// Текстура экрана табло рисуется на обычном canvas, без загрузки шрифтов из сети.
function makeScreenTexture(title, subtitle) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, '#0b2a6b')
  grad.addColorStop(1, '#06132e')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.font = 'bold 86px system-ui, sans-serif'
  ctx.fillText('BARYS', 256, 118)
  ctx.fillStyle = '#7fb2ff'
  ctx.font = '600 40px system-ui, sans-serif'
  ctx.fillText(subtitle || 'ASTANA', 256, 180)
  if (title) {
    ctx.fillStyle = '#f2c230'
    ctx.font = '600 26px system-ui, sans-serif'
    ctx.fillText(title.toUpperCase().slice(0, 32), 256, 228)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export default function Scoreboard({ height = 17, title, subtitle }) {
  const texture = useMemo(() => makeScreenTexture(title, subtitle), [title, subtitle])
  useEffect(() => () => texture.dispose(), [texture])

  const W = 7.2
  const H = 3.6
  const faces = [
    { pos: [0, 0, W / 2 + 0.02], rot: [0, 0, 0] },
    { pos: [0, 0, -W / 2 - 0.02], rot: [0, Math.PI, 0] },
    { pos: [W / 2 + 0.02, 0, 0], rot: [0, Math.PI / 2, 0] },
    { pos: [-W / 2 - 0.02, 0, 0], rot: [0, -Math.PI / 2, 0] },
  ]

  return (
    <group position={[0, height, 0]}>
      <mesh>
        <boxGeometry args={[W, H + 0.6, W]} />
        <meshStandardMaterial color="#0d1018" roughness={0.6} />
      </mesh>
      {faces.map((f, i) => (
        <mesh key={i} position={f.pos} rotation={f.rot}>
          <planeGeometry args={[W - 0.5, H - 0.2]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
      ))}
      {[H / 2 + 0.45, -H / 2 - 0.45].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[W + 0.3, 0.3, W + 0.3]} />
          <meshBasicMaterial color="#1e88ff" toneMapped={false} />
        </mesh>
      ))}
      {/* тросы к потолку */}
      {[
        [-2.5, -2.5],
        [2.5, -2.5],
        [-2.5, 2.5],
        [2.5, 2.5],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 9, z]}>
          <cylinderGeometry args={[0.03, 0.03, 16, 6]} />
          <meshBasicMaterial color="#3a4050" />
        </mesh>
      ))}
    </group>
  )
}
