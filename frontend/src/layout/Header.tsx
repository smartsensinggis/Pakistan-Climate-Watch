import { Link } from "react-router-dom";
import "./Header.css";

export const Header = () => (
  <header className="app-header">
    <div className="app-header__brand">
      <span role="img" aria-label="Pakistan flag">
        🇵🇰
      </span>
      <span>Pakistan Climate Analytics</span>
    </div>
    <nav className="app-header__nav">
      <Link to="/">Home</Link>
      <Link to="/explore">Explore Data</Link>
    </nav>
  </header>
);