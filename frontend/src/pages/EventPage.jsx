import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import Arena from '../arena/Arena.jsx'
import { buildSeatItems, buildTiers, eyeFor } from '../arena/layout.js'
import CheckoutModal from '../components/CheckoutModal.jsx'
import { formatDate, formatPrice, seatPrice } from '../utils/format.js'

export default function EventPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()

  const [event, setEvent] = useState(null)
  const [sectors, setSectors] = useState([])
  const [seats, setSeats] = useState([])
  const [orders, setOrders] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeSectorId, setActiveSectorId] = useState(null)
  const [tooltip, setTooltip] = useState(null)
  const [checkoutOpen, setCheckoutOpen] = useState(false)

  const selectedId = params.get('seat')

  const loadSeats = useCallback(() => api.seats(id).then(setSeats), [id])
  const loadOrders = useCallback(() => {
    if (!user) {
      setOrders([])
      return Promise.resolve()
    }
    return api
      .orders()
      .then(setOrders)
      .catch(() => setOrders([]))
  }, [user])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(null)
    Promise.all([api.event(id), api.sectors(), api.seats(id)])
      .then(([ev, sec, st]) => {
        if (!alive) return
        setEvent(ev)
        setSectors(sec)
        setSeats(st)
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [id])

  useEffect(() => {
    loadOrders()
  }, [loadOrders])

  const tiers = useMemo(() => buildTiers(sectors), [sectors])
  const items = useMemo(() => buildSeatItems(seats, sectors, tiers), [seats, sectors, tiers])
  const itemById = useMemo(() => new Map(items.map((it) => [it.seat.id, it])), [items])
  const selected = selectedId ? itemById.get(selectedId) : null
  const mode = selected && params.get('view') === '1' ? 'seat' : 'overview'

  const mineIds = useMemo(
    () =>
      new Set(
        orders
          .filter((o) => o.event_id === id && (o.status === 'pending' || o.status === 'paid'))
          .map((o) => o.seat_id),
      ),
    [orders, id],
  )

  // Ключ по координатам, чтобы камера не дёргалась, когда список мест просто перезагрузился.
  const viewKey = mode === 'seat' && selected ? `${selected.t.x}|${selected.t.y}|${selected.t.z}` : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const view = useMemo(() => (viewKey && selected ? eyeFor(selected.t) : null), [viewKey])

  const sectorStats = useMemo(() => {
    const stats = new Map(sectors.map((s) => [s.id, { free: 0, total: 0, minPrice: Infinity }]))
    for (const { seat, sector } of items) {
      const st = stats.get(sector.id)
      st.total++
      if (seat.status === 'available') {
        st.free++
        st.minPrice = Math.min(st.minPrice, seatPrice(seat, sector))
      }
    }
    return stats
  }, [items, sectors])

  const selectSeat = useCallback(
    (seat, openView = false) => {
      const next = new URLSearchParams(params)
      next.set('seat', seat.id)
      if (openView) next.set('view', '1')
      else next.delete('view')
      setParams(next, { replace: true })
    },
    [params, setParams],
  )

  const setView = useCallback(
    (on) => {
      const next = new URLSearchParams(params)
      if (on) next.set('view', '1')
      else next.delete('view')
      setParams(next, { replace: true })
    },
    [params, setParams],
  )

  useEffect(() => {
    if (mode !== 'seat') return
    const onKey = (e) => e.key === 'Escape' && !checkoutOpen && setView(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, setView, checkoutOpen])

  const onHover = useCallback((item, x, y) => setTooltip(item ? { item, x, y } : null), [])

  const afterPurchase = useCallback(() => {
    loadSeats().catch(() => {})
    loadOrders()
  }, [loadSeats, loadOrders])

  if (loading) return <div className="center-page">Загружаем арену…</div>
  if (error)
    return (
      <div className="center-page">
        <p className="error">{error}</p>
        <Link to="/" className="btn">
          К списку матчей
        </Link>
      </div>
    )
  if (!event) return null

  const isMine = selected && mineIds.has(selected.seat.id)
  const isFree = selected && selected.seat.status === 'available'

  return (
    <div className={`event-layout ${mode === 'seat' ? 'is-seat-view' : ''}`}>
      <section className="arena-wrap" onPointerLeave={() => setTooltip(null)}>
        <Arena
          sectors={sectors}
          tiers={tiers}
          items={items}
          selectedId={selectedId}
          mineIds={mineIds}
          activeSectorId={activeSectorId}
          mode={mode}
          view={view}
          onSelect={(seat) => selectSeat(seat)}
          onHover={onHover}
          title={event.opponent ? `vs ${event.opponent}` : event.title}
        />

        {mode === 'overview' && (
          <div className="arena-hint">Крути арену, приближай и нажми на кресло, чтобы выбрать место.</div>
        )}

        {mode === 'seat' && selected && (
          <div className="seat-view-bar">
            <div>
              <div className="eyebrow">Вид с места</div>
              <div className="seat-view-title">
                {selected.sector.name} · ряд {selected.seat.row_number} · место {selected.seat.seat_number}
              </div>
              <div className="muted small">
                Тяни, чтобы осмотреться. Колёсико или два пальца приближают, как бинокль.
              </div>
            </div>
            <div className="row-gap">
              <button className="btn" onClick={() => setView(false)}>
                ← К схеме
              </button>
              {isFree && !isMine && (
                <button className="btn btn-primary" onClick={() => setCheckoutOpen(true)}>
                  Купить {formatPrice(seatPrice(selected.seat, selected.sector))}
                </button>
              )}
            </div>
          </div>
        )}

        {tooltip && mode === 'overview' && (
          <div className="seat-tooltip" style={{ left: tooltip.x + 14, top: tooltip.y + 14 }}>
            <strong>{tooltip.item.sector.name}</strong>
            <span>
              Ряд {tooltip.item.seat.row_number}, место {tooltip.item.seat.seat_number}
            </span>
            <span>
              {mineIds.has(tooltip.item.seat.id)
                ? 'Твоё место'
                : tooltip.item.seat.status === 'available'
                  ? formatPrice(seatPrice(tooltip.item.seat, tooltip.item.sector))
                  : 'Занято'}
            </span>
          </div>
        )}
      </section>

      <aside className="side-panel">
        <div className="event-head">
          <Link to="/" className="back-link">
            ← Все матчи
          </Link>
          <h1>{event.title}</h1>
          <div className="muted">{formatDate(event.event_date)}</div>
        </div>

        <SelectedSeat
          selected={selected}
          isMine={isMine}
          isFree={isFree}
          onView={() => setView(true)}
          onBuy={() => setCheckoutOpen(true)}
        />

        <SeatPicker
          sectors={sectors}
          items={items}
          selected={selected}
          mineIds={mineIds}
          onPick={(seat) => selectSeat(seat)}
        />

        <div className="panel-block">
          <div className="panel-title">Сектора</div>
          <ul className="sector-list">
            {sectors.map((s) => {
              const st = sectorStats.get(s.id)
              const active = activeSectorId === s.id
              return (
                <li key={s.id}>
                  <button
                    className={`sector-item ${active ? 'active' : ''}`}
                    onClick={() => setActiveSectorId(active ? null : s.id)}
                    title={active ? 'Показать все сектора' : 'Подсветить только этот сектор'}
                  >
                    <span className="swatch" style={{ background: s.color }} />
                    <span className="sector-name">{s.name}</span>
                    <span className="sector-meta">
                      {st?.free ? `от ${formatPrice(st.minPrice)}` : 'нет мест'}
                      <small>
                        {st?.free ?? 0} из {st?.total ?? 0}
                      </small>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="status-legend">
            <span>
              <i className="dot" style={{ background: '#4da3ff' }} /> свободно (цвет сектора)
            </span>
            <span>
              <i className="dot" style={{ background: '#4b5163' }} /> занято
            </span>
            <span>
              <i className="dot" style={{ background: '#00e5ff' }} /> твои билеты
            </span>
            <span>
              <i className="dot" style={{ background: '#ffffff' }} /> выбрано
            </span>
          </div>
        </div>
      </aside>

      {checkoutOpen && selected && (
        <CheckoutModal
          event={event}
          seat={selected.seat}
          sector={selected.sector}
          onClose={() => setCheckoutOpen(false)}
          onDone={afterPurchase}
        />
      )}
    </div>
  )
}

function SelectedSeat({ selected, isMine, isFree, onView, onBuy }) {
  if (!selected) {
    return (
      <div className="panel-block selected-empty">
        Нажми на любое кресло на арене или выбери место ниже. Потом можно посмотреть, какой оттуда вид.
      </div>
    )
  }
  const { seat, sector } = selected
  return (
    <div className="panel-block selected-seat">
      <div className="selected-head">
        <span className="swatch big" style={{ background: sector.color }} />
        <div>
          <div className="selected-title">{sector.name}</div>
          <div className="muted">
            Ряд {seat.row_number}, место {seat.seat_number}
          </div>
        </div>
        <div className="selected-price">{formatPrice(seatPrice(seat, sector))}</div>
      </div>
      <div className="row-gap">
        <button className="btn btn-accent" onClick={onView}>
          Посмотреть вид с места
        </button>
        {isMine ? (
          <span className="badge ok">Твоё место</span>
        ) : isFree ? (
          <button className="btn btn-primary" onClick={onBuy}>
            Купить
          </button>
        ) : (
          <span className="badge muted">Занято</span>
        )}
      </div>
    </div>
  )
}

// Выбор места списками: удобно, если точно знаешь ряд и место, или с телефона.
function SeatPicker({ sectors, items, selected, mineIds, onPick }) {
  const [sectorId, setSectorId] = useState(selected?.sector.id ?? sectors[0]?.id ?? '')
  const [row, setRow] = useState(selected?.seat.row_number ?? 1)

  useEffect(() => {
    if (selected) {
      setSectorId(selected.sector.id)
      setRow(selected.seat.row_number)
    }
  }, [selected])

  const sector = sectors.find((s) => s.id === Number(sectorId))
  const rowSeats = useMemo(
    () =>
      items
        .filter((it) => it.sector.id === Number(sectorId) && it.seat.row_number === Number(row))
        .sort((a, b) => a.seat.seat_number - b.seat.seat_number),
    [items, sectorId, row],
  )

  if (!sector) return null

  return (
    <div className="panel-block">
      <div className="panel-title">Выбрать место</div>
      <div className="picker">
        <label>
          Сектор
          <select value={sectorId} onChange={(e) => (setSectorId(e.target.value), setRow(1))}>
            {sectors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ряд
          <select value={row} onChange={(e) => setRow(Number(e.target.value))}>
            {Array.from({ length: sector.total_rows }, (_, i) => i + 1).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="seat-grid">
        {rowSeats.map(({ seat }) => {
          const mine = mineIds.has(seat.id)
          const free = seat.status === 'available'
          return (
            <button
              key={seat.id}
              className={`seat-chip ${mine ? 'mine' : !free ? 'taken' : ''} ${selected?.seat.id === seat.id ? 'active' : ''}`}
              style={free ? { '--chip': sector.color } : undefined}
              onClick={() => onPick(seat)}
              title={mine ? 'Твоё место' : free ? 'Свободно' : 'Занято'}
            >
              {seat.seat_number}
            </button>
          )
        })}
      </div>
    </div>
  )
}
