import { useEffect, useState } from 'react';
import {
  Plus,
  Lock,
  Sparkles,
  CheckCircle2,
  XCircle,
  History,
  AlertCircle,
  GitBranch,
} from 'lucide-react';
import type { DifficultyLevel, Locale } from '../../domain/types';
import { useI18n } from '../../i18n/I18nContext';
import {
  createManualQuestion,
  createNewQuestionVersion,
  generateSourceADraftQuestions,
  listCourseQuestions,
  listQuestionVersionHistory,
  setQuestionApprovalStatus,
  type QuestionBankItem,
  type QuestionVersionHistoryEntry,
} from '../../services/questionBankRepository';
import {
  listCourseMaterials,
  type CourseMaterialRecord,
  type CourseRecord,
  type TopicRecord,
} from '../../services/vaultRepository';
import { BlueprintAuditPanel } from '../blueprint-audit/BlueprintAuditPanel';

interface QuestionBankPanelProps {
  courses: CourseRecord[];
  selectedCourseId: string;
  topics: TopicRecord[];
  materialsRevision: number;
  currentUserId?: string;
  isPlatformAdmin?: boolean;
  onSelectCourse: (courseId: string) => void;
}

type BankSubView = 'list' | 'manual_create' | 'source_a_draft' | 'blueprint_audit';

