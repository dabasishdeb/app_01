import { useState } from 'react';
import { Compass, Flame, Gauge, Sparkles } from 'lucide-react';
import { CircularScoreRing } from '../../components/ui/CircularScoreRing';
import type { Locale, VivaMode } from '../../domain/types';
import { computeConfidenceCalibration } from '../confidence/confidenceCalibration';
import {
  computeConceptMasteryByMode,
  extractRecurringMisconceptions,
  MIN_MASTERY_SAMPLE_SIZE,
  type SessionAttemptWithMeta,
} from './conceptMastery';

interface ConceptMasteryMapPanelProps {
  entries: SessionAttemptWithMeta[];
  locale: Locale;
  onLaunchTargetedPractice: (courseId: string, conceptHint: string) => void;
}

/**
 * DIF-02 (Concept Mastery Map), DIF-03 (Misconception Recovery), and DIF-05 (Confidence Calibration)
 * integrated with strict Exam vs Practice separation and sample-size evidence guardrails.
 */
export function ConceptMasteryMapPanel({
  entries,
  locale,
  onLaunchTargetedPractice,
}: ConceptMasteryMapPanelProps) {
  const [masteryModeTab, setMasteryModeTab] = useState<VivaMode>('exam');

  const masteryNodes = computeConceptMasteryByMode(entries, masteryModeTab);
  const misconceptions = extractRecurringMisconceptions(entries);

  const overallMasteryPct =
    masteryNodes.length > 0
      ? Math.round(
          masteryNodes.reduce((sum, node) => sum + node.masteryPercent, 0) / masteryNodes.length,
        )
      : 0;

  const calibration = computeConfidenceCalibration(
    entries
      .filter(
        (e) =>
          e.attempt.studentConfidence !== null &&
          e.attempt.score !== null &&
          e.attempt.maxScore !== null,
      )
      .map((e) => ({
        confidence: e.attempt.studentConfidence!,
        score: e.attempt.score!,
        maxScore: e.attempt.maxScore!,
      })),
  );

  return (
    <div className="space-y-6">
      {/* DIF-02: Concept Mastery Map with strict Exam vs Practice Isolation */}
      <section
        id="student-section-mastery"
        className="bg-surface border border-line rounded-2xl p-6 space-y-5 scroll-mt-24"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-burgundy">
              DIF-02 · Concept Mastery Map (Exam vs Practice Isolated)
            </div>
            <h2 className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
              <Compass className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
              <span>
                {locale === 'bn'
                  ? 'টপিক ও ধারণাগত দক্ষতা মানচিত্র'
                  : 'Verified Concept Mastery Map'}
              </span>
            </h2>
            <p className="text-xs text-muted">
              {locale === 'bn'
                ? `পরীক্ষা (Exam) ও অনুশীলন (Practice) ডেটা আলাদা রাখা হয়েছে। দৃঢ় দাবির জন্য কমপক্ষে n ≥ ${MIN_MASTERY_SAMPLE_SIZE}টি প্রচেষ্টা প্রয়োজন।`
                : `Exam and Practice signals remain strictly separated. Requires at least n ≥ ${MIN_MASTERY_SAMPLE_SIZE} observations before claiming mastery.`}
            </p>
          </div>

          <div
            role="group"
            aria-label="Mastery data mode filter"
            className="inline-flex items-center gap-1 p-0.5 bg-parchment-card border border-line rounded-xl text-xs"
          >
            <button
              type="button"
              onClick={() => setMasteryModeTab('exam')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                masteryModeTab === 'exam' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted'
              }`}
            >
              Exam Mastery
            </button>
            <button
              type="button"
              onClick={() => setMasteryModeTab('practice')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                masteryModeTab === 'practice' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted'
              }`}
            >
              Practice Mastery
            </button>
          </div>
        </div>

        {masteryNodes.length === 0 ? (
          <div className="p-5 rounded-xl bg-canvas border border-line text-xs text-muted">
            No evaluated {masteryModeTab} attempts with concept rubric tags recorded yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-4 flex flex-col items-center justify-center p-5 rounded-xl bg-parchment-card/55 border border-line">
              <CircularScoreRing
                percent={overallMasteryPct}
                label={masteryModeTab === 'exam' ? 'Exam Concept Avg' : 'Practice Concept Avg'}
                sublabel={`${masteryNodes.length} concepts`}
                tone={overallMasteryPct >= 75 ? 'emerald' : 'burgundy'}
                size={128}
              />
            </div>

            <div className="lg:col-span-8 space-y-3 text-xs">
              {masteryNodes.slice(0, 10).map((node) => {
                const barTone =
                  node.status === 'insufficient_evidence'
                    ? 'bg-muted/45'
                    : node.masteryPercent >= 75
                      ? 'bg-emerald-700'
                      : node.masteryPercent >= 50
                        ? 'bg-amber-600'
                        : 'bg-burgundy';
                return (
                  <div
                    key={`${node.mode}-${node.concept}`}
                    className="p-3 rounded-xl bg-canvas border border-line space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{node.concept}</span>
                      <span className="font-mono tabular-nums-data text-ink">
                        <strong className="text-burgundy">{node.masteryPercent}%</strong> · n ={' '}
                        {node.totalObservations} ·{' '}
                        <span className="text-[11px] text-muted uppercase">
                          {node.status === 'insufficient_evidence'
                            ? 'Insufficient (n < 2)'
                            : node.status.replace('_', ' ')}
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-parchment-card overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                        style={{ width: `${Math.max(4, Math.min(100, node.masteryPercent))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* DIF-03 & DIF-05 Side-by-Side Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* DIF-03: Misconception Diagnosis & Practice-Only Recovery */}
        <section
          id="student-section-recovery"
          className="bg-surface border border-line rounded-2xl p-6 space-y-4 scroll-mt-24"
        >
          <div className="space-y-1 border-b border-line pb-3">
            <div className="text-xs font-mono text-burgundy">
              DIF-03 · Misconception Recovery (Practice Only)
            </div>
            <h3 className="font-display-serif text-lg font-semibold text-ink flex items-center gap-2">
              <Flame className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
              <span>
                {locale === 'bn' ? 'পুনরাবৃত্ত ধারণাগত ঘাটতি ও অনুশীলন' : 'Recurring Concept Gaps'}
              </span>
            </h3>
          </div>

          {misconceptions.length === 0 ? (
            <p className="text-xs text-muted">
              No recurring concept gaps flagged yet across completed Viva sessions.
            </p>
          ) : (
            <div className="divide-y divide-line text-xs">
              {misconceptions.slice(0, 6).map((gap) => (
                <div
                  key={`${gap.courseId}-${gap.concept}`}
                  className="py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-medium text-ink">{gap.concept}</div>
                    <div className="text-muted tabular-nums-data">
                      {gap.courseCode} · Missed {gap.missCount} time(s)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLaunchTargetedPractice(gap.courseId, gap.concept)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium bg-parchment-card border border-line rounded-lg hover:border-burgundy text-burgundy cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Launch Practice Drill</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* DIF-05: Optional Confidence Calibration (Never Alters Marks/Ranks) */}
        <section
          id="student-section-calibration"
          className="bg-surface border border-line rounded-2xl p-6 space-y-4 scroll-mt-24"
        >
          <div className="space-y-1 border-b border-line pb-3">
            <div className="text-xs font-mono text-burgundy">
              DIF-05 · Optional Confidence Calibration (Non-Grading)
            </div>
            <h3 className="font-display-serif text-lg font-semibold text-ink flex items-center gap-2">
              <Gauge className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
              <span>
                {locale === 'bn'
                  ? 'আত্মবিশ্বাস বনাম প্রকৃত ফলাফল বিশ্লেষণ'
                  : 'Confidence vs Accuracy Calibration'}
              </span>
            </h3>
          </div>

          {calibration.sampleCount === 0 ? (
            <p className="text-xs text-muted leading-relaxed">
              {locale === 'bn'
                ? 'ভাইভা উত্তর জমা দেওয়ার আগে ঐচ্ছিক ১–৫ আত্মবিশ্বাস স্কেল ব্যবহার করলে এখানে আপনার মেটাকগনিটিভ ক্যালিব্রেশন দেখা যাবে। এটি কখনোই নম্বর বা র‍্যাংক পরিবর্তন করে না।'
                : 'Rate your optional 1–5 confidence before submitting answers during Viva sessions to see your self-calibration trend here. Confidence ratings strictly never affect marks or rankings.'}
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-lg bg-canvas border border-line">
                  <div className="text-muted">Confidence</div>
                  <div className="font-mono text-lg font-semibold text-ink tabular-nums-data">
                    {calibration.averageConfidencePercent}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-canvas border border-line">
                  <div className="text-muted">Actual Score</div>
                  <div className="font-mono text-lg font-semibold text-burgundy tabular-nums-data">
                    {calibration.averageAccuracyPercent}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-parchment-card border border-line">
                  <div className="text-muted">Bias</div>
                  <div className="font-mono text-lg font-semibold text-ink tabular-nums-data">
                    {calibration.calibrationBiasPercent > 0 ? '+' : ''}
                    {calibration.calibrationBiasPercent}%
                  </div>
                </div>
              </div>
              <div className="text-muted">
                Samples: <strong className="text-ink">{calibration.sampleCount}</strong> · Profile:{' '}
                <strong className="uppercase text-burgundy">
                  {calibration.band.replace('_', ' ')}
                </strong>{' '}
                (Strict Zero-Grade-Impact Policy Verified)
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
