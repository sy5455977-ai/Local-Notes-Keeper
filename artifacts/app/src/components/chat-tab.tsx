import { useState, useRef, useEffect, useCallback } from "react";
import {
  useListOpenaiConversations,
  useCreateOpenaiConversation,
  useListOpenaiMessages,
  getListOpenaiMessagesQueryKey,
  getListOpenaiConversationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Send, Loader2, Bot, Sparkles } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface ChatTabProps {
  notebookId: number;
  notebookTitle: string;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function ChatTab({ notebookId, notebookTitle }: ChatTabProps) {
  const queryClient = useQueryClient();
  const [inputText, setInputText] = useState("");
  const [streamingMessage, setStreamingMessage] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingUserMsg, setPendingUserMsg] = useState("");

  // Suggestions state
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isFetchingSuggestions, setIsFetchingSuggestions] = useState(false);
  const [usedSuggestions, setUsedSuggestions] = useState<string[]>([]);
  const [lastQA, setLastQA] = useState<{ q: string; a: string } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { data: conversations, isLoading: isLoadingConvos } = useListOpenaiConversations({
    query: { queryKey: getListOpenaiConversationsQueryKey() },
  });
  const createConversation = useCreateOpenaiConversation();
  const conversation = conversations?.find((c) => c.notebookId === notebookId);

  const { data: historyMessages, isLoading: isLoadingMessages } = useListOpenaiMessages(
    conversation?.id ?? 0,
    { query: { enabled: !!conversation?.id, queryKey: getListOpenaiMessagesQueryKey(conversation?.id ?? 0) } }
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [historyMessages, streamingMessage, isStreaming, suggestions]);

  const fetchSuggestions = useCallback(
    async (convId: number, question: string, answer: string) => {
      setIsFetchingSuggestions(true);
      setSuggestions([]);
      try {
        const r = await fetch(`${BASE}/api/openai/conversations/${convId}/suggestions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ lastQuestion: question, lastAnswer: answer, usedSuggestions }),
        });
        if (r.ok) {
          const { suggestions: s } = await r.json();
          setSuggestions(s ?? []);
        }
      } catch {
        // silent
      } finally {
        setIsFetchingSuggestions(false);
      }
    },
    [usedSuggestions]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isStreaming) return;

      let convId = conversation?.id;
      if (!convId) {
        try {
          const newConv = await createConversation.mutateAsync({
            data: { title: `Chat: ${notebookTitle}`, notebookId },
          });
          convId = newConv.id;
          queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
        } catch {
          return;
        }
      }

      const messageText = text.trim();
      setSuggestions([]);
      setPendingUserMsg(messageText);
      setIsStreaming(true);
      setStreamingMessage("");

      let accumulated = "";
      try {
        const response = await fetch(`${BASE}/api/openai/conversations/${convId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ content: messageText }),
        });

        if (!response.body) throw new Error("No response body");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          for (const line of chunk.split("\n")) {
            if (!line.startsWith("data: ")) continue;
            const dataStr = line.slice(6).trim();
            if (!dataStr) continue;
            try {
              const data = JSON.parse(dataStr);
              if (data.done) break;
              if (data.content) {
                accumulated += data.content;
                setStreamingMessage(accumulated);
              }
            } catch {
              // incomplete chunk
            }
          }
        }
      } catch {
        // streaming error
      } finally {
        setIsStreaming(false);
        setPendingUserMsg("");
        setStreamingMessage("");
        if (convId) {
          queryClient.invalidateQueries({ queryKey: getListOpenaiMessagesQueryKey(convId) });
        }
        // Fetch suggestions after response is complete
        if (accumulated && convId) {
          setLastQA({ q: messageText, a: accumulated });
          fetchSuggestions(convId, messageText, accumulated);
        }
      }
    },
    [conversation, notebookId, notebookTitle, isStreaming, createConversation, queryClient, fetchSuggestions]
  );

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = inputText.trim();
    setInputText("");
    await sendMessage(text);
  };

  const handleSuggestionClick = (s: string) => {
    setUsedSuggestions((prev) => [...prev, s]);
    setSuggestions([]);
    sendMessage(s);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const isLoading = isLoadingConvos || (!!conversation?.id && isLoadingMessages);
  const allMessages = historyMessages ?? [];
  const hasContent = allMessages.length > 0 || isStreaming;

  return (
    <div className="flex flex-col h-full bg-background relative">
      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 pb-40">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-[80%] rounded-2xl" />
            <Skeleton className="h-16 w-[80%] rounded-2xl self-end ml-auto" />
          </div>
        ) : !hasContent ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 mt-8">
            <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center mb-4">
              <Bot className="text-primary" size={26} />
            </div>
            <h3 className="font-serif font-medium text-lg mb-2">Start a conversation</h3>
            <p className="text-muted-foreground text-sm max-w-[240px] mb-6">
              Ask anything about your sources. I'm grounded in the documents you added.
            </p>
            {/* Starter prompts */}
            <div className="flex flex-col gap-2 w-full max-w-[300px]">
              {[
                "Summarize the key points",
                "What are the main topics?",
                "Explain the most important findings",
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => sendMessage(prompt)}
                  className="text-left text-sm bg-card border border-border rounded-xl px-4 py-2.5 text-foreground hover:border-primary/50 hover:bg-primary/5 transition-all active:scale-[0.98]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {allMessages.map((msg, i) => (
              <MessageBubble key={msg.id ?? i} role={msg.role as "user" | "assistant"} content={msg.content} />
            ))}

            {/* Optimistic user message while streaming */}
            {isStreaming && pendingUserMsg && (
              <MessageBubble role="user" content={pendingUserMsg} />
            )}

            {/* Streaming assistant response */}
            {isStreaming && (
              <div className="flex w-full justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm px-4 py-3 bg-muted text-foreground flex items-start gap-3">
                  {!streamingMessage ? (
                    <div className="flex gap-1 mt-1">
                      <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
                      <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
                      <span className="w-2 h-2 rounded-full bg-primary animate-bounce" />
                    </div>
                  ) : (
                    <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{streamingMessage}</p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom input area */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-background via-background/95 to-transparent pt-6 px-3 pb-3">

        {/* Suggestion chips */}
        {(suggestions.length > 0 || isFetchingSuggestions) && (
          <div className="mb-2.5">
            {isFetchingSuggestions && suggestions.length === 0 ? (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground px-1 mb-1">
                <Sparkles size={11} className="text-primary animate-pulse" />
                <span>Generating suggestions…</span>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1 px-1">
                  <Sparkles size={11} className="text-primary" />
                  <span className="text-[10px] font-semibold text-primary uppercase tracking-wider">Suggested</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((s, i) => (
                    <SuggestionChip key={i} text={s} delay={i * 60} onClick={() => handleSuggestionClick(s)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Text input */}
        <form onSubmit={handleSend} className="relative flex items-end gap-2">
          <div className="flex-1 relative bg-card border border-card-border rounded-2xl shadow-lg overflow-hidden focus-within:border-primary/40 transition-colors">
            <textarea
              ref={inputRef}
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your sources…"
              disabled={isStreaming}
              rows={1}
              className="w-full resize-none bg-transparent pl-4 pr-4 py-3.5 text-[15px] text-foreground placeholder:text-muted-foreground/60 outline-none leading-relaxed"
              style={{ minHeight: "52px", maxHeight: "120px" }}
            />
          </div>
          <Button
            type="submit"
            size="icon"
            disabled={!inputText.trim() || isStreaming}
            className="h-12 w-12 rounded-2xl shrink-0 shadow-lg"
          >
            {isStreaming ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Send size={18} className="ml-0.5" />
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}

function MessageBubble({ role, content }: { role: "user" | "assistant"; content: string }) {
  const isUser = role === "user";
  return (
    <div className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
          isUser
            ? "bg-primary text-primary-foreground rounded-tr-sm"
            : "bg-muted text-foreground rounded-tl-sm"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{content}</p>
      </div>
    </div>
  );
}

function SuggestionChip({
  text,
  delay,
  onClick,
}: {
  text: string;
  delay: number;
  onClick: () => void;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  return (
    <button
      onClick={onClick}
      className={`text-left text-[12px] font-medium px-3 py-1.5 rounded-full border border-primary/30 bg-primary/8 text-primary hover:bg-primary/15 hover:border-primary/60 active:scale-[0.97] transition-all duration-200 ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"
      }`}
      style={{ transition: `opacity 250ms ease, transform 250ms ease, background-color 150ms ease, border-color 150ms ease` }}
    >
      {text}
    </button>
  );
}
