import type { VivaPresetId } from '../../../domain/types.ts';

export interface VivaModePresetDescriptor {
  id: VivaPresetId;
  titleEn: string;
  titleBn: string;
  taglineEn: string;
  taglineBn: string;
  pedagogyInstruction: string;
  isDifferentiatorMode: boolean;
}

export const VIVA_MODE_DESCRIPTORS: Record<VivaPresetId, VivaModePresetDescriptor> = {
  topic_practice: {
    id: 'topic_practice',
    titleEn: 'Topic Practice',
    titleBn: 'টপিক প্র্যাকটিস',
    taglineEn: 'Guided topic exploration with conceptual coaching in Practice mode.',
    taglineBn: 'নির্দিষ্ট কোর্স টপিকে নির্দেশিত অনুশীলন ও প্র্যাকটিস হিন্ট।',
    pedagogyInstruction: 'Standard academic oral viva probing conceptual accuracy and clarity.',
    isDifferentiatorMode: false,
  },
  mock_viva: {
    id: 'mock_viva',
    titleEn: 'Mock Viva',
    titleBn: 'মক ভাইভা',
    taglineEn: 'Timed exam simulation with strict no-hint guardrails and follow-up probing.',
    taglineBn: 'সময়-নির্ধারিত ও কঠোর পরীক্ষা পরিবেশে অনুশীলন।',
    pedagogyInstruction: 'Formal summative oral viva probing rigorous definitions and justification.',
    isDifferentiatorMode: false,
  },
  rapid_fire: {
    id: 'rapid_fire',
    titleEn: 'Rapid Fire',
    titleBn: 'র‍্যাপিড ফায়ার',
    taglineEn: 'Short-window recall drill focusing on crisp technical precision.',
    taglineBn: 'সংক্ষিপ্ত সময়ে দ্রুত ও নির্ভুল মূল ধারণা যাচাই।',
    pedagogyInstruction: 'Concise precision oral viva focusing on core terms without rambling.',
    isDifferentiatorMode: false,
  },
  teach_back: {
    id: 'teach_back',
    titleEn: 'Teach-Back Mode (DIF-04)',
    titleBn: 'টিচ-ব্যাক মোড (DIF-04)',
    taglineEn:
      'Explain the concept as if teaching a confused junior student; AI probes gaps, analogies, and mental-model clarity.',
    taglineBn:
      'একজন নতুন শিক্ষার্থীকে বোঝানোর মতো করে ব্যাখ্যা করুন; AI আপনার বোঝানোর স্পষ্টতা ও মৌলিক ধারণা যাচাই করবে।',
    pedagogyInstruction:
      'TEACH-BACK MODE (DIF-04): The student is acting as an instructor explaining the concept clearly to a confused novice peer. Evaluate conceptual accuracy strictly against expected concepts AND reward clear mental-model step-by-step teaching. If Follow-Ups Remaining > 0, pose a realistic "confused novice question" probing any unstated intuition or gap.',
    isDifferentiatorMode: true,
  },
  real_world_transfer: {
    id: 'real_world_transfer',
    titleEn: 'Real-World Transfer Mode (DIF-04)',
    titleBn: 'রিয়েল-ওয়ার্ল্ড ট্রান্সফার মোড (DIF-04)',
    taglineEn:
      'Apply theory to production failures, engineering trade-offs, and realistic system constraints.',
    taglineBn:
      'তাত্ত্বিক জ্ঞানকে বাস্তব প্রজেক্ট, সীমাবদ্ধতা ও ইঞ্জিনিয়ারিং ট্রেড-অফে প্রয়োগ করুন।',
    pedagogyInstruction:
      'REAL-WORLD TRANSFER MODE (DIF-04): Grade conceptual mastery against expected rubric concepts while evaluating whether the student connects theory to real engineering/clinical/system trade-offs, edge cases, or failure modes. If Follow-Ups Remaining > 0, pose a concrete scenario constraint (e.g., scale limit, latency, failure edge case) testing transfer.',
    isDifferentiatorMode: true,
  },
};

export function getPedagogyInstruction(preset?: string | null): string {
  if (!preset) return VIVA_MODE_DESCRIPTORS.topic_practice.pedagogyInstruction;
  const key = preset as VivaPresetId;
  return VIVA_MODE_DESCRIPTORS[key]?.pedagogyInstruction ?? VIVA_MODE_DESCRIPTORS.topic_practice.pedagogyInstruction;
}
