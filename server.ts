import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  computeSha256Hex as computeBufferSha256Hex,
  extractMaterialPagesWithGemini,
  generateSourceADraftsWithGemini,
  splitPagesIntoChunks,
  verifyFileSignatureAndSize,
} from './server/services/materialProcessor.ts';
import { runOnlineSearchQuestionGeneration } from './server/services/onlineSearchAdapter.ts';
import {
  buildSafeSessionSnapshot,
  executeVivaTurn,
  interleaveRoundRobin,
  resolveMixedSourceTargets,
  type PracticeQueueEntry,
} from './server/services/vivaTurnHandler.ts';
import type {
  DifficultyLevel,
  InputModality,
  Locale,
  QuestionOrigin,
  VivaMode,
} from './src/domain/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function cleanEnv(value: string | undefined): string {
  return (value ?? '').trim().replace(/^["']|["']$/g, '').trim();
}

export function normalizeSupabaseUrl(value: string | undefined): string {
  const cleaned = cleanEnv(value);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (parsed.hostname.endsWith('.supabase.co')) {
      return parsed.origin;
    }
    const strippedPath = parsed.pathname
      .replace(/\/(rest|auth|storage|functions|graphql)\/v1.*$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${strippedPath}`;
  } catch {
    return cleaned
      .replace(/\/(rest|auth|storage|functions|graphql)\/v1.*$/i, '')
      .replace(/\/+$/, '');
  }
}

function getServerSupabaseAdmin(): SupabaseClient | null {
  const url = normalizeSupabaseUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
  const serviceRoleKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceRoleKey) {
    return null;
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function timingSafeMatch(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

interface StaffContext {
  admin: SupabaseClient;
  userId: string;
  email: string;
  role: 'teacher' | 'platform_admin';
}

async function requireStaffAuth(
  req: Request,
  res: Response,
  requireAdminOnly = false,
): Promise<StaffContext | null> {
  const admin = getServerSupabaseAdmin();
  if (!admin) {
    res.status(503).json({
      ok: false,
      error: 'Server Supabase configuration missing (SUPABASE_SERVICE_ROLE_KEY).',
    });
    return null;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return null;
  }

  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) {
    res.status(401).json({ ok: false, error: 'Invalid or expired session.' });
    return null;
  }

  const userId = userData.user.id;
  const [{ data: roleRow }, { data: teacherRow }] = await Promise.all([
    admin.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
    admin.from('teacher_profiles').select('approval_status').eq('user_id', userId).maybeSingle(),
  ]);

  const role = roleRow?.role;
  const isAdmin = role === 'platform_admin';
  const isApprovedTeacher = role === 'teacher' && teacherRow?.approval_status === 'approved';

  if (requireAdminOnly && !isAdmin) {
    res.status(403).json({ ok: false, error: 'Platform Admin authorization required.' });
    return null;
  }

  if (!isAdmin && !isApprovedTeacher) {
    res.status(403).json({
      ok: false,
      error: 'Approved Teacher or Platform Admin authorization required.',
    });
    return null;
  }

  return {
    admin,
    userId,
    email: userData.user.email ?? '',
    role: isAdmin ? 'platform_admin' : 'teacher',
  };
}

interface AuthenticatedUserContext {
  admin: SupabaseClient;
  userId: string;
  email: string;
  role: 'student' | 'teacher' | 'platform_admin';
}

async function requireAuthenticatedUser(
  req: Request,
  res: Response,
): Promise<AuthenticatedUserContext | null> {
  const admin = getServerSupabaseAdmin();
  if (!admin) {
    res.status(503).json({
      ok: false,
      error: 'Server Supabase configuration missing (SUPABASE_SERVICE_ROLE_KEY).',
    });
    return null;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return null;
  }

  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) {
    res.status(401).json({ ok: false, error: 'Invalid or expired session.' });
    return null;
  }

  const userId = userData.user.id;
  const { data: roleRow } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();

  const role =
    roleRow?.role === 'platform_admin' || roleRow?.role === 'teacher'
      ? roleRow.role
      : 'student';

  return {
    admin,
    userId,
    email: userData.user.email ?? '',
    role,
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

const STARTER_COURSE_CODE_MAP: Record<string, string> = {
  'cse-ai': 'CSE 4101',
  'cse-os': 'CSE 3201',
  'cse-dsa': 'CSE 2101',
  'cse-dbms': 'CSE 3103',
};

function parseAllowedCorsOrigins(): Set<string> {
  const origins = new Set<string>();
  const raw = [
    process.env.CORS_ALLOWED_ORIGINS ?? '',
    process.env.APP_URL ?? '',
    process.env.VITE_APP_URL ?? '',
  ]
    .join(',')
    .split(',');

  for (const item of raw) {
    const cleaned = cleanEnv(item);
    if (!cleaned) continue;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }

  if (!isProduction) {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }
  return origins;
}

export function isOriginAllowedForCors(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  allowedOrigins: Set<string>,
): string | null {
  if (!originHeader) return null;
  try {
    const parsedOrigin = new URL(originHeader);
    if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
      return null;
    }
    if (hostHeader && parsedOrigin.host.toLowerCase() === hostHeader.toLowerCase()) {
      return parsedOrigin.origin;
    }
    if (allowedOrigins.has(parsedOrigin.origin)) {
      return parsedOrigin.origin;
    }
  } catch {
    return null;
  }
  return null;
}

export function createApp() {
  const app = express();
  const allowedCorsOrigins = parseAllowedCorsOrigins();

  app.use('/api', (req: Request, res: Response, next) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const hostHeader =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0]?.trim()
        : typeof req.headers.host === 'string'
          ? req.headers.host
          : undefined;
    const matchedOrigin = isOriginAllowedForCors(originHeader, hostHeader, allowedCorsOrigins);
    if (matchedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', matchedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(matchedOrigin || !originHeader ? 204 : 403).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const publicUrl = normalizeSupabaseUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
    const publicKey = cleanEnv(process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY);
    const supabasePublicConfigured = Boolean(publicUrl && publicKey);
    const supabaseServerConfigured = Boolean(
      publicUrl && cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY),
    );
    const geminiConfigured = Boolean(cleanEnv(process.env.GEMINI_API_KEY));

    res.json({
      status: 'ok',
      supabasePublicConfigured,
      supabaseServerConfigured,
      geminiConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  // Public client configuration only (Project URL + Publishable/Anon key, protected by RLS).
  // NEVER return SUPABASE_SERVICE_ROLE_KEY, ADMIN_BOOTSTRAP_PASSCODE, or GEMINI_API_KEY here.
  app.get('/api/public-config', (_req: Request, res: Response) => {
    const supabaseUrl = normalizeSupabaseUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
    const supabaseAnonKey = cleanEnv(
      process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      supabaseUrl,
      supabaseAnonKey,
    });
  });

  app.post('/api/auth/verify-session', async (req: Request, res: Response) => {
    const admin = getServerSupabaseAdmin();
    if (!admin) {
      res.status(503).json({
        ok: false,
        error: 'Server Supabase configuration missing (SUPABASE_SERVICE_ROLE_KEY).',
      });
      return;
    }

    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Missing Bearer token.' });
      return;
    }

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      res.status(401).json({ ok: false, error: 'Invalid or expired session.' });
      return;
    }

    const userId = userData.user.id;
    const [{ data: roleRow }, { data: teacherRow }] = await Promise.all([
      admin.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
      admin.from('teacher_profiles').select('approval_status').eq('user_id', userId).maybeSingle(),
    ]);

    res.json({
      ok: true,
      userId,
      email: userData.user.email ?? '',
      role: roleRow?.role ?? 'student',
      teacherApprovalStatus: teacherRow?.approval_status ?? null,
    });
  });

  app.post('/api/admin/bootstrap-claim', async (req: Request, res: Response) => {
    const admin = getServerSupabaseAdmin();
    const configuredPasscode = (process.env.ADMIN_BOOTSTRAP_PASSCODE || '').trim();
    if (!admin || !configuredPasscode) {
      res.status(503).json({
        ok: false,
        error: 'Admin bootstrap requires SUPABASE_SERVICE_ROLE_KEY and ADMIN_BOOTSTRAP_PASSCODE.',
      });
      return;
    }

    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    const { passcode } = (req.body ?? {}) as { passcode?: unknown };
    if (typeof passcode !== 'string' || !timingSafeMatch(passcode.trim(), configuredPasscode)) {
      res.status(403).json({ ok: false, error: 'Invalid bootstrap passcode.' });
      return;
    }

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      res.status(401).json({ ok: false, error: 'Invalid session.' });
      return;
    }

    // Only allow bootstrap if zero platform_admin accounts exist
    const { count, error: countErr } = await admin
      .from('user_roles')
      .select('user_id', { count: 'exact', head: true })
      .eq('role', 'platform_admin');

    if (countErr) {
      res.status(500).json({ ok: false, error: countErr.message });
      return;
    }

    if ((count ?? 0) > 0) {
      res.status(409).json({
        ok: false,
        error: 'Platform Admin already provisioned. Bootstrap locked.',
      });
      return;
    }

    const uid = userData.user.id;
    await admin.from('profiles').upsert({
      id: uid,
      full_name: userData.user.email ?? 'Platform Admin',
      preferred_locale: 'en',
    });

    const { error: roleErr } = await admin.from('user_roles').upsert({
      user_id: uid,
      role: 'platform_admin',
      assigned_by: uid,
    });

    if (roleErr) {
      res.status(500).json({ ok: false, error: roleErr.message });
      return;
    }

    await admin.from('admin_audit_logs').insert({
      actor_id: uid,
      action: 'PLATFORM_ADMIN_BOOTSTRAPPED',
      target_type: 'user_roles',
      target_id: uid,
      details_json: { method: 'owner_bootstrap_passcode' },
    });

    res.json({ ok: true, role: 'platform_admin' });
  });

  app.post('/api/admin/create-teacher-invite', async (req: Request, res: Response) => {
    const admin = getServerSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ ok: false, error: 'Server Supabase configuration missing.' });
      return;
    }

    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      res.status(401).json({ ok: false, error: 'Invalid session.' });
      return;
    }

    const callerId = userData.user.id;
    const { data: roleRow } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', callerId)
      .maybeSingle();

    if (roleRow?.role !== 'platform_admin') {
      res.status(403).json({ ok: false, error: 'Platform Admin authorization required.' });
      return;
    }

    const { department, invitedEmail, validHours } = (req.body ?? {}) as {
      department?: unknown;
      invitedEmail?: unknown;
      validHours?: unknown;
    };

    if (typeof department !== 'string' || department.trim().length < 2) {
      res.status(400).json({ ok: false, error: 'Valid department is required.' });
      return;
    }

    const hours =
      typeof validHours === 'number' && validHours >= 1 && validHours <= 168 ? validHours : 48;
    const rawCode = `TCH-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();

    const { error: insertErr } = await admin.from('teacher_invitations').insert({
      invited_email: typeof invitedEmail === 'string' && invitedEmail.trim() ? invitedEmail.trim() : null,
      invite_code_hash: codeHash,
      department: department.trim(),
      invited_by: callerId,
      expires_at: expiresAt,
    });

    if (insertErr) {
      res.status(500).json({ ok: false, error: insertErr.message });
      return;
    }

    await admin.from('admin_audit_logs').insert({
      actor_id: callerId,
      action: 'TEACHER_INVITE_CREATED',
      target_type: 'teacher_invitations',
      details_json: { department: department.trim(), expires_at: expiresAt },
    });

    res.json({ ok: true, inviteCode: rawCode, expiresAt });
  });

  // =========================================================================
  // Admin Governance Overview & Teacher Approval (ROLE-01)
  // =========================================================================
  app.get('/api/admin/overview', async (req: Request, res: Response) => {
    const staff = await requireStaffAuth(req, res, true);
    if (!staff) return;

    const [{ data: teachers }, { data: profiles }, { data: invitations }, { data: auditLogs }] =
      await Promise.all([
        staff.admin
          .from('teacher_profiles')
          .select('user_id, department, approval_status, approved_at, created_at')
          .order('created_at', { ascending: false }),
        staff.admin.from('profiles').select('id, full_name'),
        staff.admin
          .from('teacher_invitations')
          .select('id, department, invited_email, expires_at, redeemed_at, created_at')
          .order('created_at', { ascending: false })
          .limit(15),
        staff.admin
          .from('admin_audit_logs')
          .select('id, actor_id, action, target_type, target_id, details_json, created_at')
          .order('created_at', { ascending: false })
          .limit(25),
      ]);

    const nameMap = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
    const enrichedTeachers = (teachers ?? []).map((t) => ({
      ...t,
      fullName: nameMap.get(t.user_id) ?? 'Teacher',
    }));

    res.json({
      ok: true,
      teachers: enrichedTeachers,
      invitations: invitations ?? [],
      auditLogs: auditLogs ?? [],
    });
  });

  app.post('/api/admin/teacher-status', async (req: Request, res: Response) => {
    const staff = await requireStaffAuth(req, res, true);
    if (!staff) return;

    const { teacherUserId, status } = (req.body ?? {}) as {
      teacherUserId?: unknown;
      status?: unknown;
    };

    if (
      typeof teacherUserId !== 'string' ||
      (status !== 'approved' && status !== 'suspended')
    ) {
      res.status(400).json({ ok: false, error: 'Invalid teacherUserId or status.' });
      return;
    }

    const { error: updateErr } = await staff.admin
      .from('teacher_profiles')
      .update({
        approval_status: status,
        approved_by: status === 'approved' ? staff.userId : null,
        approved_at: status === 'approved' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', teacherUserId);

    if (updateErr) {
      res.status(500).json({ ok: false, error: updateErr.message });
      return;
    }

    await staff.admin.from('admin_audit_logs').insert({
      actor_id: staff.userId,
      action: 'TEACHER_APPROVAL_UPDATED',
      target_type: 'teacher_profiles',
      target_id: teacherUserId,
      details_json: { status },
    });

    res.json({ ok: true, teacherUserId, status });
  });

  // =========================================================================
  // Phase 3: Private Course Materials Extraction, Signed Preview & Deletion
  // =========================================================================
  app.post('/api/materials/:materialId/process', async (req: Request, res: Response) => {
    try {
      const staff = await requireStaffAuth(req, res, false);
      if (!staff) return;

      const materialId = String(req.params.materialId || '').trim();
      if (!materialId) {
        res.status(400).json({ ok: false, error: 'Missing materialId.' });
        return;
      }

      const { data: material, error: matErr } = await staff.admin
        .from('course_materials')
        .select('*')
        .eq('id', materialId)
        .maybeSingle();

      if (matErr || !material) {
        res.status(404).json({ ok: false, error: 'Course material not found.' });
        return;
      }

      if (material.owner_teacher_id !== staff.userId && staff.role !== 'platform_admin') {
        res.status(403).json({ ok: false, error: 'Forbidden: you do not own this material.' });
        return;
      }

      await staff.admin
        .from('course_materials')
        .update({ processing_status: 'processing', error_message: null, updated_at: new Date().toISOString() })
        .eq('id', materialId);

      const { data: blobData, error: dlErr } = await staff.admin.storage
        .from(material.storage_bucket)
        .download(material.storage_object_path);

      if (dlErr || !blobData) {
        const msg = dlErr?.message ?? 'Failed to download file from private Storage.';
        await staff.admin
          .from('course_materials')
          .update({ processing_status: 'failed', error_message: msg, updated_at: new Date().toISOString() })
          .eq('id', materialId);
        res.status(502).json({ ok: false, error: msg });
        return;
      }

      const buffer = Buffer.from(await blobData.arrayBuffer());
      const sigCheck = verifyFileSignatureAndSize(buffer, material.mime_type);
      if (!sigCheck.ok) {
        await staff.admin
          .from('course_materials')
          .update({
            processing_status: 'failed',
            error_message: sigCheck.error,
            updated_at: new Date().toISOString(),
          })
          .eq('id', materialId);
        res.status(400).json({ ok: false, error: sigCheck.error });
        return;
      }

      const serverSha = computeBufferSha256Hex(buffer);
      if (serverSha !== material.sha256_checksum) {
        const msg = 'SHA-256 checksum mismatch between client metadata and stored object.';
        await staff.admin
          .from('course_materials')
          .update({ processing_status: 'failed', error_message: msg, updated_at: new Date().toISOString() })
          .eq('id', materialId);
        res.status(400).json({ ok: false, error: msg });
        return;
      }

      const extracted = await extractMaterialPagesWithGemini(
        buffer,
        material.mime_type,
        material.title,
      );

      if (!extracted.ok) {
        await staff.admin
          .from('course_materials')
          .update({
            processing_status: 'failed',
            error_message: extracted.error,
            updated_at: new Date().toISOString(),
          })
          .eq('id', materialId);
        res.status(502).json({ ok: false, error: extracted.error });
        return;
      }

      const chunkDrafts = splitPagesIntoChunks(extracted.pages);
      if (chunkDrafts.length === 0) {
        const msg = 'Document produced zero non-empty text chunks.';
        await staff.admin
          .from('course_materials')
          .update({ processing_status: 'failed', error_message: msg, updated_at: new Date().toISOString() })
          .eq('id', materialId);
        res.status(422).json({ ok: false, error: msg });
        return;
      }

      // Replace existing chunks for this material version cleanly on retry
      await staff.admin
        .from('course_material_chunks')
        .delete()
        .eq('material_id', materialId)
        .eq('version_number', material.current_version);

      const chunkRows = chunkDrafts.map((chunk) => ({
        material_id: materialId,
        course_id: material.course_id,
        topic_id: material.topic_id,
        version_number: material.current_version,
        page_number: chunk.pageNumber,
        chunk_index: chunk.chunkIndex,
        content_text: chunk.contentText,
        ocr_confidence: chunk.ocrConfidence,
      }));

      for (let i = 0; i < chunkRows.length; i += 100) {
        const batch = chunkRows.slice(i, i + 100);
        const { error: chunkInsertErr } = await staff.admin
          .from('course_material_chunks')
          .insert(batch);

        if (chunkInsertErr) {
          await staff.admin
            .from('course_materials')
            .update({
              processing_status: 'failed',
              error_message: chunkInsertErr.message,
              updated_at: new Date().toISOString(),
            })
            .eq('id', materialId);
          res.status(500).json({ ok: false, error: chunkInsertErr.message });
          return;
        }
      }

      await staff.admin
        .from('course_materials')
        .update({
          processing_status: 'ready',
          page_count: extracted.pageCount,
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', materialId);

      await staff.admin.from('admin_audit_logs').insert({
        actor_id: staff.userId,
        action: 'MATERIAL_EXTRACTED',
        target_type: 'course_materials',
        target_id: materialId,
        details_json: {
          page_count: extracted.pageCount,
          chunk_count: chunkRows.length,
          mime_type: material.mime_type,
        },
      });

      res.json({
        ok: true,
        materialId,
        pageCount: extracted.pageCount,
        chunkCount: chunkRows.length,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error while processing material.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/materials/:materialId/signed-url', async (req: Request, res: Response) => {
    try {
      const staff = await requireStaffAuth(req, res, false);
      if (!staff) return;

      const materialId = String(req.params.materialId || '').trim();
      const { data: material, error: matErr } = await staff.admin
        .from('course_materials')
        .select('id, owner_teacher_id, storage_bucket, storage_object_path')
        .eq('id', materialId)
        .maybeSingle();

      if (matErr || !material) {
        res.status(404).json({ ok: false, error: 'Material not found.' });
        return;
      }

      if (material.owner_teacher_id !== staff.userId && staff.role !== 'platform_admin') {
        res.status(403).json({ ok: false, error: 'Forbidden.' });
        return;
      }

      const { data: signed, error: signErr } = await staff.admin.storage
        .from(material.storage_bucket)
        .createSignedUrl(material.storage_object_path, 60);

      if (signErr || !signed?.signedUrl) {
        res.status(500).json({ ok: false, error: signErr?.message ?? 'Failed to sign URL.' });
        return;
      }

      await staff.admin.from('admin_audit_logs').insert({
        actor_id: staff.userId,
        action: 'MATERIAL_SIGNED_URL_ISSUED',
        target_type: 'course_materials',
        target_id: materialId,
        details_json: { expires_in_seconds: 60 },
      });

      res.json({ ok: true, signedUrl: signed.signedUrl, expiresInSeconds: 60 });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to issue signed URL.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.delete('/api/materials/:materialId', async (req: Request, res: Response) => {
    try {
      const staff = await requireStaffAuth(req, res, false);
      if (!staff) return;

      const materialId = String(req.params.materialId || '').trim();
      const { data: material, error: matErr } = await staff.admin
        .from('course_materials')
        .select('id, owner_teacher_id, storage_bucket, storage_object_path, title')
        .eq('id', materialId)
        .maybeSingle();

      if (matErr || !material) {
        res.status(404).json({ ok: false, error: 'Material not found.' });
        return;
      }

      if (material.owner_teacher_id !== staff.userId && staff.role !== 'platform_admin') {
        res.status(403).json({ ok: false, error: 'Forbidden.' });
        return;
      }

      await staff.admin.storage
        .from(material.storage_bucket)
        .remove([material.storage_object_path]);

      const { error: delErr } = await staff.admin
        .from('course_materials')
        .delete()
        .eq('id', materialId);

      if (delErr) {
        res.status(500).json({ ok: false, error: delErr.message });
        return;
      }

      await staff.admin.from('admin_audit_logs').insert({
        actor_id: staff.userId,
        action: 'MATERIAL_DELETED',
        target_type: 'course_materials',
        target_id: materialId,
        details_json: { title: material.title },
      });

      res.json({ ok: true, materialId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete material.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // =========================================================================
  // Phase 3: Source A Grounded Draft Question Generation (QSRC-A -> draft)
  // =========================================================================
  app.post('/api/questions/generate-source-a', async (req: Request, res: Response) => {
    try {
      const staff = await requireStaffAuth(req, res, false);
      if (!staff) return;

      const { courseId, topicId, materialId, difficulty, language, count } = (req.body ?? {}) as {
        courseId?: unknown;
        topicId?: unknown;
        materialId?: unknown;
        difficulty?: unknown;
        language?: unknown;
        count?: unknown;
      };

      if (
        typeof courseId !== 'string' ||
        typeof topicId !== 'string' ||
        typeof materialId !== 'string'
      ) {
        res.status(400).json({ ok: false, error: 'courseId, topicId, and materialId are required.' });
        return;
      }

      const safeDifficulty =
        difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'normal';
      const safeLanguage = language === 'bn' ? 'bn' : 'en';
      const safeCount =
        typeof count === 'number' && count >= 1 && count <= 8 ? Math.floor(count) : 3;

      const [{ data: course }, { data: topic }, { data: material }] = await Promise.all([
        staff.admin.from('courses').select('id, owner_teacher_id, code, title_en').eq('id', courseId).maybeSingle(),
        staff.admin.from('topics').select('id, course_id, title_en').eq('id', topicId).maybeSingle(),
        staff.admin
          .from('course_materials')
          .select('id, course_id, owner_teacher_id, processing_status, title')
          .eq('id', materialId)
          .maybeSingle(),
      ]);

      if (!course || !topic || topic.course_id !== course.id || !material || material.course_id !== course.id) {
        res.status(404).json({ ok: false, error: 'Course, topic, or material mismatch.' });
        return;
      }

      if (course.owner_teacher_id !== staff.userId && staff.role !== 'platform_admin') {
        res.status(403).json({ ok: false, error: 'Forbidden: you do not own this course.' });
        return;
      }

      if (material.processing_status !== 'ready') {
        res.status(409).json({
          ok: false,
          error: 'Course material must finish extraction (status = ready) before generating questions.',
        });
        return;
      }

      const { data: chunks, error: chunkErr } = await staff.admin
        .from('course_material_chunks')
        .select('id, page_number, content_text')
        .eq('material_id', materialId)
        .order('chunk_index', { ascending: true })
        .limit(20);

      if (chunkErr || !chunks || chunks.length === 0) {
        res.status(409).json({ ok: false, error: 'No extracted chunks available for this material.' });
        return;
      }

      const generated = await generateSourceADraftsWithGemini({
        courseTitle: `${course.code} — ${course.title_en}`,
        topicTitle: topic.title_en,
        difficulty: safeDifficulty,
        language: safeLanguage,
        count: safeCount,
        chunks: chunks.map((c) => ({
          id: c.id,
          pageNumber: c.page_number,
          contentText: c.content_text,
        })),
      });

      if (!generated.ok) {
        res.status(502).json({ ok: false, error: generated.error });
        return;
      }

      const createdQuestionIds: string[] = [];
      for (const draft of generated.drafts) {
        const { data: qRow, error: qErr } = await staff.admin
          .from('questions')
          .insert({
            course_id: courseId,
            topic_id: topicId,
            created_by: staff.userId,
            origin: 'course_material_ai',
            difficulty: safeDifficulty,
            language: safeLanguage,
            current_version: 1,
            approval_status: 'draft',
          })
          .select('id')
          .single();

        if (qErr || !qRow) continue;

        const { data: verRow, error: verErr } = await staff.admin
          .from('question_versions')
          .insert({
            question_id: qRow.id,
            version_number: 1,
            student_visible_prompt: draft.studentVisiblePrompt,
            never_auto_translate: false,
            max_marks: draft.maxMarks,
            recommended_seconds: draft.recommendedSeconds,
            generation_model: generated.model,
            created_by: staff.userId,
          })
          .select('id')
          .single();

        if (verErr || !verRow) continue;

        await Promise.all([
          staff.admin.from('question_private_rubrics').insert({
            question_version_id: verRow.id,
            reference_answer: draft.referenceAnswer,
            expected_concepts: draft.expectedConcepts,
            marking_rubric: draft.markingRubric,
            follow_up_guidance: draft.followUpGuidance,
            examiner_notes: `Auto-drafted from material "${material.title}" (Page ${draft.pageNumber}). Review before approval.`,
          }),
          staff.admin.from('question_source_refs').insert({
            question_version_id: verRow.id,
            source_kind: 'course_material_ai',
            material_chunk_id: draft.chunkId,
            page_number: draft.pageNumber,
          }),
        ]);

        createdQuestionIds.push(qRow.id);
      }

      if (createdQuestionIds.length === 0) {
        res.status(500).json({ ok: false, error: 'Failed to persist generated draft questions.' });
        return;
      }

      await staff.admin.from('admin_audit_logs').insert({
        actor_id: staff.userId,
        action: 'SOURCE_A_DRAFTS_GENERATED',
        target_type: 'course_materials',
        target_id: materialId,
        details_json: {
          course_id: courseId,
          topic_id: topicId,
          count: createdQuestionIds.length,
          model: generated.model,
        },
      });

      res.json({
        ok: true,
        createdCount: createdQuestionIds.length,
        questionIds: createdQuestionIds,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error generating Source A drafts.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // =========================================================================
  // Phase 6: AI Viva Examiner Turns & Individual 3-Source / Mixed Runtime
  // =========================================================================
  app.post('/api/viva/campaign/turn', async (req: Request, res: Response) => {
    const auth = await requireAuthenticatedUser(req, res);
    if (!auth) return;

    const {
      sessionId,
      attemptId,
      idempotencyKey,
      inputText,
      voiceTranscript,
      studentConfidence,
      isTimeout,
    } = (req.body ?? {}) as {
      sessionId?: unknown;
      attemptId?: unknown;
      idempotencyKey?: unknown;
      inputText?: unknown;
      voiceTranscript?: unknown;
      studentConfidence?: unknown;
      isTimeout?: unknown;
    };

    if (!isUuid(sessionId) || !isUuid(attemptId) || !isUuid(idempotencyKey)) {
      res.status(400).json({
        ok: false,
        error: 'Valid UUIDs for sessionId, attemptId, and idempotencyKey are required.',
      });
      return;
    }

    const result = await executeVivaTurn({
      admin: auth.admin,
      userId: auth.userId,
      sessionId: sessionId.trim(),
      attemptId: attemptId.trim(),
      idempotencyKey: idempotencyKey.trim(),
      inputText: typeof inputText === 'string' ? inputText : '',
      voiceTranscript: typeof voiceTranscript === 'string' ? voiceTranscript : null,
      studentConfidence:
        typeof studentConfidence === 'number' && Number.isInteger(studentConfidence)
          ? studentConfidence
          : null,
      isTimeout: Boolean(isTimeout),
    });

    res.status(result.statusCode).json(result.body);
  });

  app.post('/api/viva/practice/start', async (req: Request, res: Response) => {
    const auth = await requireAuthenticatedUser(req, res);
    if (!auth) return;

    const {
      courseId,
      selectedTopicIds,
      mode,
      modality,
      difficulty,
      questionCount,
      secondsPerQuestion,
      enabledSources,
      language,
      preset,
      allowedDomains,
    } = (req.body ?? {}) as {
      courseId?: unknown;
      selectedTopicIds?: unknown;
      mode?: unknown;
      modality?: unknown;
      difficulty?: unknown;
      questionCount?: unknown;
      secondsPerQuestion?: unknown;
      enabledSources?: unknown;
      language?: unknown;
      preset?: unknown;
      allowedDomains?: unknown;
    };

    if (typeof courseId !== 'string' || !courseId.trim()) {
      res.status(400).json({ ok: false, error: 'courseId is required.' });
      return;
    }

    const validOrigins: QuestionOrigin[] = [
      'course_material_ai',
      'online_resource_ai',
      'teacher_authored',
    ];
    const sources: QuestionOrigin[] = Array.isArray(enabledSources)
      ? [
          ...new Set(
            enabledSources.filter(
              (s): s is QuestionOrigin =>
                typeof s === 'string' && validOrigins.includes(s as QuestionOrigin),
            ),
          ),
        ]
      : [];

    if (sources.length === 0) {
      res.status(400).json({ ok: false, error: 'At least one question source is required.' });
      return;
    }

    const safeMode: VivaMode = mode === 'exam' ? 'exam' : 'practice';
    const safeModality: InputModality =
      modality === 'voice' || modality === 'text_and_voice' ? modality : 'text';
    const safeDifficulty: DifficultyLevel =
      difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'normal';
    const safeLang: Locale = language === 'bn' ? 'bn' : 'en';
    const safeCount =
      typeof questionCount === 'number' && Number.isFinite(questionCount)
        ? Math.max(1, Math.min(25, Math.floor(questionCount)))
        : 5;
    const safeSeconds =
      typeof secondsPerQuestion === 'number' && Number.isFinite(secondsPerQuestion)
        ? Math.max(20, Math.min(600, Math.floor(secondsPerQuestion)))
        : 120;

    // Resolve course in Supabase
    const cleanCourseId = courseId.trim();
    let courseRow: { id: string; code: string; title_en: string; title_bn: string } | null = null;
    if (isUuid(cleanCourseId)) {
      const { data } = await auth.admin
        .from('courses')
        .select('id, code, title_en, title_bn')
        .eq('id', cleanCourseId)
        .maybeSingle();
      courseRow = data;
    } else {
      const mappedCode = STARTER_COURSE_CODE_MAP[cleanCourseId];
      if (mappedCode) {
        const { data } = await auth.admin
          .from('courses')
          .select('id, code, title_en, title_bn')
          .eq('code', mappedCode)
          .maybeSingle();
        courseRow = data;
      }
    }

    if (!courseRow) {
      res.status(404).json({
        ok: false,
        error:
          'Selected course has not been created in Supabase by a teacher yet. Select a registered course or ask your instructor to create it in Courses & Vault.',
      });
      return;
    }

    const { data: courseTopics } = await auth.admin
      .from('topics')
      .select('id, slug, title_en, title_bn')
      .eq('course_id', courseRow.id)
      .order('created_at', { ascending: true });

    const allTopics = courseTopics ?? [];
    if (allTopics.length === 0) {
      res.status(409).json({
        ok: false,
        error: 'This course has no topics configured yet. A teacher must add at least one topic first.',
      });
      return;
    }

    const rawTopicInputs = Array.isArray(selectedTopicIds)
      ? selectedTopicIds.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [];
    const matchedTopics = allTopics.filter(
      (t) => rawTopicInputs.includes(t.id) || rawTopicInputs.includes(t.slug),
    );
    const activeTopics = matchedTopics.length > 0 ? matchedTopics : allTopics;
    const activeTopicIds = activeTopics.map((t) => t.id);
    const primaryTopic = activeTopics[0];
    const topicTitles = activeTopics.map((t) => (safeLang === 'bn' ? t.title_bn : t.title_en));

    const targets = resolveMixedSourceTargets(sources, safeCount);
    const buckets: Record<QuestionOrigin, PracticeQueueEntry[]> = {
      course_material_ai: [],
      online_resource_ai: [],
      teacher_authored: [],
    };
    const sessionCitations: Array<{
      url: string;
      title: string;
      domain: string;
      retrievedAtIso: string;
    }> = [];

    // 1. Source C: Teacher-Authored Approved Bank (NO silent fallback)
    if (targets.teacher_authored > 0) {
      const { data: cQuestions } = await auth.admin
        .from('questions')
        .select('id, current_version')
        .eq('course_id', courseRow.id)
        .eq('origin', 'teacher_authored')
        .eq('approval_status', 'approved')
        .eq('is_archived', false)
        .in('topic_id', activeTopicIds);

      const candidates = cQuestions ?? [];
      if (candidates.length === 0) {
        res.status(409).json({
          ok: false,
          error:
            'Source C (Teacher-Authored Bank) has zero approved questions for the selected course/topics. No silent fallback is permitted.',
        });
        return;
      }

      const qIds = candidates.map((q) => q.id);
      const { data: cVersions } = await auth.admin
        .from('question_versions')
        .select('id, question_id, version_number')
        .in('question_id', qIds);

      for (const q of candidates) {
        const ver = (cVersions ?? []).find(
          (v) => v.question_id === q.id && v.version_number === q.current_version,
        );
        if (ver) {
          buckets.teacher_authored.push({
            questionId: q.id,
            questionVersionId: ver.id,
            origin: 'teacher_authored',
          });
        }
      }

      if (buckets.teacher_authored.length === 0) {
        res.status(409).json({
          ok: false,
          error: 'Source C questions are missing immutable versions.',
        });
        return;
      }
    }

    // 2. Source A: Course Material AI (approved pool or real ready PDF/image chunks -> Gemini synthesis)
    if (targets.course_material_ai > 0) {
      const { data: existingA } = await auth.admin
        .from('questions')
        .select('id, current_version')
        .eq('course_id', courseRow.id)
        .eq('origin', 'course_material_ai')
        .eq('approval_status', 'approved')
        .eq('is_archived', false)
        .in('topic_id', activeTopicIds);

      if (existingA && existingA.length > 0) {
        const { data: aVersions } = await auth.admin
          .from('question_versions')
          .select('id, question_id, version_number')
          .in(
            'question_id',
            existingA.map((q) => q.id),
          );

        for (const q of existingA) {
          const ver = (aVersions ?? []).find(
            (v) => v.question_id === q.id && v.version_number === q.current_version,
          );
          if (ver) {
            buckets.course_material_ai.push({
              questionId: q.id,
              questionVersionId: ver.id,
              origin: 'course_material_ai',
            });
          }
        }
      }

      const missingA = targets.course_material_ai - buckets.course_material_ai.length;
      if (missingA > 0) {
        const { data: chunks } = await auth.admin
          .from('course_material_chunks')
          .select('id, page_number, content_text, topic_id')
          .eq('course_id', courseRow.id)
          .order('chunk_index', { ascending: true })
          .limit(16);

        const filteredChunks =
          chunks && chunks.some((c) => c.topic_id && activeTopicIds.includes(c.topic_id))
            ? chunks.filter((c) => c.topic_id && activeTopicIds.includes(c.topic_id))
            : chunks ?? [];

        if (filteredChunks.length === 0 && buckets.course_material_ai.length === 0) {
          res.status(409).json({
            ok: false,
            error:
              'Source A (Course Materials) has no extracted PDF/image chunks or approved questions for this course. Ask your teacher to upload & extract course materials first.',
          });
          return;
        }

        if (filteredChunks.length > 0) {
          const genA = await generateSourceADraftsWithGemini({
            courseTitle: `${courseRow.code} — ${courseRow.title_en}`,
            topicTitle: topicTitles.join(', '),
            difficulty: safeDifficulty,
            language: safeLang,
            count: missingA,
            chunks: filteredChunks.map((c) => ({
              id: c.id,
              pageNumber: c.page_number,
              contentText: c.content_text,
            })),
          });

          if (!genA.ok) {
            if (buckets.course_material_ai.length === 0) {
              res.status(502).json({ ok: false, error: genA.error });
              return;
            }
          } else {
            for (const draft of genA.drafts) {
              const { data: qRow } = await auth.admin
                .from('questions')
                .insert({
                  course_id: courseRow.id,
                  topic_id: primaryTopic.id,
                  created_by: auth.userId,
                  origin: 'course_material_ai',
                  difficulty: safeDifficulty,
                  language: safeLang,
                  current_version: 1,
                  // Stored as 'draft' so student runtime practice never pollutes teacher Campaign pools
                  approval_status: 'draft',
                })
                .select('id')
                .single();

              if (!qRow) continue;
              const { data: vRow } = await auth.admin
                .from('question_versions')
                .insert({
                  question_id: qRow.id,
                  version_number: 1,
                  student_visible_prompt: draft.studentVisiblePrompt,
                  never_auto_translate: false,
                  max_marks: draft.maxMarks,
                  recommended_seconds: safeSeconds,
                  generation_model: genA.model,
                  created_by: auth.userId,
                })
                .select('id')
                .single();

              if (!vRow) continue;
              await Promise.all([
                auth.admin.from('question_private_rubrics').insert({
                  question_version_id: vRow.id,
                  reference_answer: draft.referenceAnswer,
                  expected_concepts: draft.expectedConcepts,
                  marking_rubric: draft.markingRubric,
                  follow_up_guidance: draft.followUpGuidance,
                  examiner_notes: `Student Practice runtime Source A (Page ${draft.pageNumber}).`,
                }),
                auth.admin.from('question_source_refs').insert({
                  question_version_id: vRow.id,
                  source_kind: 'course_material_ai',
                  material_chunk_id: draft.chunkId,
                  page_number: draft.pageNumber,
                }),
              ]);

              buckets.course_material_ai.push({
                questionId: qRow.id,
                questionVersionId: vRow.id,
                origin: 'course_material_ai',
              });
            }
          }
        }
      }

      if (buckets.course_material_ai.length === 0) {
        res.status(409).json({
          ok: false,
          error: 'Source A produced zero verified questions for this practice configuration.',
        });
        return;
      }
    }

    // 3. Source B: Online Resource AI (Google Search grounding + SSRF + prompt-injection sanitizer, NO silent fallback)
    if (targets.online_resource_ai > 0) {
      const cleanDomains = Array.isArray(allowedDomains)
        ? allowedDomains.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
        : undefined;

      const genB = await runOnlineSearchQuestionGeneration({
        courseTitle: `${courseRow.code} — ${courseRow.title_en}`,
        topicTitles,
        difficulty: safeDifficulty,
        language: safeLang,
        count: targets.online_resource_ai,
        allowedDomains: cleanDomains,
      });

      const { data: runRow } = await auth.admin
        .from('online_search_runs')
        .insert({
          actor_id: auth.userId,
          course_id: courseRow.id,
          provider: 'gemini_google_search',
          query_text: genB.ok ? genB.query : `${courseRow.code} ${topicTitles.join(' ')}`,
          filters_json: { allowedDomains: cleanDomains ?? [] },
          status: genB.ok ? 'success' : genB.status,
          error_message: genB.ok ? null : genB.error,
        })
        .select('id')
        .single();

      if (!genB.ok) {
        res.status(genB.status === 'empty' ? 422 : 502).json({
          ok: false,
          error: genB.error,
        });
        return;
      }

      const refIdByUrl = new Map<string, string>();
      if (runRow) {
        for (const cite of genB.citations) {
          const { data: refRow } = await auth.admin
            .from('online_source_refs')
            .insert({
              search_run_id: runRow.id,
              url: cite.url,
              title: cite.title,
              domain: cite.domain,
              retrieved_at: cite.retrievedAtIso,
              supporting_excerpt: cite.supportingExcerpt,
              excerpt_hash: cite.excerptHash,
            })
            .select('id')
            .single();
          if (refRow) {
            refIdByUrl.set(cite.url, refRow.id);
          }
          sessionCitations.push({
            url: cite.url,
            title: cite.title,
            domain: cite.domain,
            retrievedAtIso: cite.retrievedAtIso,
          });
        }
      }

      for (const draft of genB.questions) {
        const { data: qRow } = await auth.admin
          .from('questions')
          .insert({
            course_id: courseRow.id,
            topic_id: primaryTopic.id,
            created_by: auth.userId,
            origin: 'online_resource_ai',
            difficulty: safeDifficulty,
            language: safeLang,
            current_version: 1,
            approval_status: 'draft',
          })
          .select('id')
          .single();
        if (!qRow) continue;

        const { data: vRow } = await auth.admin
          .from('question_versions')
          .insert({
            question_id: qRow.id,
            version_number: 1,
            student_visible_prompt: draft.studentVisiblePrompt,
            never_auto_translate: false,
            max_marks: draft.maxMarks,
            recommended_seconds: safeSeconds,
            generation_model: genB.model,
            created_by: auth.userId,
          })
          .select('id')
          .single();
        if (!vRow) continue;

        const primaryCite = draft.citations[0];
        const onlineRefId = primaryCite ? refIdByUrl.get(primaryCite.url) ?? null : null;

        await Promise.all([
          auth.admin.from('question_private_rubrics').insert({
            question_version_id: vRow.id,
            reference_answer: draft.referenceAnswer,
            expected_concepts: draft.expectedConcepts,
            marking_rubric: draft.markingRubric,
            follow_up_guidance: draft.followUpGuidance,
            examiner_notes: `Grounded online Source B (${draft.citations.map((c) => c.domain).join(', ')}).`,
          }),
          auth.admin.from('question_source_refs').insert({
            question_version_id: vRow.id,
            source_kind: 'online_resource_ai',
            online_source_ref_id: onlineRefId,
          }),
        ]);

        buckets.online_resource_ai.push({
          questionId: qRow.id,
          questionVersionId: vRow.id,
          origin: 'online_resource_ai',
          citations: draft.citations.map((c) => ({
            url: c.url,
            title: c.title,
            domain: c.domain,
            retrievedAtIso: c.retrievedAtIso,
          })),
        });
      }

      if (buckets.online_resource_ai.length === 0) {
        res.status(502).json({
          ok: false,
          error: 'Source B produced zero persistable online questions.',
        });
        return;
      }
    }

    const orderedQueue = interleaveRoundRobin(buckets, sources, safeCount);
    if (orderedQueue.length === 0) {
      res.status(409).json({ ok: false, error: 'Unable to assemble question queue.' });
      return;
    }

    const nowMs = Date.now();
    const { data: sessionRow, error: sessErr } = await auth.admin
      .from('viva_sessions')
      .insert({
        student_id: auth.userId,
        campaign_id: null,
        course_id: courseRow.id,
        mode: safeMode,
        modality: safeModality,
        status: 'QUESTION_PRESENTED',
        current_difficulty: safeDifficulty,
        config_json: {
          preset: typeof preset === 'string' ? preset : 'topic_practice',
          enabledSources: sources,
          language: safeLang,
          secondsPerQuestion: safeSeconds,
          maxFollowups: safeMode === 'practice' ? 2 : 2,
          questionCount: orderedQueue.length,
          questionQueue: orderedQueue,
        },
        started_at: new Date(nowMs).toISOString(),
      })
      .select('id')
      .single();

    if (sessErr || !sessionRow) {
      res.status(500).json({
        ok: false,
        error: sessErr?.message ?? 'Failed to create practice Viva session.',
      });
      return;
    }

    const first = orderedQueue[0];
    await auth.admin.from('question_attempts').insert({
      session_id: sessionRow.id,
      question_version_id: first.questionVersionId,
      attempt_index: 0,
      is_followup: false,
      target_difficulty: safeDifficulty,
      presented_at: new Date(nowMs).toISOString(),
      deadline_at: new Date(nowMs + safeSeconds * 1000).toISOString(),
      duration_seconds: safeSeconds,
    });

    await auth.admin.from('session_events').insert({
      session_id: sessionRow.id,
      actor_id: auth.userId,
      event_type: 'PRACTICE_SESSION_STARTED',
      payload_json: {
        mode: safeMode,
        modality: safeModality,
        sources,
        question_count: orderedQueue.length,
      },
    });

    const snapshot = await buildSafeSessionSnapshot(
      auth.admin,
      sessionRow.id,
      orderedQueue.length,
    );

    res.json({
      ok: true,
      snapshot,
      citations: sessionCitations,
    });
  });

  app.post('/api/viva/practice/turn', async (req: Request, res: Response) => {
    const auth = await requireAuthenticatedUser(req, res);
    if (!auth) return;

    const {
      sessionId,
      attemptId,
      idempotencyKey,
      inputText,
      voiceTranscript,
      studentConfidence,
      isTimeout,
    } = (req.body ?? {}) as {
      sessionId?: unknown;
      attemptId?: unknown;
      idempotencyKey?: unknown;
      inputText?: unknown;
      voiceTranscript?: unknown;
      studentConfidence?: unknown;
      isTimeout?: unknown;
    };

    if (!isUuid(sessionId) || !isUuid(attemptId) || !isUuid(idempotencyKey)) {
      res.status(400).json({
        ok: false,
        error: 'Valid UUIDs for sessionId, attemptId, and idempotencyKey are required.',
      });
      return;
    }

    const result = await executeVivaTurn({
      admin: auth.admin,
      userId: auth.userId,
      sessionId: sessionId.trim(),
      attemptId: attemptId.trim(),
      idempotencyKey: idempotencyKey.trim(),
      inputText: typeof inputText === 'string' ? inputText : '',
      voiceTranscript: typeof voiceTranscript === 'string' ? voiceTranscript : null,
      studentConfidence:
        typeof studentConfidence === 'number' && Number.isInteger(studentConfidence)
          ? studentConfidence
          : null,
      isTimeout: Boolean(isTimeout),
    });

    res.status(result.statusCode).json(result.body);
  });

  app.post('/api/viva/practice/resume', async (req: Request, res: Response) => {
    const auth = await requireAuthenticatedUser(req, res);
    if (!auth) return;

    const { sessionId } = (req.body ?? {}) as { sessionId?: unknown };
    if (!isUuid(sessionId)) {
      res.status(400).json({ ok: false, error: 'Valid sessionId UUID is required.' });
      return;
    }

    const { data: sess } = await auth.admin
      .from('viva_sessions')
      .select('id, student_id, status')
      .eq('id', sessionId.trim())
      .maybeSingle();

    if (!sess) {
      res.status(404).json({ ok: false, error: 'Session not found.' });
      return;
    }
    if (sess.student_id !== auth.userId) {
      res.status(403).json({ ok: false, error: 'Forbidden.' });
      return;
    }

    if (sess.status === 'INTERRUPTED') {
      await auth.admin
        .from('viva_sessions')
        .update({ status: 'ANSWERING' })
        .eq('id', sess.id);
      await auth.admin.from('session_events').insert({
        session_id: sess.id,
        actor_id: auth.userId,
        event_type: 'SESSION_RECOVERED',
        payload_json: {},
      });
    }

    const snapshot = await buildSafeSessionSnapshot(auth.admin, sess.id);
    res.json({ ok: true, snapshot });
  });

  // =========================================================================
  // Phase 9 (RECORD-01): Authorized Short-Lived Signed URLs & Deletion
  // =========================================================================
  app.post('/api/recordings/signed-url', async (req: Request, res: Response) => {
    const auth = await requireAuthenticatedUser(req, res);
    if (!auth) return;

    const { recordingId } = (req.body ?? {}) as { recordingId?: unknown };
    if (!isUuid(recordingId)) {
      res.status(400).json({ ok: false, error: 'Valid recordingId UUID is required.' });
      return;
    }

    const { data: rec, error: recErr } = await auth.admin
      .from('recording_metadata')
      .select('id, session_id, student_id, storage_bucket, storage_object_path, deleted_at, retention_until')
      .eq('id', recordingId.trim())
      .maybeSingle();

    if (recErr || !rec || rec.deleted_at) {
      res.status(404).json({ ok: false, error: 'Consented recording not found or already deleted.' });
      return;
    }

    const { data: sess } = await auth.admin
      .from('viva_sessions')
      .select('id, campaign_id')
      .eq('id', rec.session_id)
      .maybeSingle();

    let isCampaignTeacher = false;
    if (sess?.campaign_id) {
      const { data: camp } = await auth.admin
        .from('campaigns')
        .select('owner_teacher_id')
        .eq('id', sess.campaign_id)
        .maybeSingle();
      isCampaignTeacher = camp?.owner_teacher_id === auth.userId;
    }

    if (
      rec.student_id !== auth.userId &&
      !isCampaignTeacher &&
      auth.role !== 'platform_admin'
    ) {
      res.status(403).json({
        ok: false,
        error: 'Forbidden: recording access restricted to owner student, campaign teacher, or admin.',
      });
      return;
    }

    const { data: signed, error: signErr } = await auth.admin.storage
      .from(rec.storage_bucket)
      .createSignedUrl(rec.storage_object_path, 90);

    if (signErr || !signed?.signedUrl) {
      res.status(500).json({
        ok: false,
        error: signErr?.message ?? 'Could not create short-lived signed URL.',
      });
      return;
    }

    await auth.admin.from('admin_audit_logs').insert({
      actor_id: auth.userId,
      action: 'RECORDING_SIGNED_URL_ISSUED',
      target_type: 'recording_metadata',
      target_id: rec.id,
      details_json: { session_id: rec.session_id, expires_in_seconds: 90 },
    });

    res.json({
      ok: true,
      signedUrl: signed.signedUrl,
      expiresInSeconds: 90,
      retentionUntil: rec.retention_until,
    });
  });

  app.delete('/api/recordings/:id', async (req: Request, res: Response) => {
    const auth = await requireAuthenticatedUser(req, res);
    if (!auth) return;

    const recordingId = req.params.id;
    if (!isUuid(recordingId)) {
      res.status(400).json({ ok: false, error: 'Valid recording ID UUID is required.' });
      return;
    }

    const { data: rec } = await auth.admin
      .from('recording_metadata')
      .select('id, session_id, student_id, storage_bucket, storage_object_path, deleted_at')
      .eq('id', recordingId)
      .maybeSingle();

    if (!rec || rec.deleted_at) {
      res.status(404).json({ ok: false, error: 'Recording not found.' });
      return;
    }

    const { data: sess } = await auth.admin
      .from('viva_sessions')
      .select('campaign_id')
      .eq('id', rec.session_id)
      .maybeSingle();

    let isCampaignTeacher = false;
    if (sess?.campaign_id) {
      const { data: camp } = await auth.admin
        .from('campaigns')
        .select('owner_teacher_id')
        .eq('id', sess.campaign_id)
        .maybeSingle();
      isCampaignTeacher = camp?.owner_teacher_id === auth.userId;
    }

    if (
      rec.student_id !== auth.userId &&
      !isCampaignTeacher &&
      auth.role !== 'platform_admin'
    ) {
      res.status(403).json({ ok: false, error: 'Forbidden.' });
      return;
    }

    await auth.admin.storage.from(rec.storage_bucket).remove([rec.storage_object_path]);
    await auth.admin
      .from('recording_metadata')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', rec.id);

    await auth.admin.from('admin_audit_logs').insert({
      actor_id: auth.userId,
      action: 'RECORDING_DELETED',
      target_type: 'recording_metadata',
      target_id: rec.id,
      details_json: { session_id: rec.session_id, path: rec.storage_object_path },
    });

    res.json({ ok: true, recordingId: rec.id });
  });

  // =========================================================================
  // Phase 12 (RELEASE-01): Platform Admin Metadata Backup & Quota Snapshot
  // =========================================================================
  app.get('/api/admin/backup-export', async (req: Request, res: Response) => {
    const staff = await requireStaffAuth(req, res, true);
    if (!staff) return;

    const [
      { count: coursesCount },
      { count: questionsCount },
      { count: campaignsCount },
      { count: sessionsCount },
      { count: appealsCount },
      { data: courses },
      { data: campaigns },
    ] = await Promise.all([
      staff.admin.from('courses').select('*', { count: 'exact', head: true }),
      staff.admin.from('questions').select('*', { count: 'exact', head: true }),
      staff.admin.from('campaigns').select('*', { count: 'exact', head: true }),
      staff.admin.from('viva_sessions').select('*', { count: 'exact', head: true }),
      staff.admin.from('evaluation_appeals').select('*', { count: 'exact', head: true }),
      staff.admin.from('courses').select('id, code, title_en, created_at').limit(100),
      staff.admin.from('campaigns').select('id, course_id, title, status, created_at').limit(100),
    ]);

    await staff.admin.from('admin_audit_logs').insert({
      actor_id: staff.userId,
      action: 'ADMIN_BACKUP_METADATA_EXPORTED',
      target_type: 'system',
      target_id: 'backup_export',
      details_json: {
        coursesCount: coursesCount ?? 0,
        questionsCount: questionsCount ?? 0,
        campaignsCount: campaignsCount ?? 0,
        sessionsCount: sessionsCount ?? 0,
      },
    });

    res.json({
      ok: true,
      exportedAtIso: new Date().toISOString(),
      counts: {
        courses: coursesCount ?? 0,
        questions: questionsCount ?? 0,
        campaigns: campaignsCount ?? 0,
        vivaSessions: sessionsCount ?? 0,
        appeals: appealsCount ?? 0,
      },
      courses: courses ?? [],
      campaigns: campaigns ?? [],
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: message });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Viva Examiner server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  void startServer();
}
