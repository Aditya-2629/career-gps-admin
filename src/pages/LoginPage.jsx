import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Lock,
  Mail,
  Server,
  ArrowRight,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react';
import {
  api,
  getApiBaseUrl,
  setApiBaseUrl,
  setAuthToken,
  PRESET_BACKENDS,
} from '../lib/api';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get('reason') === 'expired';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [showEndpoint, setShowEndpoint] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (!setApiBaseUrl(apiUrl.trim())) {
        setError('Backend URL not allowed. Use the Crafture proxy, Render production, or localhost.');
        setLoading(false);
        return;
      }
      const res = await api.login({
        email: email.trim(),
        password,
      });
      const token =
        res?.token || res?.accessToken || res?.adminToken || res?.data?.token;
      if (!token) {
        throw new Error('Login succeeded but no token was returned by server.');
      }
      setAuthToken(token);
      navigate('/', { replace: true });
    } catch (err) {
      // Round65: array err.message React-render se asal error fake — string-only.
      setError(typeof err?.message === 'string' && err.message ? err.message : 'Invalid credentials or unreachable backend.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Left Brand Rail */}
      <div className="hidden w-[400px] shrink-0 flex-col justify-between bg-[#0B1A13] p-8 text-emerald-100/80 lg:flex">
        <div className="flex items-center gap-2.5">
          <img
            src="/crafture-favicon-512.png"
            alt="Crafture Career GPS"
            className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-emerald-500/20"
          />
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">
              Crafture Career GPS
            </div>
            <div className="text-[11px] text-emerald-400/80">
              Operations &amp; Telemetry Console
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-white">
            Assessments, CRM, and market intelligence — in one place.
          </h2>
          <p className="text-xs leading-relaxed text-emerald-100/70">
            Live funnels, candidate dossiers, and LLM spend.
          </p>
        </div>

        <div className="border-t border-[#152E22] pt-4 text-[11px] text-emerald-400/60">
          Crafture Technologies · Admin v1.0
        </div>
      </div>

      {/* Right Sign-in Surface */}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-[400px] rounded-xl border border-[#E2E8F0] bg-white p-7">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <img
              src="/crafture-favicon-512.png"
              alt="Crafture Career GPS"
              className="h-8 w-8 shrink-0 rounded-lg object-cover"
            />
            <span className="text-sm font-semibold text-[#0F172A]">
              Crafture Career GPS
            </span>
          </div>

          <h1 className="text-lg font-semibold tracking-[-0.02em] text-[#0F172A]">
            Sign in
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Admin Console — Crafture Career GPS
          </p>

          {sessionExpired && !error && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Session expired. Please sign in again.</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="admin-email"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Admin Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@crafture.me"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white pr-9 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-2 right-2.5 cursor-pointer rounded p-0.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowEndpoint((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-[#0F172A]"
              >
                <Server className="h-3 w-3" />
                <span>
                  Backend: <span className="font-mono-num">{apiUrl}</span>
                </span>
              </button>
              {showEndpoint && (
                <div className="mt-2 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_BACKENDS.map((p) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() => setApiUrl(p.url)}
                        className={`cursor-pointer rounded border px-2 py-1 text-[10px] font-medium ${
                          apiUrl === p.url
                            ? 'border-[#15803D] bg-emerald-50 text-[#15803D]'
                            : 'border-[#E2E8F0] bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="http://localhost:5000"
                    className="font-mono-num h-8 w-full rounded-lg border border-[#E2E8F0] bg-slate-50 px-2.5 text-[11px] text-slate-700 focus:border-[#15803D] focus:bg-white focus:outline-none"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#15803D] text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:bg-emerald-300 shadow-xs"
            >
              {loading ? 'Authenticating…' : 'Sign In'}
              {!loading && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
