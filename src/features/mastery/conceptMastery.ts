import type { VivaMode } from '../../domain/types';
import type { SessionReportAttempt } from '../../services/reportsRepository';

export type MasteryStatus = 'mastered' | 'developing' | 'needs_review' | 'insufficient_evidence';

export interface ConceptMasteryNode {
  concept: string;
  mode: VivaMode;
  matchedCount: number;
  missingCount: number;
  totalObservations: number;
  masteryPercent: number;
  status: MasteryStatus;
}

export interface MisconceptionGapItem {
  concept: string;
  courseId: string;
  courseCode: string;
  missCount: number;
  latestObservedAt: string;
  originModes: VivaMode[];
}

export interface SessionAttemptWithMeta {
  courseId: string;
  courseCode: string;
  mode: VivaMode;
  attempt: SessionReportAttempt;
}

export const MIN_MASTERY_SAMPLE_SIZE = 2;

/**
 * DIF-02: Computes per-concept mastery strictly separated by Exam vs Practice mode.
 * Never merges Practice drills into official Exam mastery metrics, and requires
 * at least `MIN_MASTERY_SAMPLE_SIZE` (2) observations before making a mastery claim.
 */
export function computeConceptMasteryByMode(
  entries: SessionAttemptWithMeta[],
  targetMode: VivaMode,
): ConceptMasteryNode[] {
  const map = new Map<string, { matched: number; missing: number }>();

  for (const item of entries) {
    if (item.mode !== targetMode) continue;
    for (const c of item.attempt.matchedConcepts) {
      const key = c.trim();
      if (!key) continue;
      const cur = map.get(key) ?? { matched: 0, missing: 0 };
      cur.matched += 1;
      map.set(key, cur);
    }
    for (const c of item.attempt.missingConcepts) {
      const key = c.trim();
      if (!key) continue;
      const cur = map.get(key) ?? { matched: 0, missing: 0 };
      cur.missing += 1;
      map.set(key, cur);
    }
  }

  return [...map.entries()]
    .map(([concept, counts]) => {
      const total = counts.matched + counts.missing;
      const pct = total > 0 ? Math.round((counts.matched / total) * 100) : 0;
      let status: MasteryStatus;
      if (total < MIN_MASTERY_SAMPLE_SIZE) {
        status = 'insufficient_evidence';
      } else if (pct >= 75) {
        status = 'mastered';
      } else if (pct >= 45) {
        status = 'developing';
      } else {
        status = 'needs_review';
      }
      return {
        concept,
        mode: targetMode,
        matchedCount: counts.matched,
        missingCount: counts.missing,
        totalObservations: total,
        masteryPercent: pct,
        status,
      };
    })
    .sort((a, b) => b.totalObservations - a.totalObservations || a.masteryPercent - b.masteryPercent);
}

/**
 * DIF-03: Aggregates recurring missing concepts into targeted remediation items.
 * Remediation launchers ALWAYS create Practice mode sessions (never altering Exam scores).
 */
export function extractRecurringMisconceptions(
  entries: SessionAttemptWithMeta[],
): MisconceptionGapItem[] {
  const map = new Map<
    string,
    {
      concept: string;
      courseId: string;
      courseCode: string;
      missCount: number;
      latestObservedAt: string;
      modes: Set<VivaMode>;
    }
  >();

  for (const item of entries) {
    for (const rawConcept of item.attempt.missingConcepts) {
      const concept = rawConcept.trim();
      if (!concept) continue;
      const key = `${item.courseId}::${concept.toLowerCase()}`;
      const cur = map.get(key) ?? {
        concept,
        courseId: item.courseId,
        courseCode: item.courseCode,
        missCount: 0,
        latestObservedAt: item.attempt.submittedAt,
        modes: new Set<VivaMode>(),
      };
      cur.missCount += 1;
      cur.modes.add(item.mode);
      if (item.attempt.submittedAt > cur.latestObservedAt) {
        cur.latestObservedAt = item.attempt.submittedAt;
      }
      map.set(key, cur);
    }
  }

  return [...map.values()]
    .map((v) => ({
      concept: v.concept,
      courseId: v.courseId,
      courseCode: v.courseCode,
      missCount: v.missCount,
      latestObservedAt: v.latestObservedAt,
      originModes: [...v.modes],
    }))
    .sort((a, b) => b.missCount - a.missCount);
}
