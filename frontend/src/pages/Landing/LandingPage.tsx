import { Link } from "react-router-dom";
import "./LandingPage.css";

export const LandingPage = () => (
  <section className="landing">
    <div className="landing__hero">
      <p className="landing__eyebrow">Pakistan Climate Portal</p>
      <h1>District-level climate intelligence for planners and researchers</h1>
      <p>
        Temperature and rainfall metrics are refreshed daily from Google Earth
        Engine pipelines and delivered via a modern FastAPI backend.
      </p>
      <div className="landing__actions">
        <Link to="/explore" className="landing__cta">
          Explore Latest Data
        </Link>
        <a
          href="https://github.com/"
          target="_blank"
          rel="noreferrer"
          className="landing__secondary"
        >
          View Documentation
        </a>
      </div>
    </div>
    <div className="landing__stats">
      <article>
        <h2>Climate Variables</h2>
        <p>Temperature (mean/min/max) and precipitation at district scale.</p>
      </article>
      <article>
        <h2>Nationwide Coverage</h2>
        <p>All provinces and districts synchronized with local boundary geometry.</p>
      </article>
      <article>
        <h2>Fast Queries</h2>
        <p>Pre-computed Parquet + DuckDB keep API responses under 200 ms.</p>
      </article>
    </div>
  </section>
);