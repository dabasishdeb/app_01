import { apiFetch, readJsonSafe } from '../lib/apiClient';
import { getSupabaseClient } from '../lib/supabase';

export interface CourseRecord {
  id: string;
  ownerTeacherId: string;
  code: string;
  titleEn: string;
  titleBn: string;
  department: string;
  levelName: string;
  termName: string;
  isActive: boolean;
  createdAt: string;
}

export interface TopicRecord {
  id: string;
  courseId: string;
  slug: string;
  titleEn: string;
  titleBn: string;
}

export interface CourseMaterialRecord {
  id: string;
  courseId: string;
  topicId: string | null;
  ownerTeacherId: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  sha256Checksum: string;
  storageObjectPath: string;
  currentVersion: number;
  processingStatus: 'uploaded' | 'processing' | 'ready' | 'failed';
  pageCount: number | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface MaterialChunkRecord {
  id: string;
  materialId: string;
  pageNumber: number;
  chunkIndex: number;
  contentText: string;
  ocrConfidence: number | null;
}

export interface RepoResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedUploadMimeType = (typeof ALLOWED_UPLOAD_MIME_TYPES)[number];

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export function resolveMaterialMimeType(file: Pick<File, 'name' | 'type'>): AllowedUploadMimeType | null {
  const rawType = (file.type || '').trim().toLowerCase().split(';')[0];
  if (rawType === 'application/pdf' || rawType === 'application/x-pdf') {
    return 'application/pdf';
  }
  if (rawType === 'image/jpeg' || rawType === 'image/jpg' || rawType === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (rawType === 'image/png' || rawType === 'image/x-png') {
    return 'image/png';
  }
  if (rawType === 'image/webp') {
    return 'image/webp';
  }

  const lowerName = (file.name || '').trim().toLowerCase();
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return null;
}

export function validateMaterialFile(file: File): string | null {
  if (!resolveMaterialMimeType(file)) {
    return 'Unsupported file type. Upload PDF, JPG, JPEG, PNG, or WebP only.';
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return 'File size must be between 1 byte and 15 MB.';
  }
  return null;
}

function safeRandomUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Pure-JS SHA-256 fallback if Web Crypto subtle is unavailable (e.g. non-HTTPS local LAN origin)
function fallbackSha256Hex(data: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) W[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
      const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H, (w) => w.toString(16).padStart(8, '0')).join('');
}

export async function computeBrowserSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return fallbackSha256Hex(new Uint8Array(buffer));
}

export function slugifyTopic(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || `topic-${Date.now()}`;
}

async function getAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function listCourses(): Promise<RepoResult<CourseRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client
    .from('courses')
    .select('id, owner_teacher_id, code, title_en, title_bn, department, level_name, term_name, is_active, created_at')
    .order('created_at', { ascending: false });

  if (error) return { ok: false, error: error.message };

  return {
    ok: true,
    data: (data ?? []).map((row) => ({
      id: row.id,
      ownerTeacherId: row.owner_teacher_id,
      code: row.code,
      titleEn: row.title_en,
      titleBn: row.title_bn,
      department: row.department,
      levelName: row.level_name,
      termName: row.term_name,
      isActive: row.is_active,
      createdAt: row.created_at,
    })),
  };
}

