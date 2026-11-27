import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  return (
    <div className="layout">
      <aside className="sidebar">
        <h1>Tapehost</h1>
        <p className="muted" style={{ margin: '0 0 1rem', color: '#94a3b8' }}>
          Static sites on DeWEB
        </p>
        <nav>
          <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
            Overview
          </NavLink>
          <NavLink to="/projects" className={({ isActive }) => (isActive ? 'active' : '')}>
            Projects
          </NavLink>
          <NavLink to="/account" className={({ isActive }) => (isActive ? 'active' : '')}>
            Account
          </NavLink>
        </nav>
        <div style={{ marginTop: '2rem', fontSize: '0.8rem', color: '#94a3b8' }}>
          {user?.email}
          <br />
          <button type="button" className="secondary" style={{ marginTop: '0.5rem' }} onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}