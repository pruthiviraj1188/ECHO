import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  CartesianGrid,
} from "recharts";
import { GitCommitHorizontal, AlertTriangle, Network, BarChart3, HelpCircle } from "lucide-react";
import { apiRequest } from "../lib/api";
import type {
  AnalyticsResponse,
  ConflictItem,
  TimelineItem,
} from "../types/echo";
import { useToast } from "../components/Toast";
import { ConnectionsTab } from "../components/ConnectionsTab";

type Tab = "timeline" | "conflicts" | "connections" | "analytics";

export function InsightsPage({ token }: { token: string }) {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as Tab) || "timeline";
  const [tab, setTab] = useState<Tab>(
    ["timeline", "conflicts", "connections", "analytics"].includes(initialTab) ? initialTab : "timeline"
  );

  useEffect(() => {
    const connected = searchParams.get("connected");
    const err = searchParams.get("error");
    if (connected) {
      showToast(`Connected ${connected === "gmail" ? "Gmail" : "Google Drive"} successfully.`);
    } else if (err) {
      showToast(`Google connection failed: ${err}`, "error");
    }
  }, [searchParams, showToast]);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<TimelineItem[]>("/api/insights/timeline", {}, token),
      apiRequest<ConflictItem[]>("/api/insights/conflicts", {}, token),
      apiRequest<AnalyticsResponse>("/api/insights/analytics", {}, token),
    ])
      .then(([tl, cf, an]) => {
        setTimeline(tl);
        setConflicts(cf);
        setAnalytics(an);
      })
      .catch((err: Error) => showToast(err.message, "error"))
      .finally(() => setLoading(false));
  }, [token, showToast]);

  const tabs: { id: Tab; label: string; icon: typeof GitCommitHorizontal }[] = [
    { id: "timeline", label: "Timeline", icon: GitCommitHorizontal },
    { id: "conflicts", label: `Conflicts (${conflicts.length})`, icon: AlertTriangle },
    { id: "connections", label: "Connections", icon: Network },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Insights</h1>
        <p className="text-sm text-stone-500 mt-1">
          Memory evolution, detected contradictions, entity connections, and knowledge gaps.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E7E5E4] pb-3">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
              tab === id ? "bg-indigo-50 text-[#4F46E5]" : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-stone-500">Loading insights…</div>
      ) : (
        <>
          {/* Timeline Tab */}
          {tab === "timeline" && (
            <div className="bg-white border border-[#E7E5E4] rounded-2xl p-6">
              {timeline.length === 0 ? (
                <p className="text-sm text-stone-500 text-center py-6">
                  No timeline entries yet. Upload documents to populate decisions and historical events.
                </p>
              ) : (
                <ol className="relative border-l border-[#E7E5E4] ml-3 space-y-6">
                  {timeline.map((item) => (
                    <li key={item.id} className="ml-6">
                      <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-[#4F46E5] ring-4 ring-white" />
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        <span className="font-medium text-stone-700">{item.date || "Undated"}</span>
                        <span>·</span>
                        <span>{item.project}</span>
                        <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 capitalize">
                          {item.kind}
                        </span>
                        {item.status === "superseded" && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            Superseded
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-stone-900 mt-1">{item.title}</p>
                      {item.detail && <p className="text-xs text-stone-600 mt-1">Why: {item.detail}</p>}
                      <p className="text-[11px] text-stone-400 mt-1">{item.source}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          {/* Conflicts Tab */}
          {tab === "conflicts" && (
            <div className="space-y-4">
              {conflicts.length === 0 ? (
                <div className="bg-white border border-[#E7E5E4] rounded-2xl p-10 text-center text-sm text-stone-500">
                  No contradictions detected between documents.
                </div>
              ) : (
                conflicts.map((c) => (
                  <div key={c.id} className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-stone-900">{c.conflict_summary}</p>
                      <span className="text-xs text-stone-500 bg-stone-100 px-2.5 py-1 rounded-full">
                        Both records are preserved
                      </span>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                            Older statement
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800">
                            Possibly outdated
                          </span>
                        </div>
                        <p className="text-sm text-stone-900">{c.older_statement}</p>
                        <p className="text-xs text-stone-500">
                          {c.older_source_label} · {c.older_date || "Date N/A"}
                        </p>
                      </div>

                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                            Newer statement
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800">
                            Current
                          </span>
                        </div>
                        <p className="text-sm text-stone-900">{c.newer_statement}</p>
                        <p className="text-xs text-stone-500">
                          {c.newer_source_label} · {c.newer_date || "Date N/A"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Connections Tab */}
          {tab === "connections" && <ConnectionsTab token={token} />}

          {/* Analytics Tab */}
          {tab === "analytics" && analytics && (
            <div className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-stone-900">Knowledge added over time</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analytics.knowledge_over_time}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#78716C" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#78716C" }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="documents" stroke="#4F46E5" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-stone-900">Top projects &amp; topics</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.top_topics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                        <XAxis dataKey="topic" tick={{ fontSize: 11, fill: "#78716C" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#78716C" }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="grid gap-6 md:grid-cols-3">
                <div className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-2">
                  <h3 className="text-sm font-semibold text-stone-900">Discovery usefulness</h3>
                  <p className="text-3xl font-semibold text-[#4F46E5]">
                    {analytics.discovery_stats.usefulness_rate !== null
                      ? `${analytics.discovery_stats.usefulness_rate}%`
                      : "—"}
                  </p>
                  <p className="text-xs text-stone-500">
                    {analytics.discovery_stats.useful} useful out of {analytics.discovery_stats.rated} rated (
                    {analytics.discovery_stats.total} total)
                  </p>
                </div>

                <div className="md:col-span-2 bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-stone-500" />
                    <h3 className="text-sm font-semibold text-stone-900">Information gaps (unanswered questions)</h3>
                  </div>
                  {analytics.information_gaps.length === 0 ? (
                    <p className="text-xs text-stone-500">No unanswered questions recorded yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {analytics.information_gaps.map((g) => (
                        <li key={g.id} className="text-xs border-b border-[#E7E5E4] last:border-0 pb-2">
                          <p className="font-medium text-stone-800">{g.question}</p>
                          <p className="text-stone-400 mt-0.5">{g.reason}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
