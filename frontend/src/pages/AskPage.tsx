import { useEffect, useRef, useState } from "react";
import {
  Send,
  History,
  ChevronRight,
  X,
  Lock,
  Plus,
  BookOpen,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import type { ChatMessage, CitationItem, ConversationItem } from "../types/echo";
import { useToast } from "../components/Toast";
import { Badge } from "../components/ui";
import { LivingMemorySphere, type SphereState } from "../components/LivingMemorySphere";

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
  const [sphereState, setSphereState] = useState<SphereState>("idle");
  const [showHistory, setShowHistory] = useState(false);
  const [activeCitation, setActiveCitation] = useState<CitationItem | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiRequest<ConversationItem[]>("/api/conversations", {}, token)
      .then(setConversations)
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, sending]);

  async function selectConversation(convId: string) {
    setActiveConvId(convId);
    setSphereState("idle");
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
    setSphereState("thinking");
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
      setSphereState("completed");
      const convs = await apiRequest<ConversationItem[]>("/api/conversations", {}, token);
      setConversations(convs);
    } catch (err) {
      setSphereState("error");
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
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-[#E8D2B5]/75 text-[#590907] border border-[#D4C5B4] text-[11px] font-medium"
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
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-[#590907]/10 hover:bg-[#590907]/20 text-[#590907] font-semibold text-[11px] align-baseline transition-colors cursor-pointer"
          >
            [{idx}]
          </button>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div className="flex flex-col lg:flex-row gap-5 min-h-[calc(100vh-9.5rem)]">
      <div className="flex-1 flex flex-col max-w-3xl mx-auto w-full echo-card overflow-hidden">
        {/* Header with subtle ambient Living Memory Sphere presence */}
        <div className="px-5 py-3 border-b border-[#E4DACE] bg-[#FCF9F4] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <LivingMemorySphere
              state={sending ? "thinking" : sphereState}
              size={40}
              showLabel={false}
            />
            <div>
              <h1 className="font-display text-base text-[#292522] leading-none">Ask Echo</h1>
              <p className="text-[11px] text-[#827A70] mt-0.5">Citation-grounded organizational recall</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveConvId(null);
                setMessages([]);
                setActiveCitation(null);
                setSphereState("idle");
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#292522] hover:bg-[#E8D2B5]/45 px-2.5 py-1.5 rounded-xl border border-[#E4DACE] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[#590907]" />
              New chat
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                showHistory
                  ? "bg-[#590907] text-[#FCF9F4] border-[#590907]"
                  : "text-[#827A70] hover:text-[#292522] border-[#E4DACE] hover:bg-[#E8D2B5]/35"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              History ({conversations.length})
            </button>
          </div>
        </div>

        {showHistory && (
          <div className="border-b border-[#E4DACE] bg-[#F7F3EC] px-5 py-3.5 max-h-48 overflow-y-auto space-y-1 animate-page-enter">
            {conversations.length === 0 ? (
              <p className="text-xs text-[#827A70]">No past conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    void selectConversation(c.id);
                    setShowHistory(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                    activeConvId === c.id
                      ? "bg-[#FCF9F4] text-[#590907] font-semibold border border-[#E4DACE]"
                      : "text-[#292522] hover:bg-[#E8D2B5]/40"
                  }`}
                >
                  <span className="truncate">{c.title}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#827A70]" />
                </button>
              ))
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 bg-[#FCF9F4]">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-6 space-y-5">
              <LivingMemorySphere
                state={sending ? "thinking" : sphereState}
                size={136}
                showLabel={false}
              />
              <div className="space-y-1.5">
                <h2 className="font-display text-xl text-[#292522]">
                  Ask your organization&apos;s memory
                </h2>
                <p className="text-sm text-[#827A70] leading-relaxed">
                  Every answer is grounded in your uploaded documents with verified page and section citations.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 w-full">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleAsk(q)}
                    className="text-left p-3.5 rounded-2xl border border-[#E4DACE] bg-[#F7F3EC]/80 hover:bg-[#E8D2B5]/40 hover:border-[#D4C5B4] text-xs font-medium text-[#292522] transition-all duration-150 hover:-translate-y-0.5 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex animate-page-enter ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "user" ? (
                  <div
                    className="max-w-[82%] rounded-2xl rounded-br-sm px-4 py-3 text-sm text-[#FCF9F4] leading-relaxed"
                    style={{
                      background: "linear-gradient(180deg, #680C09 0%, #590907 100%)",
                      boxShadow: "0 4px 14px -4px rgba(89, 9, 7, 0.28)",
                    }}
                  >
                    {msg.content}
                  </div>
                ) : (
                  <div className="max-w-[92%] space-y-3.5 bg-[#F7F3EC] border border-[#E4DACE] rounded-2xl rounded-bl-sm p-4 sm:p-5 text-sm">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#827A70]">
                        From the documents
                      </span>
                      <div className="mt-1.5 text-[#292522] leading-relaxed whitespace-pre-wrap">
                        {renderTextWithCitations(msg.content, msg.citations || [])}
                      </div>
                    </div>

                    {msg.interpretation && msg.interpretation.trim().length > 0 && (
                      <div className="pt-3 border-t border-[#E4DACE]">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#590907]">
                          Echo&apos;s interpretation
                        </span>
                        <div className="mt-1.5 text-[#292522]/85 text-xs leading-relaxed whitespace-pre-wrap">
                          {renderTextWithCitations(msg.interpretation, msg.citations || [])}
                        </div>
                      </div>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="pt-3 border-t border-[#E4DACE] flex flex-wrap gap-1.5">
                        {msg.citations.map((cit) => (
                          <button
                            key={cit.index}
                            type="button"
                            onClick={() => setActiveCitation(cit)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                              activeCitation?.index === cit.index &&
                              activeCitation?.document_id === cit.document_id
                                ? "bg-[#E8D2B5]/70 border-[#590907] text-[#292522]"
                                : "bg-[#FCF9F4] border-[#E4DACE] hover:border-[#590907]/60 text-[#292522]"
                            }`}
                          >
                            <span className="text-[#590907] font-semibold">[{cit.index}]</span>
                            <span className="truncate max-w-[180px]">{cit.document_title}</span>
                            <span className="text-[#827A70]">· {cit.page_label}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {msg.restricted_count > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-[#590907] bg-[#E8D2B5]/50 border border-[#D4C5B4] rounded-xl px-3 py-2 font-medium">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        {msg.restricted_count} restricted source{msg.restricted_count > 1 ? "s" : ""} not shown (admins only).
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {/* Compact centered Living Memory Sphere during active query processing or error */}
          {(sending || sphereState === "error") && (
            <div className="flex justify-start animate-page-enter">
              <div className="inline-flex items-center rounded-2xl rounded-bl-sm bg-[#F7F3EC] border border-[#E4DACE] px-4 py-3">
                <LivingMemorySphere
                  state={sending ? "thinking" : "error"}
                  size={48}
                  showLabel={true}
                />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk(input);
          }}
          className="p-3.5 border-t border-[#E4DACE] flex items-center gap-2.5 bg-[#FCF9F4]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (sphereState === "error" || sphereState === "completed") {
                setSphereState("idle");
              }
            }}
            placeholder="Ask a question or follow up…"
            className="echo-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="echo-btn-primary rounded-xl p-2.5 cursor-pointer disabled:opacity-40"
            aria-label="Send question"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {activeCitation && (
        <aside
          aria-label="Citation source inspector"
          className="w-full lg:w-80 shrink-0 echo-card p-5 flex flex-col gap-4 overflow-y-auto animate-modal-enter"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#E4DACE] pb-3.5">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-[#590907]" />
                <span className="text-xs font-semibold text-[#590907]">Source [{activeCitation.index}]</span>
              </div>
              <h3 className="text-sm font-semibold text-[#292522] leading-snug">
                {activeCitation.document_title}
              </h3>
              <p className="text-xs text-[#827A70]">{activeCitation.page_label}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveCitation(null)}
              aria-label="Close citation preview"
              className="p-1.5 rounded-lg text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="text-xs text-[#292522] leading-relaxed bg-[#F7F3EC] border border-[#E4DACE] rounded-xl p-3.5">
            {activeCitation.snippet}
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[#827A70]">Semantic match</span>
            <Badge variant="sage">{(activeCitation.similarity * 100).toFixed(0)}% similarity</Badge>
          </div>
        </aside>
      )}
    </div>
  );
}
