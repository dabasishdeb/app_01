import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';

export interface ExtractedPage {
  pageNumber: number;
  extractedText: string;
  confidence: number;
}

export interface MaterialChunkDraft {
  pageNumber: number;
  chunkIndex: number;
  contentText: string;
  ocrConfidence: number;
}

export interface SourceAQuestionDraft {
  chunkId: string;
  pageNumber: number;
  studentVisiblePrompt: string;
  referenceAnswer: string;
  expectedConcepts: string[];
  markingRubric: string;
  followUpGuidance: string;
  maxMarks: number;
  recommendedSeconds: number;
}

export const ALLOWED_MATERIAL_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_MATERIAL_BYTES = 15 * 1024 * 1024; // 15 MB (matches DB CHECK)

export function computeSha256Hex(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function verifyFileSignatureAndSize(
  buffer: Buffer,
  claimedMimeType: string,
): { ok: true } | { ok: false; error: string } {
  if (!ALLOWED_MATERIAL_MIMES.has(claimedMimeType)) {
    return {
      ok: false,
      error: `Unsupported file type: ${claimedMimeType}. Allowed: PDF, JPG, JPEG, PNG, WebP.`,
    };
  }
  if (buffer.length === 0 || buffer.length > MAX_MATERIAL_BYTES) {
    return {
      ok: false,
      error: `File size must be between 1 byte and ${MAX_MATERIAL_BYTES} bytes (15 MB).`,
    };
  }

  if (claimedMimeType === 'application/pdf') {
    const headerWindow = buffer.subarray(0, 1024).toString('latin1');
    if (!headerWindow.includes('%PDF-')) {
      return { ok: false, error: 'File signature does not match a valid PDF document.' };
    }
    return { ok: true };
  }

  if (claimedMimeType === 'image/jpeg') {
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return { ok: false, error: 'File signature does not match a valid JPEG image.' };
    }
    return { ok: true };
  }

  if (claimedMimeType === 'image/png') {
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(pngMagic)) {
      return { ok: false, error: 'File signature does not match a valid PNG image.' };
    }
    return { ok: true };
  }

  if (claimedMimeType === 'image/webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    if (buffer.length < 12 || riff !== 'RIFF' || webp !== 'WEBP') {
      return { ok: false, error: 'File signature does not match a valid WebP image.' };
    }
    return { ok: true };
  }

  return { ok: false, error: 'Unsupported file signature.' };
}

export function splitPagesIntoChunks(
  pages: ExtractedPage[],
  maxChunkChars = 1000,
  overlapChars = 120,
): MaterialChunkDraft[] {
  const chunks: MaterialChunkDraft[] = [];
  let globalIndex = 0;

  const normalizedOverlap = Math.min(overlapChars, Math.floor(maxChunkChars / 3));

  for (const page of pages) {
    const cleaned = page.extractedText.replace(/\r\n/g, '\n').trim();
    if (!cleaned) continue;

    const confidence = Number.isFinite(page.confidence)
      ? Math.max(0, Math.min(1, Number(page.confidence)))
      : 0.9;
    const pageNumber = Math.max(1, Math.floor(page.pageNumber || 1));

    if (cleaned.length <= maxChunkChars) {
      chunks.push({
        pageNumber,
        chunkIndex: globalIndex++,
        contentText: cleaned,
        ocrConfidence: Number(confidence.toFixed(3)),
      });
      continue;
    }

    let start = 0;
    while (start < cleaned.length) {
      let end = Math.min(cleaned.length, start + maxChunkChars);
      if (end < cleaned.length) {
        const lastSpace = cleaned.lastIndexOf(' ', end);
        if (lastSpace > start + Math.floor(maxChunkChars * 0.5)) {
          end = lastSpace;
        }
      }
      const slice = cleaned.slice(start, end).trim();
      if (slice.length > 0) {
        chunks.push({
          pageNumber,
          chunkIndex: globalIndex++,
          contentText: slice,
          ocrConfidence: Number(confidence.toFixed(3)),
        });
      }
      if (end >= cleaned.length) break;
      start = Math.max(start + 1, end - normalizedOverlap);
    }
  }

  return chunks;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function extractMaterialPagesWithGemini(
  buffer: Buffer,
  mimeType: string,
  materialTitle: string,
): Promise<{ ok: true; pageCount: number; pages: ExtractedPage[] } | { ok: false; error: string }> {
  const ai = createGeminiClient();
  if (!ai) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server; OCR/PDF extraction cannot run.',
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: buffer.toString('base64'),
            },
          },
          {
            text:
              `Extract all readable academic text from this uploaded course material ("${materialTitle}"). ` +
              'Preserve logical headings, formulas, definitions, and page order. ' +
              'For images, perform careful OCR on all visible text and diagrams/labels. ' +
              'Return JSON matching the schema with pageNumber starting at 1, extractedText, and confidence (0..1). ' +
              'Do NOT invent text not present in the file.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pageCount: {
              type: Type.INTEGER,
              description: 'Total pages extracted (1 for single images).',
            },
            pages: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  pageNumber: { type: Type.INTEGER },
                  extractedText: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                },
                required: ['pageNumber', 'extractedText', 'confidence'],
              },
            },
          },
          required: ['pageCount', 'pages'],
        },
      },
    });

    const rawJson = (response.text ?? '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!rawJson) {
      return { ok: false, error: 'Model returned an empty extraction payload.' };
    }

    const parsed = JSON.parse(rawJson) as {
      pageCount?: number;
      pages?: Array<{ pageNumber?: number; extractedText?: string; confidence?: number }>;
    };

    const pages: ExtractedPage[] = (parsed.pages ?? [])
      .filter((p) => typeof p.extractedText === 'string' && p.extractedText.trim().length > 0)
      .map((p, idx) => ({
        pageNumber: Number.isFinite(p.pageNumber) && Number(p.pageNumber) >= 1 ? Number(p.pageNumber) : idx + 1,
        extractedText: p.extractedText!.trim(),
        confidence:
          typeof p.confidence === 'number' && Number.isFinite(p.confidence)
            ? Math.max(0, Math.min(1, p.confidence))
            : 0.9,
      }));

    if (pages.length === 0) {
      return {
        ok: false,
        error: 'No readable text could be extracted from this document.',
      };
    }

    const pageCount = Math.max(pages.length, Number(parsed.pageCount) || pages.length);
    return { ok: true, pageCount, pages };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected extraction error';
    return { ok: false, error: `Extraction failed: ${message}` };
  }
}

