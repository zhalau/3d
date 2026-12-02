import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import { formatDate } from '../utils/format.js'

export default function EventsPage() {
  const [events, setEvents] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    api
      .events()
      .then(setEvents)
      .catch((err) => setError(err.message))
  }, [])

  return (
    <div className="page">
      <section className="hero">
        <h1>Выбери место и посмотри, как будет видно</h1>
        <p>
          Перед покупкой билета садишься на своё кресло в 3D-модели Барыс Арены и смотришь на лёд с этой точки. Никаких
          сюрпризов в день матча.
        </p>
      </section>

      <h2 className="section-title">Ближайшие матчи</h2>

      {error && <p className="error">{error}</p>}
      {!events && !error && <p className="muted">Загружаем матчи…</p>}
      {events && events.length === 0 && <p className="muted">Пока нет матчей в продаже.</p>}

      <div className="event-grid">
        {events?.map((ev) => (
          <Link key={ev.id} to={`/events/${ev.id}`} className="event-card">
            <div className="event-card-art">
              <span>BARYS</span>
              <small>vs</small>
              <span>{(ev.opponent || '???').toUpperCase()}</span>
            </div>
            <div className="event-card-body">
              <div className="event-card-title">{ev.title}</div>
              <div className="muted">{formatDate(ev.event_date)}</div>
              {ev.description && <p className="event-card-desc">{ev.description}</p>}
              <span className="btn btn-primary btn-sm">Выбрать место</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
