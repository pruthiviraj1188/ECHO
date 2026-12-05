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
import { ScrollTimeline } from "../components/ScrollTimeline";
import { Badge, Card, EmptyState, PageHeader } from "../components/ui";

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
      <PageHeader
        eyebrow="Intelligence & Graph"
        title="Insights"
        description="Memory evolution, detected contradictions, entity connections, and knowledge gaps."
      />

      <div className="flex flex-wrap gap-2 border-b border-[#E4DACE] pb-3.5" role="tablist">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
              tab === id
                ? "bg-[#590907] text-[#FCF9F4] shadow-2xs"
                : "text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-[#827A70]">Loading insights…</div>
      ) : (
        <div key={tab} className="animate-page-enter">
          {tab === "timeline" && (
            <Card>
              {timeline.length === 0 ? (
                <EmptyState
                  icon={<GitCommitHorizontal className="h-5 w-5" />}
                  title="No timeline entries yet"
                  description="Upload documents to populate decisions and historical events across your projects."
                />
              ) : (
                <ScrollTimeline items={timeline} />
              )}
            </Card>
          )}

          {tab === "conflicts" && (
            <div className="space-y-4">
              {conflicts.length === 0 ? (
                <EmptyState
                  icon={<AlertTriangle className="h-5 w-5" />}
                  title="No contradictions detected"
                  description="Echo automatically flags conflicting statements across older and newer documents while preserving both records."
                />
              ) : (
                conflicts.map((c) => (
                  <Card key={c.id} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#292522]">{c.conflict_summary}</p>
                      <Badge variant="sage">Both records preserved</Badge>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl border border-[#D4C5B4] bg-[#E8D2B5]/35 p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#590907]">
                            Older statement
                          </span>
                          <Badge variant="cream">Possibly outdated</Badge>
                        </div>
                        <p className="text-sm text-[#292522] leading-relaxed">{c.older_statement}</p>
                        <p className="text-xs text-[#827A70]">
                          {c.older_source_label} · {c.older_date || "Date N/A"}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[#A5A79B]/55 bg-[#A5A79B]/18 p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#292522]">
                            Newer statement
                          </span>
                          <Badge variant="burgundy">Current</Badge>
                        </div>
                        <p className="text-sm text-[#292522] font-medium leading-relaxed">{c.newer_statement}</p>
                        <p className="text-xs text-[#827A70]">
                          {c.newer_source_label} · {c.newer_date || "Date N/A"}
                        </p>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          )}

          {tab === "connections" && <ConnectionsTab token={token} />}

          {tab === "analytics" && analytics && (
            <div className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <Card className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#292522]">Knowledge added over time</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analytics.knowledge_over_time}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E4DACE" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#827A70" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#827A70" }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#FCF9F4",
                            borderColor: "#E4DACE",
                            borderRadius: "12px",
                            fontSize: "12px",
                            color: "#292522",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="documents"
                          stroke="#590907"
                          strokeWidth={2.25}
                          dot={{ r: 3.5, fill: "#590907" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#292522]">Top projects &amp; topics</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.top_topics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E4DACE" />
                        <XAxis dataKey="topic" tick={{ fontSize: 11, fill: "#827A70" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#827A70" }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#FCF9F4",
                            borderColor: "#E4DACE",
                            borderRadius: "12px",
                            fontSize: "12px",
                            color: "#292522",
                          }}
                        />
                        <Bar dataKey="count" fill="#590907" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>

              <div className="grid gap-6 md:grid-cols-3">
                <Card tone="cream" className="space-y-2 flex flex-col justify-center">
                  <h3 className="text-sm font-semibold text-[#292522]">Discovery usefulness</h3>
                  <p className="font-display text-4xl text-[#590907]">
                    {analytics.discovery_stats.usefulness_rate !== null
                      ? `${analytics.discovery_stats.usefulness_rate}%`
                      : "—"}
                  </p>
                  <p className="text-xs text-[#827A70]">
                    {analytics.discovery_stats.useful} useful out of {analytics.discovery_stats.rated} rated (
                    {analytics.discovery_stats.total} total)
                  </p>
                </Card>

                <Card className="md:col-span-2 space-y-3">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-[#590907]" />
                    <h3 className="text-sm font-semibold text-[#292522]">
                      Information gaps (unanswered questions)
                    </h3>
                  </div>
                  {analytics.information_gaps.length === 0 ? (
                    <p className="text-xs text-[#827A70]">No unanswered questions recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-[#E4DACE]">
                      {analytics.information_gaps.map((g) => (
                        <li key={g.id} className="text-xs py-2.5 first:pt-0 last:pb-0">
                          <p className="font-semibold text-[#292522]">{g.question}</p>
                          <p className="text-[#827A70] mt-0.5">{g.reason}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