export async function generateSourceADraftsWithGemini(params: {
  courseTitle: string;
  topicTitle: string;
  difficulty: 'easy' | 'normal' | 'hard';
  language: 'en' | 'bn';
  count: number;
  chunks: Array<{ id: string; pageNumber: number; contentText: string }>;
}): Promise<{ ok: true; drafts: SourceAQuestionDraft[]; model: string } | { ok: false; error: string }> {
  const ai = createGeminiClient();
  if (!ai) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server; Source A generation cannot run.',
    };
  }

  if (params.chunks.length === 0) {
    return { ok: false, error: 'No ready material chunks found for this course material.' };
  }

  const validChunkMap = new Map(params.chunks.map((c) => [c.id, c]));
  const contextBlock = params.chunks
    .slice(0, 12)
    .map(
      (c) =>
        `[CHUNK_ID=${c.id} | PAGE=${c.pageNumber}]\n${c.contentText.slice(0, 1100)}`,
    )
    .join('\n\n---\n\n');

  const model = 'gemini-4-hydrogen';
  const langLabel = params.language === 'bn' ? 'Bangla (বাংলা)' : 'English';

  try {
    const response = await ai.models.generateContent({
      model,
      contents:
        `Course: ${params.courseTitle}\nTopic: ${params.topicTitle}\n` +
        `Difficulty: ${params.difficulty}\nLanguage: ${langLabel}\n` +
        `Generate ${params.count} distinct oral viva examination questions strictly grounded in the course material chunks below.\n` +
        'Every question MUST cite the exact CHUNK_ID and PAGE from which it was derived.\n' +
        'Never invent facts outside the chunks.\n\n' +
        `COURSE MATERIAL CHUNKS:\n${contextBlock}`,
      config: {
        systemInstruction:
          'You are an academic university viva examiner drafting structured oral exam questions with private grading rubrics grounded strictly in provided course excerpts.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  chunkId: { type: Type.STRING },
                  pageNumber: { type: Type.INTEGER },
                  studentVisiblePrompt: { type: Type.STRING },
                  referenceAnswer: { type: Type.STRING },
                  expectedConcepts: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  markingRubric: { type: Type.STRING },
                  followUpGuidance: { type: Type.STRING },
                  maxMarks: { type: Type.NUMBER },
                  recommendedSeconds: { type: Type.INTEGER },
                },
                required: [
                  'chunkId',
                  'pageNumber',
                  'studentVisiblePrompt',
                  'referenceAnswer',
                  'expectedConcepts',
                  'markingRubric',
                  'followUpGuidance',
                  'maxMarks',
                  'recommendedSeconds',
                ],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const rawJson = (response.text ?? '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!rawJson) {
      return { ok: false, error: 'Model returned empty response for Source A question generation.' };
    }

    const parsed = JSON.parse(rawJson) as {
      questions?: Array<Partial<SourceAQuestionDraft>>;
    };

    const verifiedDrafts: SourceAQuestionDraft[] = [];
    for (const q of parsed.questions ?? []) {
      if (!q.chunkId || !validChunkMap.has(q.chunkId)) {
        continue; // Enforce strict chunk provenance; reject ungrounded drafts
      }
      const matchedChunk = validChunkMap.get(q.chunkId)!;
      if (
        typeof q.studentVisiblePrompt !== 'string' ||
        q.studentVisiblePrompt.trim().length < 10 ||
        typeof q.referenceAnswer !== 'string' ||
        q.referenceAnswer.trim().length < 5 ||
        typeof q.markingRubric !== 'string' ||
        q.markingRubric.trim().length < 5
      ) {
        continue;
      }

      verifiedDrafts.push({
        chunkId: matchedChunk.id,
        pageNumber: matchedChunk.pageNumber,
        studentVisiblePrompt: q.studentVisiblePrompt.trim(),
        referenceAnswer: q.referenceAnswer.trim(),
        expectedConcepts: Array.isArray(q.expectedConcepts)
          ? q.expectedConcepts.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [],
        markingRubric: q.markingRubric.trim(),
        followUpGuidance:
          typeof q.followUpGuidance === 'string' && q.followUpGuidance.trim()
            ? q.followUpGuidance.trim()
            : 'Probe deeper on underlying assumptions and edge cases.',
        maxMarks:
          typeof q.maxMarks === 'number' && q.maxMarks > 0 && q.maxMarks <= 20
            ? Number(q.maxMarks)
            : 5,
        recommendedSeconds:
          typeof q.recommendedSeconds === 'number' &&
          q.recommendedSeconds >= 30 &&
          q.recommendedSeconds <= 600
            ? Math.round(q.recommendedSeconds)
            : 120,
      });
    }

    if (verifiedDrafts.length === 0) {
      return {
        ok: false,
        error: 'Generated drafts could not be verified against supplied chunk IDs.',
      };
    }

    return { ok: true, drafts: verifiedDrafts, model };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected generation error';
    return { ok: false, error: `Source A generation failed: ${message}` };
  }
}
