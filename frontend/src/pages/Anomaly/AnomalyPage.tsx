import { ClimateAnomalySection } from "../../components/overview/ClimateAnomalySection";
import { DashboardShell } from "../../layout/DashboardShell";

export const AnomalyPage = () => (
  <DashboardShell pageTitle="Anomaly Analysis">
    <div className="mx-auto w-full max-w-7xl">
      <ClimateAnomalySection />
    </div>
  </DashboardShell>
);

export default AnomalyPage;