export function QuestionBankPanel({
  courses,
  selectedCourseId,
  topics,
  materialsRevision,
  currentUserId,
  isPlatformAdmin = false,
  onSelectCourse,
}: QuestionBankPanelProps) {
  const { locale } = useI18n();
  const [subView, setSubView] = useState<BankSubView>('list');
  const [questions, setQuestions] = useState<QuestionBankItem[]>([]);
  const [readyMaterials, setReadyMaterials] = useState<CourseMaterialRecord[]>([]);
  const [filterOrigin, setFilterOrigin] = useState<'all' | 'teacher_authored' | 'course_material_ai'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'draft' | 'approved' | 'archived'>('all');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  // Manual TQ-01 creation / New Immutable Version state
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [topicId, setTopicId] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('normal');
  const [qLanguage, setQLanguage] = useState<Locale>('en');
  const [promptText, setPromptText] = useState('');
  const [neverAutoTranslate, setNeverAutoTranslate] = useState(true);
  const [maxMarks, setMaxMarks] = useState(5);
  const [recommendedSeconds, setRecommendedSeconds] = useState(120);
  const [referenceAnswer, setReferenceAnswer] = useState('');
  const [expectedConceptsCsv, setExpectedConceptsCsv] = useState('');
  const [markingRubric, setMarkingRubric] = useState('');
  const [followUpGuidance, setFollowUpGuidance] = useState('');
  const [examinerNotes, setExaminerNotes] = useState('');
  const [approveImmediately, setApproveImmediately] = useState(true);

  // Source A Generator state
  const [srcMaterialId, setSrcMaterialId] = useState('');
  const [srcTopicId, setSrcTopicId] = useState('');
  const [srcDifficulty, setSrcDifficulty] = useState<DifficultyLevel>('normal');
  const [srcLanguage, setSrcLanguage] = useState<Locale>('en');
  const [srcCount, setSrcCount] = useState(3);

  // Version History drawer state
  const [historyQuestionId, setHistoryQuestionId] = useState<string | null>(null);
  const [versionHistory, setVersionHistory] = useState<QuestionVersionHistoryEntry[]>([]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) ?? null;
  const ownsSelectedCourse =
    Boolean(selectedCourse) &&
    (isPlatformAdmin || !currentUserId || selectedCourse?.ownerTeacherId === currentUserId);

  const loadBankData = async () => {
    if (!selectedCourseId) {
      setQuestions([]);
      setReadyMaterials([]);
      setSrcMaterialId('');
      return;
    }
    try {
      const [qRes, mRes] = await Promise.all([
        listCourseQuestions(selectedCourseId),
        listCourseMaterials(selectedCourseId),
      ]);
      if (!qRes.ok) {
        setFeedback({ type: 'error', text: qRes.error ?? 'Failed to load question bank.' });
      } else if (qRes.data) {
        setQuestions(qRes.data);
      }
      if (!mRes.ok) {
        setFeedback({ type: 'error', text: mRes.error ?? 'Failed to load course materials.' });
      } else if (mRes.data) {
        const ready = mRes.data.filter((m) => m.processingStatus === 'ready');
        setReadyMaterials(ready);
        if (ready.length === 0) {
          setSrcMaterialId('');
        } else if (!ready.some((r) => r.id === srcMaterialId)) {
          setSrcMaterialId(ready[0].id);
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load question bank data.',
      });
    }
  };

  useEffect(() => {
    void loadBankData();
  }, [selectedCourseId, materialsRevision]);

  useEffect(() => {
    if (topics.length > 0) {
      if (!topics.some((t) => t.id === topicId)) setTopicId(topics[0].id);
      if (!topics.some((t) => t.id === srcTopicId)) setSrcTopicId(topics[0].id);
    } else {
      setTopicId('');
      setSrcTopicId('');
    }
  }, [topics]);

  const resetEditorForm = () => {
    setEditingQuestionId(null);
    setPromptText('');
    setNeverAutoTranslate(true);
    setMaxMarks(5);
    setRecommendedSeconds(120);
    setReferenceAnswer('');
    setExpectedConceptsCsv('');
    setMarkingRubric('');
    setFollowUpGuidance('');
    setExaminerNotes('');
  };

  const openNewVersionEditor = (q: QuestionBankItem) => {
    setEditingQuestionId(q.id);
    setTopicId(q.topicId);
    setDifficulty(q.difficulty);
    setQLanguage(q.language);
    setPromptText(q.studentVisiblePrompt);
    setNeverAutoTranslate(q.neverAutoTranslate);
    setMaxMarks(q.maxMarks);
    setRecommendedSeconds(q.recommendedSeconds);
    setReferenceAnswer(q.referenceAnswer);
    setExpectedConceptsCsv(q.expectedConcepts.join(', '));
    setMarkingRubric(q.markingRubric);
    setFollowUpGuidance(q.followUpGuidance ?? '');
    setExaminerNotes(q.examinerNotes ?? '');
    setSubView('manual_create');
    setFeedback(null);
  };

  const handleSaveManualOrVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !topicId) {
      setFeedback({ type: 'error', text: 'Select a course and topic first.' });
      return;
    }
    if (selectedCourse && !ownsSelectedCourse) {
      setFeedback({
        type: 'error',
        text: `Course ${selectedCourse.code} belongs to another instructor.`,
      });
      return;
    }
    setBusy(true);
    setFeedback(null);

    try {
      const expectedConcepts = expectedConceptsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (editingQuestionId) {
        const res = await createNewQuestionVersion({
          questionId: editingQuestionId,
          studentVisiblePrompt: promptText,
          neverAutoTranslate,
          maxMarks,
          recommendedSeconds,
          referenceAnswer,
          expectedConcepts,
          markingRubric,
          followUpGuidance,
          examinerNotes,
          difficulty,
        });
        if (!res.ok) {
          setFeedback({ type: 'error', text: res.error ?? 'Failed to append immutable version.' });
          return;
        }
        await loadBankData();
        resetEditorForm();
        setSubView('list');
        setFeedback({
          type: 'ok',
          text: `Immutable Version v${res.data?.versionNumber ?? 2} saved (previous versions preserved).`,
        });
        return;
      }

      const res = await createManualQuestion({
        courseId: selectedCourseId,
        topicId,
        difficulty,
        language: qLanguage,
        studentVisiblePrompt: promptText,
        neverAutoTranslate,
        maxMarks,
        recommendedSeconds,
        referenceAnswer,
        expectedConcepts,
        markingRubric,
        followUpGuidance,
        examinerNotes,
        approveImmediately,
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to create question.' });
        return;
      }
      await loadBankData();
      resetEditorForm();
      setSubView('list');
      setFeedback({ type: 'ok', text: 'Teacher-authored TQ-01 question (v1) created with private rubric.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save question.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateSourceA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !srcTopicId || !srcMaterialId) {
      setFeedback({
        type: 'error',
        text: 'A course, topic, and ready uploaded material are required.',
      });
      return;
    }
    if (selectedCourse && !ownsSelectedCourse) {
      setFeedback({
        type: 'error',
        text: `Course ${selectedCourse.code} belongs to another instructor.`,
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await generateSourceADraftQuestions({
        courseId: selectedCourseId,
        topicId: srcTopicId,
        materialId: srcMaterialId,
        difficulty: srcDifficulty,
        language: srcLanguage,
        count: srcCount,
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Source A drafting failed.' });
        return;
      }
      await loadBankData();
      setSubView('list');
      setFilterStatus('draft');
      setFeedback({
        type: 'ok',
        text: `${res.data?.createdCount ?? 0} page-grounded Source A draft question(s) generated. Review & approve before use in campaigns.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Source A drafting failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (questionId: string, status: 'approved' | 'archived') => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await setQuestionApprovalStatus(questionId, status, status === 'archived');
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Approval update failed.' });
        return;
      }
      await loadBankData();
      setFeedback({ type: 'ok', text: `Question marked as ${status}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Approval update failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleHistory = async (questionId: string) => {
    if (historyQuestionId === questionId) {
      setHistoryQuestionId(null);
      setVersionHistory([]);
      return;
    }
    try {
      const res = await listQuestionVersionHistory(questionId);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Could not load version history.' });
        return;
      }
      if (res.data) {
        setHistoryQuestionId(questionId);
        setVersionHistory(res.data);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not load version history.',
      });
    }
  };

  const filtered = questions.filter((q) => {
    if (filterStatus === 'archived') {
      if (q.approvalStatus !== 'archived' && !q.isArchived) return false;
    } else if (q.isArchived || q.approvalStatus === 'archived') {
      return false;
    }
    if (filterOrigin !== 'all' && q.origin !== filterOrigin) return false;
    if (filterStatus !== 'all' && filterStatus !== 'archived' && q.approvalStatus !== filterStatus) {
      return false;
    }
    return true;
  });

  const topicMap = new Map(topics.map((tp) => [tp.id, locale === 'bn' ? tp.titleBn : tp.titleEn]));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h2 className="font-display-serif text-2xl font-semibold text-ink">
            {locale === 'bn'
              ? 'প্রশ্নভান্ডার ও প্রাইভেট রুব্রিক (TQ-01 / Source A)'
              : 'Question Bank & Private Examiner Rubrics'}
          </h2>
          <p className="text-xs text-muted mt-1">
            Teacher-authored questions preserve exact wording in Text & Voice (neverAutoTranslate)
            with immutable version history and RLS-isolated rubrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Course for Question Bank"
            value={selectedCourseId}
            onChange={(e) => onSelectCourse(e.target.value)}
            className="px-3 py-2 min-h-[40px] bg-surface border border-line rounded-lg text-xs text-ink"
          >
            {courses.length === 0 && <option value="">No courses</option>}
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              resetEditorForm();
              setSubView('list');
            }}
            className={`px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border cursor-pointer ${
              subView === 'list'
                ? 'bg-parchment-card border-burgundy text-burgundy'
                : 'bg-surface border-line text-ink'
            }`}
          >
            Bank ({filtered.length})
          </button>

          <button
            type="button"
            onClick={() => {
              resetEditorForm();
              setSubView('manual_create');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border cursor-pointer ${
              subView === 'manual_create'
                ? 'bg-burgundy text-surface border-burgundy'
                : 'bg-surface border-line text-ink hover:border-burgundy'
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Author TQ-01</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('source_a_draft')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border cursor-pointer ${
              subView === 'source_a_draft'
                ? 'bg-burgundy text-surface border-burgundy'
                : 'bg-surface border-line text-ink hover:border-burgundy'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Draft from Material (Source A)</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('blueprint_audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border cursor-pointer ${
              subView === 'blueprint_audit'
                ? 'bg-burgundy text-surface border-burgundy'
                : 'bg-surface border-line text-ink hover:border-burgundy'
            }`}
          >
            <span>Blueprint Audit (DIF-06)</span>
          </button>
        </div>
      </div>

      {selectedCourse && !ownsSelectedCourse && (
        <div className="p-3.5 rounded-lg bg-parchment-card border border-burgundy/40 text-xs text-burgundy">
          Viewing <strong>{selectedCourse.code}</strong> in read-only mode (owned by another
          instructor). Select or create your own course to author or approve questions.
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-card border-burgundy/40 text-burgundy'
              : 'bg-sage-card border-line text-ink'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {subView === 'manual_create' && (
        <form onSubmit={handleSaveManualOrVersion} className="space-y-6">
          {topics.length === 0 ? (
            <div className="p-5 bg-rose-card border border-burgundy/40 rounded-xl text-sm text-ink">
              Create at least one Topic in the Course Vault tab first before authoring questions.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-surface border border-line rounded-xl p-5">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-ink mb-1">Topic</label>
                  <select
                    value={topicId}
                    disabled={Boolean(editingQuestionId)}
                    onChange={(e) => setTopicId(e.target.value)}
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                  >
                    {topics.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {locale === 'bn' ? tp.titleBn : tp.titleEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Difficulty</label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                  >
                    <option value="easy">Easy</option>
                    <option value="normal">Normal</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Language</label>
                  <select
                    value={qLanguage}
                    disabled={Boolean(editingQuestionId)}
                    onChange={(e) => setQLanguage(e.target.value as Locale)}
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                  >
                    <option value="en">English</option>
                    <option value="bn">Bangla</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Marks</label>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      step={0.5}
                      value={maxMarks}
                      onChange={(e) => {
                        const v = Number.parseFloat(e.target.value);
                        setMaxMarks(Number.isFinite(v) ? Math.max(1, Math.min(25, v)) : 1);
                      }}
                      className="w-full px-2.5 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Seconds</label>
                    <input
                      type="number"
                      min={20}
                      max={600}
                      step={10}
                      value={recommendedSeconds}
                      onChange={(e) => {
                        const v = Number.parseInt(e.target.value, 10);
                        setRecommendedSeconds(Number.isFinite(v) ? Math.max(20, Math.min(600, v)) : 60);
                      }}
                      className="w-full px-2.5 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display-serif text-lg font-semibold text-ink">
                      {editingQuestionId
                        ? 'New Immutable Version — Student-Visible Prompt'
                        : 'Student-Visible Prompt (TQ-01)'}
                    </h3>
                    <span className="text-xs font-mono text-burgundy">Verbatim Text & Voice</span>
                  </div>
                  <textarea
                    required
                    minLength={5}
                    rows={5}
                    value={promptText}
                    onChange={(e) => setPromptText(e.target.value)}
                    placeholder="Exact wording to deliver to the student verbatim in both Text and TTS Voice..."
                    className="w-full p-3 bg-canvas border border-line rounded-lg text-sm text-ink leading-relaxed"
                  />
                  <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={neverAutoTranslate}
                      onChange={(e) => setNeverAutoTranslate(e.target.checked)}
                    />
                    <span>
                      Lock exact wording (<code>never_auto_translate = true</code>)
                    </span>
                  </label>

                  {!editingQuestionId && (
                    <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={approveImmediately}
                        onChange={(e) => setApproveImmediately(e.target.checked)}
                      />
                      <span>Approve immediately for campaigns</span>
                    </label>
                  )}
                </div>

                <div className="bg-parchment-card border border-line rounded-xl p-6 space-y-3">
                  <div className="flex items-center gap-2 font-display-serif text-lg font-semibold text-ink">
                    <Lock className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
                    <span>Private Examiner Rubric (RLS-Protected)</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Reference Answer (Hidden from Students)
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={referenceAnswer}
                      onChange={(e) => setReferenceAnswer(e.target.value)}
                      className="w-full p-2.5 bg-surface border border-line rounded-lg text-xs text-ink leading-relaxed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Expected Concepts (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={expectedConceptsCsv}
                      onChange={(e) => setExpectedConceptsCsv(e.target.value)}
                      placeholder="admissibility, consistency, heuristic h(n), optimal path"
                      className="w-full px-3 py-2 bg-surface border border-line rounded-lg text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">
                      Marking Rubric Breakdown
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={markingRubric}
                      onChange={(e) => setMarkingRubric(e.target.value)}
                      className="w-full p-2.5 bg-surface border border-line rounded-lg text-xs text-ink"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Follow-up Guidance
                      </label>
                      <input
                        type="text"
                        value={followUpGuidance}
                        onChange={(e) => setFollowUpGuidance(e.target.value)}
                        className="w-full px-3 py-2 bg-surface border border-line rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink mb-1">
                        Examiner Notes
                      </label>
                      <input
                        type="text"
                        value={examinerNotes}
                        onChange={(e) => setExaminerNotes(e.target.value)}
                        className="w-full px-3 py-2 bg-surface border border-line rounded-lg text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    resetEditorForm();
                    setSubView('list');
                  }}
                  className="px-4 py-2 min-h-[42px] text-xs font-medium border border-line bg-surface rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 min-h-[42px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
                >
                  {busy
                    ? 'Saving...'
                    : editingQuestionId
                      ? 'Save New Immutable Version'
                      : 'Save TQ-01 Question'}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {subView === 'source_a_draft' && (
        <form
          onSubmit={handleGenerateSourceA}
          className="bg-surface border border-line rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h3 className="font-display-serif text-xl font-semibold text-ink">
              Generate Grounded Drafts from Course Material (Source A)
            </h3>
            <p className="text-xs text-muted mt-1">
              Questions are drafted server-side via Gemini from your verified page chunks and enter
              the Question Bank as <strong>draft</strong> until you explicitly approve them.
            </p>
          </div>

          {readyMaterials.length === 0 || topics.length === 0 ? (
            <div className="p-4 bg-rose-card border border-burgundy/40 rounded-lg text-xs text-ink">
              You need at least one Topic and one Course Material with status <strong>ready</strong>{' '}
              in the Course Vault before generating Source A questions.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">
                    Ready Course Material
                  </label>
                  <select
                    value={srcMaterialId}
                    onChange={(e) => setSrcMaterialId(e.target.value)}
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                  >
                    {readyMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.pageCount ?? 1}p)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Target Topic</label>
                  <select
                    value={srcTopicId}
                    onChange={(e) => setSrcTopicId(e.target.value)}
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                  >
                    {topics.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {locale === 'bn' ? tp.titleBn : tp.titleEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Difficulty</label>
                  <select
                    value={srcDifficulty}
                    onChange={(e) => setSrcDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                  >
                    <option value="easy">Easy</option>
                    <option value="normal">Normal</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Language</label>
                    <select
                      value={srcLanguage}
                      onChange={(e) => setSrcLanguage(e.target.value as Locale)}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
                    >
                      <option value="en">English</option>
                      <option value="bn">Bangla</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink mb-1">Draft Count</label>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={srcCount}
                      onChange={(e) => {
                        const v = Number.parseInt(e.target.value, 10);
                        setSrcCount(Number.isFinite(v) ? Math.max(1, Math.min(6, v)) : 1);
                      }}
                      className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{busy ? 'Drafting Grounded Questions...' : 'Generate Source A Drafts'}</span>
              </button>
            </>
          )}
        </form>
      )}

      {subView === 'blueprint_audit' && (
        <BlueprintAuditPanel
          courseId={selectedCourseId}
          topics={topics}
          questions={questions}
          locale={locale}
          onJumpToAuthorTopic={(targetTopicId) => {
            resetEditorForm();
            setTopicId(targetTopicId);
            setSubView('manual_create');
          }}
        />
      )}

      {subView === 'list' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              aria-label="Filter by origin"
              value={filterOrigin}
              onChange={(e) =>
                setFilterOrigin(e.target.value as 'all' | 'teacher_authored' | 'course_material_ai')
              }
              className="px-3 py-1.5 bg-surface border border-line rounded-lg"
            >
              <option value="all">All Origins</option>
              <option value="teacher_authored">Source C · Teacher Authored (TQ-01)</option>
              <option value="course_material_ai">Source A · Course Material AI</option>
            </select>

            <select
              aria-label="Filter by approval status"
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'all' | 'draft' | 'approved' | 'archived')
              }
              className="px-3 py-1.5 bg-surface border border-line rounded-lg"
            >
              <option value="all">All Active</option>
              <option value="approved">Approved</option>
              <option value="draft">Draft (Awaiting Review)</option>
              <option value="archived">Archived / Rejected</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="bg-surface border border-line rounded-xl p-8 text-sm text-muted">
              No questions match this filter. Author a TQ-01 question or generate Source A drafts
              from an uploaded course material.
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((q) => (
                <article
                  key={q.id}
                  className="bg-surface border border-line rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-muted tabular-nums-data">
                        <span className="font-mono text-burgundy">
                          {q.origin === 'teacher_authored' ? 'Source C (TQ-01)' : 'Source A (Material)'}
                        </span>{' '}
                        · Topic: {topicMap.get(q.topicId) ?? 'Course'} · v{q.currentVersion} ·{' '}
                        {q.difficulty} · {q.maxMarks} marks · {q.recommendedSeconds}s · Status:{' '}
                        <strong className={q.approvalStatus === 'approved' ? 'text-ink' : 'text-burgundy'}>
                          {q.approvalStatus}
                        </strong>
                        {q.sourceCitations.some((s) => s.pageNumber) &&
                          ` · Page ${q.sourceCitations
                            .map((s) => s.pageNumber)
                            .filter(Boolean)
                            .join(', ')}`}
                      </div>
                      <h3 className="font-display-serif text-lg font-semibold text-ink leading-snug">
                        {q.studentVisiblePrompt}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {q.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusChange(q.id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-burgundy text-surface rounded-lg cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                      )}
                      {q.approvalStatus !== 'archived' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusChange(q.id, 'archived')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-line bg-canvas text-ink rounded-lg hover:border-burgundy cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Archive</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openNewVersionEditor(q)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-parchment-card border border-line rounded-lg hover:border-burgundy cursor-pointer"
                      >
                        <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>New Version</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleHistory(q.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-line bg-canvas rounded-lg hover:border-burgundy cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>History</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-parchment-card/60 border border-line text-xs space-y-1">
                    <div className="font-medium text-ink flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                      <span>Private Examiner Rubric (Student-Denied)</span>
                    </div>
                    <p className="text-muted">
                      <strong className="text-ink">Reference:</strong> {q.referenceAnswer}
                    </p>
                    <p className="text-muted">
                      <strong className="text-ink">Rubric:</strong> {q.markingRubric}
                      {q.expectedConcepts.length > 0 &&
                        ` · Concepts: ${q.expectedConcepts.join(', ')}`}
                    </p>
                  </div>

                  {historyQuestionId === q.id && (
                    <div className="p-3.5 rounded-lg bg-canvas border border-line space-y-2 text-xs">
                      <div className="font-medium text-ink">
                        Immutable Version History ({versionHistory.length})
                      </div>
                      {versionHistory.map((ver) => (
                        <div key={ver.id} className="border-t border-line/60 pt-2">
                          <div className="font-mono text-burgundy">
                            v{ver.versionNumber} · {ver.maxMarks} marks · {ver.recommendedSeconds}s ·{' '}
                            {new Date(ver.createdAt).toLocaleString()}
                          </div>
                          <p className="text-ink mt-0.5">{ver.studentVisiblePrompt}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
