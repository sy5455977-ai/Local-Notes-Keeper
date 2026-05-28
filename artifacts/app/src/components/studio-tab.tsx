import { useState } from "react";
import {
  useGetNotebookSummary,
  getGetNotebookSummaryQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Sparkles, Loader2, BookOpen, Network, HelpCircle, Layers,
  ChevronLeft, ChevronRight, RotateCcw, CheckCircle, XCircle,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type StudioMode = "summary" | "mindmap" | "quiz" | "flashcards";

interface MindMapBranch { topic: string; color: string; subtopics: string[] }
interface MindMapData { center: string; branches: MindMapBranch[] }
interface QuizQuestion { question: string; options: string[]; answer: number; explanation: string }
interface QuizData { questions: QuizQuestion[] }
interface FlashCardData { cards: { front: string; back: string }[] }

async function generateAI<T>(url: string): Promise<T> {
  const r = await fetch(url, { method: "POST", credentials: "include" });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? "Generation failed");
  }
  return r.json() as Promise<T>;
}

// ── Mind Map (matches reference screenshot exactly) ──────────────────────────

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

// Step/elbow path: right edge of parent → midpoint → left edge of child
function stepPath(x1: number, y1: number, x2: number, y2: number): string {
  const midX = (x1 + x2) / 2;
  return `M${x1},${y1} H${midX} V${y2} H${x2}`;
}

// Node rect + text (clips long text)
function MapNode({
  x, y, w, h, fill, stroke, textColor, label, bold,
}: {
  x: number; y: number; w: number; h: number;
  fill: string; stroke: string; textColor: string;
  label: string; bold?: boolean;
}) {
  return (
    <g>
      <rect x={x} y={y - h / 2} width={w} height={h} rx={5}
        fill={fill} stroke={stroke} strokeWidth={1.2} />
      <text
        x={x + w / 2} y={y + 4}
        textAnchor="middle" dominantBaseline="auto"
        fill={textColor} fontSize={9.5} fontWeight={bold ? "700" : "500"}
        fontFamily="system-ui, sans-serif"
      >
        {truncate(label, 18)}
      </text>
    </g>
  );
}

