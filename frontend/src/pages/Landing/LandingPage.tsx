import {
  Activity,
  ArrowDown,
  ArrowRight,
  BarChart3,
  Check,
  Compass,
  Database,
  Map,
  MapPinned,
  Pause,
  Play,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { DashboardShell } from "../../layout/DashboardShell";
import "./LandingPage.css";

const sections = [
  {
    id: "overview",
    number: "01",
    title: "Get a quick picture of conditions",
    label: "Climate overview",
    description:
      "See temperature and rainfall across Pakistan, then compare what is happening in a province or district.",
    points: ["Start with the national view", "Compare provinces and districts"],
    action: "See the climate overview",
    to: "/overview",
    icon: Compass,
    visual: "overview",
  },
  {
    id: "spatial",
    number: "02",
    title: "See where conditions differ",
    label: "Climate map",
    description:
      "Choose a place and a topic—such as heat, rainfall or vegetation—to see how conditions vary on the map.",
    points: ["Choose a province or district", "View climate patterns by place"],
    action: "Explore the climate map",
    to: "/spatial",
    icon: Map,
    visual: "spatial",
  },
  {
    id: "monitoring",
    number: "03",
    title: "Find areas worth a closer look",
    label: "Monitoring",
    description:
      "Review district-level signals for heat, dry conditions, vegetation stress and cold, then open a district to learn more.",
    points: ["Spot unusual conditions", "Explore the signal behind an alert"],
    action: "View monitoring",
    to: "/monitoring",
    icon: Activity,
    visual: "monitoring",
  },
  {
    id: "analytics",
    number: "04",
    title: "See how conditions change over time",
    label: "Charts & comparisons",
    description:
      "Use straightforward charts to compare places and follow climate measures through time. No data expertise is needed to get started.",
    points: ["Compare places and measures", "Follow changes over time"],
    action: "Explore the charts",
    to: "/analytics",
    icon: BarChart3,
    visual: "analytics",
  },
  {
    id: "data",
    number: "05",
    title: "Learn what the numbers mean",
    label: "Data & explanations",
    description:
      "Find plain-language explanations of each measure, where the data comes from, and how to download or use it.",
    points: ["Understand the measures and sources", "Find data downloads and API guidance"],
    action: "Browse the data guide",
    to: "/data",
    icon: Database,
    visual: "data",
  },
];

const FeaturePreview = ({ visual }: { visual: string }) => {
  if (visual === "monitoring") {
    return (
      <div className="home-preview home-preview--monitoring" aria-hidden="true">
        <div className="home-preview__topline">
          <span>Monitoring overview</span>
          <span className="home-preview__status"><span className="home-preview__status-dot" /> Ready to explore</span>
        </div>
        <div className="home-preview__monitoring">
          <div className="home-preview__monitoring-item">
            <span className="home-preview__monitoring-icon home-preview__monitoring-icon--temperature">°</span>
            <span><strong>Temperature</strong><small>Indicator</small></span>
            <span className="home-preview__monitoring-state">View</span>
          </div>
          <div className="home-preview__monitoring-item">
            <span className="home-preview__monitoring-icon home-preview__monitoring-icon--rainfall">≈</span>
            <span><strong>Rainfall</strong><small>Indicator</small></span>
            <span className="home-preview__monitoring-state">View</span>
          </div>
          <div className="home-preview__monitoring-item">
            <span className="home-preview__monitoring-icon home-preview__monitoring-icon--regions"><MapPinned size={17} /></span>
            <span><strong>Regional view</strong><small>Pakistan</small></span>
            <ArrowRight size={16} />
          </div>
        </div>
        <p className="home-preview__caption">A straightforward place to check climate signals</p>
      </div>
    );
  }

  if (visual === "data") {
    return (
      <div className="home-preview home-preview--data" aria-hidden="true">
        <div className="home-preview__topline">
          <span>Climate data library</span>
          <span className="home-preview__status"><Check size={13} /> Explore</span>
        </div>
        {["Temperature", "Rainfall", "Vegetation", "Drought indicators"].map((item, index) => (
          <div className="home-preview__dataset" key={item}>
            <span className={`home-preview__dataset-icon home-preview__dataset-icon--${index}`}>
              {index === 0 ? "°" : index === 1 ? "≈" : index === 2 ? "↗" : "◎"}
            </span>
            <span>{item}</span>
            <ArrowRight size={15} />
          </div>
        ))}
        <p className="home-preview__caption">Sources, coverage and access in one place</p>
      </div>
    );
  }

  if (visual === "analytics") {
    return (
      <div className="home-preview home-preview--analytics" aria-hidden="true">
        <div className="home-preview__topline">
          <span>Climate signals</span>
          <span className="home-preview__tag">Analyze</span>
        </div>
        <div className="home-preview__chart">
          <div className="home-preview__chart-labels"><span>Compare</span><span>Observe</span></div>
          <svg viewBox="0 0 460 190" role="presentation">
            <defs>
              <linearGradient id="home-chart-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".2" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[38, 82, 126, 170].map((y) => (
              <line key={y} x1="0" x2="460" y1={y} y2={y} className="home-preview__gridline" />
            ))}
            <path
              d="M0 145 C35 136 45 95 82 109 S138 148 172 108 S220 93 255 105 S309 54 343 72 S395 86 425 43 S448 48 460 24 L460 190 L0 190Z"
              fill="url(#home-chart-fill)"
            />
            <path
              d="M0 145 C35 136 45 95 82 109 S138 148 172 108 S220 93 255 105 S309 54 343 72 S395 86 425 43 S448 48 460 24"
              className="home-preview__line"
            />
          </svg>
        </div>
        <p className="home-preview__caption">A clearer view of change over time</p>
      </div>
    );
  }

  if (visual === "spatial") {
    return (
      <div className="home-preview home-preview--map" aria-hidden="true">
        <div className="home-preview__topline">
          <span>Explore by location</span>
          <span className="home-preview__tag"><MapPinned size={13} /> Map view</span>
        </div>
        <div className="home-preview__map">
          <div className="home-preview__map-grid" />
          <div className="home-preview__map-shape home-preview__map-shape--one" />
          <div className="home-preview__map-shape home-preview__map-shape--two" />
          <div className="home-preview__map-shape home-preview__map-shape--three" />
          <span className="home-preview__map-marker home-preview__map-marker--one" />
          <span className="home-preview__map-marker home-preview__map-marker--two" />
          <span className="home-preview__map-marker home-preview__map-marker--three" />
          <span className="home-preview__map-label">Pakistan</span>
          <span className="home-preview__map-legend"><i /> Lower <i /> Higher</span>
        </div>
        <p className="home-preview__caption">Move from national patterns to local detail</p>
      </div>
    );
  }

  return (
    <div className="home-preview home-preview--overview" aria-hidden="true">
      <div className="home-preview__topline">
        <span>Pakistan climate overview</span>
        <span className="home-preview__tag"><Sparkles size={13} /> Get oriented</span>
      </div>
      <div className="home-preview__overview-layout">
        <div className="home-preview__overview-map">
          <div className="home-preview__map-grid" />
          <div className="home-preview__map-shape home-preview__map-shape--one" />
          <div className="home-preview__map-shape home-preview__map-shape--two" />
          <div className="home-preview__map-shape home-preview__map-shape--three" />
          <span className="home-preview__map-label">National view</span>
        </div>
        <div className="home-preview__overview-notes">
          <span className="home-preview__note"><i /> Temperature</span>
          <span className="home-preview__note"><i /> Rainfall</span>
          <span className="home-preview__note"><i /> Trends</span>
          <span className="home-preview__note"><i /> By district</span>
        </div>
      </div>
      <p className="home-preview__caption">A starting point for exploring climate conditions</p>
    </div>
  );
};

