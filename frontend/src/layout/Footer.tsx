import "./Footer.css";

export const Footer = () => (
  <footer className="app-footer">
    <p>© {new Date().getFullYear()} Pakistan Climate Analytics</p>
    <p className="app-footer__hint">
      Data refreshed daily from ERA5-Land and CHIRPS pipelines.
    </p>
  </footer>
);