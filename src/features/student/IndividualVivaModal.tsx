import { useEffect, useState } from 'react';
import { X, CheckCircle2, AlertCircle, Play } from 'lucide-react';
import type {
  CourseCatalogItem,
  DifficultyLevel,
  IndividualVivaConfig,
  InputModality,
  QuestionOrigin,
  VivaMode,
  VivaPresetId,
} from '../../domain/types';
import {
  STARTER_COURSE_CATALOG,
  VIVA_PRESETS,
  validateVivaConfig,
} from '../../domain/viva/sessionStateMachine';
import { useI18n } from '../../i18n/I18nContext';
import { listCourses, listTopics } from '../../services/vaultRepository';
import { VIVA_MODE_DESCRIPTORS } from '../viva/modes/vivaModePresets';

interface IndividualVivaModalProps {
  isOpen: boolean;
  initialPreset: VivaPresetId;
  initialCourseId?: string | null;
  remediationConceptHint?: string | null;
  onClose: () => void;
  onStartLiveViva: (config: IndividualVivaConfig, courseLabel: string) => void;
  onInspectPeasContract: (config: IndividualVivaConfig) => void;
}

export function IndividualVivaModal({
  isOpen,
  initialPreset,
  initialCourseId,
  remediationConceptHint,
  onClose,
  onStartLiveViva,
  onInspectPeasContract,
}: IndividualVivaModalProps) {
  const { locale, t } = useI18n();
  const [selectedPreset, setSelectedPreset] = useState<VivaPresetId>(initialPreset);
  const presetDefaults = VIVA_PRESETS[selectedPreset];

  const [catalog, setCatalog] = useState<CourseCatalogItem[]>(STARTER_COURSE_CATALOG);
  const [hasLiveCourses, setHasLiveCourses] = useState(false);
  const [courseId, setCourseId] = useState<string>(STARTER_COURSE_CATALOG[0].id);
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([
    STARTER_COURSE_CATALOG[0].topics[0].id,
  ]);
  const [mode, setMode] = useState<VivaMode>(presetDefaults.mode);
  const [modality, setModality] = useState<InputModality>(presetDefaults.modality);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(presetDefaults.difficulty);
  const [questionCount, setQuestionCount] = useState<number>(presetDefaults.questionCount);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState<number>(
    presetDefaults.secondsPerQuestion,
  );
  const [enabledSources, setEnabledSources] = useState<QuestionOrigin[]>([
    'teacher_authored',
  ]);

  useEffect(() => {
    setSelectedPreset(initialPreset);
    const next = VIVA_PRESETS[initialPreset];
    setMode(next.mode);
    setModality(next.modality);
    setDifficulty(next.difficulty);
    setQuestionCount(next.questionCount);
    setSecondsPerQuestion(next.secondsPerQuestion);
  }, [initialPreset, isOpen]);

  const handlePresetSwitch = (nextPreset: VivaPresetId) => {
    setSelectedPreset(nextPreset);
    const next = VIVA_PRESETS[nextPreset];
    setMode(next.mode);
    setModality(next.modality);
    setDifficulty(next.difficulty);
    setQuestionCount(next.questionCount);
    setSecondsPerQuestion(next.secondsPerQuestion);
  };

  // Load real courses & topics from Supabase when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void listCourses().then(async (res) => {
      if (!active || !res.ok || !res.data || res.data.length === 0) {
        return;
      }
      const liveItems: CourseCatalogItem[] = await Promise.all(
        res.data.map(async (course) => {
          const tRes = await listTopics(course.id);
          const topics =
            tRes.ok && tRes.data && tRes.data.length > 0
              ? tRes.data.map((top) => ({
                  id: top.id,
                  labelEn: top.titleEn,
                  labelBn: top.titleBn,
                }))
              : [{ id: 'general', labelEn: 'General Course Scope', labelBn: 'কোর্সের সাধারণ বিষয়' }];
          return {
            id: course.id,
            code: course.code,
            titleEn: course.titleEn,
            titleBn: course.titleBn,
            topics,
          };
        }),
      );
      if (!active) return;
      setHasLiveCourses(true);
      setCatalog(liveItems);
      const preferred =
        initialCourseId && liveItems.some((item) => item.id === initialCourseId)
          ? liveItems.find((item) => item.id === initialCourseId)!
          : liveItems[0];
      setCourseId(preferred.id);
      setSelectedTopicIds([preferred.topics[0].id]);
    });
    return () => {
      active = false;
    };
  }, [initialCourseId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeCourse = catalog.find((c) => c.id === courseId) ?? catalog[0];

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const nextCourse = catalog.find((c) => c.id === nextCourseId);
    setSelectedTopicIds(nextCourse && nextCourse.topics[0] ? [nextCourse.topics[0].id] : []);
  };

  const toggleTopic = (topicId: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId],
    );
  };

  const toggleSource = (source: QuestionOrigin) => {
    setEnabledSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source],
    );
  };

  const currentConfig: IndividualVivaConfig = {
    preset: selectedPreset,
    courseId,
    selectedTopicIds,
    mode,
    modality,
    difficulty,
    questionCount,
    secondsPerQuestion,
    enabledSources,
    language: locale,
  };

  const errors = validateVivaConfig(currentConfig);
  const courseLabel = `${activeCourse.code} — ${
    locale === 'bn' ? activeCourse.titleBn : activeCourse.titleEn
  }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="viva-config-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/50 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-surface border border-line rounded-xl shadow-xl my-8 overflow-hidden">
        <div className="px-6 py-5 border-b border-line flex items-start justify-between gap-4 bg-canvas">
          <div>
            <h2 id="viva-config-title" className="font-display-serif text-2xl font-semibold text-ink">
              {t('configTitle')}
            </h2>
            <p className="text-xs text-muted mt-1">{t('configSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('configCloseBtn')}
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-muted hover:text-ink hover:bg-parchment-card cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {remediationConceptHint && (
            <div className="p-3.5 rounded-lg bg-sage-card border border-burgundy/40 text-xs text-ink">
              <strong>DIF-03 Targeted Practice Remediation:</strong> Practicing gap concept{' '}
              <span className="font-mono text-burgundy">{remediationConceptHint}</span> (Practice
              mode only — never affects past Exam scores).
            </div>
          )}

          {/* Viva Pedagogy Mode / Preset (includes DIF-04 Teach-Back & Real-World Transfer) */}
          <div>
            <span className="block text-sm font-medium text-ink mb-2">
              {locale === 'bn' ? 'ভাইভা ধরন / পেডাগজি মোড (DIF-04)' : 'Viva Format & Pedagogy Style (DIF-04)'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(Object.keys(VIVA_MODE_DESCRIPTORS) as VivaPresetId[]).map((pid) => {
                const desc = VIVA_MODE_DESCRIPTORS[pid];
                const active = selectedPreset === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => handlePresetSwitch(pid)}
                    aria-pressed={active}
                    className={`text-left px-3 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-parchment-card border-burgundy text-ink font-medium'
                        : 'bg-canvas border-line text-muted hover:text-ink'
                    }`}
                  >
                    <div className="font-semibold text-ink">
                      {locale === 'bn' ? desc.titleBn : desc.titleEn}
                    </div>
                    <div className="text-[11px] text-muted mt-0.5 line-clamp-2">
                      {locale === 'bn' ? desc.taglineBn : desc.taglineEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Course */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="viva-course-select" className="block text-sm font-medium text-ink">
                {t('configCourseLabel')}
              </label>
              <span className="text-[11px] font-mono text-muted">
                {hasLiveCourses ? 'Live Supabase Courses' : 'Starter Preview (Register Course in Vault)'}
              </span>
            </div>
            <select
              id="viva-course-select"
              value={courseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[44px] bg-canvas border border-line rounded-lg text-sm text-ink"
            >
              {catalog.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} — {locale === 'bn' ? course.titleBn : course.titleEn}
                </option>
              ))}
            </select>
          </div>

          {/* Topics */}
          <div>
            <span className="block text-sm font-medium text-ink mb-2">
              {t('configTopicsLabel')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeCourse.topics.map((topic) => {
                const selected = selectedTopicIds.includes(topic.id);
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => toggleTopic(topic.id)}
                    aria-pressed={selected}
                    className={`text-left px-3.5 py-2.5 min-h-[42px] rounded-lg border text-sm transition-colors cursor-pointer ${
                      selected
                        ? 'bg-parchment-card border-burgundy text-ink font-medium'
                        : 'bg-canvas border-line text-muted hover:text-ink'
                    }`}
                  >
                    {locale === 'bn' ? topic.labelBn : topic.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode & Modality */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-sm font-medium text-ink mb-2">
                {t('configModeLabel')}
              </span>
              <div className="space-y-2">
                {(['practice', 'exam'] as VivaMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    aria-pressed={mode === m}
                    className={`w-full text-left px-3.5 py-2.5 min-h-[42px] rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer ${
                      mode === m
                        ? 'bg-parchment-card border-burgundy text-ink font-medium'
                        : 'bg-canvas border-line text-muted hover:text-ink'
                    }`}
                  >
                    {m === 'practice' ? t('configModePractice') : t('configModeExam')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-sm font-medium text-ink mb-2">
                {t('configModalityLabel')}
              </span>
              <div className="space-y-2">
                {(
                  [
                    { id: 'text', label: t('configModalityText') },
                    { id: 'voice', label: t('configModalityVoice') },
                    { id: 'text_and_voice', label: t('configModalityBoth') },
                  ] as { id: InputModality; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setModality(item.id)}
                    aria-pressed={modality === item.id}
                    className={`w-full text-left px-3.5 py-2 min-h-[40px] rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer ${
                      modality === item.id
                        ? 'bg-sage-card border-burgundy text-ink font-medium'
                        : 'bg-canvas border-line text-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Question Sources (3 Sources + Mixed) */}
          <div>
            <span className="block text-sm font-medium text-ink mb-2">
              {t('configSourcesLabel')}
            </span>
            <div className="space-y-2">
              {(
                [
                  { id: 'course_material_ai', label: t('configSourceA') },
                  { id: 'online_resource_ai', label: t('configSourceB') },
                  { id: 'teacher_authored', label: t('configSourceC') },
                ] as { id: QuestionOrigin; label: string }[]
              ).map((src) => {
                const active = enabledSources.includes(src.id);
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => toggleSource(src.id)}
                    aria-pressed={active}
                    className={`w-full text-left px-3.5 py-2.5 min-h-[42px] rounded-lg border text-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-parchment-card border-burgundy text-ink font-medium'
                        : 'bg-canvas border-line text-muted hover:text-ink'
                    }`}
                  >
                    {src.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty, Question Count, Seconds */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="viva-diff-select" className="block text-sm font-medium text-ink mb-1.5">
                {t('configDifficultyLabel')}
              </label>
              <select
                id="viva-diff-select"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
              >
                <option value="easy">{t('configDiffEasy')}</option>
                <option value="normal">{t('configDiffNormal')}</option>
                <option value="hard">{t('configDiffHard')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="viva-qcount-input" className="block text-sm font-medium text-ink mb-1.5">
                {t('configCountLabel')}
              </label>
              <input
                id="viva-qcount-input"
                type="number"
                min={1}
                max={25}
                value={questionCount}
                onChange={(e) => {
                  const v = Number.parseInt(e.target.value, 10);
                  setQuestionCount(Number.isFinite(v) ? Math.max(1, Math.min(25, v)) : 1);
                }}
                className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
              />
            </div>
            <div>
              <label htmlFor="viva-timer-input" className="block text-sm font-medium text-ink mb-1.5">
                {t('configTimerLabel')}
              </label>
              <input
                id="viva-timer-input"
                type="number"
                min={20}
                max={600}
                step={15}
                value={secondsPerQuestion}
                onChange={(e) => {
                  const v = Number.parseInt(e.target.value, 10);
                  setSecondsPerQuestion(Number.isFinite(v) ? Math.max(20, Math.min(600, v)) : 60);
                }}
                className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
              />
            </div>
          </div>

          {/* Validation & Strict Source Policy Note */}
          <div className="p-4 rounded-lg bg-canvas border border-line text-xs text-muted space-y-1.5">
            <div className="flex items-center gap-2 font-medium text-ink">
              {errors.length === 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                  <span>
                    {t('configValidationTitle')} ({enabledSources.length > 1 ? 'Mixed' : 'Single Source'})
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                  <span>Validation errors: {errors.join(', ')}</span>
                </>
              )}
            </div>
            <p className="leading-relaxed">{t('configLiveBlockedNote')}</p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-line bg-canvas flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={errors.length > 0}
            onClick={() => onInspectPeasContract(currentConfig)}
            className="px-3.5 py-2 min-h-[40px] text-xs font-medium text-muted hover:text-ink underline cursor-pointer disabled:opacity-50"
          >
            {locale === 'bn' ? 'PEAS কন্ট্রাক্ট যাচাই করুন' : 'Inspect PEAS Contract'}
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 min-h-[42px] text-sm font-medium text-ink border border-line bg-surface rounded-lg hover:border-burgundy transition-colors cursor-pointer"
            >
              {t('configCloseBtn')}
            </button>
            <button
              type="button"
              disabled={errors.length > 0}
              onClick={() => onStartLiveViva(currentConfig, courseLabel)}
              className="inline-flex items-center gap-2 px-5 py-2 min-h-[42px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('configLaunchPreviewBtn')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
