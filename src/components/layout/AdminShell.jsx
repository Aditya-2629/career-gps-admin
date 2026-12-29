import React, { useEffect, useState, useCallback } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  Users,
  Cpu,
  Database,
  BookOpen,
  Sliders,
  Ticket,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  RefreshCw,
  LogOut,
  Wallet,
  EyeOff,
  Eye,
  Menu,
  X,
  AlertOctagon,
  Server,
} from 'lucide-react';
import CommandPalette from './CommandPalette';
import AnimatedContent from '../motion/AnimatedContent';
import ErrorBoundary from '../ui/ErrorBoundary';
import {
  api,
  clearAuthToken,
  clearGlobalApiError,
  getApiBaseUrl,
  setApiBaseUrl,
  PRESET_BACKENDS,
} from '../../lib/api';
import { formatUsd, formatInr, formatNumber } from '../../lib/format';
import { useFxRate } from '../../lib/fxRate';
import { CostModeToggle } from '../../lib/costMode';
import { chartNumber } from '../../lib/chartNumbers'; // Round61: ['10'] balance fake nahi
const s69=(v)=>typeof v==='string'?v:(typeof v==='number'&&Number.isFinite(v)?String(v):''); // Round69 array naam/label asal fake nahi
const s73=(v)=>typeof v==='string'?v:''; // Round73 array backendUrl asal backend host/title fake nahi

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: Activity, end: true },
  { to: '/candidates', label: 'Candidates', icon: Users },
  { to: '/market-engine', label: 'Market Engine', icon: Database },
  { to: '/telemetry', label: 'Telemetry', icon: Cpu },
  { to: '/knowledge-base', label: 'Knowledge Base', icon: BookOpen },
  { to: '/coupons', label: 'Coupons', icon: Ticket },
  { to: '/settings', label: 'Settings', icon: Sliders },
];

