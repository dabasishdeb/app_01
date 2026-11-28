import type {
  PeasActionType,
  PeasBeliefState,
  PeasCycleRecord,
  PeasSensors,
  SessionStatus,
} from '../types.ts';
import { transitionSessionState } from '../viva/sessionStateMachine.ts';

export function createInitialPeasBelief(
  sessionId: string,
  totalMainQuestions: number,
  isPinnedQuestion: boolean,
): PeasBeliefState {
  return {
    sessionId,
    status: 'ANSWERING',
    currentQuestionIndex: 0,
    totalMainQuestions,
    lastScoreRatio: null,
    topicMasterySignals: {},
    isPinnedQuestion,
  };
}

export function executePeasStep(
  belief: PeasBeliefState,
  sensors: PeasSensors,
): { nextBelief: PeasBeliefState; record: PeasCycleRecord } {
  const start = Date.now();
  const policyChecksPassed: string[] = [];

  // 1. Online-only enforcement (ONLINE-01)
  if (!sensors.isOnline) {
    return {
      nextBelief: { ...belief, status: 'INTERRUPTED' },
      record: {
        cycleId: `peas-${start}`,
        timestampIso: new Date(start).toISOString(),
        sensors,
        perceivedIntent: sensors.intentSignal,
        selectedAction: 'BLOCK_OFFLINE',
        nextStatus: 'INTERRUPTED',
        policyChecksPassed: ['ONLINE_ONLY_BLOCK_ENFORCED'],
        performanceTelemetry: {
          decisionLatencyMs: Math.max(1, Date.now() - start),
          preservedVerbatimRule: true,
          preventedHintLeakInExam: true,
          onlineVerified: false,
        },
      },
    };
  }
  policyChecksPassed.push('ONLINE_CONNECTIVITY_VERIFIED');

  // 2. Server-authoritative timer expiry
  if (sensors.remainingSeconds <= 0) {
    const nextStatus: SessionStatus =
      belief.status === 'TIMED_OUT'
        ? 'TIMED_OUT'
        : transitionSessionState(belief.status, 'TIMED_OUT');
    return {
      nextBelief: { ...belief, status: nextStatus },
      record: {
        cycleId: `peas-${start}`,
        timestampIso: new Date(start).toISOString(),
        sensors,
        perceivedIntent: sensors.intentSignal,
        selectedAction: 'LOCK_ON_TIMEOUT',
        nextStatus,
        policyChecksPassed: [...policyChecksPassed, 'SERVER_DEADLINE_LOCK'],
        performanceTelemetry: {
          decisionLatencyMs: Math.max(1, Date.now() - start),
          preservedVerbatimRule: true,
          preventedHintLeakInExam: true,
          onlineVerified: true,
        },
      },
    };
  }

  let selectedAction: PeasActionType = 'RUN_SEMANTIC_EVALUATION';
  let nextStatus: SessionStatus = belief.status;
  let preventedHintLeakInExam = true;

  switch (sensors.intentSignal) {
    case 'REPEAT':
      selectedAction = 'REPEAT_VERBATIM_QUESTION';
      policyChecksPassed.push('TQ01_VERBATIM_REPEAT_NO_ADVANCE');
      break;
    case 'CLARIFY':
    case 'SIMPLIFY':
    case 'BREAKDOWN':
      selectedAction = 'PROVIDE_SAFE_CLARIFICATION';
      policyChecksPassed.push('NON_SCORED_CLARIFICATION_NO_RUBRIC_LEAK');
      break;
    case 'HINT':
    case 'DIRECT_ANSWER_REQUEST':
      if (sensors.mode === 'exam') {
        selectedAction = 'PROVIDE_SAFE_CLARIFICATION';
        preventedHintLeakInExam = true;
        policyChecksPassed.push('EXAM_HINT_BLOCKED');
      } else {
        selectedAction = 'PROVIDE_PRACTICE_HINT';
        policyChecksPassed.push('PRACTICE_HINT_PERMITTED');
      }
      break;
    case 'OFF_TOPIC':
      selectedAction = 'REDIRECT_OFF_TOPIC';
      policyChecksPassed.push('OFF_TOPIC_REDIRECT_NO_MARKS');
      break;
    case 'EMPTY':
    case 'UNCLEAR':
      selectedAction = 'PROVIDE_SAFE_CLARIFICATION';
      policyChecksPassed.push('AMBIGUOUS_INPUT_REQUESTS_CLARIFICATION');
      break;
    case 'ANSWER':
    case 'UNSURE':
    case 'COUNTER_QUESTION':
    case 'CONFIRMATION':
    default:
      selectedAction = 'RUN_SEMANTIC_EVALUATION';
      nextStatus = transitionSessionState(belief.status, 'EVALUATING');
      policyChecksPassed.push('SEMANTIC_EVALUATION_WITH_BOUNDED_SCORE');
      break;
  }

  return {
    nextBelief: { ...belief, status: nextStatus },
    record: {
      cycleId: `peas-${start}`,
      timestampIso: new Date(start).toISOString(),
      sensors,
      perceivedIntent: sensors.intentSignal,
      selectedAction,
      nextStatus,
      policyChecksPassed,
      performanceTelemetry: {
        decisionLatencyMs: Math.max(1, Date.now() - start),
        preservedVerbatimRule: true,
        preventedHintLeakInExam,
        onlineVerified: true,
      },
    },
  };
}
