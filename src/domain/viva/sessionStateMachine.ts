import type {
  CampaignCapacityInput,
  CampaignCapacityReport,
  CourseCatalogItem,
  IndividualVivaConfig,
  SessionStatus,
  VivaPresetId,
} from '../types.ts';

export const STARTER_COURSE_CATALOG: CourseCatalogItem[] = [
  {
    id: 'cse-ai',
    code: 'CSE 4101',
    titleEn: 'Artificial Intelligence',
    titleBn: 'কৃত্রিম বুদ্ধিমত্তা (AI)',
    topics: [
      { id: 'peas', labelEn: 'Intelligent Agents & PEAS', labelBn: 'ইন্টেলিজেন্ট এজেন্ট ও PEAS' },
      { id: 'search', labelEn: 'Heuristic Search & A*', labelBn: 'হিউরিস্টিক সার্চ ও A*' },
      { id: 'csp', labelEn: 'Constraint Satisfaction', labelBn: 'কনস্ট্রেইন্ট স্যাটিসফ্যাকশন' },
      { id: 'logic', labelEn: 'First-Order Logic & Inference', labelBn: 'ফার্স্ট-অর্ডার লজিক ও ইনফারেন্স' },
      { id: 'ml', labelEn: 'Supervised & Probabilistic ML', labelBn: 'সুপারভাইজড ও প্রোবাবিলিস্টিক ML' },
    ],
  },
  {
    id: 'cse-os',
    code: 'CSE 3201',
    titleEn: 'Operating Systems',
    titleBn: 'অপারেটিং সিস্টেমস',
    topics: [
      { id: 'process', labelEn: 'Process & Thread Management', labelBn: 'প্রসেস ও থ্রেড ম্যানেজমেন্ট' },
      { id: 'scheduling', labelEn: 'CPU Scheduling', labelBn: 'CPU শিডিউলিং' },
      { id: 'deadlock', labelEn: 'Deadlock Handling', labelBn: 'ডেডলক হ্যান্ডলিং' },
      { id: 'memory', labelEn: 'Paging & Virtual Memory', labelBn: 'পেজিং ও ভার্চুয়াল মেমোরি' },
    ],
  },
  {
    id: 'cse-dsa',
    code: 'CSE 2101',
    titleEn: 'Data Structures & Algorithms',
    titleBn: 'ডাটা স্ট্রাকচার ও অ্যালগরিদম',
    topics: [
      { id: 'trees', labelEn: 'Balanced Trees & Heaps', labelBn: 'ব্যালেন্সড ট্রি ও হিপ' },
      { id: 'graphs', labelEn: 'Shortest Paths & MST', labelBn: 'শর্টেস্ট পাথ ও MST' },
      { id: 'dp', labelEn: 'Dynamic Programming', labelBn: 'ডায়নামিক প্রোগ্রামিং' },
    ],
  },
  {
    id: 'cse-dbms',
    code: 'CSE 3103',
    titleEn: 'Database Management Systems',
    titleBn: 'ডাটাবেজ ম্যানেজমেন্ট সিস্টেমস',
    topics: [
      { id: 'norm', labelEn: 'Normalization & Keys', labelBn: 'নরমালাইজেশন ও কী' },
      { id: 'acid', labelEn: 'Transactions & ACID', labelBn: 'ট্রানজ্যাকশন ও ACID' },
      { id: 'indexing', labelEn: 'B+ Trees & Indexing', labelBn: 'B+ ট্রি ও ইনডেক্সিং' },
    ],
  },
];

export const VIVA_PRESETS: Record<
  VivaPresetId,
  Pick<IndividualVivaConfig, 'mode' | 'questionCount' | 'secondsPerQuestion' | 'difficulty' | 'modality'>
> = {
  topic_practice: {
    mode: 'practice',
    questionCount: 5,
    secondsPerQuestion: 180,
    difficulty: 'normal',
    modality: 'text_and_voice',
  },
  mock_viva: {
    mode: 'exam',
    questionCount: 8,
    secondsPerQuestion: 120,
    difficulty: 'normal',
    modality: 'text_and_voice',
  },
  rapid_fire: {
    mode: 'practice',
    questionCount: 10,
    secondsPerQuestion: 45,
    difficulty: 'hard',
    modality: 'text',
  },
  teach_back: {
    mode: 'practice',
    questionCount: 4,
    secondsPerQuestion: 240,
    difficulty: 'normal',
    modality: 'text_and_voice',
  },
  real_world_transfer: {
    mode: 'practice',
    questionCount: 5,
    secondsPerQuestion: 210,
    difficulty: 'hard',
    modality: 'text_and_voice',
  },
};

