import { useEffect, useState } from "react";
import { Sparkles, CheckCircle2, AlertCircle, Loader2, LogIn, ShieldCheck, User } from "lucide-react";
import { fetchHealth, type HealthResponse } from "../lib/api";
import { DEMO_CREDENTIALS, isSupabaseConfigured, supabase } from "../lib/supabase";

const MEMBER_DEMO = {
  email: "member@echo.local",
  password: "EchoMember2026!",
};

export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);
  const [wakingUp, setWakingUp] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWakingUp(true), 1500);
    fetchHealth()
      .then((res) => setHealth(res))
      .catch((err: Error) => setHealthError(err.message))
      .finally(() => {
        clearTimeout(timer);
        setLoadingHealth(false);
        setWakingUp(false);
      });
    return () => clearTimeout(timer);
  }, []);

  async function handleSignIn(targetEmail: string, targetPassword: string) {
    setErrorMsg(null);
    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(
        "Supabase Auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env."
      );
      return;
    }
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password: targetPassword,
      });
      if (error) {
        setErrorMsg(error.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAFAF9] p-6">
      <div className="w-full max-w-md bg-white border border-[#E7E5E4] rounded-2xl shadow-xs p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-stone-900">Project Echo</h1>
            <p className="text-sm text-stone-500">The Memory That Never Forgets</p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSignIn(email, password);
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-stone-700 mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@organization.com"
              className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5]"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-stone-700 mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5]"
            />
          </div>
          <button
            type="submit"
            disabled={signingIn}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-medium text-sm py-2.5 px-4 transition-colors disabled:opacity-50"
          >
            {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            Sign in
          </button>
        </form>

        <div className="pt-4 border-t border-[#E7E5E4] space-y-2.5">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Demo Credentials</span>
            <span className="font-mono text-stone-700">{DEMO_CREDENTIALS.email}</span>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => {
              setEmail(DEMO_CREDENTIALS.email);
              setPassword(DEMO_CREDENTIALS.password);
              void handleSignIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] hover:bg-stone-50 text-stone-800 font-medium text-sm py-2.5 px-4 transition-colors"
          >
            <ShieldCheck className="h-4 w-4 text-[#4F46E5]" />
            Sign in with Demo ID (Admin)
          </button>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => {
              setEmail(MEMBER_DEMO.email);
              setPassword(MEMBER_DEMO.password);
              void handleSignIn(MEMBER_DEMO.email, MEMBER_DEMO.password);
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] hover:bg-stone-50 text-stone-600 font-medium text-xs py-2 px-4 transition-colors"
          >
            <User className="h-3.5 w-3.5 text-stone-500" />
            Sign in as Member Demo ({MEMBER_DEMO.email})
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        <div className="pt-3 border-t border-[#E7E5E4] text-xs text-stone-500 flex items-center justify-between">
          <span>Server status</span>
          {loadingHealth ? (
            <span className="inline-flex items-center gap-1.5 text-stone-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {wakingUp ? "Waking up the server…" : "Checking…"}
            </span>
          ) : healthError ? (
            <span className="inline-flex items-center gap-1.5 text-red-600">
              <AlertCircle className="h-3.5 w-3.5" />
              Offline
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Connected ({health?.status})
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
