// Геометрия арены. Всё в метрах, центр льда в (0, 0, 0).
// Ось X идёт вдоль площадки (60 м), ось Z поперёк (30 м), Y вверх.
//
// Пока модели от кента нет, арена строится из кода: каждый ряд трибуны это
// «скруглённый прямоугольник» вокруг льда, отодвинутый на offset метров от бортов.
// Позиция места = точка на этом контуре + высота ряда.
// Когда появится .glb из Blender, менять надо только SECTOR_LAYOUT и TIERS,
// чтобы места совпали с моделью.

export const RINK = { halfW: 30, halfH: 15, r: 8.5 }

export const SEAT_PITCH = 0.62 // расстояние между креслами в ряду
export const AISLE = 1.2 // проход между секторами
export const EYE_HEIGHT = 1.15 // глаза сидящего человека над полом ряда

// Ярусы трибун. Верхний ярус считается от нижнего автоматически.
const LOWER = { offset0: 2.4, rowDepth: 0.85, height0: 1.6, rise: 0.42, rows: 8 }
const UPPER_BASE = { rowDepth: 0.9, rise: 0.58, rows: 10, concourse: 2.8, step: 1.9 }

// Где стоит каждый сектор из бэка.
// anchor: точка на контуре (0 = южная трибуна по центру, 0.25 = восточный торец,
//         0.5 = северная трибуна, 0.75 = западный торец)
// shift:  сдвиг вдоль трибуны в метрах (минус = левее, если смотреть на лёд)
export const SECTOR_LAYOUT = {
  'VIP Center': { tier: 'lower', anchor: 0, shift: 0 },
  'Lower A': { tier: 'lower', anchor: 0, shift: -11 },
  'Lower C': { tier: 'lower', anchor: 0, shift: 11 },
  'Lower B': { tier: 'lower', anchor: 0.5, shift: 0 },
  'Fan Zone': { tier: 'lower', anchor: 0.75, shift: 0 },
  'Upper A': { tier: 'upper', anchor: 0, shift: -8 },
  'Upper B': { tier: 'upper', anchor: 0.5, shift: 0 },
  'Upper C': { tier: 'upper', anchor: 0.25, shift: 0 },
}

// Если бэк вернёт сектор, которого нет в SECTOR_LAYOUT, ставим его в углы верхнего яруса.
const FALLBACK_ANCHORS = [0.125, 0.375, 0.625, 0.875, 0.06, 0.31, 0.56, 0.81]

export function ringAt(offset) {
  return { halfW: RINK.halfW + offset, halfH: RINK.halfH + offset, r: RINK.r + offset }
}

export function perimeter({ halfW, halfH, r }) {
  return 4 * (halfW - r) + 4 * (halfH - r) + 2 * Math.PI * r
}

// Точка на контуре по длине дуги s (от центра южной трибуны, по часовой, если смотреть сверху).
// Возвращает координаты и нормаль наружу.
export function pointOnRing(ring, s) {
  const { halfW, halfH, r } = ring
  const a = halfW - r
  const b = halfH - r
  const q = (Math.PI * r) / 2
  const P = perimeter(ring)
  let u = ((s % P) + P) % P

  const arc = (cx, cz, phi) => {
    const c = Math.cos(phi)
    const sn = Math.sin(phi)
    return { x: cx + r * c, z: cz + r * sn, nx: c, nz: sn }
  }

  const segments = [
    [a, (t) => ({ x: t, z: halfH, nx: 0, nz: 1 })],
    [q, (t) => arc(a, b, Math.PI / 2 - t / r)],
    [2 * b, (t) => ({ x: halfW, z: b - t, nx: 1, nz: 0 })],
    [q, (t) => arc(a, -b, -t / r)],
    [2 * a, (t) => ({ x: a - t, z: -halfH, nx: 0, nz: -1 })],
    [q, (t) => arc(-a, -b, -Math.PI / 2 - t / r)],
    [2 * b, (t) => ({ x: -halfW, z: -b + t, nx: -1, nz: 0 })],
    [q, (t) => arc(-a, b, -Math.PI - t / r)],
    [a, (t) => ({ x: -a + t, z: halfH, nx: 0, nz: 1 })],
  ]

  for (const [len, fn] of segments) {
    if (u <= len) return fn(u)
    u -= len
  }
  return segments[segments.length - 1][1](a)
}

