import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Lightbulb,
  ThumbsUp,
  ThumbsDown,
  Search,
  ChevronDown,
  ChevronUp,
  FileText,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import type { DiscoveryItem } from "../types/echo";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, EmptyState, PageHeader, Textarea } from "../components/ui";

function cleanCardText(text: string, maxChars = 300): string {
  const cleaned = (text || "")
    .replace(/^.*FICTIONAL DEMONSTRATION DATA.*$/gim, "")
    .replace(/[`*_#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars - 1).trimEnd() + "…";
}

function extractDocSearchTerm(sourceLabel?: string | null): string {
  if (!sourceLabel) return "";
  return sourceLabel.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

export function DiscoveriesPage({ token }: { token: string }) {
  const { showToast } = useToast();
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [problemInput, setProblemInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});

  const loadDiscoveries = useCallback(async () => {
    try {
      const res = await apiRequest<DiscoveryItem[]>("/api/discoveries", {}, token);
      setItems(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load discoveries", "error");
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    void loadDiscoveries();
  }, [loadDiscoveries]);

  async function handleManualSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!problemInput.trim() || searching) return;
    setSearching(true);
    try {
      const res = await apiRequest<{ discoveries: DiscoveryItem[]; count: number }>(
        "/api/discoveries/manual",
        {
          method: "POST",
          body: JSON.stringify({ problem_description: problemInput.trim() }),
        },
        token
      );
      if (res.count === 0) {
        showToast("No relevant historical matches found for that problem.");
      } else {
        showToast(`Found ${res.count} relevant past approach(es).`);
        setProblemInput("");
        await loadDiscoveries();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Discovery search failed", "error");
    } finally {
      setSearching(false);
    }
  }

  async function submitFeedback(id: string, feedback: "useful" | "not_relevant") {
    try {
      const updated = await apiRequest<DiscoveryItem>(
        `/api/discoveries/${id}/feedback`,
        {
          method: "PATCH",
          body: JSON.stringify({ feedback, status: "reviewed" }),
        },
        token
      );
      setItems((prev) => prev.map((item) => (item.id === id ? updated : item)));
      showToast("Feedback recorded.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save feedback", "error");
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Proactive Recall"
        title="Forgotten Knowledge"
        description="Helpful past solutions surfaced automatically when new documents arrive, or when you describe a current problem."
      />

      <Card>
        <form onSubmit={handleManualSearch} className="space-y-3.5">
          <label htmlFor="problem-box" className="block text-sm font-semibold text-[#292522]">
            Describe a problem you&apos;re facing
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <Textarea
              id="problem-box"
              rows={2}
              required
              minLength={10}
              value={problemInput}
              onChange={(e) => setProblemInput(e.target.value)}
              placeholder="e.g., Our product listing API is slow under load, with high database CPU…"
              className="flex-1"
            />
            <Button
              type="submit"
              loading={searching}
              icon={<Search className="h-4 w-4" />}
              className="self-start sm:self-stretch shrink-0"
            >
              Find past approaches
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <div className="p-10 text-center text-sm text-[#827A70]">Loading discoveries…</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-5 w-5" />}
          title="No discoveries surfaced yet"
          description="Upload a project report or describe a problem above to see relevant past approaches."
        />
      ) : (
        <div className="space-y-5">
          {items.map((d) => {
            const showDetails = Boolean(expandedDetails[d.id]);
            const docSearch = extractDocSearchTerm(d.historical_source_label);
            return (
              <article key={d.id} className="echo-card p-6 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge
                    variant={d.relevance_label === "High" ? "burgundy" : "sage"}
                    title={`Relevance score: ${d.relevance_score}`}
                  >
                    {d.relevance_label} relevance
                  </Badge>
                  <span className="text-xs font-medium text-[#827A70]">
                    {new Date(d.created_at).toLocaleDateString()}
                  </span>
                </div>

                <div className="rounded-2xl bg-[#F7F3EC] border border-[#E4DACE] p-4 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#827A70]">
                    Your current issue
                  </span>
                  <p className="text-sm text-[#292522] font-semibold leading-relaxed">
                    {cleanCardText(d.current_issue_text, 300)}
                  </p>
                </div>

                <div className="grid gap-3.5 md:grid-cols-2 text-sm">
                  <div className="rounded-2xl border border-[#E4DACE] bg-[#FCF9F4] p-4 space-y-1.5">
                    <span className="text-xs font-semibold text-[#292522]">What happened before</span>
                    <p className="text-sm text-[#827A70] leading-relaxed">
                      {cleanCardText(d.historical_issue_text, 300)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#E8D2B5]/38 border border-[#D4C5B4] p-4 space-y-1.5">
                    <span className="text-xs font-semibold text-[#590907]">What fixed it</span>
                    <p className="text-sm text-[#292522] font-medium leading-relaxed">
                      {cleanCardText(d.historical_solution_text, 450)}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#E4DACE] bg-[#FCF9F4] p-4 space-y-1.5">
                    <span className="text-xs font-semibold text-[#292522]">Why it may help</span>
                    <p className="text-xs text-[#827A70] leading-relaxed">
                      {cleanCardText(d.explanation, 260)}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#E4DACE] bg-[#FCF9F4] p-4 space-y-1.5">
                    <span className="text-xs font-semibold text-[#292522]">What may be different</span>
                    <p className="text-xs text-[#827A70] leading-relaxed">
                      {cleanCardText(d.differences, 260)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <Link
                    to={`/knowledge?search=${encodeURIComponent(docSearch)}`}
                    className="inline-flex items-center gap-1.5 font-medium text-[#590907] hover:underline"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Source: {d.historical_source_label || "Historical document"}
                  </Link>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDetails((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                    }
                    className="inline-flex items-center gap-1 text-[#827A70] hover:text-[#292522] font-medium cursor-pointer"
                  >
                    {showDetails ? (
                      <>
                        Hide details <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Show details <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>

                {showDetails && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#292522] bg-[#F7F3EC] border border-[#E4DACE] rounded-2xl p-3.5 animate-page-enter">
                    <span className="font-semibold text-[#827A70] mr-1">How these are connected:</span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#FCF9F4] border border-[#E4DACE] truncate max-w-[190px]">
                      {d.current_source_label || "Current issue"}
                    </span>
                    <span className="text-[#590907] font-medium">→ similar problem (inferred) →</span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#FCF9F4] border border-[#E4DACE] truncate max-w-[190px]">
                      {d.historical_source_label || "Past issue"}
                    </span>
                    <span className="text-[#590907] font-medium">→ solved by →</span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#E8D2B5]/60 text-[#590907] font-medium border border-[#D4C5B4] truncate max-w-[190px]">
                      {cleanCardText(d.historical_solution_text, 60)}
                    </span>
                  </div>
                )}

                <div className="pt-3.5 border-t border-[#E4DACE] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[#827A70]">Was this helpful?</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void submitFeedback(d.id, "useful")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-150 cursor-pointer ${
                        d.feedback === "useful"
                          ? "bg-[#590907] border-[#590907] text-[#FCF9F4]"
                          : "border-[#E4DACE] bg-[#FCF9F4] text-[#292522] hover:bg-[#E8D2B5]/40"
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      Useful
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitFeedback(d.id, "not_relevant")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-150 cursor-pointer ${
                        d.feedback === "not_relevant"
                          ? "bg-[#A5A79B]/35 border-[#A5A79B] text-[#292522]"
                          : "border-[#E4DACE] bg-[#FCF9F4] text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40"
                      }`}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                      Not relevant
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
