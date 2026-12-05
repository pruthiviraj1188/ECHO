import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Upload,
  FileText,
  Trash2,
  X,
  Search,
  Loader2,
  Lock,
  Globe,
  ClipboardPaste,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import type { DecisionItem, DocumentChunk, DocumentItem, ProblemItem, ProjectItem, UserProfile } from "../types/echo";
import { useToast } from "../components/Toast";

const STATUS_BADGE: Record<string, string> = {
  ready: "bg-emerald-50 text-emerald-700 border-emerald-200",
  failed: "bg-red-50 text-red-700 border-red-200",
  queued: "bg-amber-50 text-amber-700 border-amber-200",
  reading: "bg-amber-50 text-amber-700 border-amber-200",
  indexing: "bg-amber-50 text-amber-700 border-amber-200",
  analyzing: "bg-amber-50 text-amber-700 border-amber-200",
};

export function KnowledgePage({ token, profile }: { token: string; profile: UserProfile | null }) {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [tab, setTab] = useState<"upload" | "paste">("upload");
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [projectFilter, setProjectFilter] = useState("");

  // Upload form state
  const [projectName, setProjectName] = useState("");
  const [docDate, setDocDate] = useState("");
  const [visibility, setVisibility] = useState<"organization" | "admins_only">("organization");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // Paste form state
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");

  // Drawer state
  const [selectedDoc, setSelectedDoc] = useState<{
    document: DocumentItem;
    chunks: DocumentChunk[];
    decisions: DecisionItem[];
    problems: ProblemItem[];
  } | null>(null);
  const [activePageIdx, setActivePageIdx] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (projectFilter) qs.set("project_id", projectFilter);
      if (search.trim()) qs.set("search", search.trim());
      const [docsRes, projRes] = await Promise.all([
        apiRequest<DocumentItem[]>(`/api/documents?${qs.toString()}`, {}, token),
        apiRequest<ProjectItem[]>("/api/projects", {}, token),
      ]);
      setDocs(docsRes);
      setProjects(projRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load documents", "error");
    } finally {
      setLoading(false);
    }
  }, [token, projectFilter, search, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Poll every 2.5s while any document is processing
  useEffect(() => {
    const hasProcessing = docs.some((d) =>
      ["queued", "reading", "indexing", "analyzing"].includes(d.status)
    );
    if (!hasProcessing) return;
    const id = setInterval(() => {
      void loadData();
    }, 2500);
    return () => clearInterval(id);
  }, [docs, loadData]);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const form = new FormData();
      Array.from(fileList).forEach((f) => form.append("files", f));
      if (projectName.trim()) form.append("project_name", projectName.trim());
      if (docDate) form.append("document_date", docDate);
      form.append("visibility", visibility);

      const res = await apiRequest<{ items: { status: string; reason?: string; file_name?: string }[] }>(
        "/api/documents/upload",
        { method: "POST", body: form },
        token
      );
      const queued = res.items.filter((i) => i.status === "queued").length;
      const skipped = res.items.filter((i) => i.status !== "queued");
      if (queued > 0) showToast(`Queued ${queued} document(s) for ingestion.`);
      skipped.forEach((s) => showToast(`${s.file_name || "File"}: ${s.reason}`, "error"));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  }

  async function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUploading(true);
    try {
      await apiRequest(
        "/api/documents/paste",
        {
          method: "POST",
          body: JSON.stringify({
            title: pasteTitle,
            project_name: projectName.trim() || null,
            document_date: docDate || null,
            visibility,
            text: pasteText,
          }),
        },
        token
      );
      showToast("Pasted text queued for ingestion.");
      setPasteTitle("");
      setPasteText("");
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to ingest pasted text", "error");
    } finally {
      setUploading(false);
    }
  }

  async function openDrawer(docId: string) {
    try {
      const detail = await apiRequest<typeof selectedDoc>(`/api/documents/${docId}`, {}, token);
      setSelectedDoc(detail);
      setActivePageIdx(0);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load document preview", "error");
    }
  }

  async function handleDelete(doc: DocumentItem) {
    if (!window.confirm(`Delete "${doc.title}" and all its indexed chunks and extracted records?`)) return;
    try {
      await apiRequest(`/api/documents/${doc.id}`, { method: "DELETE" }, token);
      showToast(`Deleted "${doc.title}".`);
      if (selectedDoc?.document.id === doc.id) setSelectedDoc(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Knowledge Base</h1>
        <p className="text-sm text-stone-500 mt-1">
          Upload documents or paste meeting transcripts. Echo indexes, extracts structured memory, and checks for forgotten solutions.
        </p>
      </div>

      {/* Upload / Paste Card */}
      <div className="bg-white border border-[#E7E5E4] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-[#E7E5E4] pb-3">
          <button
            onClick={() => setTab("upload")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${
              tab === "upload" ? "bg-indigo-50 text-[#4F46E5]" : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            <Upload className="h-4 w-4" />
            Upload files
          </button>
          <button
            onClick={() => setTab("paste")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${
              tab === "paste" ? "bg-indigo-50 text-[#4F46E5]" : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            <ClipboardPaste className="h-4 w-4" />
            Paste text / transcript
          </button>
        </div>

        {/* Shared metadata row */}
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Project (optional, e.g. Project Alpha)"
            className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5]"
          />
          <input
            type="date"
            value={docDate}
            onChange={(e) => setDocDate(e.target.value)}
            className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5]"
          />
          {profile?.role === "admin" ? (
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as "organization" | "admins_only")}
              className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
            >
              <option value="organization">Visibility: Organization</option>
              <option value="admins_only">Visibility: Admins only</option>
            </select>
          ) : (
            <div className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm text-stone-500 bg-stone-50">
              Visibility: Organization
            </div>
          )}
        </div>

        {tab === "upload" ? (
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void handleFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-8 cursor-pointer transition-colors ${
              dragOver ? "border-[#4F46E5] bg-indigo-50/40" : "border-[#E7E5E4] hover:border-stone-300"
            }`}
          >
            {uploading ? (
              <Loader2 className="h-6 w-6 animate-spin text-[#4F46E5] mb-2" />
            ) : (
              <Upload className="h-6 w-6 text-stone-400 mb-2" />
            )}
            <span className="text-sm font-medium text-stone-800">
              Drop PDF, DOCX, TXT, or MD files here, or click to browse
            </span>
            <span className="text-xs text-stone-500 mt-1">Multi-file supported · Max 10 MB per file</span>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </label>
        ) : (
          <form onSubmit={handlePasteSubmit} className="space-y-3">
            <input
              type="text"
              required
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Title (e.g. Sprint 14 Architecture Sync)"
              className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
            />
            <textarea
              required
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste meeting notes, incident post-mortem, or technical transcript…"
              className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
            />
            <button
              type="submit"
              disabled={uploading}
              className="rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-medium px-4 py-2 transition-colors disabled:opacity-50"
            >
              {uploading ? "Saving…" : "Save to Echo"}
            </button>
          </form>
        )}
      </div>

      {/* Filter bar & Table */}
      <div className="bg-white border border-[#E7E5E4] rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#E7E5E4] flex flex-wrap items-center gap-3 justify-between">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by title…"
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-[#E7E5E4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20"
            />
          </div>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-sm bg-white"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-stone-500">Loading documents…</div>
        ) : docs.length === 0 ? (
          <div className="p-10 text-center text-sm text-stone-500">
            No documents yet. Upload a report or paste meeting notes above to start building Echo&apos;s memory.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAFAF9] border-b border-[#E7E5E4] text-xs font-medium text-stone-500">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4]">
                {docs.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => void openDrawer(doc.id)}
                    className="hover:bg-stone-50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-stone-400 shrink-0" />
                        <div>
                          <p className="font-medium text-stone-900">{doc.title}</p>
                          <div className="flex items-center gap-2 text-xs text-stone-400">
                            <span>{doc.source_type === "paste" ? "Pasted text" : doc.file_name}</span>
                            {doc.visibility === "admins_only" ? (
                              <span className="inline-flex items-center gap-0.5 text-amber-700">
                                <Lock className="h-3 w-3" /> Admins only
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Globe className="h-3 w-3" /> Org
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-stone-600">{doc.projects?.name || "—"}</td>
                    <td className="px-4 py-3 text-stone-600">{doc.document_date || "—"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
                          STATUS_BADGE[doc.status] || "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {["queued", "reading", "indexing", "analyzing"].includes(doc.status) && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        {doc.status}
                      </span>
                      {doc.status === "failed" && doc.error_message && (
                        <p className="text-xs text-red-600 mt-1 max-w-xs truncate" title={doc.error_message}>
                          {doc.error_message}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => void handleDelete(doc)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side Drawer Preview */}
      {selectedDoc && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/20" onClick={() => setSelectedDoc(null)} />
          <div className="relative w-full max-w-xl bg-white border-l border-[#E7E5E4] h-full overflow-y-auto p-6 space-y-6 z-10">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E4] pb-4">
              <div>
                <h2 className="text-lg font-semibold text-stone-900">{selectedDoc.document.title}</h2>
                <p className="text-xs text-stone-500 mt-1">
                  {selectedDoc.document.projects?.name || "General"} · {selectedDoc.document.document_date || "No date"}
                </p>
              </div>
              <button
                onClick={() => setSelectedDoc(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedDoc.document.summary && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1.5">Summary</h3>
                <p className="text-sm text-stone-700 leading-relaxed">{selectedDoc.document.summary}</p>
              </div>
            )}

            {selectedDoc.decisions.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                  Extracted Decisions ({selectedDoc.decisions.length})
                </h3>
                <ul className="space-y-2">
                  {selectedDoc.decisions.map((d) => (
                    <li key={d.id} className="rounded-xl bg-[#FAFAF9] border border-[#E7E5E4] p-3 text-sm">
                      <p className="font-medium text-stone-900">{d.decision_text}</p>
                      {d.rationale && <p className="text-xs text-stone-600 mt-1">Why: {d.rationale}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedDoc.problems.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                  Extracted Problems ({selectedDoc.problems.length})
                </h3>
                <ul className="space-y-2">
                  {selectedDoc.problems.map((p) => (
                    <li key={p.id} className="rounded-xl bg-[#FAFAF9] border border-[#E7E5E4] p-3 text-sm">
                      <p className="font-medium text-stone-900">{p.description}</p>
                      {p.solution && <p className="text-xs text-emerald-700 mt-1">Solution: {p.solution}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedDoc.chunks.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Content Preview ({selectedDoc.chunks[activePageIdx]?.page_label})
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={activePageIdx === 0}
                      onClick={() => setActivePageIdx((i) => Math.max(0, i - 1))}
                      className="px-2 py-1 text-xs rounded-lg border border-[#E7E5E4] disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <span className="text-xs text-stone-500">
                      {activePageIdx + 1} / {selectedDoc.chunks.length}
                    </span>
                    <button
                      disabled={activePageIdx >= selectedDoc.chunks.length - 1}
                      onClick={() => setActivePageIdx((i) => Math.min(selectedDoc.chunks.length - 1, i + 1))}
                      className="px-2 py-1 text-xs rounded-lg border border-[#E7E5E4] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
                <div className="rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] p-4 text-xs text-stone-700 whitespace-pre-wrap leading-relaxed">
                  {selectedDoc.chunks[activePageIdx]?.text}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
