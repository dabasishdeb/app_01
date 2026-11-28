import { useEffect, useState } from 'react';
import { AlertCircle, BookOpen, FileText, Lock, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  listCourseMaterials,
  listCourses,
  listTopics,
  type CourseMaterialRecord,
  type CourseRecord,
  type TopicRecord,
} from '../../services/vaultRepository';

/**
 * DIF-01: Course Knowledge Vault & Evidence Provenance Explorer.
 * Lets students view authorized course catalogs, syllabus topics, and uploaded material
 * metadata/indexing readiness without ever exposing private rubrics or raw unpublished drafts.
 */
export function KnowledgeEvidenceExplorer() {
  const { locale } = useI18n();
  const [courses, setCourses] = useState<CourseRecord[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [topics, setTopics] = useState<TopicRecord[]>([]);
  const [materials, setMaterials] = useState<CourseMaterialRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listCourses();
      if (!res.ok) {
        setError(res.error ?? 'Failed to load courses.');
        return;
      }
      if (res.data) {
        setCourses(res.data);
        if (res.data.length === 0) {
          setSelectedCourseId('');
        } else if (!res.data.some((c) => c.id === selectedCourseId)) {
          setSelectedCourseId(res.data[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  useEffect(() => {
    if (!selectedCourseId) {
      setTopics([]);
      setMaterials([]);
      return;
    }
    let active = true;
    void Promise.all([listTopics(selectedCourseId), listCourseMaterials(selectedCourseId)]).then(
      ([tRes, mRes]) => {
        if (!active) return;
        if (!tRes.ok) setError(tRes.error ?? 'Failed to load course topics.');
        else if (tRes.data) setTopics(tRes.data);
        if (!mRes.ok) setError(mRes.error ?? 'Failed to load course materials.');
        else if (mRes.data) setMaterials(mRes.data);
      },
    );
    return () => {
      active = false;
    };
  }, [selectedCourseId]);

  const activeCourse = courses.find((c) => c.id === selectedCourseId);

  return (
    <section className="space-y-6">
      <div className="bg-surface border border-line rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs font-mono text-burgundy">
              DIF-01 · Knowledge Vault & Provenance Explorer
            </div>
            <h1 className="font-display-serif text-3xl font-semibold text-ink">
              {locale === 'bn' ? 'অনুমোদিত কোর্স লাইব্রেরি ও উৎস সূচক' : 'Authorized Course Library'}
            </h1>
            <p className="text-xs text-muted leading-relaxed">
              {locale === 'bn'
                ? 'কোর্সের অনুমোদিত সিলেবাস টপিক এবং আপলোডকৃত PDF/ছবি উপকরণের পৃষ্ঠা-সূচক এখানে দেখা যাবে। ব্যক্তিগত মূল্যায়ন রুব্রিক ও প্রশ্ন ব্যাংক সার্ভার-সুরক্ষিত থাকে।'
                : 'Inspect registered courses, syllabus topics, and ready course material page counts used for grounded AI Viva evaluation. Private rubrics remain strictly server-locked.'}
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadCatalog()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium bg-canvas border border-line rounded-lg hover:border-burgundy cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-rose-card border border-burgundy/40 text-xs font-medium text-burgundy flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {courses.length === 0 ? (
          <div className="p-6 rounded-xl bg-canvas border border-line text-xs text-muted flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
            <span>
              {locale === 'bn'
                ? 'এখনো কোনো কোর্স Supabase ভল্টে নিবন্ধিত হয়নি। শিক্ষক কোর্স তৈরি করলে এখানে দেখা যাবে।'
                : 'No live courses registered in Supabase yet. Ask your instructor to create a course in the Course Vault.'}
            </span>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {courses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCourseId(c.id)}
                  className={`px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border cursor-pointer ${
                    c.id === selectedCourseId
                      ? 'bg-parchment-card border-burgundy text-burgundy'
                      : 'bg-canvas border-line text-ink hover:border-burgundy'
                  }`}
                >
                  <span className="font-mono">{c.code}</span> ·{' '}
                  {locale === 'bn' ? c.titleBn : c.titleEn}
                </button>
              ))}
            </div>

            {activeCourse && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-5 rounded-xl bg-canvas border border-line space-y-3">
                  <h2 className="font-display-serif text-lg font-semibold text-ink">
                    {locale === 'bn' ? 'সিলেবাস টপিকসমূহ' : 'Syllabus Topics'} ({topics.length})
                  </h2>
                  {topics.length === 0 ? (
                    <p className="text-xs text-muted">No topics defined for this course yet.</p>
                  ) : (
                    <ul className="divide-y divide-line text-xs">
                      {topics.map((tp, idx) => (
                        <li key={tp.id} className="py-2.5 flex items-center justify-between gap-2">
                          <span className="font-medium text-ink">
                            {idx + 1}. {locale === 'bn' ? tp.titleBn : tp.titleEn}
                          </span>
                          <span className="font-mono text-muted">{tp.slug}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="p-5 rounded-xl bg-sage-card/50 border border-line space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display-serif text-lg font-semibold text-ink flex items-center gap-2">
                      <FileText className="w-4 h-4 text-burgundy" aria-hidden="true" />
                      <span>
                        {locale === 'bn' ? 'গ্রাউন্ডেড কোর্স উপকরণ' : 'Verified Course Materials'} (
                        {materials.length})
                      </span>
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                      <Lock className="w-3 h-3 text-burgundy" aria-hidden="true" />
                      <span>Vault Isolated</span>
                    </span>
                  </div>

                  {materials.length === 0 ? (
                    <p className="text-xs text-muted">
                      {locale === 'bn'
                        ? 'এই কোর্সে এখনো কোনো উপকরণ আপলোড হয়নি বা কেবল অনুমোদিত শিক্ষকের জন্য দৃশ্যমান।'
                        : 'No course material index rows visible yet for this course.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-line text-xs">
                      {materials.map((m) => (
                        <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-medium text-ink">{m.title}</div>
                            <div className="text-muted">
                              {m.mimeType} · {m.pageCount} pages
                            </div>
                          </div>
                          <span className="font-mono text-[11px] uppercase text-burgundy">
                            {m.processingStatus}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
