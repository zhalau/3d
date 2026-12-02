import { Suspense, lazy } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext.jsx'
import EventsPage from './pages/EventsPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import OrdersPage from './pages/OrdersPage.jsx'

// three.js весит больше мегабайта, поэтому страницу с ареной грузим отдельно,
// только когда человек открыл матч. Список матчей открывается быстро.
const EventPage = lazy(() => import('./pages/EventPage.jsx'))

function Header() {
  const { user, ready, logout } = useAuth()
  return (
    <header className="topbar">
      <Link to="/" className="logo">
        <span className="logo-mark" aria-hidden="true" />
        Barys Arena <span className="logo-sub">3D-билеты</span>
      </Link>
      <nav>
        <NavLink to="/" end>
          Матчи
        </NavLink>
        {user && <NavLink to="/orders">Мои билеты</NavLink>}
        {ready &&
          (user ? (
            <span className="user">
              <span className="user-name">{user.name}</span>
              <button className="btn btn-sm" onClick={logout}>
                Выйти
              </button>
            </span>
          ) : (
            <NavLink to="/login" className="btn btn-sm btn-primary">
              Войти
            </NavLink>
          ))}
      </nav>
    </header>
  )
}

function NotFound() {
  return (
    <div className="center-page">
      <p>Такой страницы нет.</p>
      <Link to="/" className="btn">
        На главную
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <div className="app">
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<EventsPage />} />
          <Route
            path="/events/:id"
            element={
              <Suspense fallback={<div className="center-page">Загружаем арену…</div>}>
                <EventPage />
              </Suspense>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  )
}
