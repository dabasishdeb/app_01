import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase';
import type { RepoResult } from './vaultRepository';

export interface NotificationItem {
  id: string;
  recipientId: string;
  eventType: string;
  titleKey: string;
  payload: Record<string, unknown>;
  resourceType: string | null;
  resourceId: string | null;
  dedupeKey: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPreferences {
  inAppEnabled: boolean;
  pushOptIn: boolean;
}

const SENSITIVE_NOTIFICATION_KEYS = new Set([
  'reference_answer',
  'marking_rubric',
  'expected_concepts',
  'follow_up_guidance',
  'signed_url',
  'answer_text',
  'private_rubric',
]);

export function sanitizeNotificationPayload(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!SENSITIVE_NOTIFICATION_KEYS.has(key)) {
      clean[key] = val;
    }
  }
  return clean;
}

export function formatNotificationText(
  item: NotificationItem,
  locale: 'en' | 'bn',
): { title: string; subtitle: string } {
  const p = item.payload;
  const campaignTitle = String(p.campaignTitle ?? 'Campaign');
  const studentName = String(p.studentName ?? 'Student');

  switch (item.eventType) {
    case 'INTEGRITY_TERMINATED':
      return {
        title:
          locale === 'bn'
            ? `সেশন লক: ${studentName}`
            : `Session Terminated: ${studentName}`,
        subtitle:
          locale === 'bn'
            ? `${campaignTitle} · স্ট্রাইক ${String(p.strikes ?? '')}`
            : `${campaignTitle} · Strikes: ${String(p.strikes ?? '')}`,
      };
    case 'SESSION_LOCKED_TERMINATED':
      return {
        title:
          locale === 'bn'
            ? 'ইন্টিগ্রিটি সীমায় সেশন লক হয়েছে'
            : 'Viva Session Locked by Integrity Guard',
        subtitle:
          locale === 'bn'
            ? `${campaignTitle} — আপনার শিক্ষক রিটেক অনুমোদন দিলে পুনরায় চালু হবে।`
            : `${campaignTitle} — Pending supervised retake review from your teacher.`,
      };
    case 'RETAKE_UNLOCKED':
      return {
        title:
          locale === 'bn' ? 'রিটেক অনুমোদিত হয়েছে' : 'Supervised Retake Approved',
        subtitle:
          locale === 'bn'
            ? `${campaignTitle} · রিটেক #${String(p.retakeCount ?? 1)} এখন সচল`
            : `${campaignTitle} · Retake #${String(p.retakeCount ?? 1)} unlocked`,
      };
    case 'APPEAL_SUBMITTED':
      return {
        title:
          locale === 'bn' ? 'নতুন মূল্যায়ন আপিল জমা হয়েছে' : 'New Evaluation Appeal Submitted',
        subtitle: `${campaignTitle}`,
      };
    case 'APPEAL_RESOLVED':
      return {
        title:
          locale === 'bn'
            ? `আপিল সিদ্ধান্ত: ${String(p.decision ?? '')}`
            : `Evaluation Appeal ${String(p.decision ?? 'Reviewed')}`,
        subtitle:
          p.adjustedScore !== null && p.adjustedScore !== undefined
            ? `Score updated to ${String(p.adjustedScore)} / ${String(p.maxScore ?? '')}`
            : locale === 'bn'
              ? 'শিক্ষকের রিভিউ নোট যুক্ত হয়েছে'
              : 'Instructor review notes recorded',
      };
    default:
      return {
        title: item.eventType,
        subtitle: campaignTitle,
      };
  }
}

export async function listMyNotifications(limit = 25): Promise<RepoResult<NotificationItem[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return { ok: false, error: error.message };

  return {
    ok: true,
    data: (data ?? []).map((n) => ({
      id: String(n.id),
      recipientId: String(n.recipient_id),
      eventType: String(n.event_type),
      titleKey: String(n.title_key),
      payload: sanitizeNotificationPayload(n.payload_json),
      resourceType: n.resource_type ? String(n.resource_type) : null,
      resourceId: n.resource_id ? String(n.resource_id) : null,
      dedupeKey: String(n.dedupe_key),
      readAt: n.read_at ? String(n.read_at) : null,
      createdAt: String(n.created_at),
    })),
  };
}

export async function fetchNotificationPreferences(): Promise<RepoResult<NotificationPreferences>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) return { ok: false, error: 'Not signed in.' };

  const { data, error } = await client
    .from('notification_preferences')
    .select('in_app_enabled, push_opt_in')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  return {
    ok: true,
    data: {
      inAppEnabled: data ? Boolean(data.in_app_enabled) : true,
      pushOptIn: data ? Boolean(data.push_opt_in) : false,
    },
  };
}

export async function saveNotificationPreferences(
  prefs: NotificationPreferences,
): Promise<RepoResult<NotificationPreferences>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client.rpc('update_notification_preferences', {
    p_in_app_enabled: prefs.inAppEnabled,
    p_push_opt_in: prefs.pushOptIn,
  });

  if (error) return { ok: false, error: error.message };
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    data: {
      inAppEnabled: Boolean(raw.in_app_enabled ?? prefs.inAppEnabled),
      pushOptIn: Boolean(raw.push_opt_in ?? prefs.pushOptIn),
    },
  };
}

export async function markNotificationRead(notificationId: string): Promise<RepoResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await client.rpc('mark_notification_read', {
    p_notification_id: notificationId,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function markAllNotificationsRead(): Promise<RepoResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await client.rpc('mark_all_notifications_read');
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export function subscribeMyNotificationsRealtime(
  userId: string,
  onChanged: () => void,
): () => void {
  const client = getSupabaseClient();
  if (!client || !userId) return () => {};

  const channel: RealtimeChannel = client
    .channel(`user-notifications-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${userId}`,
      },
      () => onChanged(),
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
