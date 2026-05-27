import { Router } from "express";
import { db } from "@workspace/db";
import { sourcesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

async function getSourcesText(notebookId: number): Promise<string> {
  const sources = await db
    .select()
    .from(sourcesTable)
    .where(eq(sourcesTable.notebookId, notebookId));
  if (!sources.length) return "";
  return sources.map((s) => `[${s.title}]:\n${s.content}`).join("\n\n---\n\n");
}

router.post("/notebooks/:id/mindmap", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const notebookId = Number(req.params.id);
  if (isNaN(notebookId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const sourcesText = await getSourcesText(notebookId);
  if (!sourcesText) {
    res.status(422).json({ error: "No sources found in notebook" });
    return;
  }

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "system",
        content: `You are an expert at creating mind maps. Given source material, return ONLY valid JSON (no markdown, no extra text) in this exact structure:
{
  "center": "Main Topic (2-4 words)",
  "branches": [
    { "topic": "Branch Name", "color": "#hex", "subtopics": ["subtopic1", "subtopic2", "subtopic3"] }
  ]
}
Use 4-6 branches. Each branch should have 2-4 subtopics. Choose distinct colors for branches.`,
      },
      {
        role: "user",
        content: `Create a mind map from these sources:\n\n${sourcesText.slice(0, 6000)}`,
      },
    ],
    max_completion_tokens: 1500,
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  try {
    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch {
    res.status(500).json({ error: "Failed to generate mind map" });
  }
});

router.post("/notebooks/:id/quiz", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const notebookId = Number(req.params.id);
  if (isNaN(notebookId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const sourcesText = await getSourcesText(notebookId);
  if (!sourcesText) {
    res.status(422).json({ error: "No sources found in notebook" });
    return;
  }

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "system",
        content: `You are a quiz generator. Given source material, return ONLY valid JSON (no markdown, no extra text) in this exact structure:
{
  "questions": [
    {
      "question": "Question text?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": 0,
      "explanation": "Brief explanation why this is correct."
    }
  ]
}
Generate exactly 5 multiple-choice questions. "answer" is the 0-based index of the correct option.`,
      },
      {
        role: "user",
        content: `Generate a quiz from these sources:\n\n${sourcesText.slice(0, 6000)}`,
      },
    ],
    max_completion_tokens: 2000,
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  try {
    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch {
    res.status(500).json({ error: "Failed to generate quiz" });
  }
});

router.post("/notebooks/:id/flashcards", async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const notebookId = Number(req.params.id);
  if (isNaN(notebookId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const sourcesText = await getSourcesText(notebookId);
  if (!sourcesText) {
    res.status(422).json({ error: "No sources found in notebook" });
    return;
  }

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "system",
        content: `You are a flashcard generator. Given source material, return ONLY valid JSON (no markdown, no extra text) in this exact structure:
{
  "cards": [
    { "front": "Question or term", "back": "Answer or definition" }
  ]
}
Generate exactly 8 flashcards covering key concepts.`,
      },
      {
        role: "user",
        content: `Generate flashcards from these sources:\n\n${sourcesText.slice(0, 6000)}`,
      },
    ],
    max_completion_tokens: 1500,
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  try {
    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch {
    res.status(500).json({ error: "Failed to generate flashcards" });
  }
});

export default router;
