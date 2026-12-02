// Обёртка над fetch для Go-бэка.
// Бэк всегда отвечает конвертом { success, data, error }, здесь мы его разворачиваем.
//
// Токены:
//   access token живёт только в памяти (15 минут по настройкам бэка);
//   refresh token лежит в localStorage, чтобы логин переживал перезагрузку страницы.
// localStorage читается любым JS на странице, поэтому при XSS токен можно украсть.
// Правильнее отдавать refresh token в httpOnly cookie, но это надо менять на бэке.

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const REFRESH_KEY = 'barys.refresh_token'

let accessToken = null
let refreshToken = readRefresh()
let currentUser = null
let refreshing = null
const listeners = new Set()

function readRefresh() {
  try {
    return localStorage.getItem(REFRESH_KEY)
  } catch {
    return null
  }
}

function writeRefresh(token) {
  try {
    if (token) localStorage.setItem(REFRESH_KEY, token)
    else localStorage.removeItem(REFRESH_KEY)
  } catch {
    // приватный режим или запрет хранилища: просто живём без автологина
  }
}

function notify() {
  listeners.forEach((fn) => fn(currentUser))
}

export function onAuthChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getUser() {
  return currentUser
}

export function hasSession() {
  return Boolean(refreshToken)
}

function setSession(auth) {
  accessToken = auth?.access_token ?? null
  refreshToken = auth?.refresh_token ?? null
  currentUser = auth?.user ?? null
  writeRefresh(refreshToken)
  notify()
}

export function logout() {
  setSession(null)
}

// Переводим частые ошибки бэка на русский. Неизвестные показываем как есть.
const MESSAGES = {
  'invalid email or password': 'Неверная почта или пароль',
  'user with this email already exists': 'Пользователь с такой почтой уже есть',
  'seat is already booked for this event': 'Это место уже заняли',
  'resource already exists': 'Это место сейчас недоступно',
  'rate limit exceeded': 'Слишком много запросов, подожди секунду',
  'invalid or expired token': 'Сессия истекла, войди заново',
  'invalid or expired refresh token': 'Сессия истекла, войди заново',
  'authentication required': 'Нужно войти в аккаунт',
  'missing authorization header': 'Нужно войти в аккаунт',
  'order does not belong to this user': 'Это не твой заказ',
  'resource not found': 'Не найдено',
  'internal server error': 'Ошибка на сервере, попробуй ещё раз',
  'email is required': 'Введи почту',
  'invalid email format': 'Неправильный формат почты',
  'password is required': 'Введи пароль',
  'password must be at least 8 characters': 'Пароль минимум 8 символов',
  'name is required': 'Введи имя',
  'name must not exceed 100 characters': 'Имя максимум 100 символов',
}

export function translate(message) {
  if (!message) return 'Что-то пошло не так'
  const key = String(message).toLowerCase()
  if (MESSAGES[key]) return MESSAGES[key]
  if (key.startsWith('cannot cancel order')) return 'Этот заказ уже нельзя отменить'
  if (key.startsWith('cannot pay for order')) return 'Этот заказ уже нельзя оплатить'
  return message
}

export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

async function rawRequest(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`

  let res
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Сервер недоступен. Бэк запущен?', 0)
  }

  let payload = null
  try {
    payload = await res.json()
  } catch {
    // пустой ответ или не JSON
  }

  if (!res.ok || payload?.success === false) {
    const fields = payload?.data && typeof payload.data === 'object' ? payload.data : undefined
    const translatedFields = fields
      ? Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, translate(v)]))
      : undefined
    throw new ApiError(translate(payload?.error || res.statusText), res.status, translatedFields)
  }

  return payload?.data
}

// Обновляем токены один раз, даже если сразу несколько запросов получили 401.
function refreshSession() {
  if (!refreshToken) return Promise.reject(new ApiError('Нужно войти в аккаунт', 401))
  if (!refreshing) {
    refreshing = rawRequest('/auth/refresh', { method: 'POST', body: { refresh_token: refreshToken } })
      .then((auth) => {
        setSession(auth)
        return auth
      })
      .catch((err) => {
        if (err.status === 401) setSession(null)
        throw err
      })
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

async function request(path, options = {}) {
  if (options.auth && !accessToken && refreshToken) {
    await refreshSession()
  }
  try {
    return await rawRequest(path, options)
  } catch (err) {
    if (options.auth && err.status === 401 && refreshToken) {
      await refreshSession()
      return rawRequest(path, options)
    }
    throw err
  }
}

// Восстанавливаем сессию при загрузке страницы, если есть refresh token.
export async function restoreSession() {
  if (!refreshToken) return null
  try {
    const auth = await refreshSession()
    return auth.user
  } catch {
    return null
  }
}

export const api = {
  health: () => request('/health'),

  register: async (name, email, password) => {
    const auth = await request('/auth/register', { method: 'POST', body: { name, email, password } })
    setSession(auth)
    return auth.user
  },
  login: async (email, password) => {
    const auth = await request('/auth/login', { method: 'POST', body: { email, password } })
    setSession(auth)
    return auth.user
  },

  events: () => request('/events'),
  event: (id) => request(`/events/${encodeURIComponent(id)}`),
  sectors: () => request('/sectors'),
  seats: (eventId, sectorId) =>
    request(
      `/events/${encodeURIComponent(eventId)}/seats${sectorId ? `?sector_id=${encodeURIComponent(sectorId)}` : ''}`,
    ),

  orders: () => request('/orders', { auth: true }),
  createOrder: (eventId, seatId, paymentMethod) =>
    request('/orders', {
      method: 'POST',
      auth: true,
      body: { event_id: eventId, seat_id: seatId, payment_method: paymentMethod },
    }),
  payOrder: (orderId) => request(`/orders/${encodeURIComponent(orderId)}/pay`, { method: 'POST', auth: true }),
  cancelOrder: (orderId) => request(`/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE', auth: true }),
}
