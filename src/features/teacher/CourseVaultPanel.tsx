import { useEffect, useRef, useState } from 'react';
import {
  FileUp,
  FolderPlus,
  RefreshCw,
  Trash2,
  Eye,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  createCourse,
  createTopic,
  deleteCourseMaterial,
  getMaterialSignedPreviewUrl,
  listCourseMaterials,
  listMaterialChunks,
  processMaterialExtraction,
  uploadAndProcessMaterial,
  type CourseMaterialRecord,
  type CourseRecord,
  type MaterialChunkRecord,
  type TopicRecord,
} from '../../services/vaultRepository';

interface CourseVaultPanelProps {
  courses: CourseRecord[];
  coursesLoaded?: boolean;
  selectedCourseId: string;
  topics: TopicRecord[];
  currentUserId?: string;
  isPlatformAdmin?: boolean;
  onSelectCourse: (courseId: string) => void;
  onCoursesUpdated: () => Promise<void>;
  onTopicsUpdated: (courseId: string) => Promise<void>;
  onMaterialsChanged: () => void;
}

export function CourseVaultPanel({
  courses,
  coursesLoaded = true,
  selectedCourseId,
  topics,
  currentUserId,
  isPlatformAdmin = false,
  onSelectCourse,
  onCoursesUpdated,
  onTopicsUpdated,
  onMaterialsChanged,
}: CourseVaultPanelProps) {
  const { locale } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Course creation state
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [courseCode, setCourseCode] = useState('CSE 4101');
  const [courseTitleEn, setCourseTitleEn] = useState('Artificial Intelligence');
  const [courseTitleBn, setCourseTitleBn] = useState('কৃত্রিম বুদ্ধিমত্তা');
  const [department, setDepartment] = useState('CSE');
  const [levelName, setLevelName] = useState('4');
  const [termName, setTermName] = useState('1');

  // Topic creation state
  const [topicEn, setTopicEn] = useState('');
  const [topicBn, setTopicBn] = useState('');

  // Upload state
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [materialTitle, setMaterialTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [materials, setMaterials] = useState<CourseMaterialRecord[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  // Chunk inspector & 60s signed URL preview
  const [inspectedMaterialId, setInspectedMaterialId] = useState<string | null>(null);
  const [chunks, setChunks] = useState<MaterialChunkRecord[]>([]);
  const [signedPreview, setSignedPreview] = useState<{
    materialId: string;
    url: string;
    expiresIn: number;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) ?? null;
  const canManageSelectedCourse =
    Boolean(selectedCourse) &&
    (isPlatformAdmin || !currentUserId || selectedCourse?.ownerTeacherId === currentUserId);

  const loadMaterials = async (courseId: string) => {
    if (!courseId) {
      setMaterials([]);
      return;
    }
    const res = await listCourseMaterials(courseId);
    if (res.ok && res.data) {
      setMaterials(res.data);
    } else if (!res.ok && res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  };

  useEffect(() => {
    if (coursesLoaded && courses.length === 0) {
      setShowCourseForm(true);
    }
  }, [coursesLoaded, courses.length]);

  useEffect(() => {
    void loadMaterials(selectedCourseId);
    setSelectedTopicId('');
    setInspectedMaterialId(null);
    setChunks([]);
    setSignedPreview(null);
  }, [selectedCourseId]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('course');
    setFeedback(null);
    try {
      const res = await createCourse({
        code: courseCode,
        titleEn: courseTitleEn,
        titleBn: courseTitleBn,
        department,
        levelName,
        termName,
      });
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to create course.' });
        return;
      }
      await onCoursesUpdated();
      onSelectCourse(res.data.id);
      setShowCourseForm(false);
      setFeedback({ type: 'ok', text: `Course ${res.data.code} created in Supabase.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unexpected error while creating course.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !topicEn.trim()) return;
    setBusyAction('topic');
    setFeedback(null);
    try {
      const res = await createTopic({
        courseId: selectedCourseId,
        titleEn: topicEn,
        titleBn: topicBn || topicEn,
      });
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Failed to add topic.' });
        return;
      }
      setTopicEn('');
      setTopicBn('');
      await onTopicsUpdated(selectedCourseId);
      setSelectedTopicId(res.data.id);
      setFeedback({ type: 'ok', text: `Topic "${res.data.titleEn}" added.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unexpected error while adding topic.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) {
      setFeedback({
        type: 'error',
        text: 'Create or select an Active Course first before uploading course materials.',
      });
      setShowCourseForm(true);
      return;
    }
    if (selectedCourse && !canManageSelectedCourse) {
      setFeedback({
        type: 'error',
        text: `Course ${selectedCourse.code} belongs to another instructor. Select or create your own course above before uploading.`,
      });
      return;
    }
    if (!selectedFile) {
      setFeedback({
        type: 'error',
        text: 'Choose a PDF or image file (JPG, PNG, WebP) to upload.',
      });
      return;
    }
    setBusyAction('upload');
    setFeedback(null);
    try {
      const res = await uploadAndProcessMaterial({
        courseId: selectedCourseId,
        topicId: selectedTopicId || null,
        title: materialTitle || selectedFile.name,
        file: selectedFile,
      });
      await loadMaterials(selectedCourseId);
      onMaterialsChanged();

      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Upload or extraction failed.' });
        return;
      }
      setMaterialTitle('');
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setFeedback({
        type: 'ok',
        text: `Uploaded to private Storage & extracted ${res.data?.pageCount ?? 1} page(s), ${res.data?.chunkCount ?? 0} chunk(s).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unexpected upload error.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetryExtraction = async (materialId: string) => {
    setBusyAction(`retry:${materialId}`);
    setFeedback(null);
    try {
      const res = await processMaterialExtraction(materialId);
      await loadMaterials(selectedCourseId);
      onMaterialsChanged();
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Retry failed.' });
        return;
      }
      setFeedback({
        type: 'ok',
        text: `Extraction completed: ${res.data?.pageCount ?? 1} page(s), ${res.data?.chunkCount ?? 0} chunk(s).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unexpected retry error.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleInspectChunks = async (materialId: string) => {
    if (inspectedMaterialId === materialId) {
      setInspectedMaterialId(null);
      setChunks([]);
      return;
    }
    setBusyAction(`chunks:${materialId}`);
    try {
      const res = await listMaterialChunks(materialId);
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Could not load chunks.' });
        return;
      }
      setInspectedMaterialId(materialId);
      setChunks(res.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not load chunks.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignedPreview = async (materialId: string) => {
    setBusyAction(`preview:${materialId}`);
    try {
      const res = await getMaterialSignedPreviewUrl(materialId);
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Could not issue signed preview.' });
        return;
      }
      setSignedPreview({
        materialId,
        url: res.data.signedUrl,
        expiresIn: res.data.expiresInSeconds,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not issue signed preview.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async (materialId: string) => {
    setBusyAction(`delete:${materialId}`);
    try {
      const res = await deleteCourseMaterial(materialId);
      setConfirmDeleteId(null);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Delete failed.' });
        return;
      }
      if (inspectedMaterialId === materialId) {
        setInspectedMaterialId(null);
        setChunks([]);
      }
      await loadMaterials(selectedCourseId);
      onMaterialsChanged();
      setFeedback({ type: 'ok', text: 'Material removed from private Storage and Postgres.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Delete failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="space-y-8">
      {/* Course & Topic Registry */}
      <div className="bg-surface border border-line rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
          <div>
            <h2 className="font-display-serif text-2xl font-semibold text-ink flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
              <span>{locale === 'bn' ? 'কোর্স ও টপিক রেজিস্ট্রি' : 'Courses & Topics Registry'}</span>
            </h2>
            <p className="text-xs text-muted mt-1">
              {locale === 'bn'
                ? 'প্রশ্নভান্ডার ও লেকচার ফাইল সংরক্ষণের জন্য কোর্স ও টপিক নির্বাচন বা তৈরি করুন।'
                : 'Select or register an academic course and topics before uploading source materials.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCourseForm((p) => !p)}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-medium border border-line bg-canvas text-ink rounded-lg hover:border-burgundy hover:text-burgundy cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{showCourseForm ? 'Hide Course Form' : 'New Course'}</span>
          </button>
        </div>

        {courses.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label htmlFor="vault-course-select" className="block text-xs font-medium text-ink mb-1">
                Active Course
              </label>
              <select
                id="vault-course-select"
                value={selectedCourseId}
                onChange={(e) => onSelectCourse(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[42px] bg-canvas border border-line rounded-lg text-sm text-ink"
              >
                {courses.map((c) => {
                  const isOther =
                    !isPlatformAdmin && Boolean(currentUserId) && c.ownerTeacherId !== currentUserId;
                  return (
                    <option key={c.id} value={c.id}>
                      {c.code} — {locale === 'bn' ? c.titleBn : c.titleEn} (L{c.levelName}/T
                      {c.termName}){isOther ? ' [Read-only: another instructor]' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <form onSubmit={handleCreateTopic} className="flex flex-wrap sm:flex-nowrap gap-2 items-end">
              <div className="flex-1 min-w-[140px]">
                <label htmlFor="vault-topic-en" className="block text-xs font-medium text-ink mb-1">
                  Add Topic (EN)
                </label>
                <input
                  id="vault-topic-en"
                  type="text"
                  value={topicEn}
                  onChange={(e) => setTopicEn(e.target.value)}
                  placeholder="e.g. Heuristic Search"
                  className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
                />
              </div>
              <div className="flex-1 min-w-[140px]">
                <label htmlFor="vault-topic-bn" className="block text-xs font-medium text-ink mb-1">
                  Topic (BN optional)
                </label>
                <input
                  id="vault-topic-bn"
                  type="text"
                  value={topicBn}
                  onChange={(e) => setTopicBn(e.target.value)}
                  placeholder="হিউরিস্টিক সার্চ"
                  className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction === 'topic' || !selectedCourseId || !topicEn.trim()}
                className="px-4 py-2 min-h-[42px] text-xs font-medium bg-parchment-card border border-line text-ink rounded-lg hover:border-burgundy cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {busyAction === 'topic' ? '...' : 'Add Topic'}
              </button>
            </form>
          </div>
        )}

        {topics.length > 0 && (
          <div className="text-xs text-muted">
            Topics ({topics.length}):{' '}
            <span className="text-ink">
              {topics.map((tp) => (locale === 'bn' ? tp.titleBn : tp.titleEn)).join(' · ')}
            </span>
          </div>
        )}

        {showCourseForm && (
          <form
            onSubmit={handleCreateCourse}
            className="p-4 bg-parchment-card border border-line rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Course Code</label>
              <input
                type="text"
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-line rounded-lg text-sm"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-ink mb-1">Title (English)</label>
              <input
                type="text"
                required
                value={courseTitleEn}
                onChange={(e) => setCourseTitleEn(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-line rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Title (Bangla)</label>
              <input
                type="text"
                value={courseTitleBn}
                onChange={(e) => setCourseTitleBn(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-line rounded-lg text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Dept</label>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-2 py-2 bg-surface border border-line rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Lvl</label>
                <input
                  type="text"
                  required
                  value={levelName}
                  onChange={(e) => setLevelName(e.target.value)}
                  className="w-full px-2 py-2 bg-surface border border-line rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Trm</label>
                <input
                  type="text"
                  required
                  value={termName}
                  onChange={(e) => setTermName(e.target.value)}
                  className="w-full px-2 py-2 bg-surface border border-line rounded-lg text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busyAction === 'course'}
              className="px-4 py-2 min-h-[40px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'course' ? 'Saving...' : 'Create Course'}
            </button>
          </form>
        )}

        {feedback && (
          <div
            role="status"
            className={`p-3 rounded-lg border text-xs font-medium flex items-start gap-2 ${
              feedback.type === 'error'
                ? 'bg-rose-card border-burgundy/40 text-burgundy'
                : 'bg-sage-card border-line text-ink'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Private Course Materials Upload & Extraction Pipeline (FILE-01) */}
      <div id="vault-upload-section" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleUploadMaterial}
          className="lg:col-span-5 bg-surface border border-line rounded-2xl p-6 space-y-4"
        >
          <div>
            <h3 className="font-display-serif text-xl font-semibold text-ink">
              {locale === 'bn' ? 'প্রাইভেট ম্যাটেরিয়াল আপলোড' : 'Upload to Private Vault'}
            </h3>
            <p className="text-xs text-muted mt-1">
              PDF, JPG, JPEG, PNG, or WebP (max 15 MB). Stored in private Supabase Storage with
              SHA-256 deduplication and server-side page-aware OCR/PDF extraction.
            </p>
          </div>

          {!selectedCourseId && (
            <div className="p-3.5 rounded-xl bg-rose-card border border-burgundy/40 text-xs text-ink space-y-2">
              <p className="font-medium text-burgundy">
                Create or select a course in Courses &amp; Topics Registry above before uploading
                course materials.
              </p>
              {!showCourseForm && (
                <button
                  type="button"
                  onClick={() => setShowCourseForm(true)}
                  className="px-3 py-1.5 text-xs font-medium bg-burgundy text-surface rounded-lg cursor-pointer"
                >
                  Create New Course
                </button>
              )}
            </div>
          )}

          {selectedCourse && !canManageSelectedCourse && (
            <div className="p-3.5 rounded-xl bg-rose-card border border-burgundy/40 text-xs text-burgundy">
              Selected course <strong>{selectedCourse.code}</strong> belongs to another instructor.
              Select or create your own course above to upload materials.
            </div>
          )}

          <div>
            <label htmlFor="mat-title" className="block text-xs font-medium text-ink mb-1">
              Material Title
            </label>
            <input
              id="mat-title"
              type="text"
              value={materialTitle}
              onChange={(e) => setMaterialTitle(e.target.value)}
              placeholder="e.g. Lecture 04 — A* Search & Admissibility"
              className="w-full px-3 py-2 min-h-[40px] bg-canvas border border-line rounded-lg text-sm"
            />
          </div>

          <div>
            <label htmlFor="mat-topic" className="block text-xs font-medium text-ink mb-1">
              Topic Tag (optional)
            </label>
            <select
              id="mat-topic"
              value={selectedTopicId}
              onChange={(e) => setSelectedTopicId(e.target.value)}
              className="w-full px-3 py-2 min-h-[40px] bg-canvas border border-line rounded-lg text-sm"
            >
              <option value="">All Topics in Course</option>
              {topics.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {locale === 'bn' ? tp.titleBn : tp.titleEn}
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 rounded-xl border border-dashed border-burgundy/45 bg-parchment-card/40 space-y-2.5">
            <label htmlFor="mat-file" className="block text-xs font-semibold text-ink">
              {locale === 'bn' ? 'PDF বা নোটের ছবি বেছে নিন' : 'Drop or Choose Course File (PDF / Image)'}
            </label>
            <input
              ref={fileInputRef}
              id="mat-file"
              type="file"
              accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] ?? null);
                setFeedback(null);
              }}
              className="w-full text-xs text-ink file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-line file:bg-surface file:text-xs file:font-medium file:text-ink cursor-pointer"
            />
            {selectedFile && (
              <div className="text-[11px] text-burgundy font-mono tabular-nums-data">
                Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
              </div>
            )}
          </div>

          {/* Step-by-step live extraction pipeline indicators */}
          <div className="p-3.5 rounded-xl bg-canvas border border-line space-y-1.5 text-xs">
            <div className="font-semibold text-ink mb-1">
              {busyAction === 'upload'
                ? locale === 'bn'
                  ? 'সার্ভার প্রসেসিং চলছে...'
                  : 'Processing Material...'
                : locale === 'bn'
                  ? 'নলেজ ভল্ট পাইপলাইন'
                  : 'Knowledge Vault Pipeline'}
            </div>
            {[
              {
                label: locale === 'bn' ? 'প্রাইভেট স্টোরেজ ও SHA-256 যাচাই' : 'Private Storage & SHA-256 Checksum',
                done: busyAction === 'upload' || materials.length > 0,
              },
              {
                label: locale === 'bn' ? 'পৃষ্ঠাভিত্তিক টেক্সট এক্সট্রাকশন' : 'Page-Aware Text & OCR Extraction',
                done: materials.some((m) => m.processingStatus === 'ready'),
              },
              {
                label: locale === 'bn' ? 'AI প্রশ্ন তৈরির জন্য প্রস্তুত' : 'Indexed & Ready for Source A Questions',
                done: materials.some((m) => m.processingStatus === 'ready'),
              },
            ].map((step, idx) => (
              <div key={idx} className="flex items-center gap-2 text-muted">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    step.done ? 'text-emerald-700' : 'text-line'
                  }`}
                  aria-hidden="true"
                />
                <span className={step.done ? 'text-ink' : 'text-muted'}>{step.label}</span>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={!selectedCourseId || !selectedFile || busyAction === 'upload'}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium bg-burgundy text-surface rounded-xl hover:bg-burgundy-deep transition-colors disabled:opacity-50 cursor-pointer"
          >
            <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {busyAction === 'upload'
                ? 'Uploading & Extracting Pages...'
                : 'Upload & Extract Chunks'}
            </span>
          </button>

          {feedback && (
            <div
              role="status"
              className={`flex items-start gap-2 text-xs font-medium ${
                feedback.type === 'error' ? 'text-burgundy' : 'text-ink'
              }`}
            >
              {feedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </form>

        {/* Uploaded Materials & Chunk Provenance Inspector */}
        <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
            <h3 className="font-display-serif text-xl font-semibold text-ink">
              Course Vault ({materials.length})
            </h3>
            <span className="text-xs text-muted">Private Bucket · SHA-256 Verified</span>
          </div>

          {materials.length === 0 ? (
            <p className="text-sm text-muted py-6">
              No course materials uploaded for this course yet. Upload a PDF lecture note or diagram
              image to enable Source A grounded question generation.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {materials.map((mat) => (
                <div key={mat.id} className="py-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-ink">{mat.title}</div>
                      <div className="text-xs text-muted tabular-nums-data">
                        {mat.mimeType.replace('application/', '').replace('image/', '')} ·{' '}
                        {(mat.byteSize / 1024).toFixed(1)} KB · Status:{' '}
                        <strong
                          className={
                            mat.processingStatus === 'ready' ? 'text-ink' : 'text-burgundy'
                          }
                        >
                          {mat.processingStatus}
                        </strong>
                        {mat.pageCount ? ` · ${mat.pageCount} page(s)` : ''} · SHA:{' '}
                        <span className="font-mono">{mat.sha256Checksum.slice(0, 10)}</span>
                      </div>
                      {mat.errorMessage && (
                        <div className="text-xs text-burgundy">{mat.errorMessage}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {mat.processingStatus === 'ready' && (
                        <button
                          type="button"
                          onClick={() => handleInspectChunks(mat.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-line bg-canvas rounded-lg hover:border-burgundy cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{inspectedMaterialId === mat.id ? 'Hide Chunks' : 'Chunks'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSignedPreview(mat.id)}
                        disabled={busyAction === `preview:${mat.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-line bg-canvas rounded-lg hover:border-burgundy cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>60s Preview</span>
                      </button>

                      {(mat.processingStatus === 'failed' || mat.processingStatus === 'uploaded') && (
                        <button
                          type="button"
                          onClick={() => handleRetryExtraction(mat.id)}
                          disabled={busyAction === `retry:${mat.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-parchment-card border border-line rounded-lg hover:border-burgundy cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}

                      {confirmDeleteId === mat.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(mat.id)}
                            disabled={busyAction === `delete:${mat.id}`}
                            className="px-2.5 py-1.5 text-xs font-medium bg-burgundy text-surface rounded-lg cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 text-xs text-muted hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${mat.title}`}
                          onClick={() => setConfirmDeleteId(mat.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-muted hover:text-burgundy border border-line rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {signedPreview?.materialId === mat.id && (
                    <div className="p-3 rounded-lg bg-parchment-card border border-line text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="text-ink">
                        Short-lived private signed URL issued (valid {signedPreview.expiresIn}s):
                      </span>
                      <a
                        href={signedPreview.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-burgundy underline"
                      >
                        Open Private File
                      </a>
                    </div>
                  )}

                  {inspectedMaterialId === mat.id && (
                    <div className="bg-canvas border border-line rounded-lg p-3 space-y-2 max-h-64 overflow-y-auto">
                      {chunks.length === 0 ? (
                        <p className="text-xs text-muted">No chunks stored.</p>
                      ) : (
                        chunks.map((c) => (
                          <div key={c.id} className="text-xs border-b border-line/60 pb-2 last:border-none">
                            <div className="font-mono text-burgundy mb-0.5">
                              Page {c.pageNumber} · Chunk #{c.chunkIndex + 1}
                              {c.ocrConfidence !== null
                                ? ` · Confidence ${(c.ocrConfidence * 100).toFixed(0)}%`
                                : ''}
                            </div>
                            <p className="text-ink leading-relaxed whitespace-pre-wrap">
                              {c.contentText}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
