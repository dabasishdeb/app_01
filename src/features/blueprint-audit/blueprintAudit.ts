import type { QuestionBankItem } from '../../services/questionBankRepository';
import type { TopicRecord } from '../../services/vaultRepository';

export interface BlueprintTopicCell {
  topicId: string;
  topicTitleEn: string;
  topicTitleBn: string;
  totalQuestions: number;
  approvedCount: number;
  draftCount: number;
  easyApproved: number;
  normalApproved: number;
  hardApproved: number;
  sourceAApproved: number;
  sourceBApproved: number;
  sourceCApproved: number;
  coverageHealth: 'strong' | 'partial' | 'missing_approved';
}

export interface BlueprintAuditSummary {
  courseId: string;
  totalTopics: number;
  coveredTopics: number;
  gapTopics: number;
  totalApproved: number;
  totalDrafts: number;
  balanceScorePercent: number;
  cells: BlueprintTopicCell[];
}

export function computeBlueprintAudit(
  courseId: string,
  topics: TopicRecord[],
  questions: QuestionBankItem[],
): BlueprintAuditSummary {
  const cells: BlueprintTopicCell[] = topics.map((topic) => {
    const topicQuestions = questions.filter((q) => q.topicId === topic.id && !q.isArchived);
    const approved = topicQuestions.filter((q) => q.approvalStatus === 'approved');
    const drafts = topicQuestions.filter((q) => q.approvalStatus === 'draft');

    const easyApproved = approved.filter((q) => q.difficulty === 'easy').length;
    const normalApproved = approved.filter((q) => q.difficulty === 'normal').length;
    const hardApproved = approved.filter((q) => q.difficulty === 'hard').length;

    const sourceAApproved = approved.filter((q) => q.origin === 'course_material_ai').length;
    const sourceBApproved = approved.filter((q) => q.origin === 'online_resource_ai').length;
    const sourceCApproved = approved.filter((q) => q.origin === 'teacher_authored').length;

    const difficultyBandsPresent = [easyApproved, normalApproved, hardApproved].filter(
      (n) => n > 0,
    ).length;

    const coverageHealth: BlueprintTopicCell['coverageHealth'] =
      approved.length === 0
        ? 'missing_approved'
        : approved.length >= 3 && difficultyBandsPresent >= 2
          ? 'strong'
          : 'partial';

    return {
      topicId: topic.id,
      topicTitleEn: topic.titleEn,
      topicTitleBn: topic.titleBn,
      totalQuestions: topicQuestions.length,
      approvedCount: approved.length,
      draftCount: drafts.length,
      easyApproved,
      normalApproved,
      hardApproved,
      sourceAApproved,
      sourceBApproved,
      sourceCApproved,
      coverageHealth,
    };
  });

  const coveredTopics = cells.filter((c) => c.approvedCount > 0).length;
  const gapTopics = cells.filter((c) => c.approvedCount === 0).length;
  const totalApproved = cells.reduce((s, c) => s + c.approvedCount, 0);
  const totalDrafts = cells.reduce((s, c) => s + c.draftCount, 0);
  const strongTopics = cells.filter((c) => c.coverageHealth === 'strong').length;
  const balanceScorePercent =
    topics.length > 0 ? Math.round(((coveredTopics * 0.6 + strongTopics * 0.4) / topics.length) * 100) : 0;

  return {
    courseId,
    totalTopics: topics.length,
    coveredTopics,
    gapTopics,
    totalApproved,
    totalDrafts,
    balanceScorePercent,
    cells,
  };
}
