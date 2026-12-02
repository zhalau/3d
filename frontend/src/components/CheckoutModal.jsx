import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { PAYMENT_METHODS, formatDate, formatPrice, seatPrice } from '../utils/format.js'

export default function CheckoutModal({ event, seat, sector, onClose, onDone }) {
  const { user } = useAuth()
  const location = useLocation()
  const [method, setMethod] = useState(PAYMENT_METHODS[0].value)
  const [step, setStep] = useState('form') // form | processing | done | error
  const [error, setError] = useState(null)
  const [orderId, setOrderId] = useState(null)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && step !== 'processing' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, step])

  const price = seatPrice(seat, sector)

  const pay = async () => {
    setStep('processing')
    setError(null)
    let created = orderId
    try {
      if (!created) {
        const order = await api.createOrder(event.id, seat.id, method)
        created = order.id
        setOrderId(order.id)
      }
      await api.payOrder(created)
      setStep('done')
      onDone?.()
    } catch (err) {
      setError(created ? `${err.message}. Заказ создан, оплатить его можно в разделе «Мои билеты».` : err.message)
      setStep('error')
      if (created) onDone?.()
    }
  }

  const next = encodeURIComponent(location.pathname + location.search)

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && step !== 'processing' && onClose()}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
        <button className="modal-close" onClick={onClose} disabled={step === 'processing'} aria-label="Закрыть">
          ×
        </button>
        <h2 id="checkout-title">Покупка билета</h2>

        <div className="ticket">
          <div className="ticket-title">{event.title}</div>
          <div className="muted">{formatDate(event.event_date)}</div>
          <div className="ticket-seat">
            <span className="swatch" style={{ background: sector.color }} />
            {sector.name} · ряд {seat.row_number} · место {seat.seat_number}
          </div>
          <div className="ticket-price">{formatPrice(price)}</div>
        </div>

        {!user ? (
          <>
            <p>Чтобы купить билет, нужно войти в аккаунт.</p>
            <Link className="btn btn-primary btn-block" to={`/login?next=${next}`}>
              Войти или зарегистрироваться
            </Link>
          </>
        ) : step === 'done' ? (
          <>
            <p className="success">Готово, билет оплачен. Место теперь подсвечено голубым.</p>
            <div className="row-gap">
              <button className="btn btn-primary" onClick={onClose}>
                Вернуться к арене
              </button>
              <Link className="btn" to="/orders">
                Мои билеты
              </Link>
            </div>
          </>
        ) : (
          <>
            <fieldset className="pay-methods" disabled={step === 'processing' || Boolean(orderId)}>
              <legend>Способ оплаты</legend>
              {PAYMENT_METHODS.map((m) => (
                <label key={m.value} className={`pay-method ${method === m.value ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="method"
                    value={m.value}
                    checked={method === m.value}
                    onChange={() => setMethod(m.value)}
                  />
                  {m.label}
                </label>
              ))}
            </fieldset>
            <p className="note">Оплата пока тестовая: бэк имитирует платёж, деньги не списываются.</p>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-primary btn-block" onClick={pay} disabled={step === 'processing'}>
              {step === 'processing' ? 'Оплачиваем…' : `Оплатить ${formatPrice(price)}`}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