export async function createCourse(input: {
  code: string;
  titleEn: string;
  titleBn: string;
  department: string;
  levelName: string;
  termName: string;
}): Promise<RepoResult<CourseRecord>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { data: sessionData } = await client.auth.getSession();
  const uid = sessionData.session?.user.id;
  if (!uid) return { ok: false, error: 'Sign in required.' };

  const cleanCode = input.code.trim().toUpperCase();
  const { data, error } = await client
    .from('courses')
    .insert({
      owner_teacher_id: uid,
      code: cleanCode,
      title_en: input.titleEn.trim(),
      title_bn: (input.titleBn.trim() || input.titleEn.trim()),
      department: input.department.trim(),
      level_name: input.levelName.trim(),
      term_name: input.termName.trim(),
    })
    .select('id, owner_teacher_id, code, title_en, title_bn, department, level_name, term_name, is_active, created_at')
    .single();

  if (error || !data) {
    const msg = error?.message ?? 'Failed to create course.';
    if (msg.toLowerCase().includes('courses_code_key') || msg.toLowerCase().includes('duplicate key')) {
      return {
        ok: false,
        error: `Course code "${cleanCode}" already exists. Use a unique course code (or select it from Active Course if you own it).`,
      };
    }
    return { ok: false, error: msg };
  }

  return {
    ok: true,
    data: {
      id: data.id,
      ownerTeacherId: data.owner_teacher_id,
      code: data.code,
      titleEn: data.title_en,
      titleBn: data.title_bn,
      department: data.department,
      levelName: data.level_name,
      termName: data.term_name,
      isActive: data.is_active,
      createdAt: data.created_at,
    },
  };
}

export async function listTopics(courseId: string): Promise<RepoResult<TopicRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client
    .from('topics')
    .select('id, course_id, slug, title_en, title_bn')
    .eq('course_id', courseId)
    .order('created_at', { ascending: true });

  if (error) return { ok: false, error: error.message };

  return {
    ok: true,
    data: (data ?? []).map((row) => ({
      id: row.id,
      courseId: row.course_id,
      slug: row.slug,
      titleEn: row.title_en,
      titleBn: row.title_bn,
    })),
  };
}

export async function createTopic(input: {
  courseId: string;
  titleEn: string;
  titleBn: string;
}): Promise<RepoResult<TopicRecord>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client
    .from('topics')
    .insert({
      course_id: input.courseId,
      slug: slugifyTopic(input.titleEn),
      title_en: input.titleEn.trim(),
      title_bn: (input.titleBn.trim() || input.titleEn.trim()),
    })
    .select('id, course_id, slug, title_en, title_bn')
    .single();

  if (error || !data) {
    const msg = error?.message ?? 'Failed to create topic.';
    if (msg.toLowerCase().includes('row-level security')) {
      return {
        ok: false,
        error: 'You can only add topics to courses you own (or as Platform Admin). Create or select your own course first.',
      };
    }
    return { ok: false, error: msg };
  }

  return {
    ok: true,
    data: {
      id: data.id,
      courseId: data.course_id,
      slug: data.slug,
      titleEn: data.title_en,
      titleBn: data.title_bn,
    },
  };
}

export async function listCourseMaterials(courseId: string): Promise<RepoResult<CourseMaterialRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client
    .from('course_materials')
    .select('*')
    .eq('course_id', courseId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) return { ok: false, error: error.message };

  return {
    ok: true,
    data: (data ?? []).map((row) => ({
      id: row.id,
      courseId: row.course_id,
      topicId: row.topic_id,
      ownerTeacherId: row.owner_teacher_id,
      title: row.title,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      byteSize: Number(row.byte_size),
      sha256Checksum: row.sha256_checksum,
      storageObjectPath: row.storage_object_path,
      currentVersion: row.current_version,
      processingStatus: row.processing_status,
      pageCount: row.page_count,
      errorMessage: row.error_message,
      createdAt: row.created_at,
    })),
  };
}

export async function listMaterialChunks(materialId: string): Promise<RepoResult<MaterialChunkRecord[]>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };

  const { data, error } = await client
    .from('course_material_chunks')
    .select('id, material_id, page_number, chunk_index, content_text, ocr_confidence')
    .eq('material_id', materialId)
    .order('chunk_index', { ascending: true });

  if (error) return { ok: false, error: error.message };

  return {
    ok: true,
    data: (data ?? []).map((row) => ({
      id: row.id,
      materialId: row.material_id,
      pageNumber: row.page_number,
      chunkIndex: row.chunk_index,
      contentText: row.content_text,
      ocrConfidence: row.ocr_confidence !== null ? Number(row.ocr_confidence) : null,
    })),
  };
}

