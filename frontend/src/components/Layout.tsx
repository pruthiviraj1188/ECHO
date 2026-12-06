import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  BookOpen,
  MessageSquare,
  Lightbulb,
  LineChart,
  Search,
  Plus,
  Bell,
  LogOut,
  Menu,
  X,
  Sparkles,
} from "lucide-react";
import type { UserProfile } from "../types/echo";
import { supabase } from "../lib/supabase";
import { AmbientParticles } from "./AmbientParticles";

interface LayoutProps {
  profile: UserProfile | null;
  newDiscoveriesCount: number;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/knowledge", label: "Knowledge", icon: BookOpen },
  { to: "/ask", label: "Ask Echo", icon: MessageSquare },
  { to: "/discoveries", label: "Discoveries", icon: Lightbulb },
  { to: "/insights", label: "Insights", icon: LineChart },
];

export function Layout({ profile, newDiscoveriesCount, children }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [menuOpen]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  async function handleSignOut() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setMenuOpen(false);
  }

  function handleGlobalSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/knowledge?search=${encodeURIComponent(searchQuery.trim())}`);
  }

  const initials = (profile?.display_name || profile?.email || "E")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-[#F7F3EC] text-[#292522] relative">
      <AmbientParticles density={36} />
      <aside className="hidden md:flex md:w-64 md:flex-col md:sticky md:top-0 md:h-screen border-r border-[#A5A79B]/40 bg-[#A5A79B]/22 backdrop-blur-xs shrink-0 relative z-10">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[#A5A79B]/35">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border border-[#4A0705]"
            style={{
              background: "linear-gradient(180deg, #6A0D0A 0%, #590907 100%)",
              boxShadow: "0 4px 12px -4px rgba(89, 9, 7, 0.35)",
            }}
          >
            <Sparkles className="h-4 w-4 text-[#E8D2B5]" />
          </div>
          <div className="min-w-0">
            <span className="font-display text-lg text-[#292522] block leading-none">Echo</span>
            <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#827A70] block mt-1">
              Living Memory
            </span>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? "bg-[#FCF9F4] text-[#590907] shadow-xs border border-[#E4DACE]"
                    : "text-[#292522]/80 hover:bg-[#FCF9F4]/60 hover:text-[#292522] border border-transparent"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#590907]"
                    />
                  )}
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 transition-transform duration-200 group-hover:scale-105 ${
                        isActive ? "text-[#590907] stroke-[2]" : "text-[#827A70] stroke-[1.75]"
                      }`}
                    />
                    {label}
                  </span>
                  {label === "Discoveries" && newDiscoveriesCount > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-full transition-colors ${
                        isActive
                          ? "bg-[#590907] text-[#FCF9F4]"
                          : "bg-[#E8D2B5] text-[#590907] border border-[#E4DACE]"
                      }`}
                    >
                      {newDiscoveriesCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-[#A5A79B]/35">
          <div className="rounded-xl bg-[#FCF9F4]/75 border border-[#E4DACE] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#292522] truncate">
              {profile?.display_name || "Workspace Member"}
            </p>
            <p className="text-[11px] text-[#827A70] capitalize mt-0.5">
              {profile?.role || "member"} access
            </p>
          </div>
        </div>
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#292522]/35 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-[#F7F3EC] border-r border-[#E4DACE] flex flex-col z-50 animate-drawer-enter">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#E4DACE] bg-[#A5A79B]/20">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-[#590907] text-[#E8D2B5] flex items-center justify-center">
                  <Sparkles className="h-4 w-4" />
                </div>
                <span className="font-display text-lg text-[#292522]">Echo</span>
              </div>
              <button
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-xl text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40 cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="p-3.5 space-y-1.5 flex-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-[#FCF9F4] text-[#590907] border border-[#E4DACE] shadow-2xs"
                        : "text-[#292522]/80 hover:bg-[#E8D2B5]/35"
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4" />
                    {label}
                  </span>
                  {label === "Discoveries" && newDiscoveriesCount > 0 && (
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[#590907] text-[#FCF9F4]">
                      {newDiscoveriesCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="sticky top-0 z-30 h-16 bg-[#FCF9F4]/90 backdrop-blur-md border-b border-[#E4DACE] px-4 md:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden p-2 rounded-xl text-[#292522] hover:bg-[#E8D2B5]/40 transition-colors cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <form onSubmit={handleGlobalSearch} className="relative flex-1">
              <Search className="h-4 w-4 text-[#827A70] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search organizational memory…"
                className="echo-input w-full pl-10 pr-3.5 py-2 text-sm rounded-xl"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => navigate("/knowledge?add=1")}
              className="echo-btn-primary inline-flex items-center gap-1.5 rounded-xl text-sm font-medium px-3.5 py-2 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add knowledge</span>
            </button>

            <button
              onClick={() => navigate("/discoveries")}
              className="relative p-2.5 rounded-xl text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40 border border-transparent hover:border-[#E4DACE] transition-all duration-150 cursor-pointer"
              aria-label="New discoveries"
              title="Discoveries"
            >
              <Bell className="h-4 w-4" />
              {newDiscoveriesCount > 0 && (
                <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#590907] ring-2 ring-[#FCF9F4]" />
              )}
            </button>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="h-9 w-9 rounded-full bg-[#E8D2B5] border border-[#D4C5B4] text-[#590907] text-xs font-semibold flex items-center justify-center hover:ring-2 hover:ring-[#590907]/25 transition-all cursor-pointer"
                aria-label="Account menu"
              >
                {initials}
              </button>
              {menuOpen && (
                <div
                  className="absolute right-0 mt-2.5 w-64 bg-[#FCF9F4] border border-[#E4DACE] rounded-2xl p-3.5 z-50 space-y-3 animate-modal-enter"
                  style={{ boxShadow: "var(--shadow-modal)" }}
                >
                  <div className="pb-2.5 border-b border-[#E4DACE]">
                    <p className="text-sm font-semibold text-[#292522] truncate">
                      {profile?.display_name || "Echo User"}
                    </p>
                    <p className="text-xs text-[#827A70] truncate mt-0.5">{profile?.email}</p>
                    <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#590907]/10 text-[#590907] border border-[#590907]/20 capitalize">
                      {profile?.role || "member"}
                    </span>
                  </div>
                  <button
                    onClick={() => void handleSignOut()}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#292522] hover:bg-[#E8D2B5]/45 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 text-[#590907]" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main key={location.pathname} className="flex-1 p-4 sm:p-6 md:p-8 max-w-6xl w-full mx-auto animate-page-enter">
          {children}
        </main>
      </div>
    </div>
  );
}