export default function AdminShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const fxRate = useFxRate();

  const [collapsed, setCollapsed] = useState(true);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Live topbar telemetry
  const [liveCount, setLiveCount] = useState(null);
  const [backendUp, setBackendUp] = useState(true);
  const [balance, setBalance] = useState(null);
  const [teaserEnabled, setTeaserEnabled] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Global API Error Banner
  const [apiError, setApiError] = useState(null);

  // Backend Switcher
  const [backendUrl, setBackendUrl] = useState(getApiBaseUrl());
  const [envMenuOpen, setEnvMenuOpen] = useState(false);

  // Cmd+K Quick Search Palette
  const [cmdOpen, setCmdOpen] = useState(false);

  const fetchTopbarStatus = useCallback(async () => {
    const [ovRes, balRes, setRes] = await Promise.allSettled([
      api.getAnalyticsOverview(),
      api.getOpenRouterBalance(),
      api.getSettings(),
    ]);

    if (ovRes.status === 'fulfilled') {
      const d = ovRes.value;
      setLiveCount(d?.liveActiveCount ?? 0);
      setBackendUp(true);
    } else {
      setBackendUp(false);
    }

    if (balRes.status === 'fulfilled') {
      const b = balRes.value;
      const remaining =
        ((typeof b?.limitRemaining === 'number' && Number.isFinite(b.limitRemaining)) || (typeof b?.limitRemaining === 'string' && /^-?\d+(?:\.\d+)?$/.test(b.limitRemaining.trim())) ? chartNumber(b.limitRemaining) : null) ??
        (b?.limit != null && b?.usage != null
          ? chartNumber(b.limit) - chartNumber(b.usage)
          : null);
      setBalance(remaining);
    }

    if (setRes.status === 'fulfilled') {
      const s = setRes.value?.settings || setRes.value?.data || setRes.value;
      if (typeof s?.teaserModeEnabled === 'boolean') {
        setTeaserEnabled(s.teaserModeEnabled);
      }
    }
  }, []);

  useEffect(() => {
    fetchTopbarStatus();
    const id = setInterval(fetchTopbarStatus, 15000);
    return () => clearInterval(id);
  }, [fetchTopbarStatus]);

  // Listen to global API errors emitted by src/lib/api.js
  useEffect(() => {
    function onApiError(e) {
      setApiError(e.detail);
      if (e.detail?.isNetworkError) {
        setBackendUp(false);
      }
    }
    function onApiClear() {
      setApiError(null);
    }
    window.addEventListener('cgps:api-error', onApiError);
    window.addEventListener('cgps:api-clear', onApiClear);
    return () => {
      window.removeEventListener('cgps:api-error', onApiError);
      window.removeEventListener('cgps:api-clear', onApiClear);
    };
  }, []);

  // Cmd+K / Ctrl+K listener
  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setEnvMenuOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  async function handleManualRefresh() {
    setRefreshing(true);
    clearGlobalApiError();
    window.dispatchEvent(new CustomEvent('cgps:refresh'));
    await fetchTopbarStatus();
    setTimeout(() => setRefreshing(false), 300);
  }

  function handleSwitchBackend(url) {
    setApiBaseUrl(url);
    setBackendUrl(url);
    setEnvMenuOpen(false);
    clearGlobalApiError();
    window.dispatchEvent(new CustomEvent('cgps:refresh'));
    fetchTopbarStatus();
  }

  function handleLogout() {
    clearAuthToken();
    navigate('/login', { replace: true });
  }

  const apiHost = (() => {
    try {
      return new URL(s73(backendUrl)).host;
    } catch {
      return s73(backendUrl);
    }
  })();

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Slide-Over with AnimatePresence */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="fixed inset-y-0 left-0 z-50 flex w-[240px] flex-col bg-[#0B1A13] text-emerald-100/80 shadow-2xl lg:hidden"
            >
              {/* Brand Header */}
              <div className="flex h-14 items-center justify-between border-b border-[#152E22] px-3.5">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <img
                    src="/crafture-favicon-512.png"
                    alt="Crafture GPS"
                    className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-emerald-500/20"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold tracking-tight text-white">
                      Crafture GPS
                    </div>
                    <div className="truncate text-[10px] font-medium text-emerald-400/80">
                      Admin Console
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="cursor-pointer rounded p-1 text-emerald-300/70 hover:bg-[#132A1F] hover:text-white"
                  aria-label="Close navigation"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Navigation Links with sliding layoutId indicator */}
              <nav className="flex-1 space-y-1 overflow-x-hidden px-2.5 py-3" aria-label="Primary Mobile">
                {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `relative flex items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'text-white'
                          : 'text-emerald-100/70 hover:bg-[#132A1F] hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.div
                            layoutId="adminMobileNavActive"
                            className="absolute inset-0 rounded-lg bg-[#15803D] shadow-xs"
                            transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                          />
                        )}
                        <Icon className="relative z-10 h-4 w-4 shrink-0" />
                        <span className="relative z-10 truncate">{s69(label)}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </nav>

              {/* Rail Footer */}
              <div className="space-y-1 border-t border-[#152E22] p-2.5">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-emerald-100/70 hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Dark Pine-Slate Collapsible Navigation Rail (Desktop) */}
      <aside
        onMouseEnter={() => {
          if (!pinnedOpen) setCollapsed(false);
        }}
        onMouseLeave={() => {
          if (!pinnedOpen) setCollapsed(true);
        }}
        className={`hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:shrink-0 overflow-y-auto overflow-x-hidden flex-col bg-[#0B1A13] text-emerald-100/80 transition-[width] duration-300 ease-in-out ${
          collapsed ? 'w-[64px]' : 'w-[240px]'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-[#152E22] px-3.5">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <img
              src="/crafture-favicon-512.png"
              alt="Crafture GPS"
              className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-emerald-500/20"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold tracking-tight text-white">
                  Crafture GPS
                </div>
                <div className="truncate text-[10px] font-medium text-emerald-400/80">
                  Admin Console
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Links with sliding layoutId indicator */}
        <nav className="flex-1 space-y-1 overflow-x-hidden px-2.5 py-3" aria-label="Primary">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `relative flex items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'text-white'
                    : 'text-emerald-100/70 hover:bg-[#132A1F] hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.div
                      layoutId="adminSidebarActive"
                      className="absolute inset-0 rounded-lg bg-[#15803D] shadow-xs"
                      transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4 shrink-0" />
                  {!collapsed && <span className="relative z-10 truncate">{s69(label)}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Rail Footer */}
        <div className="space-y-1 border-t border-[#152E22] p-2.5">
          <button
            type="button"
            onClick={() => {
              const nextPinned = !pinnedOpen;
              setPinnedOpen(nextPinned);
              setCollapsed(!nextPinned);
            }}
            className="hidden w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-emerald-100/70 hover:bg-[#132A1F] hover:text-white lg:flex"
            title={pinnedOpen ? 'Unpin sidebar (auto-collapse)' : 'Pin sidebar open'}
          >
            {pinnedOpen ? (
              <PanelLeftClose className="h-4 w-4 shrink-0" />
            ) : (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            )}
            {!collapsed && (
              <span>{pinnedOpen ? 'Collapse Rail' : 'Pin Rail Open'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-emerald-100/70 hover:bg-rose-500/15 hover:text-rose-300"
            title="Sign out"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        {/* Sticky 56px Top Command Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-3 sm:px-4 lg:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="cursor-pointer rounded-lg border border-[#E2E8F0] p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#15803D] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Cmd+K Search Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs text-slate-500 transition-colors hover:border-[#15803D] hover:bg-white sm:w-60 sm:justify-between sm:px-2.5"
              aria-label="Search"
              title="Quick Search (⌘K)"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="hidden truncate sm:inline">Search…</span>
              </span>
              <kbd className="font-mono-num hidden rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:inline-block">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Status Pills & Controls */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto py-1 sm:gap-2">
            {/* Live Active Visitors */}
            <div
              className="flex h-7 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] font-medium whitespace-nowrap sm:px-2.5"
              title={`Backend: ${s73(backendUrl)}`}
            >
              <span className="relative flex h-2 w-2">
                {backendUp && liveCount > 0 && (
                  <motion.span
                    animate={{ scale: [1, 2.5], opacity: [0.85, 0] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                    className="absolute inline-flex h-full w-full rounded-full bg-[#10B981]"
                  />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    backendUp ? 'bg-[#10B981]' : 'bg-[#F43F5E]'
                  }`}
                />
              </span>
              <span className="text-slate-600">Live:</span>
              <span className="font-mono-num font-semibold text-[#0F172A]">
                {liveCount != null ? formatNumber(liveCount) : '—'}
              </span>
            </div>

            {/* OpenRouter Balance Pill & Cost Mode Toggle */}
            <CostModeToggle className="flex h-7 items-center" />
            <button
              type="button"
              onClick={() => navigate('/telemetry')}
              className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] font-medium whitespace-nowrap hover:border-[#15803D] hover:bg-slate-100 sm:px-2.5"
              title={`OpenRouter Credits Remaining (₹${fxRate}/USD)`}
            >
              <Wallet className="h-3.5 w-3.5 text-[#15803D]" />
              <span className="text-slate-600">OR:</span>
              <span className="font-mono-num font-semibold text-[#0F172A]">
                {balance != null
                  ? `${formatUsd(balance, 2)} (${formatInr(balance, 0)})`
                  : '—'}
              </span>
            </button>

            {/* Teaser Mode Pill */}
            {teaserEnabled !== null && (
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className={`hidden h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium whitespace-nowrap md:flex ${
                  teaserEnabled
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/70'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70'
                }`}
                title="Click to configure 50% Teaser Mode"
              >
                {teaserEnabled ? (
                  <EyeOff className="h-3 w-3" />
                ) : (
                  <Eye className="h-3 w-3" />
                )}
                <span>
                  {teaserEnabled ? '50% Teaser ON' : 'Full Access ON'}
                </span>
              </button>
            )}

            {/* Backend Target Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setEnvMenuOpen((v) => !v)}
                className="font-mono-num flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                title="Switch Backend Target"
              >
                <Server className="h-3 w-3 text-slate-400" />
                <span className="hidden md:inline">{apiHost}</span>
              </button>
              {envMenuOpen && (
                <div className="absolute right-0 z-40 mt-1.5 w-64 rounded-lg border border-[#E2E8F0] bg-white p-2 shadow-lg">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Backend Target
                  </div>
                  {PRESET_BACKENDS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => handleSwitchBackend(p.url)}
                      className={`mt-0.5 flex w-full cursor-pointer flex-col rounded-md px-2.5 py-1.5 text-left text-xs ${
                        backendUrl === p.url
                          ? 'bg-emerald-50 text-[#15803D] font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium">{s69(p.label)}</span>
                      <span className="font-mono-num text-[10px] text-slate-500">
                        {p.url}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Refresh */}
            <button
              type="button"
              onClick={handleManualRefresh}
              className="flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 sm:px-2.5"
              title="Refresh active view & telemetry"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-[#15803D]' : 'text-slate-500'}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {/* Prominent Dismissible Global Backend Connection / API Error Banner */}
        {apiError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900 lg:px-6"
          >
            <div className="flex items-center gap-2.5">
              <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <span className="font-semibold">
                  {apiError.status === 0
                    ? 'Connection Error:'
                    : `API Error (HTTP ${apiError.status}):`}
                </span>{' '}
                <span>{s69(apiError.message)}</span>
                {apiError.endpoint && (
                  <span className="font-mono-num ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] text-rose-800">
                    {apiError.endpoint}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleManualRefresh}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100/50"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => setApiError(null)}
                className="cursor-pointer rounded p-1 text-rose-500 hover:bg-rose-100 hover:text-rose-800"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Page Viewport */}
        <main className="mx-auto w-full max-w-[1600px] min-w-0 flex-1 overflow-x-hidden p-4 lg:p-6">
          <ErrorBoundary
            resetKey={location.pathname}
            title="This admin view encountered a rendering error"
          >
            <AnimatePresence mode="wait">
              <AnimatedContent key={location.pathname}>
                <Outlet />
              </AnimatedContent>
            </AnimatePresence>
          </ErrorBoundary>
        </main>
      </div>

      {/* Cmd+K Command Palette */}
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onRefresh={handleManualRefresh}
      />
    </div>
  );
}
