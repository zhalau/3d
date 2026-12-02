import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SEAT_PITCH, occupiedSpans, perimeter, pointOnRing, ringAt, ringDistance, rowGeometry } from './layout.js'
import { ringBlock, seatGeometry } from './shapes.js'

const AISLE_EVERY = 15 // каждые 15 м вдоль ряда лестница
const STEP_COLORS = ['#2b3344', '#252c3b']

// Ступени трибун: каждый ряд это кольцо своей высоты.
function Steps({ tiers }) {
  const blocks = useMemo(() => {
    const { lower, upper } = tiers
    const list = []
    // невысокая стенка между бортами и первым рядом
    list.push({ geo: ringBlock(0.24, lower.offset0, 1.25), color: '#1d2330' })
    for (const tier of [lower, upper]) {
      for (let k = 0; k < tier.rows; k++) {
        const inner = tier.offset0 + k * tier.rowDepth
        list.push({
          geo: ringBlock(inner, inner + tier.rowDepth, tier.height0 + k * tier.rise),
          color: STEP_COLORS[k % 2],
        })
      }
    }
    // проход между ярусами
    const lowerEnd = lower.offset0 + lower.rows * lower.rowDepth
    list.push({
      geo: ringBlock(lowerEnd, upper.offset0, lower.height0 + lower.rows * lower.rise),
      color: '#20283a',
    })
    // внешняя стена
    const upperEnd = upper.offset0 + upper.rows * upper.rowDepth
    list.push({
      geo: ringBlock(upperEnd, upperEnd + 1.2, upper.height0 + upper.rows * upper.rise + 4),
      color: '#151a26',
    })
    return list
  }, [tiers])

  useLayoutEffect(() => () => blocks.forEach((b) => b.geo.dispose()), [blocks])

  return blocks.map((b, i) => (
    <mesh key={i} geometry={b.geo}>
      <meshStandardMaterial color={b.color} roughness={0.95} />
    </mesh>
  ))
}

// Декоративные кресла, которыми заполнена остальная арена.
// Купить их нельзя, они просто делают трибуны похожими на настоящие.
function FillerSeats({ sectors, tiers }) {
  const ref = useRef()
  const geometry = useMemo(() => seatGeometry(), [])

  const transforms = useMemo(() => {
    const out = []
    for (const tierName of ['lower', 'upper']) {
      const tier = tiers[tierName]
      for (let k = 0; k < tier.rows; k++) {
        const { offset, floor } = rowGeometry(tier, k)
        const ring = ringAt(offset)
        const P = perimeter(ring)
        const spans = occupiedSpans(sectors, tiers, tierName, k)
        for (let s = SEAT_PITCH / 2; s < P; s += SEAT_PITCH) {
          if (s % AISLE_EVERY < 1.0) continue
          if (spans.some((sp) => ringDistance(s, sp.center, P) < sp.half)) continue
          const p = pointOnRing(ring, s)
          out.push([p.x, floor, p.z, Math.atan2(-p.nx, -p.nz)])
        }
      }
    }
    return out
  }, [sectors, tiers])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    transforms.forEach(([x, y, z, rot], i) => {
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, rot, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [transforms])

  useLayoutEffect(() => () => geometry.dispose(), [geometry])

  return (
    <instancedMesh
      key={transforms.length}
      ref={ref}
      args={[geometry, undefined, transforms.length]}
      raycast={() => null}
      frustumCulled={false}
    >
      <meshStandardMaterial color="#3b4458" roughness={0.8} />
    </instancedMesh>
  )
}

export default function Bowl({ sectors, tiers }) {
  return (
    <group>
      <Steps tiers={tiers} />
      <FillerSeats sectors={sectors} tiers={tiers} />
    </group>
  )
}
