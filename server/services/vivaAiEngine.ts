import { GoogleGenAI, Type } from '@google/genai';
import type {
  DifficultyLevel,
  EvaluationClassification,
  Locale,
  VivaIntent,
  VivaMode,
} from '../../src/domain/types.ts';
import { clampScore } from '../../src/domain/viva/sessionStateMachine.ts';

export interface IntentClassificationResult {
  intent: VivaIntent;
  confidence: number;
}

export interface SemanticEvaluationOutput {
  classification: EvaluationClassification;
  score: number;
  maxScore: number;
  feedbackText: string;
  matchedConcepts: string[];
  missingConcepts: string[];
  evidenceSummary: string;
  uncertaintyFlag: boolean;
  shouldFollowUp: boolean;
  followUpPrompt: string | null;
  nextDifficulty: DifficultyLevel;
}

const VALID_CLASSIFICATIONS: EvaluationClassification[] = [
  'Correct',
  'Partially Correct',
  'Incorrect',
  'Incomplete',
  'Irrelevant',
  'Unclear',
];

const VALID_INTENTS: VivaIntent[] = [
  'ANSWER',
  'REPEAT',
  'SIMPLIFY',
  'BREAKDOWN',
  'CLARIFY',
  'HINT',
  'DIRECT_ANSWER_REQUEST',
  'UNSURE',
  'OFF_TOPIC',
  'COUNTER_QUESTION',
  'CONFIRMATION',
  'EMPTY',
  'UNCLEAR',
];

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

export function computeAdaptiveDifficulty(
  current: DifficultyLevel,
  classification: EvaluationClassification,
  scoreRatio: number,
  allowedRange: DifficultyLevel[] = ['easy', 'normal', 'hard'],
): DifficultyLevel {
  const order: DifficultyLevel[] = ['easy', 'normal', 'hard'];
  const idx = order.indexOf(current);
  let targetIdx = idx;

  if (classification === 'Correct' && scoreRatio >= 0.8) {
    targetIdx = Math.min(2, idx + 1);
  } else if (
    classification === 'Incorrect' ||
    classification === 'Irrelevant' ||
    scoreRatio < 0.35
  ) {
    targetIdx = Math.max(0, idx - 1);
  }

  const candidate = order[targetIdx];
  if (allowedRange.includes(candidate)) {
    return candidate;
  }
  return current;
}

export async function classifyVivaIntentWithGemini(params: {
  questionPrompt: string;
  studentInput: string;
  language: Locale;
}): Promise<{ ok: true; result: IntentClassificationResult } | { ok: false; error: string }> {
  const trimmed = params.studentInput.trim();
  if (!trimmed) {
    return { ok: true, result: { intent: 'EMPTY', confidence: 1 } };
  }

  const ai = createGeminiClient();
  if (!ai) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server; Viva intent perception cannot run.',
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        `Active Oral Viva Question:\n"${params.questionPrompt}"\n\n` +
        `Student Utterance:\n"${trimmed}"\n\n` +
        `Classify the student's intent into exactly one of: ${VALID_INTENTS.join(', ')}.`,
      config: {
        systemInstruction:
          'You are the perception sensor of an oral viva examiner agent. Distinguish genuine subject answers (ANSWER) from meta-requests: REPEAT, SIMPLIFY, BREAKDOWN, CLARIFY, HINT, DIRECT_ANSWER_REQUEST, UNSURE, OFF_TOPIC, COUNTER_QUESTION, CONFIRMATION, EMPTY, UNCLEAR.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
          },
          required: ['intent', 'confidence'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      intent?: string;
      confidence?: number;
    };

    const intent = VALID_INTENTS.includes(parsed.intent as VivaIntent)
      ? (parsed.intent as VivaIntent)
      : 'ANSWER';
    const confidence =
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.75;

    return { ok: true, result: { intent, confidence } };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Intent classification error';
    return { ok: false, error: `Gemini intent classification failed: ${message}` };
  }
}

