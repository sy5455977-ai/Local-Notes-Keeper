import { Router } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { db } from "@workspace/db";
import { sourcesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

async function extractPdfText(buffer: Buffer): Promise<string> {
  const pdfParse = (await import("pdf-parse")).default;
  const result = await pdfParse(buffer);
  return result.text.trim();
}

function extractExcelText(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const lines: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(ws);
    if (csv.trim()) {
      lines.push(`=== Sheet: ${sheetName} ===\n${csv}`);
    }
  }
  return lines.join("\n\n").trim();
}

router.post("/notebooks/:id/sources/upload", upload.single("file"), async (req, res) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const notebookId = Number(req.params.id);
  if (isNaN(notebookId)) {
    res.status(400).json({ error: "Invalid notebook id" });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  const { originalname, mimetype, buffer } = req.file;
  const title = (req.body.title as string | undefined) || originalname;

  let content = "";
  let type = "text";

  try {
    if (
      mimetype === "application/pdf" ||
      originalname.toLowerCase().endsWith(".pdf")
    ) {
      content = await extractPdfText(buffer);
      type = "pdf";
    } else if (
      mimetype === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      mimetype === "application/vnd.ms-excel" ||
      originalname.toLowerCase().endsWith(".xlsx") ||
      originalname.toLowerCase().endsWith(".xls") ||
      originalname.toLowerCase().endsWith(".csv")
    ) {
      if (originalname.toLowerCase().endsWith(".csv")) {
        content = buffer.toString("utf-8");
      } else {
        content = extractExcelText(buffer);
      }
      type = "excel";
    } else {
      res.status(400).json({ error: "Unsupported file type. Upload PDF, Excel (.xlsx/.xls) or CSV." });
      return;
    }
  } catch (err) {
    res.status(500).json({ error: "Failed to parse file content" });
    return;
  }

  if (!content) {
    res.status(422).json({ error: "No readable content found in file" });
    return;
  }

  const [source] = await db
    .insert(sourcesTable)
    .values({ notebookId, title, type, content })
    .returning();

  res.status(201).json(source);
});

export default router;
