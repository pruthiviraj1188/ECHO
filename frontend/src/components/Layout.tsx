import { useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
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
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
    <div className="min-h-screen flex bg-[#FAFAF9] text-stone-900">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-56 md:flex-col border-r border-[#E7E5E4] bg-white">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-[#E7E5E4]">
          <div className="h-7 w-7 rounded-lg bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="font-semibold tracking-tight text-stone-900">Echo</span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-indigo-50 text-[#4F46E5]"
                    : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 stroke-[1.75]" />
                {label}
              </span>
              {label === "Discoveries" && newDiscoveriesCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded-full bg-indigo-100 text-[#4F46E5]">
                  {newDiscoveriesCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div className="fixed inset-0 bg-black/20" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-64 max-w-xs bg-white border-r border-[#E7E5E4] flex flex-col z-50">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E7E5E4]">
              <span className="font-semibold text-stone-900">Echo</span>
              <button onClick={() => setMobileNavOpen(false)} className="p-1 text-stone-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium ${
                      isActive ? "bg-indigo-50 text-[#4F46E5]" : "text-stone-600 hover:bg-stone-100"
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-[#E7E5E4] px-4 md:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-stone-600 hover:bg-stone-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <form onSubmit={handleGlobalSearch} className="relative flex-1">
              <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents…"
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5]"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate("/knowledge?add=1")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium px-3.5 py-1.5 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add knowledge</span>
            </button>

            <button
              onClick={() => navigate("/discoveries")}
              className="relative p-2 rounded-xl text-stone-600 hover:bg-stone-100 transition-colors"
              aria-label="New discoveries"
              title="Discoveries"
            >
              <Bell className="h-4 w-4" />
              {newDiscoveriesCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#4F46E5]" />
              )}
            </button>

            <div className="relative">
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="h-8 w-8 rounded-full bg-stone-200 text-stone-700 text-xs font-semibold flex items-center justify-center hover:ring-2 hover:ring-[#4F46E5]/30 transition-all"
                aria-label="Account menu"
              >
                {initials}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E7E5E4] rounded-2xl shadow-md p-3 z-50 space-y-2.5">
                  <div className="pb-2 border-b border-[#E7E5E4]">
                    <p className="text-sm font-medium text-stone-900 truncate">
                      {profile?.display_name || "Echo User"}
                    </p>
                    <p className="text-xs text-stone-500 truncate">{profile?.email}</p>
                    <span className="inline-block mt-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 text-[#4F46E5] capitalize">
                      {profile?.role || "member"}
                    </span>
                  </div>
                  <button
                    onClick={() => void handleSignOut()}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-sm text-stone-700 hover:bg-stone-100 transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
