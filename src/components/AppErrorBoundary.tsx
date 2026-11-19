import React from "react";
import { AlertTriangle, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

const CLIENT_CACHE_KEYS = [
  "security_auth_user_v1",
  "raseen_owner_session_token_v1",
  "raseen_branding_cache_v1",
  "security_settings_v1",
  "raseen_sidebar_collapsed_v1",
  "raseen_sidebar_groups_v1",
  "explicit_logout",
];

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: "",
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "حدث خطأ غير متوقع أثناء عرض الواجهة.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[Raseen ErrorBoundary]", error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetClientCache = async () => {
    try {
      for (const key of CLIENT_CACHE_KEYS) {
        localStorage.removeItem(key);
      }
      sessionStorage.removeItem("raseen_chunk_recovery_at");
    } catch {
      // ignore storage errors
    }
    try {
      if ("caches" in window) {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      }
    } catch {
      // ignore cache/SW cleanup errors
    }
    window.location.replace("/");
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#051424] text-slate-100 flex items-center justify-center p-4 font-sans"
      >
        <div className="w-full max-w-md rounded-3xl border border-cyan-500/35 bg-[#09213a] p-6 shadow-2xl space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>منظومة رَصِين للأمن والسلامة</span>
            </div>
            <h1 className="text-lg font-black text-white">
              تعذر عرض الصفحة مؤقتاً
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              حدث تعارض في الجلسة أو الذاكرة المؤقتة للمتصفح. يمكنك إعادة تحميل المنظومة أو تنظيف الذاكرة المؤقتة دون أي تأثير على بياناتك في الخادم.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة تحميل المنظومة</span>
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetClientCache()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-cyan-400/30 text-cyan-100 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>إصلاح الذاكرة المؤقتة وإعادة الفتح</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