export async function uploadAndProcessMaterial(input: {
  courseId: string;
  topicId: string | null;
  title: string;
  file: File;
}): Promise<RepoResult<{ materialId: string; pageCount?: number; chunkCount?: number }>> {
  if (!navigator.onLine) {
    return { ok: false, error: 'Online connection required. Offline uploads are disabled by policy.' };
  }

  const fileError = validateMaterialFile(input.file);
  if (fileError) return { ok: false, error: fileError };
  const resolvedMimeType = resolveMaterialMimeType(input.file);
  if (!resolvedMimeType) {
    return { ok: false, error: 'Unsupported file type. Upload PDF, JPG, JPEG, PNG, or WebP only.' };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { data: sessionData } = await client.auth.getSession();
  const session = sessionData.session;
  if (!session) return { ok: false, error: 'Sign in required.' };

  const sha256Checksum = await computeBrowserSha256Hex(input.file);

  // Check duplicate checksum in same course before uploading binary
  const { data: existingDup } = await client
    .from('course_materials')
    .select('id, title, processing_status')
    .eq('course_id', input.courseId)
    .eq('sha256_checksum', sha256Checksum)
    .maybeSingle();

  if (existingDup) {
    if (existingDup.processing_status === 'uploaded' || existingDup.processing_status === 'failed') {
      const retryRes = await processMaterialExtraction(existingDup.id);
      if (!retryRes.ok) {
        return {
          ok: false,
          error: retryRes.error ?? 'Previous upload found; extraction retry failed.',
          data: { materialId: existingDup.id },
        };
      }
      return {
        ok: true,
        data: {
          materialId: existingDup.id,
          pageCount: retryRes.data?.pageCount,
          chunkCount: retryRes.data?.chunkCount,
        },
      };
    }
    return {
      ok: false,
      error: `Duplicate material detected in this course (already uploaded as "${existingDup.title}").`,
    };
  }

  const safeName = (input.file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80) || 'material.pdf');
  const objectPath = `${session.user.id}/${input.courseId}/${safeRandomUuid()}-${safeName}`;

  const { error: uploadErr } = await client.storage
    .from('course-materials')
    .upload(objectPath, input.file, {
      contentType: resolvedMimeType,
      upsert: false,
    });

  if (uploadErr) {
    return { ok: false, error: `Storage upload failed: ${uploadErr.message}` };
  }

  const { data: matRow, error: insertErr } = await client
    .from('course_materials')
    .insert({
      course_id: input.courseId,
      topic_id: input.topicId || null,
      owner_teacher_id: session.user.id,
      title: (input.title.trim() || input.file.name),
      original_filename: input.file.name,
      mime_type: resolvedMimeType,
      byte_size: input.file.size,
      sha256_checksum: sha256Checksum,
      storage_bucket: 'course-materials',
      storage_object_path: objectPath,
      processing_status: 'uploaded',
    })
    .select('id')
    .single();

  if (insertErr || !matRow) {
    await client.storage.from('course-materials').remove([objectPath]);
    return { ok: false, error: insertErr?.message ?? 'Failed to record material metadata.' };
  }

  const procRes = await processMaterialExtraction(matRow.id);
  if (!procRes.ok) {
    return {
      ok: false,
      error: procRes.error ?? 'Uploaded to storage, but extraction failed. You can retry.',
      data: { materialId: matRow.id },
    };
  }

  return {
    ok: true,
    data: {
      materialId: matRow.id,
      pageCount: procRes.data?.pageCount,
      chunkCount: procRes.data?.chunkCount,
    },
  };
}

