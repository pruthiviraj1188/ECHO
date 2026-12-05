import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ForceGraph2D from "react-force-graph-2d";
import {
  Search,
  X,
  ThumbsUp,
  ThumbsDown,
  Lock,
  List,
  Share2,
  Plus,
  Clock,
  FileText,
  Mail,
  HardDrive,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import type { GraphEdge, GraphNode, GraphResponse, ProjectItem } from "../types/echo";
import { useToast } from "./Toast";

const TYPE_COLORS: Record<string, string> = {
  project: "#4F46E5",
  person: "#0D9488",
  team: "#0284C7",
  problem: "#D97706",
  solution: "#059669",
  decision: "#7C3AED",
  event: "#64748B",
  technology: "#475569",
  document: "#A8A29E",
};

const FILTER_TYPES = [
  { id: "project", label: "Projects" },
  { id: "person", label: "People" },
  { id: "problem", label: "Problems" },
  { id: "solution", label: "Solutions" },
  { id: "decision", label: "Decisions" },
  { id: "technology", label: "Technologies" },
];

export function ConnectionsTab({ token }: { token: string }) {
  const { showToast } = useToast();
  const fgRef = useRef<any>(null);

  const [graph, setGraph] = useState<GraphResponse>({ nodes: [], edges: [], restricted_count: 0 });
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [projectId, setProjectId] = useState("");
  const [includeInferred, setIncludeInferred] = useState(true);
  const [includeSuperseded, setIncludeSuperseded] = useState(true);
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [useAsOf, setUseAsOf] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [viewMode, setViewMode] = useState<"graph" | "list">("graph");

  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [entityHistory, setEntityHistory] = useState<any[]>([]);
  const [entityMentions, setEntityMentions] = useState<any[]>([]);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);

  // External connectors (Gmail & Google Drive)
  const [oauthConfigured, setOauthConfigured] = useState(true);
  const [connectors, setConnectors] = useState<
    { provider: "gmail" | "google_drive"; status: string; account_email?: string | null; last_synced_at?: string | null }[]
  >([]);
  const [syncingProvider, setSyncingProvider] = useState<string | null>(null);

  const loadConnectors = useCallback(async () => {
    try {
      const res = await apiRequest<{ oauth_configured: boolean; connectors: any[] }>("/api/connectors", {}, token);
      setOauthConfigured(res.oauth_configured);
      setConnectors(res.connectors || []);
    } catch {
      // ignore if connectors table not migrated yet
    }
  }, [token]);

  useEffect(() => {
    void loadConnectors();
  }, [loadConnectors]);

  async function handleConnectProvider(provider: "gmail" | "google_drive") {
    try {
      const res = await apiRequest<{ auth_url: string }>(`/api/connectors/${provider}/auth-url`, {}, token);
      window.location.href = res.auth_url;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to start Google sign-in", "error");
    }
  }

  async function handleSyncProvider(provider: "gmail" | "google_drive") {
    setSyncingProvider(provider);
    try {
      const res = await apiRequest<{ synced_count: number; skipped_duplicates: number }>(
        `/api/connectors/${provider}/sync`,
        { method: "POST" },
        token
      );
      showToast(`Synced ${res.synced_count} new item(s) (${res.skipped_duplicates} duplicate(s) skipped).`);
      await Promise.all([loadConnectors(), loadGraph()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Sync failed", "error");
    } finally {
      setSyncingProvider(null);
    }
  }

  async function handleDisconnectProvider(provider: "gmail" | "google_drive") {
    try {
      await apiRequest(`/api/connectors/${provider}`, { method: "DELETE" }, token);
      showToast(`Disconnected ${provider === "gmail" ? "Gmail" : "Google Drive"}.`);
      await loadConnectors();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to disconnect", "error");
    }
  }

  const loadGraph = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      selectedTypes.forEach((t) => qs.append("types", t));
      if (projectId) qs.set("project_id", projectId);
      if (useAsOf && asOfDate) qs.set("as_of", asOfDate);
      qs.set("include_inferred", String(includeInferred));
      qs.set("include_superseded", String(includeSuperseded));
      qs.set("limit", "120");

      const [gRes, pRes] = await Promise.all([
        apiRequest<GraphResponse>(`/api/graph?${qs.toString()}`, {}, token),
        apiRequest<ProjectItem[]>("/api/projects", {}, token),
      ]);
      setGraph(gRes);
      setProjects(pRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load knowledge graph", "error");
    } finally {
      setLoading(false);
    }
  }, [token, selectedTypes, projectId, useAsOf, asOfDate, includeInferred, includeSuperseded, showToast]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  async function openNodeDrawer(node: GraphNode) {
    setSelectedEdge(null);
    setSelectedNode(node);
    try {
      const [detail, hist] = await Promise.all([
        apiRequest<{ entity: any; mentions: any[] }>(`/api/entities/${node.id}`, {}, token),
        apiRequest<any[]>(`/api/entities/${node.id}/history`, {}, token),
      ]);
      setEntityMentions(detail.mentions || []);
      setEntityHistory(hist || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load entity details", "error");
    }
  }

  async function handleEdgeFeedback(relId: string, feedback: "useful" | "not_relevant") {
    try {
      await apiRequest(`/api/relationships/${relId}/feedback`, {
        method: "POST",
        body: JSON.stringify({ feedback }),
      }, token);
      showToast("Feedback saved.");
      setEntityHistory((prev) =>
        prev.map((r) => (r.id === relId ? { ...r, feedback } : r))
      );
      setGraph((prev) => ({
        ...prev,
        edges: prev.edges.map((e) => (e.id === relId ? { ...e, feedback } : e)),
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save feedback", "error");
    }
  }

  function focusNodeBySearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchText.trim().toLowerCase();
    if (!q) return;
    const found = graph.nodes.find(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        (n.aliases || []).some((a) => a.toLowerCase().includes(q))
    );
    if (found) {
      void openNodeDrawer(found);
      if (fgRef.current && (found as any).x !== undefined) {
        fgRef.current.centerAt((found as any).x, (found as any).y, 400);
        fgRef.current.zoom(2.2, 400);
      }
    } else {
      showToast("No matching entity in the current graph view.", "error");
    }
  }

  const nodeById = useMemo(() => {
    const map: Record<string, GraphNode> = {};
    graph.nodes.forEach((n) => {
      map[n.id] = n;
    });
    return map;
  }, [graph.nodes]);

  const graphData = useMemo(
    () => ({
      nodes: graph.nodes.map((n) => ({ ...n })),
      links: graph.edges.map((e) => ({ ...e })),
    }),
    [graph]
  );

  // Convert date slider (days back from today, max 730 days)
  const todayMs = Date.now();
  const sliderDays = Math.max(
    0,
    Math.min(730, Math.round((todayMs - new Date(asOfDate).getTime()) / 86400000))
  );

  return (
    <div className="space-y-4">
      {/* External Data Sources: Gmail & Google Drive */}
      <div className="bg-white border border-[#E7E5E4] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-stone-900">Connected Data Sources</h3>
            <p className="text-xs text-stone-500">
              Connect Gmail or Google Drive to automatically ingest emails and documents into Echo.
            </p>
          </div>
          {!oauthConfigured && (
            <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
              Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env to enable OAuth
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {([
            { id: "gmail" as const, title: "Gmail", desc: "Sync recent email threads", icon: Mail },
            { id: "google_drive" as const, title: "Google Drive", desc: "Sync Docs, PDFs, and notes", icon: HardDrive },
          ]).map(({ id, title, desc, icon: Icon }) => {
            const conn = connectors.find((c) => c.provider === id);
            const isConnected = conn?.status === "connected";
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-white border border-[#E7E5E4] text-[#4F46E5] flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-stone-900">{title}</span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                          isConnected ? "bg-emerald-50 text-emerald-700" : "bg-stone-200 text-stone-600"
                        }`}
                      >
                        {isConnected ? "Connected" : "Not connected"}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 truncate">
                      {isConnected ? conn?.account_email || "Connected account" : desc}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isConnected ? (
                    <>
                      <button
                        type="button"
                        disabled={syncingProvider === id}
                        onClick={() => void handleSyncProvider(id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-medium disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${syncingProvider === id ? "animate-spin" : ""}`} />
                        Sync
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDisconnectProvider(id)}
                        className="p-1.5 rounded-xl border border-[#E7E5E4] bg-white text-stone-500 hover:text-red-600"
                        title={`Disconnect ${title}`}
                      >
                        <Unplug className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleConnectProvider(id)}
                      className="px-3 py-1.5 rounded-xl border border-[#E7E5E4] bg-white hover:border-[#4F46E5] text-stone-800 text-xs font-medium transition-colors"
                    >
                      Connect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-[#E7E5E4] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TYPES.map((ft) => {
              const active = selectedTypes.includes(ft.id);
              return (
                <button
                  key={ft.id}
                  onClick={() =>
                    setSelectedTypes((prev) =>
                      active ? prev.filter((x) => x !== ft.id) : [...prev, ft.id]
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? "bg-indigo-50 text-[#4F46E5] border-indigo-200"
                      : "bg-white text-stone-600 border-[#E7E5E4] hover:bg-stone-50"
                  }`}
                >
                  {ft.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E7E5E4] p-0.5 bg-[#FAFAF9]">
              <button
                onClick={() => setViewMode("graph")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${
                  viewMode === "graph" ? "bg-white text-stone-900 shadow-2xs" : "text-stone-500"
                }`}
              >
                <Share2 className="h-3.5 w-3.5" />
                Graph
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${
                  viewMode === "list" ? "bg-white text-stone-900 shadow-2xs" : "text-stone-500"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E7E5E4]">
          <form onSubmit={focusNodeBySearch} className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="h-3.5 w-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Find node…"
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E7E5E4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
            />
          </form>

          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-xs bg-white"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeInferred}
              onChange={(e) => setIncludeInferred(e.target.checked)}
              className="rounded text-[#4F46E5]"
            />
            Show inferred
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSuperseded}
              onChange={(e) => setIncludeSuperseded(e.target.checked)}
              className="rounded text-[#4F46E5]"
            />
            Show superseded
          </label>

          <div className="flex items-center gap-2 text-xs text-stone-600 ml-auto">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={useAsOf}
                onChange={(e) => setUseAsOf(e.target.checked)}
                className="rounded text-[#4F46E5]"
              />
              As of:
            </label>
            <input
              type="range"
              min={0}
              max={730}
              disabled={!useAsOf}
              value={730 - sliderDays}
              onChange={(e) => {
                const daysAgo = 730 - Number(e.target.value);
                const d = new Date(todayMs - daysAgo * 86400000);
                setAsOfDate(d.toISOString().slice(0, 10));
              }}
              className="w-24 accent-[#4F46E5] disabled:opacity-40"
            />
            <span className="font-mono text-[11px] text-stone-700 w-20">
              {useAsOf ? asOfDate : "Today"}
            </span>
          </div>
        </div>
      </div>

      {graph.restricted_count > 0 && (
        <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
          <Lock className="h-3.5 w-3.5" />
          {graph.restricted_count} restricted source{graph.restricted_count > 1 ? "s" : ""} hidden (admins only).
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="bg-white border border-[#E7E5E4] rounded-2xl p-12 text-center text-sm text-stone-500">
          Loading knowledge graph…
        </div>
      ) : graph.nodes.length === 0 ? (
        <div className="bg-white border border-[#E7E5E4] rounded-2xl p-12 text-center space-y-3">
          <p className="text-sm font-medium text-stone-800">Not enough graph data yet</p>
          <p className="text-xs text-stone-500">
            Upload project reports or incident notes so Echo can map relationships.
          </p>
          <Link
            to="/knowledge"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] text-white text-xs font-medium px-3.5 py-2"
          >
            <Plus className="h-3.5 w-3.5" />
            Add knowledge
          </Link>
        </div>
      ) : viewMode === "graph" ? (
        <div className="relative bg-white border border-[#E7E5E4] rounded-2xl overflow-hidden h-[520px]">
          <ForceGraph2D
            ref={fgRef}
            graphData={graphData}
            backgroundColor="#FFFFFF"
            nodeRelSize={6}
            nodeLabel={(n: any) => `${n.type}: ${n.label}`}
            nodeColor={(n: any) => TYPE_COLORS[n.type] || "#78716C"}
            nodeCanvasObject={(node: any, ctx, globalScale) => {
              const label = node.label || "";
              const fontSize = Math.max(10 / globalScale, 3.5);
              ctx.font = `${fontSize}px Inter, sans-serif`;
              ctx.fillStyle = TYPE_COLORS[node.type] || "#78716C";
              ctx.beginPath();
              ctx.arc(node.x, node.y, 5, 0, 2 * Math.PI, false);
              ctx.fill();
              ctx.fillStyle = "#1C1917";
              ctx.textAlign = "center";
              ctx.textBaseline = "top";
              ctx.fillText(label.slice(0, 26), node.x, node.y + 7);
            }}
            linkColor={(l: any) =>
              l.status === "superseded"
                ? "#D6D3D1"
                : l.origin === "inferred"
                ? "#6366F1"
                : "#78716C"
            }
            linkLineDash={(l: any) => (l.origin === "inferred" ? [4, 4] : null)}
            linkDirectionalArrowLength={4}
            linkDirectionalArrowRelPos={1}
            onNodeClick={(n: any) => void openNodeDrawer(n as GraphNode)}
            onLinkClick={(l: any) => {
              setSelectedNode(null);
              const original = graph.edges.find((e) => e.id === l.id) || null;
              setSelectedEdge(original);
            }}
          />

          {/* Compact Legend */}
          <div className="absolute bottom-3 left-3 bg-white/95 border border-[#E7E5E4] rounded-xl px-3 py-2 text-[11px] text-stone-600 flex flex-wrap items-center gap-3">
            {Object.entries(TYPE_COLORS)
              .slice(0, 6)
              .map(([t, col]) => (
                <span key={t} className="inline-flex items-center gap-1 capitalize">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col }} />
                  {t}
                </span>
              ))}
            <span className="border-l border-[#E7E5E4] pl-2">Solid: Stated · Dashed: Inferred · Faded: Superseded</span>
          </div>
        </div>
      ) : (
        /* Accessible List View */
        <div className="bg-white border border-[#E7E5E4] rounded-2xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAFAF9] border-b border-[#E7E5E4] text-stone-500">
              <tr>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Relationship</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Origin</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Dates</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E4]">
              {graph.edges.map((e) => {
                const src = nodeById[e.source];
                const tgt = nodeById[e.target];
                return (
                  <tr
                    key={e.id}
                    onClick={() => {
                      setSelectedNode(null);
                      setSelectedEdge(e);
                    }}
                    className="hover:bg-stone-50 cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-medium text-stone-900">{src?.label || e.source}</td>
                    <td className="px-4 py-2.5 font-mono text-[#4F46E5]">{e.type}</td>
                    <td className="px-4 py-2.5 font-medium text-stone-900">{tgt?.label || e.target}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          e.origin === "inferred"
                            ? "bg-indigo-50 text-[#4F46E5]"
                            : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {e.origin === "inferred" ? "Inferred" : "Stated"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 capitalize text-stone-600">{e.status}</td>
                    <td className="px-4 py-2.5 text-stone-500">
                      {e.valid_from || "—"} {e.valid_to ? `→ ${e.valid_to}` : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Edge Detail Panel */}
      {selectedEdge && (
        <div className="bg-white border border-[#E7E5E4] rounded-2xl p-5 space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    selectedEdge.origin === "inferred"
                      ? "bg-indigo-50 text-[#4F46E5]"
                      : "bg-stone-100 text-stone-700"
                  }`}
                >
                  {selectedEdge.origin === "inferred" ? "Inferred" : "Stated"}
                </span>
                <span className="text-xs font-mono text-stone-600">{selectedEdge.type}</span>
                <span className="text-xs text-stone-400">
                  Confidence: {selectedEdge.confidence >= 0.78 ? "High" : "Medium"} ({selectedEdge.confidence})
                </span>
              </div>
              <p className="text-sm font-semibold text-stone-900 mt-1">
                {nodeById[selectedEdge.source]?.label} → {nodeById[selectedEdge.target]?.label}
              </p>
            </div>
            <button onClick={() => setSelectedEdge(null)} className="text-stone-400 hover:text-stone-700">
              <X className="h-4 w-4" />
            </button>
          </div>
          {selectedEdge.explanation && (
            <p className="text-xs text-stone-700">{selectedEdge.explanation}</p>
          )}
          {selectedEdge.evidence?.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                Evidence
              </span>
              {selectedEdge.evidence.map((ev, i) => (
                <div key={i} className="text-xs bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl p-2.5">
                  <p className="font-medium text-stone-800">
                    {ev.document_name} · {ev.page_label}
                  </p>
                  {ev.quote && <p className="text-stone-600 italic mt-0.5">&ldquo;{ev.quote}&rdquo;</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Entity Side Drawer */}
      {selectedNode && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/20" onClick={() => setSelectedNode(null)} />
          <div className="relative w-full max-w-lg bg-white border-l border-[#E7E5E4] h-full overflow-y-auto p-6 space-y-6 z-10">
            <div className="flex items-start justify-between border-b border-[#E7E5E4] pb-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
                  {selectedNode.type}
                </span>
                <h2 className="text-lg font-semibold text-stone-900 mt-0.5">{selectedNode.label}</h2>
                {selectedNode.aliases?.length > 1 && (
                  <p className="text-xs text-stone-500 mt-1">
                    Aliases: {selectedNode.aliases.join(", ")}
                  </p>
                )}
              </div>
              <button onClick={() => setSelectedNode(null)} className="text-stone-400 hover:text-stone-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedNode.description && (
              <p className="text-sm text-stone-700">{selectedNode.description}</p>
            )}

            {/* Relationships & History */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Relationships &amp; History ({entityHistory.length})
              </h3>
              {entityHistory.length === 0 ? (
                <p className="text-xs text-stone-500">No relationships recorded.</p>
              ) : (
                <ul className="space-y-2.5">
                  {entityHistory.map((r) => (
                    <li
                      key={r.id}
                      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                        r.status === "superseded"
                          ? "border-amber-200 bg-amber-50/40"
                          : "border-[#E7E5E4] bg-[#FAFAF9]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#4F46E5] font-medium">{r.relationship_type}</span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              r.origin === "inferred"
                                ? "bg-indigo-100 text-[#4F46E5]"
                                : "bg-stone-200 text-stone-700"
                            }`}
                          >
                            {r.origin === "inferred" ? "Inferred" : "Stated"}
                          </span>
                          {r.status === "superseded" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-800">
                              Superseded
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="font-medium text-stone-900">
                        {r.source?.canonical_name} → {r.target?.canonical_name}
                      </p>
                      {r.explanation && <p className="text-stone-600">{r.explanation}</p>}
                      <p className="text-[11px] text-stone-400">
                        Valid: {r.valid_from || "Unknown"}
                        {r.valid_to ? ` → Replaced by newer record on ${r.valid_to}` : " → Present"}
                      </p>
                      {r.origin === "inferred" && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => void handleEdgeFeedback(r.id, "useful")}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] ${
                              r.feedback === "useful"
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                : "border-[#E7E5E4] text-stone-600"
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" /> Useful
                          </button>
                          <button
                            onClick={() => void handleEdgeFeedback(r.id, "not_relevant")}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] ${
                              r.feedback === "not_relevant"
                                ? "bg-red-50 border-red-200 text-red-700"
                                : "border-[#E7E5E4] text-stone-600"
                            }`}
                          >
                            <ThumbsDown className="h-3 w-3" /> Not relevant
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Sources */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                Source Mentions ({entityMentions.length})
              </h3>
              {entityMentions.map((m) => (
                <div key={m.id} className="text-xs rounded-xl border border-[#E7E5E4] p-2.5 bg-white">
                  <p className="font-medium text-stone-900">
                    {m.documents?.title || "Document"} · {m.page_label}
                  </p>
                  <p className="text-stone-500">Surface form: {m.surface_form}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
