import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export const DEMO_CREDENTIALS = {
  email: import.meta.env.VITE_DEMO_EMAIL || "demo@echo.local",
  password: import.meta.env.VITE_DEMO_PASSWORD || "EchoDemo2026!",
};
