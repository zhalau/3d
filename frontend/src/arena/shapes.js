import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RINK } from './layout.js'

const CORNER_STEPS = 16

// Точки контура вокруг льда, отодвинутого на offset метров.
// Контур собран из четырёх дуг по углам (прямые участки между ними получаются сами).
// Для любого offset точки идут в одном и том же порядке, поэтому контуры
// разных отступов можно соединять «лесенкой» из четырёхугольников.
function contour(offset) {
  const a = RINK.halfW - RINK.r
  const b = RINK.halfH - RINK.r
  const r = RINK.r + offset
  const corners = [
    [a, b, Math.PI / 2],
    [a, -b, 0],
    [-a, -b, -Math.PI / 2],
    [-a, b, -Math.PI],
  ]
  const pts = []
  for (const [cx, cz, start] of corners) {
    for (let i = 0; i <= CORNER_STEPS; i++) {
      const phi = start - (i / CORNER_STEPS) * (Math.PI / 2)
      pts.push([cx + r * Math.cos(phi), cz + r * Math.sin(phi)])
    }
  }
  return pts
}

// Собираем треугольник так, чтобы его лицевая сторона смотрела в нужную сторону.
function pushTri(out, p1, p2, p3, facing) {
  const ux = p2[0] - p1[0],
    uy = p2[1] - p1[1],
    uz = p2[2] - p1[2]
  const vx = p3[0] - p1[0],
    vy = p3[1] - p1[1],
    vz = p3[2] - p1[2]
  const nx = uy * vz - uz * vy
  const ny = uz * vx - ux * vz
  const nz = ux * vy - uy * vx
  const ok = nx * facing[0] + ny * facing[1] + nz * facing[2] >= 0
  out.push(...p1, ...(ok ? p2 : p3), ...(ok ? p3 : p2))
}

function toGeometry(positions) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

// Лёд: веер треугольников из центра (контур выпуклый, так что это надёжно).
export function iceGeometry() {
  const pts = contour(0)
  const out = []
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i]
    const [x2, z2] = pts[(i + 1) % pts.length]
    pushTri(out, [0, 0, 0], [x1, 0, z1], [x2, 0, z2], [0, 1, 0])
  }
  return toGeometry(out)
}

// Кольцо вокруг льда между двумя отступами высотой height (от y = 0).
// Из таких колец собраны борта, ступени трибун и внешняя стена.
export function ringBlock(innerOffset, outerOffset, height) {
  const inner = contour(innerOffset)
  const outer = contour(outerOffset)
  const n = inner.length
  const out = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const [ix1, iz1] = inner[i]
    const [ix2, iz2] = inner[j]
    const [ox1, oz1] = outer[i]
    const [ox2, oz2] = outer[j]
    // верх
    pushTri(out, [ix1, height, iz1], [ox1, height, oz1], [ox2, height, oz2], [0, 1, 0])
    pushTri(out, [ix1, height, iz1], [ox2, height, oz2], [ix2, height, iz2], [0, 1, 0])
    // внешняя стенка смотрит наружу, внутренняя к центру
    const outN = [(ox1 + ox2) / 2 - (ix1 + ix2) / 2, 0, (oz1 + oz2) / 2 - (iz1 + iz2) / 2]
    const inN = [-outN[0], 0, -outN[2]]
    pushTri(out, [ox1, 0, oz1], [ox2, 0, oz2], [ox2, height, oz2], outN)
    pushTri(out, [ox1, 0, oz1], [ox2, height, oz2], [ox1, height, oz1], outN)
    pushTri(out, [ix1, 0, iz1], [ix2, height, iz2], [ix2, 0, iz2], inN)
    pushTri(out, [ix1, 0, iz1], [ix1, height, iz1], [ix2, height, iz2], inN)
  }
  return toGeometry(out)
}

// Кресло: сиденье, спинка и ножка. Смотрит в +Z.
export function seatGeometry() {
  const base = new THREE.BoxGeometry(0.48, 0.08, 0.42)
  base.translate(0, 0.42, 0.03)
  const back = new THREE.BoxGeometry(0.48, 0.44, 0.06)
  back.translate(0, 0.66, -0.19)
  const leg = new THREE.BoxGeometry(0.12, 0.38, 0.12)
  leg.translate(0, 0.19, 0)
  const merged = mergeGeometries([base, back, leg])
  base.dispose()
  back.dispose()
  leg.dispose()
  return merged
}
