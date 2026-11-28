import type { DifficultyLevel, InputModality, Locale, QuestionOrigin } from '../types';

export type CampaignStatus =
  | 'draft'
  | 'published'
  | 'active'
  | 'paused'
  | 'closed'
  | 'expired'
  | 'revoked';

export interface CampaignDraftInput {
  courseId: string;
  title: string;
  mainQuestionCount: number;
  maxFollowupsPerQuestion: number;
  secondsPerQuestion: number;
  maxParticipants: number;
  allowedSources: QuestionOrigin[];
  difficulty: DifficultyLevel;
  language: Locale;
  modality: InputModality;
  startsAt?: string | null;
  registrationDeadline?: string | null;
  expiresAt?: string | null;
}

const ALLOWED_CAMPAIGN_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ['published', 'active', 'revoked'],
  published: ['active', 'paused', 'closed', 'revoked'],
  active: ['paused', 'closed', 'expired', 'revoked'],
  paused: ['active', 'closed', 'revoked'],
  closed: [],
  expired: [],
  revoked: [],
};

export function canTransitionCampaignStatus(
  from: CampaignStatus,
  to: CampaignStatus,
): boolean {
  return ALLOWED_CAMPAIGN_TRANSITIONS[from].includes(to);
}

export function extractCampaignToken(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match full URL or path like https://app.example/join/CMP-ABCDEF123456
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    try {
      const parsed = trimmed.startsWith('/')
        ? new URL(trimmed, 'https://placeholder.local')
        : new URL(trimmed);
      const pathMatch = parsed.pathname.match(/\/join\/([A-Za-z0-9_-]{4,64})/);
      if (pathMatch?.[1]) return pathMatch[1].toUpperCase();
      const queryToken = parsed.searchParams.get('campaign');
      if (queryToken && /^[A-Za-z0-9_-]{4,64}$/.test(queryToken.trim())) {
        return queryToken.trim().toUpperCase();
      }
      return null;
    } catch {
      return null;
    }
  }

  // Raw token match
  if (/^[A-Za-z0-9_-]{4,64}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return null;
}

export function buildCampaignJoinUrl(origin: string, shareToken: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/join/${encodeURIComponent(shareToken)}`;
}

export function validateCampaignDraft(input: CampaignDraftInput): string[] {
  const errors: string[] = [];
  if (!input.courseId) errors.push('course_required');
  if (input.title.trim().length < 3) errors.push('title_min_3');
  if (input.mainQuestionCount < 1 || input.mainQuestionCount > 30) errors.push('main_count_range');
  if (input.maxFollowupsPerQuestion < 0 || input.maxFollowupsPerQuestion > 5) {
    errors.push('followups_range');
  }
  if (input.secondsPerQuestion < 20 || input.secondsPerQuestion > 600) {
    errors.push('timer_range');
  }
  if (input.maxParticipants < 1) errors.push('participants_min_1');
  if (input.allowedSources.length === 0) errors.push('sources_required');

  if (input.registrationDeadline && input.expiresAt) {
    const dl = Date.parse(input.registrationDeadline);
    const exp = Date.parse(input.expiresAt);
    if (Number.isFinite(dl) && Number.isFinite(exp) && dl > exp) {
      errors.push('deadline_after_expiry');
    }
  }
  return errors;
}