const ALLOWED_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  LOBBY: ['QUESTION_PRESENTED', 'INTERRUPTED', 'TERMINATED'],
  QUESTION_PRESENTED: ['TTS_SPEAKING', 'ANSWERING', 'TIMED_OUT', 'INTERRUPTED', 'TERMINATED'],
  TTS_SPEAKING: ['ANSWERING', 'TIMED_OUT', 'INTERRUPTED', 'TERMINATED'],
  ANSWERING: ['EVALUATING', 'TIMED_OUT', 'INTERRUPTED', 'TERMINATED'],
  EVALUATING: ['FOLLOW_UP_OR_NEXT', 'COMPLETED', 'INTERRUPTED', 'TERMINATED'],
  FOLLOW_UP_OR_NEXT: ['QUESTION_PRESENTED', 'COMPLETED', 'TIMED_OUT', 'INTERRUPTED', 'TERMINATED'],
  COMPLETED: [],
  TIMED_OUT: ['FOLLOW_UP_OR_NEXT', 'COMPLETED', 'INTERRUPTED'],
  TERMINATED: [],
  INTERRUPTED: ['QUESTION_PRESENTED', 'ANSWERING', 'TIMED_OUT', 'TERMINATED'],
};

export function canTransitionSessionState(from: SessionStatus, to: SessionStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function transitionSessionState(from: SessionStatus, to: SessionStatus): SessionStatus {
  if (!canTransitionSessionState(from, to)) {
    throw new Error(`Invalid Viva session transition: ${from} -> ${to}`);
  }
  return to;
}

export function clampScore(rawScore: number, maxScore: number): number {
  if (!Number.isFinite(rawScore) || !Number.isFinite(maxScore) || maxScore <= 0) {
    return 0;
  }
  return Math.min(maxScore, Math.max(0, Math.round(rawScore * 100) / 100));
}

export function canResumeSession(
  status: SessionStatus,
  serverNowMs: number,
  deadlineMs: number | null,
  allowGraceResume: boolean,
): boolean {
  if (status === 'COMPLETED' || status === 'TERMINATED') {
    return false;
  }
  if (status === 'TIMED_OUT') {
    return false;
  }
  if (deadlineMs !== null && serverNowMs > deadlineMs) {
    return allowGraceResume;
  }
  return true;
}

export function validateVivaConfig(config: IndividualVivaConfig): string[] {
  const errors: string[] = [];
  if (!config.courseId) errors.push('course_required');
  if (config.selectedTopicIds.length === 0) errors.push('topics_required');
  if (config.questionCount < 1 || config.questionCount > 25) errors.push('question_count_range');
  if (config.secondsPerQuestion < 20 || config.secondsPerQuestion > 600) errors.push('timer_range');
  if (config.enabledSources.length === 0) errors.push('source_required');
  return errors;
}

export function computePoolDemand(input: CampaignCapacityInput): CampaignCapacityReport {
  const participants = Math.max(0, Math.floor(input.participantCount));
  const mainPerStudent = Math.max(1, Math.floor(input.mainQuestionsPerStudent));
  const followUpsPerStudent = Math.max(0, Math.floor(input.maxFollowUpsPerStudent));
  const pinned = Math.max(0, Math.floor(input.pinnedQuestionCount));
  const pool = Math.max(0, Math.floor(input.eligibleApprovedPoolSize));

  const requiredMainSlots = participants * mainPerStudent;
  const requiredFollowUpSlots = participants * followUpsPerStudent;
  const totalUniqueDemand = requiredMainSlots + requiredFollowUpSlots;

  // Pinned questions must not exceed configured main slots and count toward total pool demand
  const validPinnedCeiling = pinned <= requiredMainSlots;
  const shortfall = Math.max(0, totalUniqueDemand - pool);

  return {
    requiredMainSlots,
    requiredFollowUpSlots,
    totalUniqueDemand,
    availablePoolSize: pool,
    shortfall,
    canPublish: participants > 0 && validPinnedCeiling && shortfall === 0,
  };
}
