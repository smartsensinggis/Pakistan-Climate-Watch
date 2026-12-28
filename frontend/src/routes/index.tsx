import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { DashboardPage } from "../pages/Dashboard/DashboardPage";
import { OverviewPage } from "../pages/Overview/OverviewPage";
import { SpatialPage } from "../pages/Spatial/SpatialPage";
import { AnalyticsPage } from "../pages/Analytics/AnalyticsPage";
import { DataDocsPage } from "../pages/DataDocs/DataDocsPage";
import { LandingPage } from "../pages/Landing/LandingPage";
import { AnomalyPage } from "../pages/Anomaly/AnomalyPage";

export const AppRoutes = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/overview" element={<OverviewPage />} />
      <Route path="/anomalies" element={<AnomalyPage />} />
      <Route path="/spatial" element={<SpatialPage />} />
      <Route path="/monitoring" element={<DashboardPage />} />
      <Route path="/analytics" element={<AnalyticsPage />} />
      <Route path="/data" element={<DataDocsPage />} />
      <Route path="/dashboard" element={<Navigate to="/data" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
);