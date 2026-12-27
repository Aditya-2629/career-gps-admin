import React, { Suspense, lazy, Component } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { getAuthToken } from './lib/api';
import AdminShell from './components/layout/AdminShell';
import LoginPage from './pages/LoginPage';
import { ToastProvider } from './components/ui/ToastProvider';

/* PERF (27 Dec 2026): every page was in one 1.7MB bundle (504KB gzip) —
 * recharts/jspdf/market/telemetry all downloaded before the first screen.
 * Route-level lazy: initial load is shell + the page actually opened;
 * other pages load on first visit (and are cached by the browser). */
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const CandidatesCRMPage = lazy(() => import('./pages/CandidatesCRMPage'));
const AccessCodesPage = lazy(() => import('./pages/AccessCodesPage'));
const TelemetryPage = lazy(() => import('./pages/TelemetryPage'));
const MarketEnginePage = lazy(() => import('./pages/MarketEnginePage'));
const KnowledgeBasePage = lazy(() => import('./pages/KnowledgeBasePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ErrorsPage = lazy(() => import('./pages/ErrorsPage'));


class PageErrorBoundary extends Component {
  constructor(props){super(props);this.state={error:null};}
  static getDerivedStateFromError(error){return {error};}
  componentDidCatch(error){console.error('[Admin page crash]',error);}
  render(){
    if(this.state.error){
      return (<div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-slate-800">
        <h2 className="font-semibold">This page could not load</h2>
        <p className="mt-1 text-sm">Your data is safe. Please retry.</p>
        <button className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white" onClick={()=>this.setState({error:null})}>Retry</button>
      </div>);
    }
    return this.props.children;
  }
}

function PageFallback() {
  return (
    <div className="space-y-3 p-1" aria-label="Loading page">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200/70" />
      <div className="h-40 w-full animate-pulse rounded-xl bg-slate-200/50" />
      <div className="h-64 w-full animate-pulse rounded-xl bg-slate-200/40" />
    </div>
  );
}

const lazyPage = (Page) => (
  <PageErrorBoundary><Suspense fallback={<PageFallback />}><Page /></Suspense></PageErrorBoundary>
);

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
            <Route index element={lazyPage(OverviewPage)} />
            <Route path="candidates" element={lazyPage(CandidatesCRMPage)} />
            <Route path="access-codes" element={lazyPage(AccessCodesPage)} />
            <Route path="telemetry" element={lazyPage(TelemetryPage)} />
            <Route path="market-engine" element={lazyPage(MarketEnginePage)} />
            <Route path="knowledge-base" element={lazyPage(KnowledgeBasePage)} />
            <Route path="errors" element={lazyPage(ErrorsPage)} />
            <Route path="settings" element={lazyPage(SettingsPage)} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
