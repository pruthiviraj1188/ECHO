import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Upload,
  FileText,
  Trash2,
  Search,
  Loader2,
  Lock,
  Globe,
  ClipboardPaste,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { apiRequest, getApiBaseUrl } from "../lib/api";
import type {
  DecisionItem,
  DocumentChunk,
  DocumentItem,
  ProblemItem,
  ProjectItem,
  UserProfile,
} from "../types/echo";
import { useToast } from "../components/Toast";
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  Input,
  PageHeader,
  Select,
  SideDrawer,
  Textarea,
} from "../components/ui";

const STATUS_BADGE: Record<string, string> = {
  ready: "bg-[#A5A79B]/25 text-[#292522] border-[#A5A79B]/50",
  failed: "bg-[#590907]/10 text-[#590907] border-[#590907]/25",
  queued: "bg-[#E8D2B5]/65 text-[#292522] border-[#E4DACE]",
  reading: "bg-[#E8D2B5]/65 text-[#292522] border-[#E4DACE]",
  indexing: "bg-[#E8D2B5]/65 text-[#292522] border-[#E4DACE]",
  analyzing: "bg-[#E8D2B5]/65 text-[#292522] border-[#E4DACE]",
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

  const [projectName, setProjectName] = useState("");
  const [docDate, setDocDate] = useState("");
  const [visibility, setVisibility] = useState<"organization" | "admins_only">("organization");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");

  const [selectedDoc, setSelectedDoc] = useState<{
    document: DocumentItem;
    chunks: DocumentChunk[];
    decisions: DecisionItem[];
    problems: ProblemItem[];
  } | null>(null);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [docToDelete, setDocToDelete] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  async function openOriginalFile(doc: Pick<DocumentItem, "id" | "file_name" | "title">) {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/documents/${doc.id}/file`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Unable to open file (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
      if (!win) {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = doc.file_name || `${doc.title}.txt`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to open uploaded file", "error");
    }
  }

  async function confirmDelete() {
    if (!docToDelete) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/documents/${docToDelete.id}`, { method: "DELETE" }, token);
      showToast(`Deleted "${docToDelete.title}".`);
      if (selectedDoc?.document.id === docToDelete.id) setSelectedDoc(null);
      setDocToDelete(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Repository"
        title="Knowledge Base"
        description="Upload documents or paste meeting transcripts. Echo indexes, extracts structured memory, and checks for forgotten solutions."
      />

      <Card className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E4DACE] pb-3.5">
          <button
            type="button"
            onClick={() => setTab("upload")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
              tab === "upload"
                ? "bg-[#590907] text-[#FCF9F4] shadow-2xs"
                : "text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40"
            }`}
          >
            <Upload className="h-4 w-4" />
            Upload files
          </button>
          <button
            type="button"
            onClick={() => setTab("paste")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
              tab === "paste"
                ? "bg-[#590907] text-[#FCF9F4] shadow-2xs"
                : "text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40"
            }`}
          >
            <ClipboardPaste className="h-4 w-4" />
            Paste text / transcript
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Project (optional, e.g. Project Alpha)"
          />
          <Input
            type="date"
            value={docDate}
            onChange={(e) => setDocDate(e.target.value)}
          />
          {profile?.role === "admin" ? (
            <Select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as "organization" | "admins_only")}
            >
              <option value="organization">Visibility: Organization</option>
              <option value="admins_only">Visibility: Admins only</option>
            </Select>
          ) : (
            <div className="rounded-xl border border-[#E4DACE] px-3.5 py-2.5 text-sm text-[#827A70] bg-[#F7F3EC]">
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
            className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-8 sm:p-10 cursor-pointer transition-all duration-200 ${
              dragOver
                ? "border-[#590907] bg-[#E8D2B5]/40 scale-[1.005]"
                : "border-[#D4C5B4] bg-[#F7F3EC]/75 hover:border-[#590907]/50 hover:bg-[#E8D2B5]/25"
            }`}
          >
            <div className="h-11 w-11 rounded-2xl bg-[#FCF9F4] border border-[#E4DACE] text-[#590907] flex items-center justify-center mb-3 shadow-2xs">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
            </div>
            <span className="text-sm font-semibold text-[#292522] text-center">
              Drop PDF, DOCX, TXT, or MD files here, or click to browse
            </span>
            <span className="text-xs text-[#827A70] mt-1">Multi-file supported · Max 10 MB per file</span>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </label>
        ) : (
          <form onSubmit={handlePasteSubmit} className="space-y-3.5">
            <Input
              type="text"
              required
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Title (e.g. Sprint 14 Architecture Sync)"
            />
            <Textarea
              required
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste meeting notes, incident post-mortem, or technical transcript…"
            />
            <Button type="submit" loading={uploading}>
              {uploading ? "Saving…" : "Save to Echo"}
            </Button>
          </form>
        )}
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E4DACE] flex flex-wrap items-center gap-3 justify-between bg-[#FCF9F4]">
          <div className="flex-1 min-w-[210px] max-w-sm">
            <Input
              type="search"
              icon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by title…"
            />
          </div>
          <Select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#827A70]">Loading documents…</div>
        ) : docs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No documents yet"
              description="Upload a report or paste meeting notes above to start building Echo's organizational memory."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F3EC] border-b border-[#E4DACE] text-xs font-semibold text-[#827A70] uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Document</th>
                  <th className="px-4 py-3.5">Project</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DACE]">
                {docs.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => void openDrawer(doc.id)}
                    className="hover:bg-[#E8D2B5]/25 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-xl bg-[#E8D2B5]/50 border border-[#E4DACE] text-[#590907] flex items-center justify-center shrink-0">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[#292522]">{doc.title}</p>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#827A70] mt-0.5">
                            <span>{doc.source_type === "paste" ? "Pasted text" : doc.file_name}</span>
                            {doc.visibility === "admins_only" ? (
                              <span className="inline-flex items-center gap-1 text-[#590907] font-medium">
                                <Lock className="h-3 w-3" /> Admins only
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <Globe className="h-3 w-3" /> Org
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[#292522] font-medium">
                      {doc.projects?.name || <span className="text-[#827A70] font-normal">—</span>}
                    </td>
                    <td className="px-4 py-3.5 text-[#827A70]">{doc.document_date || "—"}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
                          STATUS_BADGE[doc.status] || "bg-[#F7F3EC] text-[#827A70] border-[#E4DACE]"
                        }`}
                      >
                        {["queued", "reading", "indexing", "analyzing"].includes(doc.status) && (
                          <Loader2 className="h-3 w-3 animate-spin text-[#590907]" />
                        )}
                        {doc.status}
                      </span>
                      {doc.status === "failed" && doc.error_message && (
                        <p className="text-xs text-[#590907] mt-1 max-w-xs truncate" title={doc.error_message}>
                          {doc.error_message}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => void openOriginalFile(doc)}
                          className="p-2 rounded-xl text-[#827A70] hover:text-[#590907] hover:bg-[#E8D2B5]/45 transition-colors cursor-pointer"
                          aria-label={`Open ${doc.title}`}
                          title="Open uploaded file"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocToDelete(doc)}
                          className="p-2 rounded-xl text-[#827A70] hover:text-[#590907] hover:bg-[#590907]/10 transition-colors cursor-pointer"
                          aria-label={`Delete ${doc.title}`}
                          title="Delete document"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <SideDrawer
        open={Boolean(selectedDoc)}
        onClose={() => setSelectedDoc(null)}
        eyebrow={selectedDoc?.document.projects?.name || "General Knowledge"}
        title={selectedDoc?.document.title || ""}
        subtitle={`Document date: ${selectedDoc?.document.document_date || "Not specified"}`}
      >
        {selectedDoc && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#827A70] truncate">
                {selectedDoc.document.source_type === "paste"
                  ? "Pasted text"
                  : selectedDoc.document.file_name}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void openOriginalFile(selectedDoc.document)}
                icon={<ExternalLink className="h-3.5 w-3.5 text-[#590907]" />}
              >
                Open file
              </Button>
            </div>
            {selectedDoc.document.summary && (
              <div className="rounded-2xl bg-[#E8D2B5]/30 border border-[#E4DACE] p-4 space-y-1.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#590907]">Summary</h3>
                <p className="text-sm text-[#292522] leading-relaxed">{selectedDoc.document.summary}</p>
              </div>
            )}

            {selectedDoc.decisions.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#827A70]">
                  Extracted Decisions ({selectedDoc.decisions.length})
                </h3>
                <ul className="space-y-2.5">
                  {selectedDoc.decisions.map((d) => (
                    <li key={d.id} className="rounded-xl bg-[#F7F3EC] border border-[#E4DACE] p-3.5 text-sm">
                      <p className="font-medium text-[#292522]">{d.decision_text}</p>
                      {d.rationale && <p className="text-xs text-[#827A70] mt-1">Why: {d.rationale}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedDoc.problems.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#827A70]">
                  Extracted Problems ({selectedDoc.problems.length})
                </h3>
                <ul className="space-y-2.5">
                  {selectedDoc.problems.map((p) => (
                    <li key={p.id} className="rounded-xl bg-[#F7F3EC] border border-[#E4DACE] p-3.5 text-sm space-y-1">
                      <p className="font-medium text-[#292522]">{p.description}</p>
                      {p.solution && (
                        <p className="text-xs text-[#590907] font-medium">Solution: {p.solution}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedDoc.chunks.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#827A70]">
                      Content Preview
                    </h3>
                    <Badge variant="cream">{selectedDoc.chunks[activePageIdx]?.page_label}</Badge>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activePageIdx === 0}
                      onClick={() => setActivePageIdx((i) => Math.max(0, i - 1))}
                      className="p-1.5 rounded-lg border border-[#E4DACE] bg-[#FCF9F4] text-[#292522] disabled:opacity-40 cursor-pointer"
                      aria-label="Previous chunk"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs font-medium text-[#827A70] px-1">
                      {activePageIdx + 1} / {selectedDoc.chunks.length}
                    </span>
                    <button
                      type="button"
                      disabled={activePageIdx >= selectedDoc.chunks.length - 1}
                      onClick={() => setActivePageIdx((i) => Math.min(selectedDoc.chunks.length - 1, i + 1))}
                      className="p-1.5 rounded-lg border border-[#E4DACE] bg-[#FCF9F4] text-[#292522] disabled:opacity-40 cursor-pointer"
                      aria-label="Next chunk"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E4DACE] bg-[#F7F3EC] p-4 text-xs text-[#292522] whitespace-pre-wrap leading-relaxed">
                  {selectedDoc.chunks[activePageIdx]?.text}
                </div>
              </div>
            )}
          </div>
        )}
      </SideDrawer>

      <ConfirmModal
        open={Boolean(docToDelete)}
        title="Delete document?"
        description={`Remove "${docToDelete?.title || ""}" along with all its indexed chunks, extracted decisions, and problems? This action cannot be undone.`}
        confirmLabel="Delete document"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDocToDelete(null)}
      />
    </div>
  );
}
