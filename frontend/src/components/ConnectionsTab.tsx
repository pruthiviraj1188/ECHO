import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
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
  Users,
  GitBranch,
  MessageCircle,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import type { DocumentItem, GraphEdge, GraphNode, GraphResponse, ProjectItem } from "../types/echo";
import { useToast } from "./Toast";
import { Badge, Card, EmptyState, Input, Select, SideDrawer } from "./ui";
import { HolographicFileNetwork3D } from "./spatial/HolographicFileNetwork3D";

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
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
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

  type ConnectorProvider =
    | "gmail"
    | "google_drive"
    | "microsoft_teams"
    | "github"
    | "whatsapp_business";

  const PROVIDER_LABELS: Record<ConnectorProvider, string> = {
    gmail: "Gmail",
    google_drive: "Google Drive",
    microsoft_teams: "Microsoft Teams",
    github: "GitHub",
    whatsapp_business: "WhatsApp Business",
  };

  const [oauthConfigured, setOauthConfigured] = useState(true);
  const [connectors, setConnectors] = useState<
    { provider: ConnectorProvider; status: string; account_email?: string | null; last_synced_at?: string | null }[]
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

  async function handleConnectProvider(provider: ConnectorProvider) {
    if (provider !== "gmail" && provider !== "google_drive") {
      showToast(`${PROVIDER_LABELS[provider]} connector requires provider OAuth/API credentials in backend/.env.`, "error");
      return;
    }
    try {
      const res = await apiRequest<{ auth_url: string }>(`/api/connectors/${provider}/auth-url`, {}, token);
      window.location.href = res.auth_url;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to start sign-in", "error");
    }
  }

  async function handleSyncProvider(provider: ConnectorProvider) {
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

  async function handleDisconnectProvider(provider: ConnectorProvider) {
    try {
      await apiRequest(`/api/connectors/${provider}`, { method: "DELETE" }, token);
      showToast(`Disconnected ${PROVIDER_LABELS[provider]}.`);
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

      const [gRes, pRes, dRes] = await Promise.all([
        apiRequest<GraphResponse>(`/api/graph?${qs.toString()}`, {}, token),
        apiRequest<ProjectItem[]>("/api/projects", {}, token),
        apiRequest<DocumentItem[]>("/api/documents", {}, token),
      ]);
      setGraph(gRes);
      setProjects(pRes);
      setDocuments(dRes);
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

  const todayMs = Date.now();
  const sliderDays = Math.max(
    0,
    Math.min(730, Math.round((todayMs - new Date(asOfDate).getTime()) / 86400000))
  );

  return (
    <div className="space-y-4">
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#292522]">Connected Data Sources</h3>
            <p className="text-xs text-[#827A70]">
              Connect Gmail, Google Drive, Microsoft Teams, GitHub, or WhatsApp Business to automatically ingest organizational memory into Echo.
            </p>
          </div>
          {!oauthConfigured && (
            <span className="text-[11px] text-[#590907] bg-[#E8D2B5]/55 border border-[#D4C5B4] rounded-xl px-2.5 py-1 font-medium">
              Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env to enable OAuth
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([
            { id: "gmail" as const, title: "Gmail", desc: "Sync recent email threads", icon: Mail },
            { id: "google_drive" as const, title: "Google Drive", desc: "Sync Docs, PDFs, and notes", icon: HardDrive },
            { id: "microsoft_teams" as const, title: "Microsoft Teams", desc: "Sync channels & meeting chats", icon: Users },
            { id: "github" as const, title: "GitHub", desc: "Sync issues, PRs, and READMEs", icon: GitBranch },
            { id: "whatsapp_business" as const, title: "WhatsApp Business", desc: "Sync team & client updates", icon: MessageCircle },
          ]).map(({ id, title, desc, icon: Icon }) => {
            const conn = connectors.find((c) => c.provider === id);
            const isConnected = conn?.status === "connected";
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E4DACE] bg-[#F7F3EC] p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-[#FCF9F4] border border-[#E4DACE] text-[#590907] flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#292522]">{title}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          isConnected
                            ? "bg-[#A5A79B]/25 text-[#292522] border-[#A5A79B]/50"
                            : "bg-[#FCF9F4] text-[#827A70] border-[#E4DACE]"
                        }`}
                      >
                        {isConnected ? "Connected" : "Not connected"}
                      </span>
                    </div>
                    <p className="text-xs text-[#827A70] truncate mt-0.5">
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
                        className="echo-btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${syncingProvider === id ? "animate-spin" : ""}`} />
                        Sync
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDisconnectProvider(id)}
                        className="p-1.5 rounded-xl border border-[#E4DACE] bg-[#FCF9F4] text-[#827A70] hover:text-[#590907] hover:bg-[#590907]/10 transition-colors cursor-pointer"
                        title={`Disconnect ${title}`}
                      >
                        <Unplug className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleConnectProvider(id)}
                      className="echo-btn-secondary px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                    >
                      Connect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TYPES.map((ft) => {
              const active = selectedTypes.includes(ft.id);
              return (
                <button
                  key={ft.id}
                  type="button"
                  onClick={() =>
                    setSelectedTypes((prev) =>
                      active ? prev.filter((x) => x !== ft.id) : [...prev, ft.id]
                    )
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-150 cursor-pointer ${
                    active
                      ? "bg-[#590907] text-[#FCF9F4] border-[#590907]"
                      : "bg-[#FCF9F4] text-[#827A70] border-[#E4DACE] hover:text-[#292522] hover:bg-[#E8D2B5]/35"
                  }`}
                >
                  {ft.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E4DACE] p-0.5 bg-[#F7F3EC]">
              <button
                type="button"
                onClick={() => setViewMode("graph")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  viewMode === "graph"
                    ? "bg-[#FCF9F4] text-[#590907] shadow-2xs border border-[#E4DACE]"
                    : "text-[#827A70] hover:text-[#292522]"
                }`}
              >
                <Share2 className="h-3.5 w-3.5" />
                Graph
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  viewMode === "list"
                    ? "bg-[#FCF9F4] text-[#590907] shadow-2xs border border-[#E4DACE]"
                    : "text-[#827A70] hover:text-[#292522]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-[#E4DACE]">
          <form onSubmit={focusNodeBySearch} className="relative flex-1 min-w-[180px] max-w-xs">
            <Input
              type="text"
              icon={<Search className="h-3.5 w-3.5" />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Find node…"
              className="!py-1.5 !text-xs"
            />
          </form>

          <Select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="!py-1.5 !text-xs"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>

          <label className="inline-flex items-center gap-1.5 text-xs text-[#292522] cursor-pointer">
            <input
              type="checkbox"
              checked={includeInferred}
              onChange={(e) => setIncludeInferred(e.target.checked)}
              className="rounded accent-[#590907]"
            />
            Show inferred
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-[#292522] cursor-pointer">
            <input
              type="checkbox"
              checked={includeSuperseded}
              onChange={(e) => setIncludeSuperseded(e.target.checked)}
              className="rounded accent-[#590907]"
            />
            Show superseded
          </label>

          <div className="flex items-center gap-2 text-xs text-[#292522] ml-auto">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={useAsOf}
                onChange={(e) => setUseAsOf(e.target.checked)}
                className="rounded accent-[#590907]"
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
              className="w-24 accent-[#590907] disabled:opacity-40"
            />
            <span className="font-mono text-[11px] text-[#827A70] w-20">
              {useAsOf ? asOfDate : "Today"}
            </span>
          </div>
        </div>
      </Card>

      {graph.restricted_count > 0 && (
        <div className="flex items-center gap-2 text-xs text-[#590907] bg-[#E8D2B5]/50 border border-[#D4C5B4] rounded-2xl px-4 py-2.5 font-medium">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          {graph.restricted_count} restricted source{graph.restricted_count > 1 ? "s" : ""} hidden (admins only).
        </div>
      )}

      {loading ? (
        <Card className="p-12 text-center text-sm text-[#827A70]">Loading knowledge graph…</Card>
      ) : graph.nodes.length === 0 ? (
        <EmptyState
          icon={<Share2 className="h-5 w-5" />}
          title="Not enough graph data yet"
          description="Upload project reports or incident notes so Echo can extract entities and map relationships."
          action={
            <Link
              to="/knowledge"
              className="echo-btn-primary inline-flex items-center gap-1.5 rounded-xl text-xs font-medium px-3.5 py-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Add knowledge
            </Link>
          }
        />
      ) : viewMode === "graph" ? (
        <HolographicFileNetwork3D
          nodes={graph.nodes}
          edges={graph.edges}
          documents={documents}
          selectedNodeId={selectedNode?.id ?? null}
          selectedEdgeId={selectedEdge?.id ?? null}
          searchQuery={searchText}
          activeTypeFilter={selectedTypes}
          onSelectNode={(n) => void openNodeDrawer(n)}
          onSelectEdge={(e) => {
            setSelectedNode(null);
            setSelectedEdge(e);
          }}
          onClearSelection={() => {
            setSelectedNode(null);
            setSelectedEdge(null);
          }}
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F3EC] border-b border-[#E4DACE] text-[#827A70] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Source</th>
                  <th className="px-4 py-3.5">Relationship</th>
                  <th className="px-4 py-3.5">Target</th>
                  <th className="px-4 py-3.5">Origin</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Dates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DACE]">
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
                      className="hover:bg-[#E8D2B5]/25 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-[#292522]">{src?.label || e.source}</td>
                      <td className="px-4 py-3 font-mono text-[#590907] font-semibold">{e.type}</td>
                      <td className="px-4 py-3 font-medium text-[#292522]">{tgt?.label || e.target}</td>
                      <td className="px-4 py-3">
                        <Badge variant={e.origin === "inferred" ? "burgundy" : "sage"}>
                          {e.origin === "inferred" ? "Inferred" : "Stated"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 capitalize text-[#827A70]">{e.status}</td>
                      <td className="px-4 py-3 text-[#827A70]">
                        {e.valid_from || "—"} {e.valid_to ? `→ ${e.valid_to}` : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {selectedEdge && (
        <Card className="space-y-3.5 animate-modal-enter">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={selectedEdge.origin === "inferred" ? "burgundy" : "sage"}>
                  {selectedEdge.origin === "inferred" ? "Inferred" : "Stated"}
                </Badge>
                <span className="text-xs font-mono font-semibold text-[#590907]">{selectedEdge.type}</span>
                <span className="text-xs text-[#827A70]">
                  Confidence: {selectedEdge.confidence >= 0.78 ? "High" : "Medium"} ({selectedEdge.confidence})
                </span>
              </div>
              <p className="text-sm font-semibold text-[#292522] mt-1.5">
                {nodeById[selectedEdge.source]?.label} → {nodeById[selectedEdge.target]?.label}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedEdge(null)}
              aria-label="Close relationship details"
              className="p-1.5 rounded-lg text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {selectedEdge.explanation && (
            <p className="text-xs text-[#292522] leading-relaxed">{selectedEdge.explanation}</p>
          )}
          {selectedEdge.evidence?.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#827A70]">
                Evidence
              </span>
              {selectedEdge.evidence.map((ev, i) => (
                <div key={i} className="text-xs bg-[#F7F3EC] border border-[#E4DACE] rounded-xl p-3">
                  <p className="font-semibold text-[#292522]">
                    {ev.document_name} · {ev.page_label}
                  </p>
                  {ev.quote && <p className="text-[#827A70] italic mt-1">&ldquo;{ev.quote}&rdquo;</p>}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <SideDrawer
        open={Boolean(selectedNode)}
        onClose={() => setSelectedNode(null)}
        eyebrow={selectedNode?.type}
        title={selectedNode?.label || ""}
        subtitle={
          selectedNode?.aliases && selectedNode.aliases.length > 1
            ? `Aliases: ${selectedNode.aliases.join(", ")}`
            : undefined
        }
        maxWidthClass="max-w-lg"
      >
        {selectedNode && (
          <div className="space-y-6">
            {selectedNode.description && (
              <p className="text-sm text-[#292522] leading-relaxed">{selectedNode.description}</p>
            )}

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#827A70] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#590907]" />
                Relationships &amp; History ({entityHistory.length})
              </h3>
              {entityHistory.length === 0 ? (
                <p className="text-xs text-[#827A70]">No relationships recorded.</p>
              ) : (
                <ul className="space-y-2.5">
                  {entityHistory.map((r) => (
                    <li
                      key={r.id}
                      className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                        r.status === "superseded"
                          ? "border-[#D4C5B4] bg-[#E8D2B5]/35"
                          : "border-[#E4DACE] bg-[#F7F3EC]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#590907] font-semibold">{r.relationship_type}</span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={r.origin === "inferred" ? "burgundy" : "sage"}>
                            {r.origin === "inferred" ? "Inferred" : "Stated"}
                          </Badge>
                          {r.status === "superseded" && <Badge variant="cream">Superseded</Badge>}
                        </div>
                      </div>
                      <p className="font-semibold text-[#292522]">
                        {r.source?.canonical_name} → {r.target?.canonical_name}
                      </p>
                      {r.explanation && <p className="text-[#827A70] leading-relaxed">{r.explanation}</p>}
                      <p className="text-[11px] text-[#827A70]">
                        Valid: {r.valid_from || "Unknown"}
                        {r.valid_to ? ` → Replaced by newer record on ${r.valid_to}` : " → Present"}
                      </p>
                      {r.origin === "inferred" && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleEdgeFeedback(r.id, "useful")}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                              r.feedback === "useful"
                                ? "bg-[#590907] border-[#590907] text-[#FCF9F4]"
                                : "border-[#E4DACE] bg-[#FCF9F4] text-[#292522] hover:bg-[#E8D2B5]/40"
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" /> Useful
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleEdgeFeedback(r.id, "not_relevant")}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                              r.feedback === "not_relevant"
                                ? "bg-[#A5A79B]/35 border-[#A5A79B] text-[#292522]"
                                : "border-[#E4DACE] bg-[#FCF9F4] text-[#827A70] hover:text-[#292522]"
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

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#827A70] flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[#590907]" />
                Source Mentions ({entityMentions.length})
              </h3>
              {entityMentions.map((m) => (
                <div key={m.id} className="text-xs rounded-xl border border-[#E4DACE] p-3 bg-[#F7F3EC]">
                  <p className="font-semibold text-[#292522]">
                    {m.documents?.title || "Document"} · {m.page_label}
                  </p>
                  <p className="text-[#827A70] mt-0.5">Surface form: {m.surface_form}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
