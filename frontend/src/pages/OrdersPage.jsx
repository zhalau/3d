import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ORDER_STATUS, formatDate, formatPrice } from '../utils/format.js'

export default function OrdersPage() {
  const { user, ready } = useAuth()
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(() => {
    return api
      .orders()
      .then((list) => setOrders([...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))))
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (!ready) return <div className="center-page">Загружаем…</div>
  if (!user) return <Navigate to="/login?next=%2Forders" replace />

  const act = async (id, fn) => {
    setBusyId(id)
    setError(null)
    try {
      await fn(id)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="page">
      <h1>Мои билеты</h1>
      {error && <p className="error">{error}</p>}
      {!orders && !error && <p className="muted">Загружаем…</p>}
      {orders?.length === 0 && (
        <p className="muted">
          Билетов пока нет. <Link to="/">Выбрать матч</Link>
        </p>
      )}

      <div className="orders">
        {orders?.map((o) => {
          const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: 'muted' }
          return (
            <div key={o.id} className={`order ${o.status}`}>
              <div className="order-main">
                <div className="order-title">{o.event_title}</div>
                <div className="muted">{formatDate(o.event_date)}</div>
                <div>
                  {o.sector_name} · ряд {o.row_number} · место {o.seat_number}
                </div>
              </div>
              <div className="order-side">
                <span className={`badge ${st.tone}`}>{st.label}</span>
                <div className="order-price">{formatPrice(o.total_price)}</div>
                <div className="row-gap">
                  {o.status !== 'cancelled' && (
                    <Link className="btn btn-sm" to={`/events/${o.event_id}?seat=${o.seat_id}&view=1`}>
                      Вид с места
                    </Link>
                  )}
                  {o.status === 'pending' && (
                    <>
                      <button
                        className="btn btn-sm btn-primary"
                        disabled={busyId === o.id}
                        onClick={() => act(o.id, api.payOrder)}
                      >
                        Оплатить
                      </button>
                      <button
                        className="btn btn-sm btn-danger"
                        disabled={busyId === o.id}
                        onClick={() => act(o.id, api.cancelOrder)}
                      >
                        Отменить
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
