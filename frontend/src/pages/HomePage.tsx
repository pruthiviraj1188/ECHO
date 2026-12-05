import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Layers, FolderKanban, Lightbulb, ArrowRight, GitCommitHorizontal, Activity } from "lucide-react";
import { apiRequest } from "../lib/api";
import type { OverviewResponse } from "../types/echo";
import { useToast } from "../components/Toast";

export function HomePage({ token, displayName }: { token: string; displayName: string }) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    apiRequest<OverviewResponse>("/api/overview", {}, token)
      .then(setData)
      .catch((err: Error) => showToast(err.message, "error"))
      .finally(() => setLoading(false));
  }, [token, showToast]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-stone-200 rounded-lg" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-[#E7E5E4] rounded-2xl" />
          ))}
        </div>
        <div className="h-48 bg-white border border-[#E7E5E4] rounded-2xl" />
      </div>
    );
  }

  const stats = data?.stats || { documents: 0, chunks: 0, projects: 0, discoveries: 0 };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
          Welcome back, {displayName.split(" ")[0]}
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Your organization&apos;s living memory—indexed, connected, and proactively surfaced.
        </p>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Documents", value: stats.documents, icon: FileText },
          { label: "Knowledge chunks", value: stats.chunks, icon: Layers },
          { label: "Projects", value: stats.projects, icon: FolderKanban },
          { label: "Connections found", value: stats.discoveries, icon: Lightbulb },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-white border border-[#E7E5E4] rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-stone-500">{label}</p>
              <p className="text-2xl font-semibold text-stone-900 mt-1">{value}</p>
            </div>
            <div className="h-9 w-9 rounded-xl bg-stone-100 text-stone-600 flex items-center justify-center">
              <Icon className="h-4 w-4" />
            </div>
          </div>
        ))}
      </div>

      {/* Prominent New Discoveries Panel */}
      <section className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-[#4F46E5]" />
            <h2 className="text-base font-semibold text-stone-900">New discoveries</h2>
          </div>
          <Link to="/discoveries" className="text-xs font-medium text-[#4F46E5] hover:underline inline-flex items-center gap-1">
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {!data?.top_discoveries?.length ? (
          <div className="py-6 text-center text-sm text-stone-500">
            No proactive discoveries yet. Upload a project report or describe a problem on the Discoveries page.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {data.top_discoveries.map((d) => (
              <Link
                key={d.id}
                to="/discoveries"
                className="block rounded-xl border border-[#E7E5E4] p-4 hover:border-indigo-200 hover:bg-indigo-50/20 transition-colors space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      d.relevance_label === "High"
                        ? "bg-indigo-50 text-[#4F46E5]"
                        : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {d.relevance_label} relevance
                  </span>
                  <span className="text-[11px] text-stone-400">{d.status}</span>
                </div>
                <p className="text-sm font-medium text-stone-900 line-clamp-2">{d.current_issue_text}</p>
                <p className="text-xs text-stone-500 line-clamp-2">
                  Past approach: {d.historical_solution_text}
                </p>
                <p className="text-[11px] text-stone-400 truncate">{d.historical_source_label}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Recent Decisions & Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <GitCommitHorizontal className="h-4 w-4 text-stone-500" />
            <h2 className="text-base font-semibold text-stone-900">Recent decisions</h2>
          </div>
          {!data?.recent_decisions?.length ? (
            <p className="text-sm text-stone-500 py-4">No decisions extracted yet.</p>
          ) : (
            <ul className="space-y-3">
              {data.recent_decisions.map((dec) => (
                <li key={dec.id} className="border-b border-[#E7E5E4] last:border-0 pb-3 last:pb-0">
                  <p className="text-sm font-medium text-stone-900">{dec.decision_text}</p>
                  {dec.rationale && <p className="text-xs text-stone-600 mt-1">Why: {dec.rationale}</p>}
                  <p className="text-[11px] text-stone-400 mt-1">
                    {dec.projects?.name || "General"} · {dec.decision_date || "Date N/A"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-stone-500" />
            <h2 className="text-base font-semibold text-stone-900">Recent activity</h2>
          </div>
          {!data?.recent_activity?.length ? (
            <p className="text-sm text-stone-500 py-4">No activity recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {data.recent_activity.map((act) => (
                <li key={act.id} className="flex items-start justify-between gap-3 border-b border-[#E7E5E4] last:border-0 pb-3 last:pb-0">
                  <p className="text-sm text-stone-700">{act.summary}</p>
                  <span className="text-[11px] text-stone-400 shrink-0">
                    {new Date(act.created_at).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