export async function generateCoachReplyWithGemini(params: {
  intent: VivaIntent;
  mode: VivaMode;
  questionPrompt: string;
  neverAutoTranslate: boolean;
  referenceAnswer: string;
  studentInput: string;
  language: Locale;
}): Promise<{ ok: true; replyText: string } | { ok: false; error: string }> {
  // TQ-01 / PEAS-01 strict verbatim rule on REPEAT
  if (params.intent === 'REPEAT') {
    return { ok: true, replyText: params.questionPrompt };
  }

  // PEAS-01 strict Exam guardrail: NEVER leak hints or reference answers in Exam mode
  if (
    params.mode === 'exam' &&
    (params.intent === 'HINT' || params.intent === 'DIRECT_ANSWER_REQUEST')
  ) {
    return {
      ok: true,
      replyText:
        params.language === 'bn'
          ? 'পরীক্ষা (Exam) মোডে হিন্ট বা সরাসরি উত্তর দেওয়া অনুমোদিত নয়। আপনার নিজস্ব ধারণা থেকে উত্তর জমা দিন।'
          : 'Hints and direct answers are disabled in Exam mode. Please submit your response based on your own understanding.',
    };
  }

  const ai = createGeminiClient();
  if (!ai) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server; Viva coach response cannot run.',
    };
  }

  try {
    const langLabel = params.language === 'bn' ? 'Bangla (বাংলা)' : 'English';
    const policyNote =
      params.mode === 'exam'
        ? 'EXAM MODE: Strictly refuse hints or giving away the answer. You may only restate scope cleanly without revealing private rubric concepts.'
        : 'PRACTICE MODE: You may offer a concise, supportive conceptual nudge or structural breakdown without revealing the full reference answer verbatim.';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        `Mode: ${params.mode.toUpperCase()} (${policyNote})\n` +
        `Language: ${langLabel}\n` +
        `Student Intent: ${params.intent}\n` +
        `Question: ${params.questionPrompt}\n` +
        `Private Reference Context (never quote verbatim): ${params.referenceAnswer}\n` +
        `Student Said: ${params.studentInput}`,
      config: {
        systemInstruction:
          'You are an academic oral viva examiner responding in 1–3 clear sentences. Never leak rubric answers in exam mode.',
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      return { ok: false, error: 'Model returned an empty examiner reply.' };
    }
    return { ok: true, replyText: text };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Coach generation failed';
    return { ok: false, error: `Examiner reply failed: ${message}` };
  }
}

