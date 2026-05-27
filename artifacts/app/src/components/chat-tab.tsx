import { useState, useRef, useEffect } from "react";
import { useListOpenaiConversations, useCreateOpenaiConversation, useListOpenaiMessages, getListOpenaiMessagesQueryKey, getListOpenaiConversationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Loader2, Bot, User } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface ChatTabProps {
  notebookId: number;
  notebookTitle: string;
}

export default function ChatTab({ notebookId, notebookTitle }: ChatTabProps) {
  const queryClient = useQueryClient();
  const [inputText, setInputText] = useState("");
  const [streamingMessage, setStreamingMessage] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 1. Get conversations
  const { data: conversations, isLoading: isLoadingConvos } = useListOpenaiConversations({
    query: { queryKey: getListOpenaiConversationsQueryKey() }
  });

  const createConversation = useCreateOpenaiConversation();

  // Find the conversation for this notebook
  const conversation = conversations?.find(c => c.notebookId === notebookId);

  // 2. Get messages if conversation exists
  const { data: historyMessages, isLoading: isLoadingMessages } = useListOpenaiMessages(
    conversation?.id ?? 0,
    { query: { enabled: !!conversation?.id, queryKey: getListOpenaiMessagesQueryKey(conversation?.id ?? 0) } }
  );

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [historyMessages, streamingMessage, isStreaming]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputText.trim() || isStreaming) return;

    let convId = conversation?.id;

    // Create conversation if it doesn't exist
    if (!convId) {
      try {
        const newConv = await createConversation.mutateAsync({
          data: { title: `Chat: ${notebookTitle}`, notebookId }
        });
        convId = newConv.id;
        queryClient.invalidateQueries({ queryKey: getListOpenaiConversationsQueryKey() });
      } catch (err) {
        console.error("Failed to create conversation", err);
        return;
      }
    }

    const messageText = inputText.trim();
    setInputText("");
    setIsStreaming(true);
    setStreamingMessage("");

    // Optimistically add user message to cache (simplified: let's just rely on streaming state for now and refetch after)
    
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/openai/conversations/${convId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: messageText }),
      });

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let accumulated = "";

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        if (readerDone) break;
        
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim().startsWith('data: '));
        
        for (const line of lines) {
          const dataStr = line.replace('data: ', '').trim();
          if (!dataStr) continue;
          try {
            const data = JSON.parse(dataStr);
            if (data.done) {
              done = true;
            } else if (data.content) {
              accumulated += data.content;
              setStreamingMessage(accumulated);
            }
          } catch (e) {
            // parse error on incomplete chunks, safe to ignore
          }
        }
      }
    } catch (err) {
      console.error("Stream error", err);
    } finally {
      setIsStreaming(false);
      if (convId) {
        queryClient.invalidateQueries({ queryKey: getListOpenaiMessagesQueryKey(convId) });
      }
    }
  };

  const isLoading = isLoadingConvos || (!!conversation?.id && isLoadingMessages);

  return (
    <div className="flex flex-col h-full bg-background relative">
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-6 pb-32"
      >
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-[80%] rounded-2xl rounded-tl-sm" />
            <Skeleton className="h-16 w-[80%] rounded-2xl rounded-tr-sm self-end ml-auto" />
          </div>
        ) : (!historyMessages || historyMessages.length === 0) && !isStreaming ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 mt-12">
            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-4">
              <Bot className="text-primary" size={24} />
            </div>
            <h3 className="font-serif font-medium text-lg mb-2">Start a conversation</h3>
            <p className="text-muted-foreground text-sm max-w-[240px]">Ask questions about your sources. The AI is grounded in the documents you added.</p>
          </div>
        ) : (
          <>
            {historyMessages?.map((msg, i) => (
              <div 
                key={msg.id || i} 
                className={`flex w-full ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div 
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
                    msg.role === "user" 
                      ? "bg-primary text-primary-foreground rounded-tr-sm" 
                      : "bg-muted text-foreground rounded-tl-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                </div>
              </div>
            ))}
            
            {/* Optimistic User Message */}
            {isStreaming && inputText && (
              <div className="flex w-full justify-end">
                <div className="max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed bg-primary text-primary-foreground rounded-tr-sm">
                  <p className="whitespace-pre-wrap break-words">{inputText}</p>
                </div>
              </div>
            )}

            {/* Streaming Assistant Message */}
            {isStreaming && (
              <div className="flex w-full justify-start">
                <div className="max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed bg-muted text-foreground rounded-tl-sm flex items-start gap-3">
                  <div className="mt-1 flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce"></span>
                  </div>
                  <p className="whitespace-pre-wrap break-words flex-1 min-h-[20px]">{streamingMessage}</p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent pt-10">
        <form onSubmit={handleSend} className="relative flex items-center">
          <Input 
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ask about your sources..."
            className="w-full pr-12 h-14 bg-card border-card-border rounded-full shadow-lg placeholder:text-muted-foreground/60 text-base pl-6"
            disabled={isStreaming}
          />
          <Button 
            type="submit" 
            size="icon" 
            disabled={!inputText.trim() || isStreaming}
            className="absolute right-2 h-10 w-10 rounded-full"
          >
            {isStreaming ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} className="ml-0.5" />}
          </Button>
        </form>
      </div>
    </div>
  );
}