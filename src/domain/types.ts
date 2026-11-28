export type Locale = 'en' | 'bn';

export type PortalEntry = 'welcome' | 'student' | 'teacher_admin';

export type UserRole = 'student' | 'teacher' | 'platform_admin';

export type QuestionOrigin =
  | 'course_material_ai'
  | 'online_resource_ai'
  | 'teacher_authored';

export type ApprovalStatus = 'draft' | 'pending_review' | 'approved' | 'archived';

export type AssignmentSource = 'teacher_pinned' | 'random';

export type VivaPresetId =
  | 'topic_practice'
  | 'mock_viva'
  | 'rapid_fire'
  | 'teach_back'
  | 'real_world_transfer';

export type VivaMode = 'practice' | 'exam';

export type InputModality = 'text' | 'voice' | 'text_and_voice';

export type DifficultyLevel = 'easy' | 'normal' | 'hard';

export type SessionStatus =
  | 'LOBBY'
  | 'QUESTION_PRESENTED'
  | 'TTS_SPEAKING'
  | 'ANSWERING'
  | 'EVALUATING'
  | 'FOLLOW_UP_OR_NEXT'
  | 'COMPLETED'
  | 'TIMED_OUT'
  | 'TERMINATED'
  | 'INTERRUPTED';

export type VivaIntent =
  | 'ANSWER'
  | 'REPEAT'
  | 'SIMPLIFY'
  | 'BREAKDOWN'
  | 'CLARIFY'
  | 'HINT'
  | 'DIRECT_ANSWER_REQUEST'
  | 'UNSURE'
  | 'OFF_TOPIC'
  | 'COUNTER_QUESTION'
  | 'CONFIRMATION'
  | 'EMPTY'
  | 'UNCLEAR';

export type EvaluationClassification =
  | 'Correct'
  | 'Partially Correct'
  | 'Incorrect'
  | 'Incomplete'
  | 'Irrelevant'
  | 'Unclear';

export interface CourseCatalogItem {
  id: string;
  code: string;
  titleEn: string;
  titleBn: string;
  topics: { id: string; labelEn: string; labelBn: string }[];
}

export interface IndividualVivaConfig {
  preset: VivaPresetId;
  courseId: string;
  selectedTopicIds: string[];
  mode: VivaMode;
  modality: InputModality;
  difficulty: DifficultyLevel;
  questionCount: number;
  secondsPerQuestion: number;
  enabledSources: QuestionOrigin[];
  language: Locale;
}

export interface StudentVisibleQuestion {
  id: string;
  version: number;
  origin: QuestionOrigin;
  assignmentSource: AssignmentSource;
  courseId: string;
  topicId: string;
  difficulty: DifficultyLevel;
  /**
   * TQ-01: Must be displayed and spoken verbatim when assignmentSource === 'teacher_pinned'
   * or origin === 'teacher_authored'. Never auto-translate.
   */
  studentVisiblePrompt: string;
  neverAutoTranslate: boolean;
  maxMarks: number;
  durationSeconds: number;
  sourceLabel?: string;
}

export interface TeacherPrivateRubric {
  questionId: string;
  version: number;
  referenceAnswer: string;
  expectedConcepts: string[];
  markingRubric: string;
  followUpGuidance: string;
  examinerNotes: string;
}

export interface CampaignCapacityInput {
  participantCount: number;
  mainQuestionsPerStudent: number;
  maxFollowUpsPerStudent: number;
  pinnedQuestionCount: number;
  eligibleApprovedPoolSize: number;
}

export interface CampaignCapacityReport {
  requiredMainSlots: number;
  requiredFollowUpSlots: number;
  totalUniqueDemand: number;
  availablePoolSize: number;
  shortfall: number;
  canPublish: boolean;
}

export interface PeasSensors {
  studentInputText: string;
  inputSource: 'text' | 'voice_transcript' | 'system_timer' | 'lifecycle';
  intentSignal: VivaIntent;
  mode: VivaMode;
  remainingSeconds: number;
  isOnline: boolean;
  visibilityState: 'visible' | 'hidden';
  followUpsUsed: number;
  maxFollowUps: number;
  currentDifficulty: DifficultyLevel;
  allowedDifficultyRange: DifficultyLevel[];
}

export interface PeasBeliefState {
  sessionId: string;
  status: SessionStatus;
  currentQuestionIndex: number;
  totalMainQuestions: number;
  lastScoreRatio: number | null;
  topicMasterySignals: Record<string, number[]>;
  isPinnedQuestion: boolean;
}

export type PeasActionType =
  | 'DELIVER_VERBATIM_PROMPT'
  | 'REPEAT_VERBATIM_QUESTION'
  | 'PROVIDE_SAFE_CLARIFICATION'
  | 'PROVIDE_PRACTICE_HINT'
  | 'REDIRECT_OFF_TOPIC'
  | 'RUN_SEMANTIC_EVALUATION'
  | 'ASK_UNIQUE_FOLLOW_UP'
  | 'ADVANCE_TO_NEXT_QUESTION'
  | 'COMPLETE_SESSION'
  | 'LOCK_ON_TIMEOUT'
  | 'BLOCK_OFFLINE';

export interface PeasCycleRecord {
  cycleId: string;
  timestampIso: string;
  sensors: PeasSensors;
  perceivedIntent: VivaIntent;
  selectedAction: PeasActionType;
  nextStatus: SessionStatus;
  policyChecksPassed: string[];
  performanceTelemetry: {
    decisionLatencyMs: number;
    preservedVerbatimRule: boolean;
    preventedHintLeakInExam: boolean;
    onlineVerified: boolean;
  };
}
