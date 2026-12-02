import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { AdaptiveDpr } from '@react-three/drei'
import Rink from './Rink.jsx'
import Bowl from './Bowl.jsx'
import Seats from './Seats.jsx'
import Scoreboard from './Scoreboard.jsx'
import CameraRig from './CameraRig.jsx'

function Lights() {
  return (
    <>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#dfe8ff', '#1a1f2b', 0.8]} />
      <directionalLight position={[20, 60, 30]} intensity={1.3} />
      <directionalLight position={[-30, 40, -20]} intensity={0.5} />
      {/* прожекторы над льдом */}
      {[-18, 0, 18].map((x) => (
        <pointLight key={x} position={[x, 24, 0]} intensity={260} distance={70} decay={1.6} color="#f4f8ff" />
      ))}
    </>
  )
}

export default function Arena({
  sectors,
  tiers,
  items,
  selectedId,
  mineIds,
  activeSectorId,
  mode,
  view,
  onSelect,
  onHover,
  title,
}) {
  return (
    <Canvas
      camera={{ position: [0, 74, 62], fov: 50, near: 0.1, far: 600 }}
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => onHover?.(null)}
    >
      <color attach="background" args={['#0a0f1c']} />
      <fog attach="fog" args={['#0a0f1c', 120, 260]} />
      <Lights />
      <Suspense fallback={null}>
        <Rink />
        <Bowl sectors={sectors} tiers={tiers} />
        <Seats
          items={items}
          selectedId={selectedId}
          mineIds={mineIds}
          activeSectorId={activeSectorId}
          interactive={mode !== 'seat'}
          onSelect={onSelect}
          onHover={onHover}
        />
        <Scoreboard title={title} />
      </Suspense>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#0e1320" roughness={1} />
      </mesh>
      <CameraRig mode={mode} view={view} />
      <AdaptiveDpr pixelated={false} />
    </Canvas>
  )
}
