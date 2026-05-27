import { useState } from "react";
import {
  useGetNotebookSummary,
  getGetNotebookSummaryQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Sparkles,
  Loader2,
  BookOpen,
  Network,
  HelpCircle,
  Layers,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  CheckCircle,
  XCircle,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type StudioMode = "summary" | "mindmap" | "quiz" | "flashcards";

interface MindMapData {
  center: string;
  branches: { topic: string; color: string; subtopics: string[] }[];
}
interface QuizData {
  questions: {
    question: string;
    options: string[];
    answer: number;
    explanation: string;
  }[];
}
interface FlashCardData {
  cards: { front: string; back: string }[];
}

async function generateAI<T>(url: string): Promise<T> {
  const r = await fetch(url, { method: "POST", credentials: "include" });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? "Generation failed");
  }
  return r.json() as Promise<T>;
}

function MindMap({ data }: { data: MindMapData }) {
  return (
    <div className="p-4 pb-20 space-y-5">
      <div className="flex items-center justify-center">
        <div className="bg-primary text-primary-foreground rounded-2xl px-6 py-3 font-serif font-semibold text-lg shadow-lg text-center">
          {data.center}
        </div>
      </div>
      <div className="space-y-4">
        {data.branches.map((branch, i) => (
          <div
            key={i}
            className="rounded-xl border-l-4 pl-4 pr-3 py-3 bg-card border-card-border"
            style={{ borderLeftColor: branch.color }}
          >
            <p
              className="font-semibold text-sm mb-2"
              style={{ color: branch.color }}
            >
              {branch.topic}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {branch.subtopics.map((sub, j) => (
                <span
                  key={j}
                  className="text-xs px-2.5 py-1 rounded-full border text-foreground/80"
                  style={{ borderColor: branch.color + "55", backgroundColor: branch.color + "15" }}
                >
                  {sub}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Quiz({ data }: { data: QuizData }) {
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const q = data.questions[current];

  const handleSelect = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    if (idx === q.answer) setScore((s) => s + 1);
  };

  const handleNext = () => {
    if (current < data.questions.length - 1) {
      setCurrent((c) => c + 1);
      setSelected(null);
    } else {
      setFinished(true);
    }
  };

  const reset = () => {
    setCurrent(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  };

  if (finished) {
    const pct = Math.round((score / data.questions.length) * 100);
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center h-full min-h-[300px]">
        <div className="text-5xl mb-4">{pct >= 70 ? "🎉" : pct >= 40 ? "🤔" : "📚"}</div>
        <h3 className="font-serif text-2xl font-semibold mb-2">Quiz Complete!</h3>
        <p className="text-muted-foreground mb-1">
          You scored{" "}
          <span className="text-primary font-bold">
            {score} / {data.questions.length}
          </span>
        </p>
        <p className="text-4xl font-bold text-primary mb-6">{pct}%</p>
        <Button onClick={reset} className="rounded-full">
          <RotateCcw size={15} className="mr-2" /> Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="p-4 pb-20">
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs text-muted-foreground font-medium">
          Question {current + 1} / {data.questions.length}
        </span>
        <span className="text-xs text-primary font-semibold">Score: {score}</span>
      </div>
      <div className="w-full bg-muted rounded-full h-1.5 mb-5">
        <div
          className="bg-primary h-1.5 rounded-full transition-all"
          style={{ width: `${((current) / data.questions.length) * 100}%` }}
        />
      </div>
      <div className="bg-card border border-card-border rounded-2xl p-5 mb-5">
        <p className="font-medium text-foreground leading-relaxed">{q.question}</p>
      </div>
      <div className="space-y-2.5 mb-5">
        {q.options.map((opt, idx) => {
          let cls = "border-border bg-card text-foreground hover:border-primary/50";
          if (selected !== null) {
            if (idx === q.answer) cls = "border-green-500 bg-green-500/10 text-green-400";
            else if (idx === selected && idx !== q.answer)
              cls = "border-red-500 bg-red-500/10 text-red-400";
          }
          return (
            <button
              key={idx}
              onClick={() => handleSelect(idx)}
              className={`w-full text-left p-4 rounded-xl border text-sm font-medium transition-all ${cls}`}
            >
              <span className="text-xs font-bold mr-2 opacity-60">
                {String.fromCharCode(65 + idx)}.
              </span>
              {opt}
            </button>
          );
        })}
      </div>
      {selected !== null && (
        <div className="mb-4 bg-muted rounded-xl p-4 flex gap-2">
          {selected === q.answer ? (
            <CheckCircle size={16} className="text-green-400 shrink-0 mt-0.5" />
          ) : (
            <XCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
          )}
          <p className="text-sm text-muted-foreground">{q.explanation}</p>
        </div>
      )}
      <Button
        onClick={handleNext}
        disabled={selected === null}
        className="w-full h-12 rounded-xl"
      >
        {current < data.questions.length - 1 ? "Next Question" : "See Results"}
        <ChevronRight size={16} className="ml-1" />
      </Button>
    </div>
  );
}

function Flashcards({ data }: { data: FlashCardData }) {
  const [current, setCurrent] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = data.cards[current];

  return (
    <div className="p-4 pb-20">
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs text-muted-foreground">
          {current + 1} / {data.cards.length}
        </span>
        <span className="text-xs text-muted-foreground">Tap card to flip</span>
      </div>
      <div
        className="relative w-full cursor-pointer select-none mb-6"
        style={{ perspective: "1000px", height: "220px" }}
        onClick={() => setFlipped((f) => !f)}
      >
        <div
          className="absolute inset-0 transition-transform duration-500"
          style={{
            transformStyle: "preserve-3d",
            transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
          }}
        >
          <div
            className="absolute inset-0 bg-card border border-card-border rounded-2xl flex flex-col items-center justify-center p-6 text-center"
            style={{ backfaceVisibility: "hidden" }}
          >
            <div className="text-xs font-semibold text-primary uppercase tracking-wider mb-4">
              Question
            </div>
            <p className="font-serif text-lg font-medium text-foreground leading-relaxed">
              {card.front}
            </p>
          </div>
          <div
            className="absolute inset-0 bg-primary/10 border border-primary/30 rounded-2xl flex flex-col items-center justify-center p-6 text-center"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          >
            <div className="text-xs font-semibold text-primary uppercase tracking-wider mb-4">
              Answer
            </div>
            <p className="text-foreground leading-relaxed">{card.back}</p>
          </div>
        </div>
      </div>
      <div className="flex gap-3">
        <Button
          variant="outline"
          className="flex-1 h-12 rounded-xl"
          onClick={() => {
            setCurrent((c) => Math.max(0, c - 1));
            setFlipped(false);
          }}
          disabled={current === 0}
        >
          <ChevronLeft size={18} />
          Prev
        </Button>
        <Button
          className="flex-1 h-12 rounded-xl"
          onClick={() => {
            setCurrent((c) => Math.min(data.cards.length - 1, c + 1));
            setFlipped(false);
          }}
          disabled={current === data.cards.length - 1}
        >
          Next
          <ChevronRight size={18} />
        </Button>
      </div>
    </div>
  );
}

export default function StudioTab({ notebookId }: { notebookId: number }) {
  const queryClient = useQueryClient();
  const [activeMode, setActiveMode] = useState<StudioMode>("summary");

  const {
    data: summary,
    isLoading: summaryLoading,
    refetch,
    isFetching: summaryFetching,
  } = useGetNotebookSummary(notebookId, {
    query: {
      enabled: !!notebookId,
      queryKey: getGetNotebookSummaryQueryKey(notebookId),
      retry: false,
    },
  });

  const [mindMap, setMindMap] = useState<MindMapData | null>(null);
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [flashcards, setFlashcards] = useState<FlashCardData | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState("");

  const handleGenerateSummary = () => {
    queryClient.invalidateQueries({ queryKey: getGetNotebookSummaryQueryKey(notebookId) });
    refetch();
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setGenError("");
    try {
      if (activeMode === "mindmap") {
        const data = await generateAI<MindMapData>(
          `${BASE}/api/notebooks/${notebookId}/mindmap`
        );
        setMindMap(data);
      } else if (activeMode === "quiz") {
        const data = await generateAI<QuizData>(
          `${BASE}/api/notebooks/${notebookId}/quiz`
        );
        setQuiz(data);
      } else if (activeMode === "flashcards") {
        const data = await generateAI<FlashCardData>(
          `${BASE}/api/notebooks/${notebookId}/flashcards`
        );
        setFlashcards(data);
      }
    } catch (e: unknown) {
      setGenError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const modeTabs: { key: StudioMode; label: string; icon: React.ReactNode }[] = [
    { key: "summary", label: "Summary", icon: <BookOpen size={14} /> },
    { key: "mindmap", label: "Mind Map", icon: <Network size={14} /> },
    { key: "quiz", label: "Quiz", icon: <HelpCircle size={14} /> },
    { key: "flashcards", label: "Cards", icon: <Layers size={14} /> },
  ];

  const renderGenButton = (label: string) => (
    <div className="flex flex-col items-center justify-center h-full text-center p-6 min-h-[300px]">
      {genError && (
        <div className="mb-4 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-4 py-3 w-full max-w-[280px]">
          {genError}
        </div>
      )}
      <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mb-4 text-accent">
        <Sparkles size={28} />
      </div>
      <h3 className="font-serif text-xl font-medium mb-2">{label}</h3>
      <p className="text-muted-foreground text-sm max-w-[260px] mb-6">
        Generate AI-powered content from your notebook sources.
      </p>
      <Button
        onClick={handleGenerate}
        disabled={generating}
        className="rounded-full h-12 px-6"
      >
        {generating ? (
          <Loader2 size={16} className="mr-2 animate-spin" />
        ) : (
          <Sparkles size={16} className="mr-2" />
        )}
        {generating ? "Generating..." : `Generate ${label}`}
      </Button>
    </div>
  );

  return (
    <div className="flex flex-col h-full">
      <div className="flex px-3 py-2 border-b border-border gap-1 shrink-0 bg-background">
        {modeTabs.map(({ key, label, icon }) => (
          <button
            key={key}
            onClick={() => { setActiveMode(key); setGenError(""); }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all ${
              activeMode === key
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {activeMode === "summary" && (
          <>
            {summaryLoading || summaryFetching ? (
              <div className="p-6 space-y-6">
                <div className="space-y-2">
                  <Skeleton className="h-6 w-32" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-[80%]" />
                </div>
                <div className="space-y-2 mt-8">
                  <Skeleton className="h-6 w-24 mb-4" />
                  <div className="flex gap-2 flex-wrap">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-8 w-20 rounded-full" />
                    ))}
                  </div>
                </div>
              </div>
            ) : !summary ? (
              <div className="flex flex-col items-center justify-center h-full text-center p-6 min-h-[300px]">
                <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mb-4 text-accent">
                  <Sparkles size={28} />
                </div>
                <h3 className="font-serif text-xl font-medium mb-2">Notebook Studio</h3>
                <p className="text-muted-foreground text-sm max-w-[260px] mb-6">
                  Generate an AI summary and extract key topics from all your sources.
                </p>
                <Button onClick={handleGenerateSummary} className="rounded-full h-12 px-6">
                  <Sparkles size={16} className="mr-2" />
                  Generate Overview
                </Button>
              </div>
            ) : (
              <div className="p-6 pb-20">
                <div className="bg-card border border-card-border rounded-2xl p-6 shadow-sm mb-6">
                  <h3 className="font-serif text-lg font-medium mb-4 flex items-center gap-2">
                    <BookOpen size={18} className="text-primary" />
                    Executive Summary
                  </h3>
                  <p className="text-muted-foreground leading-relaxed text-[15px] whitespace-pre-wrap">
                    {summary.summary}
                  </p>
                  <p className="text-xs text-muted-foreground/60 mt-4 pt-4 border-t border-border">
                    Generated {format(new Date(summary.generatedAt), "MMM d, yyyy 'at' h:mm a")}
                  </p>
                </div>
                {summary.keyTopics && summary.keyTopics.length > 0 && (
                  <div className="mb-6">
                    <h3 className="font-serif text-lg font-medium mb-4 flex items-center gap-2">
                      <Sparkles size={18} className="text-primary" />
                      Key Topics
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {summary.keyTopics.map((topic, i) => (
                        <div
                          key={i}
                          className="bg-muted text-foreground px-3 py-1.5 rounded-md text-sm font-medium border border-border/50"
                        >
                          {topic}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex justify-center mt-8">
                  <Button
                    variant="outline"
                    onClick={handleGenerateSummary}
                    className="rounded-full bg-background"
                  >
                    <Sparkles size={16} className="mr-2 text-primary" />
                    Regenerate
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {activeMode === "mindmap" && (
          <>
            {!mindMap ? (
              renderGenButton("Mind Map")
            ) : (
              <div>
                <MindMap data={mindMap} />
                <div className="flex justify-center pb-8">
                  <Button
                    variant="outline"
                    onClick={() => setMindMap(null)}
                    className="rounded-full"
                  >
                    <RotateCcw size={14} className="mr-2" /> Regenerate
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {activeMode === "quiz" && (
          <>
            {!quiz ? (
              renderGenButton("Quiz")
            ) : (
              <div>
                <Quiz data={quiz} />
                <div className="flex justify-center pb-8">
                  <Button
                    variant="outline"
                    onClick={() => setQuiz(null)}
                    className="rounded-full"
                  >
                    <RotateCcw size={14} className="mr-2" /> New Quiz
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {activeMode === "flashcards" && (
          <>
            {!flashcards ? (
              renderGenButton("Flashcards")
            ) : (
              <div>
                <Flashcards data={flashcards} />
                <div className="flex justify-center pb-8 mt-4">
                  <Button
                    variant="outline"
                    onClick={() => setFlashcards(null)}
                    className="rounded-full"
                  >
                    <RotateCcw size={14} className="mr-2" /> New Set
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
