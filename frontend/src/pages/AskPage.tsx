import { useEffect, useState } from "react";
import { Send, MessageSquare, History, ChevronRight, X, Lock, Loader2, Sparkles } from "lucide-react";
import { apiRequest } from "../lib/api";
import type { ChatMessage, CitationItem, ConversationItem } from "../types/echo";
import { useToast } from "../components/Toast";

const SUGGESTED_QUESTIONS = [
  "What decisions were made in Project Alpha, and why?",
  "How was the database connection-pool issue resolved?",
  "Which database does the organization currently use?",
  "What recurring problems appear across our project reports?",
];

export function AskPage({ token }: { token: string }) {
  const { showToast } = useToast();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [activeCitation, setActiveCitation] = useState<CitationItem | null>(null);

  useEffect(() => {
    apiRequest<ConversationItem[]>("/api/conversations", {}, token)
      .then(setConversations)
      .catch(() => {});
  }, [token]);

  async function selectConversation(convId: string) {
    setActiveConvId(convId);
    try {
      const msgs = await apiRequest<ChatMessage[]>(`/api/conversations/${convId}/messages`, {}, token);
      setMessages(msgs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load messages", "error");
    }
  }

  async function handleAsk(questionText: string) {
    const q = questionText.trim();
    if (!q || sending) return;
    setSending(true);
    setInput("");

    const optimisticUser: ChatMessage = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: q,
      citations: [],
      restricted_count: 0,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await apiRequest<{ conversation_id: string; message: ChatMessage }>(
        "/api/ask",
        {
          method: "POST",
          body: JSON.stringify({ question: q, conversation_id: activeConvId }),
        },
        token
      );
      setActiveConvId(res.conversation_id);
      setMessages((prev) => [...prev, res.message]);
      const convs = await apiRequest<ConversationItem[]>("/api/conversations", {}, token);
      setConversations(convs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to get answer", "error");
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
    } finally {
      setSending(false);
    }
  }

  const renderTextWithCitations = (text: string, citations: CitationItem[]) => {
    const citMap = new Map<number, CitationItem>();
    (citations || []).forEach((c) => citMap.set(c.index, c));

    const parts = text.split(/(\[\d+\]|\[unsupported\])/g);
    return parts.map((part, i) => {
      if (part === "[unsupported]") {
        return (
          <span
            key={i}
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-medium"
          >
            unsupported
          </span>
        );
      }
      const match = part.match(/^\[(\d+)\]$/);
      if (match) {
        const idx = Number(match[1]);
        const cit = citMap.get(idx);
        if (!cit) {
          return null;
        }
        return (
          <button
            key={i}
            type="button"
            onClick={() => setActiveCitation(cit)}
            title={`${cit.document_title} · ${cit.page_label}`}
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-[#4F46E5] font-semibold text-[11px] align-baseline transition-colors"
          >
            [{idx}]
          </button>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div className="flex gap-6 h-[calc(100vh-8.5rem)]">
      {/* Main Centred Chat */}
      <div className="flex-1 flex flex-col max-w-3xl mx-auto w-full bg-white border border-[#E7E5E4] rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#E7E5E4] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#4F46E5]" />
            <h1 className="text-sm font-semibold text-stone-900">Ask Echo</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setActiveConvId(null);
                setMessages([]);
              }}
              className="text-xs font-medium text-stone-600 hover:text-stone-900 px-2.5 py-1 rounded-lg hover:bg-stone-100"
            >
              New chat
            </button>
            <button
              onClick={() => setShowHistory((s) => !s)}
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900 px-2.5 py-1 rounded-lg hover:bg-stone-100"
            >
              <History className="h-3.5 w-3.5" />
              History ({conversations.length})
            </button>
          </div>
        </div>

        {/* Collapsible Past Conversations */}
        {showHistory && (
          <div className="border-b border-[#E7E5E4] bg-[#FAFAF9] px-5 py-3 max-h-44 overflow-y-auto space-y-1">
            {conversations.length === 0 ? (
              <p className="text-xs text-stone-500">No past conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    void selectConversation(c.id);
                    setShowHistory(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                    activeConvId === c.id ? "bg-indigo-50 text-[#4F46E5] font-medium" : "text-stone-700 hover:bg-stone-200/60"
                  }`}
                >
                  <span className="truncate">{c.title}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))
            )}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-6">
              <div className="h-11 w-11 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-stone-900">Ask your organization&apos;s memory</h2>
                <p className="text-sm text-stone-500 mt-1">
                  Every answer is grounded in your uploaded documents with page and section citations.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 w-full">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => void handleAsk(q)}
                    className="text-left p-3.5 rounded-xl border border-[#E7E5E4] hover:border-indigo-200 hover:bg-indigo-50/30 text-xs font-medium text-stone-700 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                {msg.role === "user" ? (
                  <div className="max-w-[80%] rounded-2xl bg-[#4F46E5] text-white px-4 py-2.5 text-sm">
                    {msg.content}
                  </div>
                ) : (
                  <div className="max-w-[90%] space-y-3 bg-[#FAFAF9] border border-[#E7E5E4] rounded-2xl p-4 text-sm">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                        From the documents
                      </span>
                      <div className="mt-1 text-stone-900 leading-relaxed whitespace-pre-wrap">
                        {renderTextWithCitations(msg.content, msg.citations || [])}
                      </div>
                    </div>

                    {msg.interpretation && msg.interpretation.trim().length > 0 && (
                      <div className="pt-2 border-t border-[#E7E5E4]">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
                          Echo&apos;s interpretation
                        </span>
                        <div className="mt-1 text-stone-600 text-xs leading-relaxed whitespace-pre-wrap">
                          {renderTextWithCitations(msg.interpretation, msg.citations || [])}
                        </div>
                      </div>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="pt-2 border-t border-[#E7E5E4] flex flex-wrap gap-1.5">
                        {msg.citations.map((cit) => (
                          <button
                            key={cit.index}
                            onClick={() => setActiveCitation(cit)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E7E5E4] hover:border-[#4F46E5] text-xs font-medium text-stone-700 transition-colors"
                          >
                            <span className="text-[#4F46E5] font-semibold">[{cit.index}]</span>
                            <span className="truncate max-w-[180px]">{cit.document_title}</span>
                            <span className="text-stone-400">· {cit.page_label}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {msg.restricted_count > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        <Lock className="h-3.5 w-3.5" />
                        {msg.restricted_count} restricted source{msg.restricted_count > 1 ? "s" : ""} not shown (admins only).
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" />
              Searching organizational memory…
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk(input);
          }}
          className="p-3 border-t border-[#E7E5E4] flex items-center gap-2 bg-white"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question or follow up…"
            className="flex-1 rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 focus:border-[#4F46E5]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white p-2.5 transition-colors disabled:opacity-40"
            aria-label="Send question"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Source Citation Side Panel */}
      {activeCitation && (
        <div className="w-80 shrink-0 bg-white border border-[#E7E5E4] rounded-2xl p-5 flex flex-col gap-4 overflow-y-auto">
          <div className="flex items-start justify-between gap-2 border-b border-[#E7E5E4] pb-3">
            <div>
              <span className="text-xs font-semibold text-[#4F46E5]">Source [{activeCitation.index}]</span>
              <h3 className="text-sm font-semibold text-stone-900 mt-0.5">{activeCitation.document_title}</h3>
              <p className="text-xs text-stone-500">{activeCitation.page_label}</p>
            </div>
            <button onClick={() => setActiveCitation(null)} className="text-stone-400 hover:text-stone-700">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="text-xs text-stone-700 leading-relaxed bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl p-3.5">
            {activeCitation.snippet}
          </div>
          <p className="text-[11px] text-stone-400">
            Cosine similarity: {(activeCitation.similarity * 100).toFixed(0)}%
          </p>
        </div>
      )}
    </div>
  );
}
