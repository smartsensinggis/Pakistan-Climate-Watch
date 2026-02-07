import { useDataFreshness } from "../../hooks/useDataFreshness";
import "./dashboard-modules.css";

const statusLabel = (days?: number) => {
  if (days === undefined) return "Unknown";
  if (days <= 7) return "Fresh";
  if (days <= 30) return "Stale";
  return "Outdated";
};

const statusClass = (days?: number) => {
  if (days === undefined) return "";
  if (days <= 7) return "freshness-chip freshness-chip--fresh";
  if (days <= 30) return "freshness-chip freshness-chip--warn";
  return "freshness-chip freshness-chip--stale";
};

export const DataFreshnessWidget = () => {
  const { datasets, generatedAt, loading, error } = useDataFreshness();

  return (
    <section className="module-card freshness-widget">
      <header className="module-card__header">
        <h3>Data Freshness</h3>
        <p>
          {generatedAt
            ? `Refreshed ${new Date(generatedAt).toLocaleString()}`
            : "Live pipeline status"}
        </p>
      </header>
      {loading ? (
        <p>Checking latest updates…</p>
      ) : error ? (
        <p>{error}</p>
      ) : (
        <div className="freshness-widget__grid">
          {datasets.map((dataset) => (
            <article key={dataset.id} className="freshness-card">
              <div>
                <p className="freshness-card__title">{dataset.title}</p>
                <p className="freshness-card__meta">
                  {dataset.source} • {dataset.frequency}
                </p>
              </div>
              <div className="freshness-card__status">
                <span className={statusClass(dataset.days_since_update)}>
                  {statusLabel(dataset.days_since_update)}
                </span>
                <p className="freshness-card__meta">
                  Latest:{" "}
                  {dataset.latest_date
                    ? dataset.latest_date
                    : "no records yet"}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

