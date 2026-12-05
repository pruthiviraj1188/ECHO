import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { Loader2 } from "lucide-react";

import { supabase } from "./lib/supabase";
import { apiRequest } from "./lib/api";
import type { DiscoveryItem, UserProfile } from "./types/echo";
import { ToastProvider } from "./components/Toast";
import { LoginPage } from "./components/LoginPage";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { KnowledgePage } from "./pages/KnowledgePage";
import { AskPage } from "./pages/AskPage";
import { DiscoveriesPage } from "./pages/DiscoveriesPage";
import { InsightsPage } from "./pages/InsightsPage";

function AppShell() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [newDiscoveriesCount, setNewDiscoveriesCount] = useState(0);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.access_token) {
      setProfile(null);
      return;
    }
    apiRequest<UserProfile>("/api/me", {}, session.access_token)
      .then(setProfile)
      .catch(() => {});
    apiRequest<DiscoveryItem[]>("/api/discoveries", {}, session.access_token)
      .then((items) => setNewDiscoveriesCount(items.filter((d) => d.status === "new").length))
      .catch(() => {});
  }, [session?.access_token]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F3EC] text-[#827A70] gap-2.5 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-[#590907]" />
        Loading Echo…
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  const token = session.access_token;

  return (
    <Layout profile={profile} newDiscoveriesCount={newDiscoveriesCount}>
      <Routes>
        <Route
          path="/"
          element={<HomePage token={token} displayName={profile?.display_name || "there"} />}
        />
        <Route path="/knowledge" element={<KnowledgePage token={token} profile={profile} />} />
        <Route path="/ask" element={<AskPage token={token} />} />
        <Route path="/discoveries" element={<DiscoveriesPage token={token} />} />
        <Route path="/insights" element={<InsightsPage token={token} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ToastProvider>
  );
}
