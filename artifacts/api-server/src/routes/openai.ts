import { Router } from "express";
import { db } from "@workspace/db";
import { conversationsTable, messagesTable, sourcesTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import {
  CreateOpenaiConversationBody,
  GetOpenaiConversationParams,
  DeleteOpenaiConversationParams,
  ListOpenaiMessagesParams,
  SendOpenaiMessageParams,
  SendOpenaiMessageBody,
} from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

router.get("/openai/conversations", async (req, res) => {
  if (!req.session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }
  const conversations = await db
    .select()
    .from(conversationsTable)
    .orderBy(asc(conversationsTable.createdAt));
  res.json(conversations);
});

router.post("/openai/conversations", async (req, res) => {
  if (!req.session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }
  const parsed = CreateOpenaiConversationBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid request body" }); return; }
  const { title, notebookId } = parsed.data;
  const [conversation] = await db
    .insert(conversationsTable)
    .values({ title, notebookId: notebookId ?? null })
    .returning();
  res.status(201).json(conversation);
});

router.get("/openai/conversations/:id", async (req, res) => {
  const parsed = GetOpenaiConversationParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const { id } = parsed.data;
  const [conversation] = await db.select().from(conversationsTable).where(eq(conversationsTable.id, id));
  if (!conversation) { res.status(404).json({ error: "Conversation not found" }); return; }
  const msgs = await db.select().from(messagesTable).where(eq(messagesTable.conversationId, id)).orderBy(asc(messagesTable.createdAt));
  res.json({ ...conversation, messages: msgs });
});

router.delete("/openai/conversations/:id", async (req, res) => {
  const parsed = DeleteOpenaiConversationParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const { id } = parsed.data;
  const deleted = await db.delete(conversationsTable).where(eq(conversationsTable.id, id)).returning();
  if (!deleted.length) { res.status(404).json({ error: "Conversation not found" }); return; }
  res.status(204).send();
});

router.get("/openai/conversations/:id/messages", async (req, res) => {
  const parsed = ListOpenaiMessagesParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const { id } = parsed.data;
  const msgs = await db.select().from(messagesTable).where(eq(messagesTable.conversationId, id)).orderBy(asc(messagesTable.createdAt));
  res.json(msgs);
});

router.post("/openai/conversations/:id/messages", async (req, res) => {
  if (!req.session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }
  const paramsParsed = SendOpenaiMessageParams.safeParse({ id: Number(req.params.id) });
  if (!paramsParsed.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const bodyParsed = SendOpenaiMessageBody.safeParse(req.body);
  if (!bodyParsed.success) { res.status(400).json({ error: "Invalid request body" }); return; }

  const { id } = paramsParsed.data;
  const { content: userContent } = bodyParsed.data;

  const [conversation] = await db.select().from(conversationsTable).where(eq(conversationsTable.id, id));
  if (!conversation) { res.status(404).json({ error: "Conversation not found" }); return; }

  await db.insert(messagesTable).values({ conversationId: id, role: "user", content: userContent });

  const history = await db.select().from(messagesTable).where(eq(messagesTable.conversationId, id)).orderBy(asc(messagesTable.createdAt));

  let systemPrompt = "You are a helpful AI research assistant. Answer questions thoughtfully and accurately.";
  if (conversation.notebookId) {
    const sources = await db.select().from(sourcesTable).where(eq(sourcesTable.notebookId, conversation.notebookId));
    if (sources.length > 0) {
      const sourcesText = sources.map((s) => `[${s.title}] (${s.type}):\n${s.content}`).join("\n\n---\n\n");
      systemPrompt = `You are a helpful AI research assistant with access to the user's notebook sources. Base your answers on these sources and cite which source you're drawing from when relevant.

Sources:
${sourcesText.slice(0, 12000)}

Answer questions accurately and helpfully based on these sources.`;
    }
  }

  const chatMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    ...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
  ];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  let fullResponse = "";
  const stream = await openai.chat.completions.create({
    model: "gpt-4.1-mini",
    max_completion_tokens: 2048,
    messages: chatMessages,
    stream: true,
  });

  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content;
    if (content) {
      fullResponse += content;
      res.write(`data: ${JSON.stringify({ content })}\n\n`);
    }
  }

  await db.insert(messagesTable).values({ conversationId: id, role: "assistant", content: fullResponse });

  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
});

// ── Follow-up Suggestions ─────────────────────────────────────────────────────

router.post("/openai/conversations/:id/suggestions", async (req, res) => {
  if (!req.session.userId) { res.status(401).json({ error: "Not authenticated" }); return; }

  const convId = Number(req.params.id);
  if (isNaN(convId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { lastQuestion, lastAnswer, usedSuggestions } = req.body as {
    lastQuestion?: string;
    lastAnswer?: string;
    usedSuggestions?: string[];
  };

  const [conversation] = await db.select().from(conversationsTable).where(eq(conversationsTable.id, convId));
  if (!conversation) { res.status(404).json({ error: "Conversation not found" }); return; }

  // Get source titles for context
  let sourcesContext = "";
  if (conversation.notebookId) {
    const sources = await db.select({ title: sourcesTable.title, type: sourcesTable.type, content: sourcesTable.content }).from(sourcesTable).where(eq(sourcesTable.notebookId, conversation.notebookId));
    if (sources.length > 0) {
      sourcesContext = `\nAvailable sources: ${sources.map(s => `"${s.title}" (${s.type})`).join(", ")}\nSource preview: ${sources.map(s => s.content.slice(0, 300)).join(" | ").slice(0, 1200)}`;
    }
  }

  const avoidList = (usedSuggestions ?? []).join(", ");

  const prompt = `You are generating smart follow-up question suggestions for a research chat assistant (like NotebookLM).
${sourcesContext}

The user just asked: "${lastQuestion ?? ""}"
The AI answered: "${(lastAnswer ?? "").slice(0, 600)}"
${avoidList ? `Already used suggestions (avoid repeating): ${avoidList}` : ""}

Generate exactly 3 short, specific, insightful follow-up questions the user would naturally want to ask next.
Rules:
- Each question must be under 60 characters
- Make them specific to the content discussed, not generic
- Questions should explore deeper, request examples, or compare concepts
- Return ONLY a JSON array of 3 strings, nothing else. Example: ["Question 1?", "Question 2?", "Question 3?"]`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      max_completion_tokens: 200,
      messages: [{ role: "user", content: prompt }],
    });

    const raw = response.choices[0]?.message?.content?.trim() ?? "[]";
    let suggestions: string[] = [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) suggestions = parsed.slice(0, 3).filter(s => typeof s === "string");
    } catch {
      suggestions = [];
    }

    res.json({ suggestions });
  } catch {
    res.json({ suggestions: [] });
  }
});

export default router;
