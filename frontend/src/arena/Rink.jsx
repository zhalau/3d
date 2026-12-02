import { useMemo } from 'react'
import * as THREE from 'three'
import { RINK } from './layout.js'
import { iceGeometry, ringBlock } from './shapes.js'

const RED = '#d62839'
const BLUE = '#1f5fd6'
const LINE_Y = 0.012

// Половина ширины льда в точке x (на закруглениях лёд уже).
function halfWidthAt(x) {
  const a = RINK.halfW - RINK.r
  const b = RINK.halfH - RINK.r
  const dx = Math.abs(x) - a
  if (dx <= 0) return RINK.halfH
  return b + Math.sqrt(Math.max(0, RINK.r * RINK.r - dx * dx))
}

function Line({ x, width, color }) {
  const len = halfWidthAt(Math.abs(x) + width / 2) * 2
  return (
    <mesh position={[x, LINE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, len]} />
      <meshBasicMaterial color={color} />
    </mesh>
  )
}

function Circle({ x, z, radius, color, thickness = 0.06 }) {
  return (
    <mesh position={[x, LINE_Y, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius - thickness, radius, 64]} />
      <meshBasicMaterial color={color} />
    </mesh>
  )
}

function Dot({ x, z, radius = 0.32, color = RED }) {
  return (
    <mesh position={[x, LINE_Y + 0.001, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 32]} />
      <meshBasicMaterial color={color} />
    </mesh>
  )
}

function Goal({ x }) {
  const dir = Math.sign(x) // ворота стоят «спиной» к ближнему борту
  const postMat = useMemo(() => new THREE.MeshStandardMaterial({ color: RED, roughness: 0.4 }), [])
  return (
    <group position={[x, 0, 0]}>
      {/* вратарская */}
      <mesh position={[0, LINE_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, dir > 0 ? Math.PI / 2 : -Math.PI / 2]}>
        <circleGeometry args={[1.8, 40, 0, Math.PI]} />
        <meshBasicMaterial color="#7fb2ff" transparent opacity={0.55} />
      </mesh>
      {[-0.915, 0.915].map((z) => (
        <mesh key={z} position={[0, 0.61, z]} material={postMat}>
          <cylinderGeometry args={[0.03, 0.03, 1.22, 12]} />
        </mesh>
      ))}
      <mesh position={[0, 1.22, 0]} rotation={[Math.PI / 2, 0, 0]} material={postMat}>
        <cylinderGeometry args={[0.03, 0.03, 1.86, 12]} />
      </mesh>
      {/* сетка */}
      <mesh position={[dir * 0.5, 0.6, 0]}>
        <boxGeometry args={[1, 1.2, 1.83]} />
        <meshStandardMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  )
}

export default function Rink() {
  const ice = useMemo(() => iceGeometry(), [])
  const boards = useMemo(() => ringBlock(0, 0.22, 1.07), [])
  const boardCap = useMemo(() => ringBlock(0, 0.24, 0.06), [])
  const glass = useMemo(() => ringBlock(0.06, 0.1, 1.8), [])

  const faceoffs = [
    [-22, -7],
    [-22, 7],
    [22, -7],
    [22, 7],
  ]
  const neutralDots = [
    [-6, -7],
    [-6, 7],
    [6, -7],
    [6, 7],
  ]

  return (
    <group>
      <mesh geometry={ice} receiveShadow>
        <meshStandardMaterial color="#eef5fb" roughness={0.25} metalness={0.05} />
      </mesh>

      <Line x={0} width={0.3} color={RED} />
      <Line x={-7.6} width={0.3} color={BLUE} />
      <Line x={7.6} width={0.3} color={BLUE} />
      <Line x={-26} width={0.05} color={RED} />
      <Line x={26} width={0.05} color={RED} />

      <Circle x={0} z={0} radius={4.5} color={BLUE} />
      <Dot x={0} z={0} radius={0.15} color={BLUE} />
      {faceoffs.map(([x, z]) => (
        <group key={`${x}${z}`}>
          <Circle x={x} z={z} radius={4.5} color={RED} />
          <Dot x={x} z={z} />
        </group>
      ))}
      {neutralDots.map(([x, z]) => (
        <Dot key={`n${x}${z}`} x={x} z={z} />
      ))}

      <Goal x={-26} />
      <Goal x={26} />

      <mesh geometry={boards}>
        <meshStandardMaterial color="#f4f6fa" roughness={0.6} />
      </mesh>
      <mesh geometry={boardCap} position={[0, 1.07, 0]}>
        <meshStandardMaterial color="#f2c230" roughness={0.5} />
      </mesh>
      <mesh geometry={glass} position={[0, 1.13, 0]}>
        <meshStandardMaterial color="#bfe3ff" transparent opacity={0.1} roughness={0.05} depthWrite={false} />
      </mesh>
    </group>
  )
}
