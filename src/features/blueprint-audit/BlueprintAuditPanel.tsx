import { AlertTriangle, CheckCircle2, Layers } from 'lucide-react';
import type { Locale } from '../../domain/types';
import type { QuestionBankItem } from '../../services/questionBankRepository';
import type { TopicRecord } from '../../services/vaultRepository';
import { computeBlueprintAudit } from './blueprintAudit';

interface BlueprintAuditPanelProps {
  courseId: string;
  topics: TopicRecord[];
  questions: QuestionBankItem[];
  locale: Locale;
  onJumpToAuthorTopic?: (topicId: string) => void;
}

export function BlueprintAuditPanel({
  courseId,
  topics,
  questions,
  locale,
  onJumpToAuthorTopic,
}: BlueprintAuditPanelProps) {
  const audit = computeBlueprintAudit(courseId, topics, questions);

  return (
    <section className="bg-surface border border-line rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-burgundy">DIF-06 · Curriculum Blueprint Audit</div>
          <h3 className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
            <Layers className="w-5 h-5 text-burgundy shrink-0" aria-hidden="true" />
            <span>
              {locale === 'bn'
                ? 'কোর্স টপিক ও কঠিনতার স্তর কভারেজ ম্যাট্রিক্স'
                : 'Topic × Difficulty × Source Coverage Matrix'}
            </span>
          </h3>
          <p className="text-xs text-muted">
            {locale === 'bn'
              ? 'ক্যাম্পেইন প্রকাশের আগে প্রতিটি টপিকে অনুমোদিত প্রশ্ন ও সহজ/মাঝারি/কঠিন ভারসাম্য যাচাই করুন।'
              : 'Audit approved question readiness across every syllabus topic, difficulty tier, and question source before publishing campaigns.'}
          </p>
        </div>

        <div className="text-right font-mono tabular-nums-data">
          <div className="text-[11px] text-muted">Blueprint Balance</div>
          <div className="text-2xl font-semibold text-burgundy">{audit.balanceScorePercent}%</div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-canvas border border-line">
          <div className="text-muted">Topics Covered</div>
          <div className="font-mono text-lg font-semibold text-ink tabular-nums-data">
            {audit.coveredTopics} / {audit.totalTopics}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-rose-card/60 border border-line">
          <div className="text-burgundy">Blind-Spot Topics (0 Approved)</div>
          <div className="font-mono text-lg font-semibold text-burgundy tabular-nums-data">
            {audit.gapTopics}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-sage-card/60 border border-line">
          <div className="text-ink">Total Approved Pool</div>
          <div className="font-mono text-lg font-semibold text-ink tabular-nums-data">
            {audit.totalApproved}
          </div>
        </div>
        <div className="p-3.5 rounded-lg bg-canvas border border-line">
          <div className="text-muted">Pending Drafts</div>
          <div className="font-mono text-lg font-semibold text-ink tabular-nums-data">
            {audit.totalDrafts}
          </div>
        </div>
      </div>

      {audit.cells.length === 0 ? (
        <div className="p-5 rounded-lg bg-canvas border border-line text-xs text-muted">
          No syllabus topics created for this course yet. Add topics in Course Vault first.
        </div>
      ) : (
        <div className="overflow-x-auto border border-line rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-parchment-card/70 text-ink border-b border-line">
              <tr>
                <th className="py-2.5 px-3.5 font-semibold">Topic</th>
                <th className="py-2.5 px-3 font-semibold text-center">Approved</th>
                <th className="py-2.5 px-3 font-semibold text-center">Drafts</th>
                <th className="py-2.5 px-3 font-semibold text-center">Easy / Norm / Hard</th>
                <th className="py-2.5 px-3 font-semibold text-center">Sources A / B / C</th>
                <th className="py-2.5 px-3 font-semibold">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-canvas">
              {audit.cells.map((cell) => (
                <tr key={cell.topicId}>
                  <td className="py-2.5 px-3.5 font-medium text-ink">
                    {locale === 'bn' ? cell.topicTitleBn : cell.topicTitleEn}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums-data font-semibold">
                    {cell.approvedCount}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums-data text-muted">
                    {cell.draftCount}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums-data">
                    {cell.easyApproved} / {cell.normalApproved} / {cell.hardApproved}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums-data text-muted">
                    {cell.sourceAApproved} / {cell.sourceBApproved} / {cell.sourceCApproved}
                  </td>
                  <td className="py-2.5 px-3">
                    {cell.coverageHealth === 'strong' ? (
                      <span className="inline-flex items-center gap-1 text-ink font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
                        <span>Balanced</span>
                      </span>
                    ) : cell.coverageHealth === 'partial' ? (
                      <span className="text-muted">Needs more depth</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-burgundy font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Gap</span>
                        </span>
                        {onJumpToAuthorTopic && (
                          <button
                            type="button"
                            onClick={() => onJumpToAuthorTopic(cell.topicId)}
                            className="underline text-burgundy cursor-pointer"
                          >
                            Author
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