export async function processMaterialExtraction(
  materialId: string,
): Promise<RepoResult<{ pageCount: number; chunkCount: number }>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  const res = await apiFetch(`/api/materials/${encodeURIComponent(materialId)}/process`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await readJsonSafe<{ pageCount?: number; chunkCount?: number }>(res);
  if (!res.ok || !payload.ok) {
    return { ok: false, error: payload.error ?? 'Extraction failed.' };
  }
  return {
    ok: true,
    data: {
      pageCount: payload.pageCount ?? 1,
      chunkCount: payload.chunkCount ?? 0,
    },
  };
}

export async function getMaterialSignedPreviewUrl(
  materialId: string,
): Promise<RepoResult<{ signedUrl: string; expiresInSeconds: number }>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  const res = await apiFetch(`/api/materials/${encodeURIComponent(materialId)}/signed-url`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await readJsonSafe<{ signedUrl?: string; expiresInSeconds?: number }>(res);
  if (!res.ok || !payload.ok || !payload.signedUrl) {
    return { ok: false, error: payload.error ?? 'Could not issue signed URL.' };
  }
  return {
    ok: true,
    data: { signedUrl: payload.signedUrl, expiresInSeconds: payload.expiresInSeconds ?? 60 },
  };
}

export async function deleteCourseMaterial(materialId: string): Promise<RepoResult> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication required.' };

  const res = await apiFetch(`/api/materials/${encodeURIComponent(materialId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await readJsonSafe<Record<string, never>>(res);
  if (!res.ok || !payload.ok) {
    return { ok: false, error: payload.error ?? 'Delete failed.' };
  }
  return { ok: true };
}

// ============================================================================
// Admin Bootstrap & Governance Helpers
// ============================================================================
export async function claimPlatformAdminBootstrap(passcode: string): Promise<RepoResult> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Sign in first before claiming Platform Admin.' };

  const res = await apiFetch('/api/admin/bootstrap-claim', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ passcode }),
  });
  const payload = await readJsonSafe(res);
  if (!res.ok || !payload.ok) {
    return { ok: false, error: payload.error ?? 'Bootstrap claim failed.' };
  }
  return { ok: true };
}

export async function createTeacherInvite(input: {
  department: string;
  invitedEmail?: string;
  validHours?: number;
}): Promise<RepoResult<{ inviteCode: string; expiresAt: string }>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Platform Admin authentication required.' };

  const res = await apiFetch('/api/admin/create-teacher-invite', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  const payload = await readJsonSafe<{
    inviteCode?: string;
    expiresAt?: string;
  }>(res);
  if (!res.ok || !payload.ok || !payload.inviteCode) {
    return { ok: false, error: payload.error ?? 'Could not create invite code.' };
  }
  return {
    ok: true,
    data: { inviteCode: payload.inviteCode, expiresAt: payload.expiresAt ?? '' },
  };
}

export interface AdminOverviewData {
  teachers: Array<{
    user_id: string;
    fullName: string;
    department: string;
    approval_status: 'pending' | 'approved' | 'suspended';
    created_at: string;
  }>;
  invitations: Array<{
    id: string;
    department: string;
    invited_email: string | null;
    expires_at: string;
    redeemed_at: string | null;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string | null;
    created_at: string;
  }>;
}

export async function fetchAdminOverview(): Promise<RepoResult<AdminOverviewData>> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Platform Admin authentication required.' };

  const res = await apiFetch('/api/admin/overview', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await readJsonSafe<AdminOverviewData>(res);
  if (!res.ok || !payload.ok) {
    return { ok: false, error: payload.error ?? 'Failed to load admin overview.' };
  }
  return { ok: true, data: payload };
}

export async function updateTeacherStatus(
  teacherUserId: string,
  status: 'approved' | 'suspended',
): Promise<RepoResult> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Platform Admin authentication required.' };

  const res = await apiFetch('/api/admin/teacher-status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ teacherUserId, status }),
  });
  const payload = await readJsonSafe(res);
  if (!res.ok || !payload.ok) {
    return { ok: false, error: payload.error ?? 'Failed to update teacher status.' };
  }
  return { ok: true };
}
