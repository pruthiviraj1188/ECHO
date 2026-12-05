import { useCallback, useEffect, useState } from "react";
import { Lightbulb, ThumbsUp, ThumbsDown, Loader2, Search, ArrowRight } from "lucide-react";
import { apiRequest } from "../lib/api";
import type { DiscoveryItem } from "../types/echo";
import { useToast } from "../components/Toast";

export function DiscoveriesPage({ token }: { token: string }) {
  const { showToast } = useToast();
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [problemInput, setProblemInput] = useState("");
  const [searching, setSearching] = useState(false);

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
        showToast(`Found ${res.count} relevant historical connection(s).`);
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Forgotten Knowledge</h1>
        <p className="text-sm text-stone-500 mt-1">
          Proactive connections surfaced automatically when new documents arrive, or when you describe a current challenge.
        </p>
      </div>

      {/* Trigger B: Manual Problem Input */}
      <form onSubmit={handleManualSearch} className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-3">
        <label htmlFor="problem-box" className="block text-sm font-semibold text-stone-900">
          Describe a problem you&apos;re facing
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="problem-box"
            type="text"
            required
            minLength={10}
            value={problemInput}
            onChange={(e) => setProblemInput(e.target.value)}
            placeholder="e.g., Intermittent database timeouts under load in Project Beta…"
            className="flex-1 rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5]"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium px-4 py-2.5 transition-colors disabled:opacity-50"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Find past approaches
          </button>
        </div>
      </form>

      {/* Discovery Story Cards */}
      {loading ? (
        <div className="p-8 text-center text-sm text-stone-500">Loading discoveries…</div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#E7E5E4] rounded-2xl p-10 text-center space-y-2">
          <Lightbulb className="h-6 w-6 text-stone-400 mx-auto" />
          <p className="text-sm font-medium text-stone-800">No discoveries surfaced yet</p>
          <p className="text-xs text-stone-500">
            Upload a new project report mentioning an issue, or describe a problem above to surface relevant past solutions.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((d) => (
            <article key={d.id} className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  title={`Relevance score: ${d.relevance_score}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    d.relevance_label === "High"
                      ? "bg-indigo-50 text-[#4F46E5]"
                      : "bg-stone-100 text-stone-700"
                  }`}
                >
                  {d.relevance_label} relevance
                </span>
                <span className="text-xs text-stone-400">
                  {new Date(d.created_at).toLocaleDateString()}
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl bg-[#FAFAF9] border border-[#E7E5E4] p-4 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    Your current issue
                  </span>
                  <p className="text-sm text-stone-900 font-medium">{d.current_issue_text}</p>
                  <p className="text-xs text-stone-500 pt-1">{d.current_source_label}</p>
                </div>

                <div className="rounded-xl bg-[#FAFAF9] border border-[#E7E5E4] p-4 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    Similar past issue
                  </span>
                  <p className="text-sm text-stone-900">{d.historical_issue_text}</p>
                  <p className="text-xs text-stone-500 pt-1">{d.historical_source_label}</p>
                </div>
              </div>

              <div className="rounded-xl bg-indigo-50/40 border border-indigo-100 p-4 space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5] flex items-center gap-1">
                  Previously documented approach to consider <ArrowRight className="h-3 w-3" />
                </span>
                <p className="text-sm text-stone-900 leading-relaxed">{d.historical_solution_text}</p>
              </div>

              <div className="grid gap-4 md:grid-cols-2 text-xs text-stone-600">
                <div>
                  <span className="font-semibold text-stone-800">Why it may be relevant: </span>
                  {d.explanation}
                </div>
                <div>
                  <span className="font-semibold text-stone-800">What may differ: </span>
                  {d.differences}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E7E5E4] flex items-center justify-between">
                <span className="text-xs text-stone-500">Was this connection helpful?</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void submitFeedback(d.id, "useful")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      d.feedback === "useful"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                        : "border-[#E7E5E4] text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    Useful
                  </button>
                  <button
                    onClick={() => void submitFeedback(d.id, "not_relevant")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      d.feedback === "not_relevant"
                        ? "bg-red-50 border-red-200 text-red-700"
                        : "border-[#E7E5E4] text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    Not relevant
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
