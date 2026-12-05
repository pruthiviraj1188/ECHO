export interface UserProfile {
  user_id: string;
  org_id: string;
  role: "admin" | "member";
  email: string;
  display_name: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  description?: string | null;
  created_at: string;
}

export type DocumentStatus = "queued" | "reading" | "indexing" | "analyzing" | "ready" | "failed";

export interface DocumentItem {
  id: string;
  title: string;
  source_type: "upload" | "paste";
  file_name?: string | null;
  status: DocumentStatus;
  error_message?: string | null;
  visibility: "organization" | "admins_only";
  document_date?: string | null;
  summary?: string | null;
  page_count: number;
  created_at: string;
  project_id?: string | null;
  projects?: { name: string } | null;
}

export interface DocumentChunk {
  id: string;
  chunk_index: number;
  page_label: string;
  section_title?: string | null;
  text: string;
}

export interface DecisionItem {
  id: string;
  decision_text: string;
  rationale?: string | null;
  decision_date?: string | null;
  people?: string[];
  source_label?: string | null;
  status: "active" | "superseded";
  projects?: { name: string } | null;
  documents?: { title: string; visibility?: string } | null;
}

export interface ProblemItem {
  id: string;
  description: string;
  symptoms?: string | null;
  root_cause?: string | null;
  solution?: string | null;
  status: "open" | "resolved" | "mitigated";
  source_label?: string | null;
}

export interface CitationItem {
  index: number;
  document_id: string;
  document_title: string;
  page_label: string;
  snippet: string;
  similarity: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  interpretation?: string | null;
  citations: CitationItem[];
  restricted_count: number;
  created_at: string;
}

export interface ConversationItem {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface DiscoveryItem {
  id: string;
  current_document_id?: string | null;
  current_issue_text: string;
  current_source_label?: string | null;
  historical_document_id: string;
  historical_issue_text: string;
  historical_solution_text: string;
  historical_source_label?: string | null;
  relevance_score: number;
  relevance_label: "High" | "Medium";
  explanation: string;
  differences: string;
  status: "new" | "reviewed" | "dismissed";
  feedback?: "useful" | "not_relevant" | null;
  created_at: string;
}

export interface OverviewResponse {
  stats: {
    documents: number;
    chunks: number;
    projects: number;
    discoveries: number;
  };
  top_discoveries: DiscoveryItem[];
  recent_decisions: DecisionItem[];
  recent_activity: {
    id: string;
    action: string;
    entity_type: string;
    summary: string;
    created_at: string;
  }[];
}

export interface TimelineItem {
  id: string;
  kind: "decision" | "event";
  title: string;
  detail: string;
  date: string;
  project: string;
  source: string;
  document_id?: string | null;
  status: string;
}

export interface ConflictItem {
  id: string;
  older_document_id: string;
  newer_document_id: string;
  older_statement: string;
  newer_statement: string;
  older_date?: string | null;
  newer_date?: string | null;
  older_source_label?: string | null;
  newer_source_label?: string | null;
  conflict_summary: string;
  status: string;
}

export interface GraphNode {
  id: string;
  label: string;
  type: "project" | "person" | "team" | "problem" | "solution" | "decision" | "event" | "technology" | "document" | string;
  aliases: string[];
  description: string;
  document_date?: string | null;
}

export interface GraphEvidence {
  document_id?: string;
  document_name?: string;
  page_label?: string;
  chunk_id?: string | null;
  quote?: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  origin: "extracted" | "inferred";
  confidence: number;
  explanation: string;
  status: "active" | "superseded" | "rejected" | "archived";
  valid_from?: string | null;
  valid_to?: string | null;
  superseded_by?: string | null;
  evidence: GraphEvidence[];
  feedback?: "useful" | "not_relevant" | null;
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  restricted_count: number;
}

export interface AnalyticsResponse {
  knowledge_over_time: { date: string; documents: number }[];
  top_topics: { topic: string; count: number }[];
  discovery_stats: {
    total: number;
    rated: number;
    useful: number;
    usefulness_rate: number | null;
  };
  information_gaps: {
    id: string;
    question: string;
    top_similarity?: number | null;
    reason?: string | null;
    created_at: string;
  }[];
}
