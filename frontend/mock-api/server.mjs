// Мок Go-бэка для разработки фронта без Docker и Postgres.
// Повторяет контракт API из internal/router/router.go: те же пути, тот же конверт
// { success, data, error }, те же сектора и цены, что в migrations/001_init.sql.
// Данные живут в памяти и пропадают при перезапуске. Источник правды это настоящий бэк:
// если кент меняет API, мок надо поправить.
//
// Запуск: npm run mock   (порт 8080, как у бэка)

import http from 'node:http'
import { randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const PORT = Number(process.env.PORT || 8080)

const SECTORS = [
  ['VIP Center', '#D4AF37', 2.5, 5, 12, 8000],
  ['Lower A', '#0066CC', 1.5, 8, 16, 5000],
  ['Lower B', '#0077E6', 1.6, 8, 16, 5000],
  ['Lower C', '#0088FF', 1.5, 8, 16, 5000],
  ['Upper A', '#2E8B57', 1.0, 10, 20, 3000],
  ['Upper B', '#3CB371', 1.1, 10, 20, 3000],
  ['Upper C', '#48C9B0', 1.0, 10, 20, 3000],
  ['Fan Zone', '#E63946', 0.8, 6, 15, 2500],
].map(([name, color, mult, rows, perRow, price], i) => ({
  id: i + 1,
  name,
  color,
  price_multiplier: mult,
  view_image: `/images/sectors/${name.toLowerCase().replace(/ /g, '-')}.jpg`,
  total_rows: rows,
  seats_per_row: perRow,
  _price: price,
}))

const seats = []
for (const s of SECTORS) {
  for (let r = 1; r <= s.total_rows; r++) {
    for (let n = 1; n <= s.seats_per_row; n++) {
      seats.push({ id: randomUUID(), sector_id: s.id, row_number: r, seat_number: n, base_price: s._price })
    }
  }
}

const day = 24 * 3600 * 1000
const events = [
  ['Barys vs Avtomobilist', 'KHL Regular Season home match at Barys Arena, Astana.', 'Avtomobilist', 7],
  ['Barys vs Ak Bars', 'KHL Regular Season showdown against Ak Bars Kazan at Barys Arena.', 'Ak Bars', 14],
  ['Barys vs Metallurg', 'KHL Regular Season clash against Metallurg Magnitogorsk at Barys Arena.', 'Metallurg', 21],
].map(([title, description, opponent, d]) => ({
  id: randomUUID(),
  title,
  description,
  opponent,
  event_date: new Date(Date.now() + d * day).toISOString(),
  status: 'upcoming',
  poster_url: null,
  created_at: new Date().toISOString(),
}))

const users = new Map() // email -> user
const tokens = new Map() // token -> { userId, kind, exp }
const orders = []

// Часть мест сразу «продана», чтобы арена не выглядела пустой.
const systemUser = randomUUID()
let seed = 42
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (const ev of events) {
  for (const seat of seats) {
    if (rnd() < 0.28) {
      orders.push({
        id: randomUUID(),
        user_id: systemUser,
        event_id: ev.id,
        seat_id: seat.id,
        total_price: seat.base_price,
        status: 'paid',
        payment_method: 'card',
        created_at: new Date().toISOString(),
      })
    }
  }
}

const hash = (pw, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(pw, salt, 32).toString('hex')}`
const verify = (pw, stored) => {
  const [salt, h] = stored.split(':')
  return timingSafeEqual(Buffer.from(h, 'hex'), scryptSync(pw, salt, 32))
}

function issue(user) {
  const access = randomBytes(24).toString('hex')
  const refresh = randomBytes(24).toString('hex')
  tokens.set(access, { userId: user.id, kind: 'access', exp: Date.now() + 15 * 60 * 1000 })
  tokens.set(refresh, { userId: user.id, kind: 'refresh', exp: Date.now() + 7 * day })
  const { password_hash, ...pub } = user
  return { access_token: access, refresh_token: refresh, user: pub }
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}
const ok = (res, status, data) => send(res, status, { success: true, data })
const fail = (res, status, error, data) => send(res, status, { success: false, error, ...(data ? { data } : {}) })

async function readJSON(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  if (!raw) throw new Error('request body must not be empty')
  return JSON.parse(raw)
}

function authUser(req) {
  const h = req.headers.authorization || ''
  const [scheme, token] = h.split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null
  const t = tokens.get(token)
  if (!t || t.kind !== 'access' || t.exp < Date.now()) return null
  return [...users.values()].find((u) => u.id === t.userId) || null
}

const seatById = (id) => seats.find((s) => s.id === id)
const sectorById = (id) => SECTORS.find((s) => s.id === id)
const publicSector = ({ _price, ...s }) => s

function orderResponse(o) {
  const seat = seatById(o.seat_id)
  const ev = events.find((e) => e.id === o.event_id)
  return {
    ...o,
    event_title: ev.title,
    event_date: ev.event_date,
    sector_name: sectorById(seat.sector_id).name,
    row_number: seat.row_number,
    seat_number: seat.seat_number,
  }
}

const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  const path = url.pathname.replace(/\/$/, '')
  const m = (re) => path.match(re)
  console.log(req.method, url.pathname + url.search)

  try {
    if (req.method === 'GET' && path === '/api/health') return ok(res, 200, { status: 'ok' })

    if (req.method === 'POST' && path === '/api/auth/register') {
      const body = await readJSON(req)
      const email = String(body.email || '')
        .trim()
        .toLowerCase()
      const name = String(body.name || '').trim()
      const password = String(body.password || '')
      const errors = {}
      if (!email) errors.email = 'email is required'
      else if (!isEmail(email)) errors.email = 'invalid email format'
      if (!password) errors.password = 'password is required'
      else if (password.length < 8) errors.password = 'password must be at least 8 characters'
      if (!name) errors.name = 'name is required'
      if (Object.keys(errors).length) return fail(res, 400, 'validation failed', errors)
      if (users.has(email)) return fail(res, 409, 'user with this email already exists')
      const user = {
        id: randomUUID(),
        email,
        name,
        role: 'user',
        is_verified: false,
        created_at: new Date().toISOString(),
        password_hash: hash(password),
      }
      users.set(email, user)
      return ok(res, 201, issue(user))
    }

    if (req.method === 'POST' && path === '/api/auth/login') {
      const body = await readJSON(req)
      const user = users.get(
        String(body.email || '')
          .trim()
          .toLowerCase(),
      )
      if (!user || !verify(String(body.password || ''), user.password_hash)) {
        return fail(res, 401, 'invalid email or password')
      }
      return ok(res, 200, issue(user))
    }

    if (req.method === 'POST' && path === '/api/auth/refresh') {
      const body = await readJSON(req)
      const t = tokens.get(body.refresh_token)
      if (!t || t.kind !== 'refresh' || t.exp < Date.now()) return fail(res, 401, 'invalid or expired refresh token')
      const user = [...users.values()].find((u) => u.id === t.userId)
      return ok(res, 200, issue(user))
    }

    if (req.method === 'GET' && path === '/api/events') return ok(res, 200, events)

    let p
    if (req.method === 'GET' && (p = m(/^\/api\/events\/([^/]+)$/))) {
      const ev = events.find((e) => e.id === p[1])
      return ev ? ok(res, 200, ev) : fail(res, 404, 'resource not found')
    }

    if (req.method === 'GET' && path === '/api/sectors') return ok(res, 200, SECTORS.map(publicSector))

    if (req.method === 'GET' && (p = m(/^\/api\/events\/([^/]+)\/seats$/))) {
      const sectorId = Number(url.searchParams.get('sector_id') || 0)
      const taken = new Set(
        orders.filter((o) => o.event_id === p[1] && ['pending', 'paid'].includes(o.status)).map((o) => o.seat_id),
      )
      const list = seats
        .filter((s) => !sectorId || s.sector_id === sectorId)
        .map((s) => {
          const sec = sectorById(s.sector_id)
          return {
            ...s,
            status: taken.has(s.id) ? 'booked' : 'available',
            sector_name: sec.name,
            sector_color: sec.color,
          }
        })
      return ok(res, 200, list)
    }

    if (path.startsWith('/api/orders')) {
      const user = authUser(req)
      if (!user)
        return fail(res, 401, req.headers.authorization ? 'invalid or expired token' : 'missing authorization header')

      if (req.method === 'GET' && path === '/api/orders') {
        return ok(res, 200, orders.filter((o) => o.user_id === user.id).map(orderResponse))
      }

      if (req.method === 'POST' && path === '/api/orders') {
        const body = await readJSON(req)
        const seat = seatById(body.seat_id)
        if (!body.event_id || !body.seat_id)
          return fail(res, 400, 'validation failed', { seat_id: 'seat_id is required' })
        if (!seat || !events.some((e) => e.id === body.event_id)) return fail(res, 400, 'invalid reference or input')
        const clash = orders.find((o) => o.event_id === body.event_id && o.seat_id === seat.id)
        if (clash && clash.status !== 'cancelled') return fail(res, 409, 'seat is already booked for this event')
        // как в настоящей базе: UNIQUE(event_id, seat_id) не даёт купить место после отмены
        if (clash) return fail(res, 409, 'resource already exists')
        const order = {
          id: randomUUID(),
          user_id: user.id,
          event_id: body.event_id,
          seat_id: seat.id,
          total_price: seat.base_price * sectorById(seat.sector_id).price_multiplier,
          status: 'pending',
          payment_method: body.payment_method || '',
          created_at: new Date().toISOString(),
        }
        orders.push(order)
        return ok(res, 201, orderResponse(order))
      }

      if ((p = m(/^\/api\/orders\/([^/]+)\/pay$/)) && req.method === 'POST') {
        const o = orders.find((x) => x.id === p[1])
        if (!o) return fail(res, 404, 'resource not found')
        if (o.user_id !== user.id) return fail(res, 403, 'order does not belong to this user')
        if (o.status !== 'pending') return fail(res, 400, `cannot pay for order with status '${o.status}'`)
        o.status = 'paid'
        return ok(res, 200, orderResponse(o))
      }

      if ((p = m(/^\/api\/orders\/([^/]+)$/)) && req.method === 'DELETE') {
        const o = orders.find((x) => x.id === p[1])
        if (!o) return fail(res, 404, 'resource not found')
        if (o.user_id !== user.id) return fail(res, 403, 'order does not belong to this user')
        if (o.status !== 'pending') return fail(res, 400, `cannot cancel order with status '${o.status}'`)
        o.status = 'cancelled'
        return ok(res, 200, { message: 'order cancelled' })
      }
    }

    return fail(res, 404, 'resource not found')
  } catch (err) {
    if (err instanceof SyntaxError) return fail(res, 400, 'invalid JSON request body')
    if (err.message === 'request body must not be empty') return fail(res, 400, err.message)
    console.error(err)
    return fail(res, 500, 'internal server error')
  }
})

server.listen(PORT, () => console.log(`mock API on http://localhost:${PORT}`))
