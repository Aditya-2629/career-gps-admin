import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { getAuthToken } from './lib/api';
import AdminShell from './components/layout/AdminShell';
import LoginPage from './pages/LoginPage';
import OverviewPage from './pages/OverviewPage';
import CandidatesCRMPage from './pages/CandidatesCRMPage';
import AccessCodesPage from './pages/AccessCodesPage';
import TelemetryPage from './pages/TelemetryPage';
import MarketEnginePage from './pages/MarketEnginePage';
import KnowledgeBasePage from './pages/KnowledgeBasePage';
import SettingsPage from './pages/SettingsPage';
import ErrorsPage from './pages/ErrorsPage';
import { ToastProvider } from './components/ui/ToastProvider';

function RequireAuth({ children }) {
  const token = getAuthToken();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function PublicOnly({ children }) {
  const token = getAuthToken();
  if (token) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnly>
                <LoginPage />
              </PublicOnly>
            }
          />
          <Route
            path="/"
            element={
              <RequireAuth>
                <AdminShell />
              </RequireAuth>
            }
          >
            <Route index element={<OverviewPage />} />
            <Route path="candidates" element={<CandidatesCRMPage />} />
            <Route path="access-codes" element={<AccessCodesPage />} />
            <Route path="telemetry" element={<TelemetryPage />} />
            <Route path="market-engine" element={<MarketEnginePage />} />
            <Route path="knowledge-base" element={<KnowledgeBasePage />} />
            <Route path="errors" element={<ErrorsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