const ClimateMotionCard = () => {
  const [isPlaying, setIsPlaying] = useState(true);

  return (
    <section className={`portal-home__video-card${isPlaying ? "" : " portal-home__video-card--paused"}`} aria-label="Animated climate visualization">
      <div className="portal-home__video-card-header">
        <span className="portal-home__video-card-kicker"><span /> CLIMATE IN MOTION</span>
        <span className="portal-home__video-card-label">Pakistan · Illustrative</span>
      </div>
      <div className="portal-home__video-scene" aria-hidden="true">
        <div className="portal-home__video-atmosphere" />
        <div className="portal-home__video-orbit portal-home__video-orbit--one" />
        <div className="portal-home__video-orbit portal-home__video-orbit--two" />
        <div className="portal-home__video-globe">
          <div className="portal-home__video-globe-grid" />
          <div className="portal-home__video-continent portal-home__video-continent--north" />
          <div className="portal-home__video-continent portal-home__video-continent--south" />
          <div className="portal-home__video-heat" />
        </div>
        <div className="portal-home__video-signal portal-home__video-signal--one"><span /><span /><span /><span /><span /><span /></div>
        <div className="portal-home__video-signal portal-home__video-signal--two"><span /><span /><span /><span /><span /><span /></div>
        <span className="portal-home__video-scene-caption">Patterns change over time</span>
      </div>
      <div className="portal-home__video-card-footer">
        <div>
          <strong>See climate patterns in motion</strong>
          <span>An introduction to the signals you can explore</span>
        </div>
        <button
          type="button"
          className="portal-home__video-control"
          onClick={() => setIsPlaying((playing) => !playing)}
          aria-label={isPlaying ? "Pause climate animation" : "Play climate animation"}
          aria-pressed={!isPlaying}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
      </div>
    </section>
  );
};

