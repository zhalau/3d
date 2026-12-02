import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { seatGeometry } from './shapes.js'

const BOOKED = new THREE.Color('#4b5163')
const MINE = new THREE.Color('#00e5ff')
const SELECTED = new THREE.Color('#ffffff')
const DIMMED = new THREE.Color('#1b2130')
const WHITE = new THREE.Color('#ffffff')

// Настоящие места из бэка. Одна InstancedMesh на все кресла, так быстрее,
// чем тысяча отдельных объектов. Цвет каждого кресла задаём через instanceColor.
export default function Seats({
  items, // [{ seat, sector, t }]
  selectedId,
  mineIds,
  activeSectorId,
  interactive,
  onSelect,
  onHover,
}) {
  const ref = useRef()
  const geometry = useMemo(() => seatGeometry(), [])
  const [hovered, setHovered] = useState(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    items.forEach(({ t }, i) => {
      dummy.position.set(t.x, t.y, t.z)
      dummy.rotation.set(0, t.rotY, 0)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    mesh.computeBoundingBox?.()
  }, [items])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const c = new THREE.Color()
    items.forEach(({ seat, sector }, i) => {
      if (seat.id === selectedId) c.copy(SELECTED)
      else if (mineIds?.has(seat.id)) c.copy(MINE)
      else if (seat.status !== 'available') c.copy(BOOKED)
      else c.set(sector.color || '#4da3ff')

      if (activeSectorId && sector.id !== activeSectorId && seat.id !== selectedId) c.lerp(DIMMED, 0.75)
      if (i === hovered && seat.id !== selectedId) c.lerp(WHITE, 0.45)
      mesh.setColorAt(i, c)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [items, selectedId, mineIds, activeSectorId, hovered])

  useEffect(() => {
    if (!interactive) setHovered(null)
  }, [interactive])

  useEffect(
    () => () => {
      document.body.style.cursor = ''
    },
    [],
  )

  useLayoutEffect(() => () => geometry.dispose(), [geometry])

  const handleMove = (e) => {
    if (!interactive) return
    e.stopPropagation()
    const i = e.instanceId
    if (i == null) return
    if (i !== hovered) setHovered(i)
    document.body.style.cursor = 'pointer'
    onHover?.(items[i], e.nativeEvent.clientX, e.nativeEvent.clientY)
  }

  const handleOut = () => {
    setHovered(null)
    document.body.style.cursor = ''
    onHover?.(null)
  }

  const handleClick = (e) => {
    if (!interactive) return
    e.stopPropagation()
    // клик, а не перетаскивание камеры
    if (e.delta > 6) return
    const item = items[e.instanceId]
    if (item) onSelect?.(item.seat)
  }

  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[geometry, undefined, items.length]}
      onPointerMove={handleMove}
      onPointerOut={handleOut}
      onClick={handleClick}
      frustumCulled={false}
    >
      <meshStandardMaterial roughness={0.55} metalness={0.05} />
    </instancedMesh>
  )
}