export async function evaluateVivaAnswerWithGemini(params: {
  questionPrompt: string;
  referenceAnswer: string;
  expectedConcepts: string[];
  markingRubric: string;
  followUpGuidance: string;
  studentAnswer: string;
  maxMarks: number;
  mode: VivaMode;
  language: Locale;
  currentDifficulty: DifficultyLevel;
  followUpsRemaining: number;
  previousPromptsInSession: string[];
  isTimeout?: boolean;
  pedagogyInstruction?: string;
}): Promise<{ ok: true; evaluation: SemanticEvaluationOutput } | { ok: false; error: string }> {
  const cleanAnswer = params.studentAnswer.trim();

  if (
    params.isTimeout &&
    (!cleanAnswer || cleanAnswer.startsWith('[TIMED OUT'))
  ) {
    return {
      ok: true,
      evaluation: {
        classification: 'Incomplete',
        score: 0,
        maxScore: params.maxMarks,
        feedbackText:
          params.language === 'bn'
            ? 'নির্ধারিত সময় শেষ হওয়ায় কোনো উত্তর জমা হয়নি।'
            : 'No answer was submitted before the server deadline elapsed.',
        matchedConcepts: [],
        missingConcepts: params.expectedConcepts,
        evidenceSummary: 'Server deadline elapsed with empty submission.',
        uncertaintyFlag: false,
        shouldFollowUp: false,
        followUpPrompt: null,
        nextDifficulty: computeAdaptiveDifficulty(
          params.currentDifficulty,
          'Incomplete',
          0,
        ),
      },
    };
  }

  const ai = createGeminiClient();
  if (!ai) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server; semantic evaluation cannot run.',
    };
  }

  try {
    const langLabel = params.language === 'bn' ? 'Bangla (বাংলা)' : 'English';
    const pedagogyLine = params.pedagogyInstruction?.trim()
      ? `Pedagogical Viva Lens: ${params.pedagogyInstruction.trim()}\n`
      : '';
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        `Evaluate the following oral viva answer strictly against the private marking rubric.\n` +
        `Mode: ${params.mode}\nResponse Feedback Language: ${langLabel}\n` +
        pedagogyLine +
        `Max Marks: ${params.maxMarks}\n` +
        `Follow-Ups Remaining: ${params.followUpsRemaining}\n` +
        `Question: ${params.questionPrompt}\n` +
        `Reference Answer: ${params.referenceAnswer}\n` +
        `Expected Concepts: ${JSON.stringify(params.expectedConcepts)}\n` +
        `Marking Rubric: ${params.markingRubric}\n` +
        `Follow-Up Guidance: ${params.followUpGuidance}\n` +
        `Already Asked Prompts (never repeat): ${JSON.stringify(params.previousPromptsInSession)}\n` +
        `Student Answer: "${cleanAnswer}"`,
      config: {
        systemInstruction:
          'You are an objective university oral viva evaluator. Grade semantically against expected concepts rather than exact phrasing. Return deterministic JSON matching the schema. Only propose a followUpPrompt if Follow-Ups Remaining > 0 and probing gaps adds clarity without repeating prior questions.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classification: { type: Type.STRING },
            rawScore: { type: Type.NUMBER },
            feedbackText: { type: Type.STRING },
            matchedConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            evidenceSummary: { type: Type.STRING },
            uncertaintyFlag: { type: Type.BOOLEAN },
            shouldFollowUp: { type: Type.BOOLEAN },
            followUpPrompt: { type: Type.STRING },
          },
          required: [
            'classification',
            'rawScore',
            'feedbackText',
            'matchedConcepts',
            'missingConcepts',
            'evidenceSummary',
            'uncertaintyFlag',
            'shouldFollowUp',
          ],
        },
      },
    });

    const rawJson = (response.text ?? '').trim();
    if (!rawJson) {
      return { ok: false, error: 'Evaluator returned empty response.' };
    }

    const parsed = JSON.parse(rawJson) as {
      classification?: string;
      rawScore?: number;
      feedbackText?: string;
      matchedConcepts?: string[];
      missingConcepts?: string[];
      evidenceSummary?: string;
      uncertaintyFlag?: boolean;
      shouldFollowUp?: boolean;
      followUpPrompt?: string;
    };

    const classification: EvaluationClassification = VALID_CLASSIFICATIONS.includes(
      parsed.classification as EvaluationClassification,
    )
      ? (parsed.classification as EvaluationClassification)
      : 'Partially Correct';

    const clampedScore = clampScore(Number(parsed.rawScore ?? 0), params.maxMarks);
    const ratio = params.maxMarks > 0 ? clampedScore / params.maxMarks : 0;

    const cleanFollowUp =
      params.followUpsRemaining > 0 &&
      Boolean(parsed.shouldFollowUp) &&
      typeof parsed.followUpPrompt === 'string' &&
      parsed.followUpPrompt.trim().length >= 8 &&
      !params.previousPromptsInSession.includes(parsed.followUpPrompt.trim())
        ? parsed.followUpPrompt.trim()
        : null;

    return {
      ok: true,
      evaluation: {
        classification,
        score: clampedScore,
        maxScore: params.maxMarks,
        feedbackText:
          typeof parsed.feedbackText === 'string' && parsed.feedbackText.trim()
            ? parsed.feedbackText.trim()
            : `Classified as ${classification} (${clampedScore}/${params.maxMarks}).`,
        matchedConcepts: Array.isArray(parsed.matchedConcepts)
          ? parsed.matchedConcepts.filter((x): x is string => typeof x === 'string')
          : [],
        missingConcepts: Array.isArray(parsed.missingConcepts)
          ? parsed.missingConcepts.filter((x): x is string => typeof x === 'string')
          : [],
        evidenceSummary:
          typeof parsed.evidenceSummary === 'string' && parsed.evidenceSummary.trim()
            ? parsed.evidenceSummary.trim()
            : 'Evaluated semantically against course rubric.',
        uncertaintyFlag: Boolean(parsed.uncertaintyFlag),
        shouldFollowUp: cleanFollowUp !== null,
        followUpPrompt: cleanFollowUp,
        nextDifficulty: computeAdaptiveDifficulty(
          params.currentDifficulty,
          classification,
          ratio,
        ),
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Semantic evaluation error';
    return { ok: false, error: `Semantic rubric evaluation failed: ${message}` };
  }
}
