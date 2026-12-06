import { NavLink } from 'react-router-dom';

export default function NavBar() {
  return (
    <nav className="nav-bar">
      <span className="nav-brand">Awaaz</span>
      <NavLink to="/store" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
        Store
      </NavLink>
      <NavLink to="/dashboard" className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
        Dashboard
      </NavLink>
    </nav>
  );
}
