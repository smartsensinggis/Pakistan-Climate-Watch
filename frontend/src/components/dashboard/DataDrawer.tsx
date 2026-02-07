import type { VariableOption, ClimateIndexOption } from "../../types/timeseries";
import type { DistrictDetail } from "../../types/regions";
import "./dashboard-modules.css";

type Props = {
  open: boolean;
  onClose: () => void;
  variables?: VariableOption[];
  indices?: ClimateIndexOption[];
  selectedRegion?: DistrictDetail;
};

const buildCurlSnippet = (
  districtId: string | undefined,
  variableId: string,
) => {
  const body = JSON.stringify({
    district_id: districtId ?? "",
    variable_id: variableId,
  });
  return [
    "curl -X POST http://localhost:8000/api/explore/timeseries",
    "-H \"Content-Type: application/json\"",
    `-d '${body}'`,
  ].join(" \\\n  ");
};

export const DataDrawer = ({
  open,
  onClose,
  variables,
  indices,
  selectedRegion,
}: Props) => {
  if (!open) return null;

  const copySnippet = async (variableId: string) => {
    try {
      await navigator.clipboard.writeText(
        buildCurlSnippet(selectedRegion?.district_id, variableId),
      );
      alert("API snippet copied to clipboard"); // eslint-disable-line no-alert
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="data-drawer">
      <div className="data-drawer__backdrop" onClick={onClose} />
      <aside className="data-drawer__panel">
        <header className="data-drawer__header">
          <div>
            <p className="pulse-card__label">Data Library</p>
            <h2>Variables & indices ({variables?.length ?? 0} + {indices?.length ?? 0})</h2>
          </div>
          <button type="button" className="button-secondary" onClick={onClose}>
            Close
          </button>
        </header>

        <section>
          <h3>Variables</h3>
          <div className="data-drawer__grid">
            {variables?.map((variable) => (
              <article key={variable.id} className="data-drawer__card">
                <div>
                  <h4>{variable.name}</h4>
                  <p className="pulse-card__label">
                    {variable.source} • {variable.unit}
                  </p>
                </div>
                <div className="data-drawer__actions">
                  <button
                    type="button"
                    className="button-primary"
                    onClick={() => copySnippet(variable.id)}
                  >
                    Copy API
                  </button>
                  <button
                    type="button"
                    className="button-secondary"
                    disabled
                    title="Download job wiring in progress"
                  >
                    Download
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section>
          <h3>Indices</h3>
          <div className="data-drawer__grid">
            {indices?.map((index) => (
              <article key={index.id} className="data-drawer__card">
                <div>
                  <h4>{index.name}</h4>
                  <p className="pulse-card__label">{index.description ?? "Climate index"}</p>
                </div>
                <div className="data-drawer__actions">
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => copySnippet(index.id)}
                  >
                    Copy API
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
};

