import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Graceful fallback to custom window event if called outside provider
    return {
      success: (message, title) =>
        window.dispatchEvent(
          new CustomEvent('crafture-toast', { detail: { type: 'success', message, title } })
        ),
      error: (message, title) =>
        window.dispatchEvent(
          new CustomEvent('crafture-toast', { detail: { type: 'error', message, title } })
        ),
      info: (message, title) =>
        window.dispatchEvent(
          new CustomEvent('crafture-toast', { detail: { type: 'info', message, title } })
        ),
    };
  }
  return ctx;
}

// Round65: array title/message React-render se asal toast fake, array duration timer crash — string/number hi.
const s65 = (v) => (typeof v === 'string' ? v : '');
const s72 = s65; // Round72 array type icon/bar fake nahi
function ToastItem({ item, onDismiss }) {
  const { id } = item || {}; const type = s72(item?.type) || 'info';
  const title = s65(item?.title);
  const message = s65(item?.message);
  const duration = typeof item?.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0 ? item.duration : 3500;
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef(null);
  const startTimeRef = useRef(Date.now());
  const remainingRef = useRef(duration);

  useEffect(() => {
    if (isPaused) return;

    timerRef.current = setTimeout(() => {
      onDismiss(id);
    }, remainingRef.current);

    startTimeRef.current = Date.now();

    return () => {
      clearTimeout(timerRef.current);
    };
  }, [id, isPaused, onDismiss]);

  const handleMouseEnter = () => {
    clearTimeout(timerRef.current);
    const elapsed = Date.now() - startTimeRef.current;
    remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    setIsPaused(true);
  };

  const handleMouseLeave = () => {
    setIsPaused(false);
  };

  const icons = {
    success: <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0 mt-0.5" />,
    error: <AlertCircle className="h-4 w-4 text-[#F43F5E] shrink-0 mt-0.5" />,
    info: <Info className="h-4 w-4 text-[#38BDF8] shrink-0 mt-0.5" />,
  };

  const barColors = {
    success: 'bg-[#22C55E]',
    error: 'bg-[#F43F5E]',
    info: 'bg-[#38BDF8]',
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, y: 10, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', damping: 25, stiffness: 350 }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="pointer-events-auto relative overflow-hidden rounded-xl border border-[#152E22] bg-[#0B1A13]/95 px-3.5 py-3 text-white shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start gap-2.5">
        {icons[type] || icons.info}
        <div className="min-w-0 flex-1 pr-1">
          {title && <div className="text-xs font-semibold text-slate-100">{title}</div>}
          <div className="text-xs text-slate-300 leading-relaxed">{message}</div>
        </div>
        <button
          type="button"
          onClick={() => onDismiss(id)}
          className="cursor-pointer rounded-md p-0.5 text-slate-400 hover:bg-[#152E22] hover:text-slate-200 transition-colors"
          title="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Auto-dismiss thin progress bar */}
      <motion.div
        initial={{ width: '100%' }}
        animate={{ width: isPaused ? undefined : '0%' }}
        transition={{ duration: duration / 1000, ease: 'linear' }}
        className={`absolute bottom-0 left-0 h-0.5 ${barColors[type] || barColors.info}`}
      />
    </motion.div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((payload) => {
    const id = Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
    const newToast = { id, ...payload };
    setToasts((prev) => [...prev.slice(-4), newToast]); // Keep at most 5 toasts stacked
    return id;
  }, []);

  const toast = {
    success: (message, title) => addToast({ type: 'success', message, title }),
    error: (message, title) => addToast({ type: 'error', message, title }),
    info: (message, title) => addToast({ type: 'info', message, title }),
    dismiss,
  };

  // Window event listener for global trigger
  useEffect(() => {
    const handleCustomToast = (e) => {
      if (e.detail) {
        addToast(e.detail);
      }
    };
    window.addEventListener('crafture-toast', handleCustomToast);
    return () => window.removeEventListener('crafture-toast', handleCustomToast);
  }, [addToast]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Fixed Toast Stack container */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-80 pointer-events-none"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => (
            <ToastItem key={item.id} item={item} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export default ToastProvider;
