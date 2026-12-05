import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Layers,
  FolderKanban,
  Lightbulb,
  ArrowRight,
  GitCommitHorizontal,
  Activity,
  Plus,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import type { OverviewResponse } from "../types/echo";
import { useToast } from "../components/Toast";
import { Badge, Card, CardHeader, EmptyState, LoadingSkeleton, PageHeader } from "../components/ui";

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
    return <LoadingSkeleton rows={2} />;
  }

  const stats = data?.stats || { documents: 0, chunks: 0, projects: 0, discoveries: 0 };

  const statItems = [
    { label: "Documents", value: stats.documents, icon: FileText, to: "/knowledge" },
    { label: "Knowledge chunks", value: stats.chunks, icon: Layers, to: "/knowledge" },
    { label: "Projects", value: stats.projects, icon: FolderKanban, to: "/insights?tab=connections" },
    { label: "Connections found", value: stats.discoveries, icon: Lightbulb, to: "/discoveries" },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Organizational Overview"
        title={`Welcome back, ${displayName.split(" ")[0]}`}
        description="Your organization's living memory — indexed, connected, and proactively surfaced."
        action={
          <Link
            to="/ask"
            className="echo-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-[#292522]"
          >
            <span>Query memory</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#590907]" />
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {statItems.map(({ label, value, icon: Icon, to }, idx) => (
          <Link
            key={label}
            to={to}
            className={`h-full echo-card-interactive p-5 flex items-center justify-between gap-3 animate-page-enter stagger-${idx + 1}`}
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#827A70] truncate">{label}</p>
              <p className="font-display text-3xl text-[#292522] mt-1 leading-none">{value}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#E8D2B5]/55 border border-[#E4DACE] text-[#590907] flex items-center justify-center shrink-0">
              <Icon className="h-4 w-4" />
            </div>
          </Link>
        ))}
      </div>

      <Card className="w-full space-y-5 animate-page-enter stagger-2">
        <CardHeader
          icon={<Lightbulb className="h-4 w-4" />}
          title="New discoveries"
          subtitle="Historical solutions automatically matched against recent context"
          action={
            <Link
              to="/discoveries"
              className="text-xs font-semibold text-[#590907] hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />

        {!data?.top_discoveries?.length ? (
          <EmptyState
            icon={<Lightbulb className="h-5 w-5" />}
            title="No proactive discoveries yet"
            description="Upload a project report or describe a current technical problem on the Discoveries page to surface forgotten solutions."
            action={
              <Link
                to="/knowledge?add=1"
                className="echo-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                Add knowledge
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
            {data.top_discoveries.map((d) => (
              <Link
                key={d.id}
                to="/discoveries"
                className="group h-full flex flex-col justify-between rounded-2xl border border-[#E4DACE] bg-[#F7F3EC]/70 hover:bg-[#E8D2B5]/35 hover:border-[#D4C5B4] p-5 transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={d.relevance_label === "High" ? "burgundy" : "sage"}>
                      {d.relevance_label} relevance
                    </Badge>
                    <span className="text-[11px] font-medium text-[#827A70] capitalize shrink-0">
                      {d.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#292522] line-clamp-2 min-h-[2.5rem] leading-snug group-hover:text-[#590907] transition-colors">
                    {d.current_issue_text}
                  </p>
                  <p className="text-xs text-[#827A70] line-clamp-2 min-h-[2.25rem] leading-relaxed">
                    Past approach: {d.historical_solution_text}
                  </p>
                </div>
                <p className="text-[11px] text-[#827A70]/90 truncate mt-3.5 pt-2.5 border-t border-[#E4DACE]/70">
                  {d.historical_source_label}
                </p>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        <Card className="h-full flex flex-col space-y-4 animate-page-enter stagger-3">
          <CardHeader
            icon={<GitCommitHorizontal className="h-4 w-4" />}
            title="Recent decisions"
            subtitle="Extracted architectural and organizational choices"
          />
          {!data?.recent_decisions?.length ? (
            <p className="text-sm text-[#827A70] py-4">No decisions extracted yet.</p>
          ) : (
            <ul className="divide-y divide-[#E4DACE] flex-1">
              {data.recent_decisions.map((dec) => (
                <li key={dec.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                  <p className="text-sm font-medium text-[#292522] leading-snug line-clamp-2">
                    {dec.decision_text}
                  </p>
                  {dec.rationale && (
                    <p className="text-xs text-[#827A70] leading-relaxed line-clamp-2">
                      Why: {dec.rationale}
                    </p>
                  )}
                  <p className="text-[11px] font-medium text-[#827A70] pt-0.5 truncate">
                    <span className="text-[#590907]">{dec.projects?.name || "General"}</span> ·{" "}
                    {dec.decision_date || "Date N/A"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="h-full flex flex-col space-y-4 animate-page-enter stagger-4">
          <CardHeader
            icon={<Activity className="h-4 w-4" />}
            title="Recent activity"
            subtitle="Latest ingestion, indexing, and discovery events"
          />
          {!data?.recent_activity?.length ? (
            <p className="text-sm text-[#827A70] py-4">No activity recorded yet.</p>
          ) : (
            <ul className="divide-y divide-[#E4DACE] flex-1">
              {data.recent_activity.map((act) => (
                <li
                  key={act.id}
                  className="flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <p className="text-sm text-[#292522] leading-snug line-clamp-2">{act.summary}</p>
                  <span className="text-[11px] font-medium text-[#827A70] shrink-0 bg-[#F7F3EC] px-2 py-0.5 rounded-md border border-[#E4DACE]">
                    {new Date(act.created_at).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
