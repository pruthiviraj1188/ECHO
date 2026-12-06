import { useEffect, useState } from "react";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogIn,
  Mail,
  Lock,
} from "lucide-react";
import { fetchHealth, type HealthResponse } from "../lib/api";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { AmbientParticles } from "./AmbientParticles";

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
    <div
      className="min-h-screen flex items-center justify-center p-5 sm:p-8 relative overflow-hidden"
      style={{
        background:
          "radial-gradient(circle at 20% 15%, rgba(232, 210, 181, 0.52) 0%, rgba(247, 243, 236, 0.94) 52%, rgba(165, 167, 155, 0.18) 100%)",
      }}
    >
      <AmbientParticles density={42} />
      {/* Ambient drifting gradient orbs */}
      <div
        aria-hidden="true"
        className="echo-login-orb-a pointer-events-none absolute -top-32 -right-32 h-[28rem] w-[28rem] rounded-full opacity-45 blur-3xl"
        style={{ backgroundColor: "#E8D2B5" }}
      />
      <div
        aria-hidden="true"
        className="echo-login-orb-b pointer-events-none absolute -bottom-36 -left-24 h-[26rem] w-[26rem] rounded-full opacity-30 blur-3xl"
        style={{ backgroundColor: "#A5A79B" }}
      />
      <div
        aria-hidden="true"
        className="echo-login-orb-a pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[30rem] w-[30rem] rounded-full opacity-15 blur-3xl"
        style={{ backgroundColor: "#590907" }}
      />

      {/* Subtle concentric memory rings */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 800"
        className="echo-login-orbit pointer-events-none absolute top-1/2 left-1/2 w-[820px] h-[820px] opacity-30"
      >
        <circle
          cx="400"
          cy="400"
          r="265"
          fill="none"
          stroke="#590907"
          strokeOpacity="0.18"
          strokeWidth="1"
          strokeDasharray="10 14"
        />
        <ellipse
          cx="400"
          cy="400"
          rx="340"
          ry="165"
          transform="rotate(-22 400 400)"
          fill="none"
          stroke="#827A70"
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="6 10"
        />
        <circle cx="400" cy="135" r="3" fill="#590907" fillOpacity="0.35" />
        <circle cx="628" cy="532" r="2.5" fill="#827A70" fillOpacity="0.4" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 800 800"
        className="echo-login-orbit-reverse pointer-events-none absolute top-1/2 left-1/2 w-[920px] h-[920px] opacity-25"
      >
        <ellipse
          cx="400"
          cy="400"
          rx="375"
          ry="195"
          transform="rotate(28 400 400)"
          fill="none"
          stroke="#590907"
          strokeOpacity="0.15"
          strokeWidth="1"
          strokeDasharray="24 18"
        />
        <circle cx="152" cy="495" r="2.5" fill="#590907" fillOpacity="0.3" />
      </svg>

      <div
        className="relative z-10 w-full max-w-[430px] rounded-[26px] border border-[#E4DACE] p-7 sm:p-9 space-y-6 animate-page-enter"
        style={{
          backgroundColor: "rgba(252, 249, 244, 0.88)",
          backdropFilter: "blur(14px)",
          boxShadow:
            "0 24px 50px -16px rgba(41, 37, 34, 0.11), 0 4px 14px -4px rgba(89, 9, 7, 0.05)",
        }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 border border-[#4A0705]"
            style={{
              background: "linear-gradient(180deg, #6A0D0A 0%, #590907 100%)",
              boxShadow: "0 8px 18px -6px rgba(89, 9, 7, 0.42)",
            }}
          >
            <Sparkles className="h-5 w-5 text-[#E8D2B5]" />
          </div>
          <div>
            <h1 className="font-display text-2xl text-[#292522] leading-tight">Project Echo</h1>
            <p className="text-xs font-medium text-[#827A70] tracking-wide mt-0.5">
              The Memory That Never Forgets
            </p>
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
            <label htmlFor="email" className="block text-xs font-semibold text-[#292522] mb-1.5">
              Email
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#827A70] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@organization.com"
                className="echo-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-[#292522] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#827A70] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="echo-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={signingIn}
            className="echo-btn-primary w-full flex items-center justify-center gap-2 rounded-xl font-medium text-sm py-2.5 px-4 cursor-pointer disabled:opacity-50"
          >
            {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            <span>Sign in</span>
          </button>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-[#590907]/8 border border-[#590907]/25 px-3.5 py-2.5 text-xs text-[#590907] font-medium"
          >
            {errorMsg}
          </div>
        )}

        <div className="pt-3 border-t border-[#E4DACE] text-xs text-[#827A70] flex items-center justify-between">
          <span>Server status</span>
          {loadingHealth ? (
            <span className="inline-flex items-center gap-1.5 text-[#827A70]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#590907]" />
              {wakingUp ? "Waking up the server…" : "Checking…"}
            </span>
          ) : healthError ? (
            <span className="inline-flex items-center gap-1.5 text-[#590907] font-medium">
              <AlertCircle className="h-3.5 w-3.5" />
              Offline
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[#292522] font-medium bg-[#A5A79B]/22 px-2.5 py-0.5 rounded-full border border-[#A5A79B]/40">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#590907]" />
              Connected ({health?.status})
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