// Собираем ярусы с учётом того, сколько рядов реально у секторов из бэка.
export function buildTiers(sectors) {
  const rowsIn = (tier) =>
    sectors.filter((s) => placementFor(s, sectors).tier === tier).reduce((m, s) => Math.max(m, s.total_rows), 0)

  const lower = { ...LOWER, rows: Math.max(LOWER.rows, rowsIn('lower')) }
  const upper = {
    rowDepth: UPPER_BASE.rowDepth,
    rise: UPPER_BASE.rise,
    rows: Math.max(UPPER_BASE.rows, rowsIn('upper')),
    offset0: lower.offset0 + lower.rows * lower.rowDepth + UPPER_BASE.concourse,
    height0: lower.height0 + lower.rows * lower.rise + UPPER_BASE.step,
  }
  return { lower, upper }
}

export function placementFor(sector, allSectors) {
  const known = SECTOR_LAYOUT[sector.name]
  if (known) return known
  const unknown = allSectors.filter((s) => !SECTOR_LAYOUT[s.name])
  const i = Math.max(0, unknown.indexOf(sector))
  return { tier: 'upper', anchor: FALLBACK_ANCHORS[i % FALLBACK_ANCHORS.length], shift: 0 }
}

// Геометрия ряда: на каком отступе от бортов и на какой высоте его пол.
export function rowGeometry(tier, rowIndex) {
  return {
    offset: tier.offset0 + rowIndex * tier.rowDepth + tier.rowDepth * 0.55,
    floor: tier.height0 + rowIndex * tier.rise,
  }
}

// Центр сектора вдоль ряда (длина дуги) для данного отступа.
export function sectorCenterS(placement, offset) {
  return placement.anchor * perimeter(ringAt(offset)) + placement.shift
}

// Положение конкретного места. row и seat начинаются с 1, как в базе.
// Ряд 1 ближе всех ко льду, место 1 слева, если сидеть лицом ко льду.
export function seatTransform(sector, placement, tiers, row, seat) {
  const tier = tiers[placement.tier]
  const { offset, floor } = rowGeometry(tier, row - 1)
  const ring = ringAt(offset)
  const s = sectorCenterS(placement, offset) + (seat - (sector.seats_per_row + 1) / 2) * SEAT_PITCH
  const p = pointOnRing(ring, s)
  return {
    x: p.x,
    y: floor,
    z: p.z,
    // кресло смотрит внутрь, на лёд
    rotY: Math.atan2(-p.nx, -p.nz),
    nx: p.nx,
    nz: p.nz,
  }
}

// Склеиваем места из бэка с их положением в 3D.
export function buildSeatItems(seats, sectors, tiers) {
  const byId = new Map(sectors.map((s) => [s.id, s]))
  const items = []
  for (const seat of seats) {
    const sector = byId.get(seat.sector_id)
    if (!sector) continue
    const placement = placementFor(sector, sectors)
    items.push({ seat, sector, t: seatTransform(sector, placement, tiers, seat.row_number, seat.seat_number) })
  }
  return items
}

// Откуда смотрит камера, когда человек «садится» на место, и куда.
export function eyeFor(transform) {
  return {
    eye: [transform.x - transform.nx * 0.12, transform.y + EYE_HEIGHT, transform.z - transform.nz * 0.12],
    target: [0, 0.6, 0],
  }
}

// Участки ряда, занятые настоящими секторами, чтобы декоративные кресла их не перекрывали.
// За последним рядом сектора декоративные кресла снова можно ставить.
export function occupiedSpans(sectors, tiers, tierName, rowIndex) {
  const tier = tiers[tierName]
  const { offset } = rowGeometry(tier, rowIndex)
  const out = []
  for (const sector of sectors) {
    const placement = placementFor(sector, sectors)
    if (placement.tier !== tierName || rowIndex >= sector.total_rows) continue
    out.push({
      center: sectorCenterS(placement, offset),
      half: (sector.seats_per_row * SEAT_PITCH) / 2 + AISLE,
    })
  }
  return out
}

// Расстояние по контуру с учётом того, что он замкнутый.
export function ringDistance(s1, s2, P) {
  let d = (((s1 - s2) % P) + P) % P
  if (d > P / 2) d -= P
  return Math.abs(d)
}
