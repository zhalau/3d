const money = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })

export function formatPrice(value) {
  return `${money.format(Math.round(Number(value) || 0))} ₸`
}

const dateFmt = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDate(value) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : dateFmt.format(d)
}

export const ORDER_STATUS = {
  pending: { label: 'Ждёт оплаты', tone: 'warn' },
  paid: { label: 'Оплачен', tone: 'ok' },
  cancelled: { label: 'Отменён', tone: 'muted' },
}

export const PAYMENT_METHODS = [
  { value: 'kaspi', label: 'Kaspi' },
  { value: 'card', label: 'Банковская карта' },
]

export function seatPrice(seat, sector) {
  return (Number(seat?.base_price) || 0) * (Number(sector?.price_multiplier) || 1)
}