export const LandingPage = () => (
  <DashboardShell pageTitle="Home">
    <div className="portal-home">
      <section className="portal-home__hero" aria-labelledby="home-title">
        <div className="portal-home__hero-copy">
          <p className="portal-home__eyebrow"><span /> Pakistan Climate Watch</p>
          <h1 id="home-title">Explore Pakistan's climate, place by place.</h1>
          <p className="portal-home__intro">
            Explore temperature, rainfall, drought and vegetation. Compare areas, follow
            changes over time, and find plain-language explanations for each measure.
          </p>
          <div className="portal-home__topics" aria-label="Climate topics">
            <span>Temperature</span>
            <span>Rainfall</span>
            <span>Drought</span>
            <span>Vegetation</span>
          </div>
          <div className="portal-home__hero-actions">
            <Link to="/overview" className="portal-home__button portal-home__button--primary">
              Start with the overview <ArrowRight size={17} />
            </Link>
            <Link to="/spatial" className="portal-home__button portal-home__button--secondary">
              Explore the map <ArrowRight size={17} />
            </Link>
          </div>
          <div className="portal-home__hero-footnote">
            <span className="portal-home__footnote-mark"><Check size={15} /></span>
            No climate background needed. This is climate information, not a daily weather forecast.
          </div>
        </div>
        <div className="portal-home__hero-art"><ClimateMotionCard /></div>
        <a className="portal-home__scroll-cue" href="#overview">
          Scroll to explore <ArrowDown size={15} />
        </a>
      </section>

      {sections.map(({ id, number, title, label, description, points, action, to, icon: Icon, visual }, index) => (
        <section
          className={`page-globe-card portal-home__section${index % 2 ? " portal-home__section--reverse" : ""}`}
          id={id}
          key={id}
          aria-labelledby={`home-${id}-title`}
        >
          <div className="portal-home__section-copy">
            <p className="portal-home__eyebrow portal-home__eyebrow--muted">
              <span>{number}</span> {label}
            </p>
            <h2 id={`home-${id}-title`}>{title}</h2>
            <p className="portal-home__section-description">{description}</p>
            <ul className="portal-home__points">
              {points.map((point) => (
                <li key={point}><Check size={16} /> {point}</li>
              ))}
            </ul>
            <Link to={to} className="portal-home__section-link">
              {action} <ArrowRight size={17} />
            </Link>
          </div>
          <div className={`portal-home__visual portal-home__visual--${visual}`}>
            <div className="portal-home__visual-halo" />
            <FeaturePreview visual={visual} />
            <span className="portal-home__visual-icon"><Icon size={20} /></span>
          </div>
        </section>
      ))}

      <footer className="portal-home__footer">
        <Link to="/" className="portal-home__footer-brand">Pakistan Climate Watch</Link>
        <span>Understand local conditions and how they change over time.</span>
        <Link to="/data" className="portal-home__footer-link">Data & documentation <ArrowRight size={15} /></Link>
      </footer>
    </div>
  </DashboardShell>
);