function MindMapSVG({ data }: { data: MindMapData }) {
  // Layout constants (matching screenshot proportions)
  const RW = 110, RH = 28;   // Root node width/height
  const BW = 130, BH = 26;   // Branch node
  const SW = 120, SH = 24;   // Subtopic node
  const ROW_H = 32;          // Height per subtopic row
  const MIN_BH = 36;         // Min height per branch slot
  const BRANCH_GAP = 10;     // Gap between branches
  const COL1_X = 6;
  const COL2_X = COL1_X + RW + 50;
  const COL3_X = COL2_X + BW + 46;
  const TOTAL_W = COL3_X + SW + 8;

  // Compute height each branch needs
  const branchH = data.branches.map(b =>
    Math.max(b.subtopics.length * ROW_H, MIN_BH)
  );
  const totalH = Math.max(
    branchH.reduce((s, h) => s + h + BRANCH_GAP, 0) + BRANCH_GAP * 2,
    180
  );

  // Branch center Y (distribute evenly starting from small top padding)
  const PAD_TOP = BRANCH_GAP;
  let runY = PAD_TOP;
  const bCY = branchH.map(h => {
    const cy = runY + h / 2;
    runY += h + BRANCH_GAP;
    return cy;
  });
  const rootCY = totalH / 2;

  // Colors from screenshot
  const BG_ROOT  = "#1c2a3a";
  const BG_BRANCH = "#1a2535";
  const BG_SUB   = "#162030";
  const STR_ROOT  = "#3a6080";
  const STR_SUB   = "#253545";
  const LINE_CLR  = "#2d4a60";

  return (
    <div className="overflow-x-auto w-full" style={{ WebkitOverflowScrolling: "touch" }}>
      <svg
        width={TOTAL_W} height={totalH}
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: "block", minWidth: TOTAL_W }}
      >
        {/* Root node */}
        <MapNode x={COL1_X} y={rootCY} w={RW} h={RH}
          fill={BG_ROOT} stroke={STR_ROOT}
          textColor="#c8daea" label={data.center} bold />

        {data.branches.map((branch, bi) => {
          const bcy = bCY[bi];
          const nSubs = branch.subtopics.length;
          const slotH = nSubs > 0 ? branchH[bi] / nSubs : branchH[bi];
          const subYs = Array.from({ length: nSubs }, (_, i) => {
            const topOfBranch = bcy - branchH[bi] / 2;
            return topOfBranch + slotH * i + slotH / 2;
          });

          // Branch color (use provided or fall back to line color)
          const bColor = branch.color || "#3a6a90";

          return (
            <g key={bi}>
              {/* Root → Branch connector */}
              <path
                d={stepPath(COL1_X + RW, rootCY, COL2_X, bcy)}
                stroke={LINE_CLR} strokeWidth={1} fill="none"
              />

              {/* Branch node */}
              <MapNode x={COL2_X} y={bcy} w={BW} h={BH}
                fill={BG_BRANCH} stroke={bColor}
                textColor={bColor} label={branch.topic} bold />

              {/* Branch → Subtopics */}
              {subYs.map((sy, si) => (
                <g key={si}>
                  <path
                    d={stepPath(COL2_X + BW, bcy, COL3_X, sy)}
                    stroke={LINE_CLR} strokeWidth={1} fill="none"
                  />
                  <MapNode x={COL3_X} y={sy} w={SW} h={SH}
                    fill={BG_SUB} stroke={STR_SUB}
                    textColor="#8aabb8" label={branch.subtopics[si]} />
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── Quiz ────────────────────────────────────────────────────────────────────

function Quiz({ data }: { data: QuizData }) {
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const q = data.questions[cur];

  const pick = (idx: number) => {
    if (sel !== null) return;
    setSel(idx);
    if (idx === q.answer) setScore(s => s + 1);
  };
  const next = () => {
    if (cur < data.questions.length - 1) { setCur(c => c + 1); setSel(null); }
    else setDone(true);
  };
  const reset = () => { setCur(0); setSel(null); setScore(0); setDone(false); };

  if (done) {
    const pct = Math.round((score / data.questions.length) * 100);
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center min-h-[300px]">
        <div className="text-5xl mb-4">{pct >= 70 ? "🎉" : pct >= 40 ? "🤔" : "📚"}</div>
        <h3 className="font-serif text-2xl font-semibold mb-1">Quiz Complete!</h3>
        <p className="text-muted-foreground mb-1">Score: <span className="text-primary font-bold">{score}/{data.questions.length}</span></p>
        <p className="text-4xl font-bold text-primary mb-6">{pct}%</p>
        <Button onClick={reset} className="rounded-full"><RotateCcw size={14} className="mr-2" /> Try Again</Button>
      </div>
    );
  }

  return (
    <div className="p-4 pb-20">
      <div className="flex justify-between mb-2 text-xs">
        <span className="text-muted-foreground">Q {cur + 1}/{data.questions.length}</span>
        <span className="text-primary font-semibold">Score: {score}</span>
      </div>
      <div className="w-full bg-muted rounded-full h-1.5 mb-4">
        <div className="bg-primary h-1.5 rounded-full transition-all" style={{ width: `${(cur / data.questions.length) * 100}%` }} />
      </div>
      <div className="bg-card border border-card-border rounded-2xl p-4 mb-4">
        <p className="font-medium text-foreground leading-relaxed text-sm">{q.question}</p>
      </div>
      <div className="space-y-2.5 mb-4">
        {q.options.map((opt, idx) => {
          let cls = "border-border bg-card hover:border-primary/50";
          if (sel !== null) {
            if (idx === q.answer) cls = "border-green-500 bg-green-500/10";
            else if (idx === sel) cls = "border-red-500 bg-red-500/10";
          }
          return (
            <button key={idx} onClick={() => pick(idx)}
              className={`w-full text-left p-3.5 rounded-xl border text-sm font-medium transition-all ${cls}`}>
              <span className="text-xs font-bold mr-2 opacity-50">{String.fromCharCode(65 + idx)}.</span>
              {opt}
            </button>
          );
        })}
      </div>
      {sel !== null && (
        <div className="mb-4 bg-muted rounded-xl p-3 flex gap-2">
          {sel === q.answer
            ? <CheckCircle size={15} className="text-green-400 shrink-0 mt-0.5" />
            : <XCircle size={15} className="text-red-400 shrink-0 mt-0.5" />}
          <p className="text-xs text-muted-foreground">{q.explanation}</p>
        </div>
      )}
      <Button onClick={next} disabled={sel === null} className="w-full h-11 rounded-xl">
        {cur < data.questions.length - 1 ? "Next" : "Results"} <ChevronRight size={15} className="ml-1" />
      </Button>
    </div>
  );
}

// ── Flashcards ──────────────────────────────────────────────────────────────

function Flashcards({ data }: { data: FlashCardData }) {
  const [cur, setCur] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = data.cards[cur];
  return (
    <div className="p-4 pb-20">
      <div className="flex justify-between text-xs mb-3">
        <span className="text-muted-foreground">{cur + 1}/{data.cards.length}</span>
        <span className="text-muted-foreground">Tap to flip</span>
      </div>
      <div onClick={() => setFlipped(f => !f)} className="cursor-pointer mb-5" style={{ perspective: "1000px", height: "210px" }}>
        <div className="relative w-full h-full transition-transform duration-500"
          style={{ transformStyle: "preserve-3d", transform: flipped ? "rotateY(180deg)" : "rotateY(0)" }}>
          <div className="absolute inset-0 bg-card border border-card-border rounded-2xl flex flex-col items-center justify-center p-5 text-center"
            style={{ backfaceVisibility: "hidden" }}>
            <p className="text-[10px] font-bold text-primary uppercase tracking-wider mb-3">Question</p>
            <p className="font-serif text-base font-medium leading-snug">{card.front}</p>
          </div>
          <div className="absolute inset-0 bg-primary/10 border border-primary/30 rounded-2xl flex flex-col items-center justify-center p-5 text-center"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
            <p className="text-[10px] font-bold text-primary uppercase tracking-wider mb-3">Answer</p>
            <p className="text-sm leading-relaxed text-foreground">{card.back}</p>
          </div>
        </div>
      </div>
      <div className="flex gap-3">
        <Button variant="outline" className="flex-1 h-11 rounded-xl" disabled={cur === 0}
          onClick={() => { setCur(c => c - 1); setFlipped(false); }}>
          <ChevronLeft size={16} /> Prev
        </Button>
        <Button className="flex-1 h-11 rounded-xl" disabled={cur === data.cards.length - 1}
          onClick={() => { setCur(c => c + 1); setFlipped(false); }}>
          Next <ChevronRight size={16} />
        </Button>
      </div>
    </div>
  );
}

// ── Studio Tab ───────────────────────────────────────────────────────────────

export default function StudioTab({ notebookId }: { notebookId: number }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<StudioMode>("summary");
  const { data: summary, isLoading: summaryLoading, refetch, isFetching: summaryFetching } =
    useGetNotebookSummary(notebookId, {
      query: { enabled: !!notebookId, queryKey: getGetNotebookSummaryQueryKey(notebookId), retry: false },
    });

  const [mindMap, setMindMap] = useState<MindMapData | null>(null);
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [flashcards, setFlashcards] = useState<FlashCardData | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState("");

  const handleGenSummary = () => {
    queryClient.invalidateQueries({ queryKey: getGetNotebookSummaryQueryKey(notebookId) });
    refetch();
  };

  const handleGenerate = async () => {
    setGenerating(true); setGenError("");
    try {
      if (mode === "mindmap") setMindMap(await generateAI<MindMapData>(`${BASE}/api/notebooks/${notebookId}/mindmap`));
      else if (mode === "quiz") setQuiz(await generateAI<QuizData>(`${BASE}/api/notebooks/${notebookId}/quiz`));
      else if (mode === "flashcards") setFlashcards(await generateAI<FlashCardData>(`${BASE}/api/notebooks/${notebookId}/flashcards`));
    } catch (e: unknown) {
      setGenError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const tabs: { key: StudioMode; label: string; icon: React.ReactNode }[] = [
    { key: "summary", label: "Summary", icon: <BookOpen size={13} /> },
    { key: "mindmap", label: "Mind Map", icon: <Network size={13} /> },
    { key: "quiz", label: "Quiz", icon: <HelpCircle size={13} /> },
    { key: "flashcards", label: "Cards", icon: <Layers size={13} /> },
  ];

  const GenPrompt = ({ label }: { label: string }) => (
    <div className="flex flex-col items-center justify-center text-center p-6 min-h-[280px]">
      {genError && (
        <div className="mb-4 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-4 py-3 w-full max-w-[280px]">{genError}</div>
      )}
      <div className="w-14 h-14 rounded-full bg-accent/10 flex items-center justify-center mb-4 text-accent">
        <Sparkles size={26} />
      </div>
      <h3 className="font-serif text-lg font-medium mb-2">{label}</h3>
      <p className="text-muted-foreground text-xs max-w-[240px] mb-5">AI-generated from your notebook sources.</p>
      <Button onClick={handleGenerate} disabled={generating} className="rounded-full h-11 px-6">
        {generating ? <Loader2 size={15} className="mr-2 animate-spin" /> : <Sparkles size={15} className="mr-2" />}
        {generating ? "Generating…" : `Generate ${label}`}
      </Button>
    </div>
  );

  return (
    <div className="flex flex-col h-full">
      {/* Sub-tab bar */}
      <div className="flex px-3 py-2 border-b border-border gap-1 shrink-0 bg-background">
        {tabs.map(({ key, label, icon }) => (
          <button key={key} onClick={() => { setMode(key); setGenError(""); }}
            className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-medium transition-all ${
              mode === key ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}>
            {icon}{label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Summary */}
        {mode === "summary" && (
          (summaryLoading || summaryFetching) ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <div className="flex gap-2 mt-6">{[1,2,3].map(i => <Skeleton key={i} className="h-7 w-18 rounded-full" />)}</div>
            </div>
          ) : !summary ? (
            <div className="flex flex-col items-center justify-center text-center p-6 min-h-[280px]">
              <div className="w-14 h-14 rounded-full bg-accent/10 flex items-center justify-center mb-4 text-accent"><Sparkles size={26} /></div>
              <h3 className="font-serif text-lg font-medium mb-2">Notebook Studio</h3>
              <p className="text-muted-foreground text-xs max-w-[240px] mb-5">Generate an AI summary from all your sources.</p>
              <Button onClick={handleGenSummary} className="rounded-full h-11 px-6">
                <Sparkles size={15} className="mr-2" /> Generate Overview
              </Button>
            </div>
          ) : (
            <div className="p-5 pb-20">
              <div className="bg-card border border-card-border rounded-2xl p-5 mb-5">
                <h3 className="font-serif text-base font-semibold mb-3 flex items-center gap-2">
                  <BookOpen size={16} className="text-primary" /> Executive Summary
                </h3>
                <p className="text-muted-foreground leading-relaxed text-sm whitespace-pre-wrap">{summary.summary}</p>
                <p className="text-[10px] text-muted-foreground/50 mt-3 pt-3 border-t border-border">
                  Generated {format(new Date(summary.generatedAt), "MMM d, yyyy 'at' h:mm a")}
                </p>
              </div>
              {summary.keyTopics && summary.keyTopics.length > 0 && (
                <div className="mb-5">
                  <h3 className="font-serif text-base font-semibold mb-3 flex items-center gap-2">
                    <Sparkles size={16} className="text-primary" /> Key Topics
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {summary.keyTopics.map((t, i) => (
                      <span key={i} className="bg-muted text-foreground px-3 py-1.5 rounded-md text-xs font-medium border border-border/50">{t}</span>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-center mt-6">
                <Button variant="outline" onClick={handleGenSummary} className="rounded-full bg-background">
                  <Sparkles size={14} className="mr-2 text-primary" /> Regenerate
                </Button>
              </div>
            </div>
          )
        )}

        {/* Mind Map */}
        {mode === "mindmap" && (
          !mindMap ? <GenPrompt label="Mind Map" /> : (
            <div className="p-3 pb-20">
              <div className="rounded-xl overflow-hidden" style={{ background: "#0d1720" }}>
                <MindMapSVG data={mindMap} />
              </div>
              <div className="flex justify-center mt-5">
                <Button variant="outline" onClick={() => setMindMap(null)} className="rounded-full">
                  <RotateCcw size={13} className="mr-2" /> Regenerate
                </Button>
              </div>
            </div>
          )
        )}

        {/* Quiz */}
        {mode === "quiz" && (
          !quiz ? <GenPrompt label="Quiz" /> : (
            <div>
              <Quiz data={quiz} />
              <div className="flex justify-center -mt-12 pb-8">
                <Button variant="outline" onClick={() => setQuiz(null)} className="rounded-full">
                  <RotateCcw size={13} className="mr-2" /> New Quiz
                </Button>
              </div>
            </div>
          )
        )}

        {/* Flashcards */}
        {mode === "flashcards" && (
          !flashcards ? <GenPrompt label="Flashcards" /> : (
            <div>
              <Flashcards data={flashcards} />
              <div className="flex justify-center -mt-12 pb-8">
                <Button variant="outline" onClick={() => setFlashcards(null)} className="rounded-full">
                  <RotateCcw size={13} className="mr-2" /> New Set
                </Button>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
