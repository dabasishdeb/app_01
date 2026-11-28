import type { Locale, UserRole } from '../domain/types';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

export interface StudentRegistrationInput {
  email: string;
  password: string;
  fullName: string;
  preferredLocale: Locale;
  studentIdNumber: string;
  department: string;
  levelName: string;
  termName: string;
  courseName: string;
  courseCode: string;
}

export interface AuthenticatedUserProfile {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  preferredLocale: Locale;
  teacherApprovalStatus?: 'pending' | 'approved' | 'suspended';
  studentProfile?: {
    studentIdNumber: string;
    department: string;
    levelName: string;
    termName: string;
    courseName: string;
    courseCode: string;
  };
}

export interface AuthResult<T = void> {
  ok: boolean;
  code?: 'SUPABASE_NOT_CONFIGURED' | 'VALIDATION_ERROR' | 'AUTH_ERROR';
  error?: string;
  data?: T;
}

export function validateStudentRegistration(input: StudentRegistrationInput): string[] {
  const errors: string[] = [];
  if (!input.email.includes('@')) errors.push('valid_email_required');
  if (input.password.length < 8) errors.push('password_min_8');
  if (input.fullName.trim().length < 2) errors.push('full_name_required');
  if (input.studentIdNumber.trim().length < 3) errors.push('student_id_required');
  if (input.department.trim().length < 2) errors.push('department_required');
  if (input.levelName.trim().length < 1) errors.push('level_required');
  if (input.termName.trim().length < 1) errors.push('term_required');
  if (input.courseName.trim().length < 2) errors.push('course_name_required');
  if (input.courseCode.trim().length < 2) errors.push('course_code_required');
  return errors;
}

export async function signUpStudent(
  input: StudentRegistrationInput,
): Promise<AuthResult<{ needsEmailConfirmation: boolean }>> {
  const validationErrors = validateStudentRegistration(input);
  if (validationErrors.length > 0) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      error: validationErrors.join(', '),
    };
  }

  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured()) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'Supabase URL and Anon Key are not configured in this environment.',
    };
  }

  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      data: {
        full_name: input.fullName.trim(),
        preferred_locale: input.preferredLocale,
        student_id_number: input.studentIdNumber.trim(),
        department: input.department.trim(),
        level_name: input.levelName.trim(),
        term_name: input.termName.trim(),
        course_name: input.courseName.trim(),
        course_code: input.courseCode.trim(),
      },
    },
  });

  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: error.message };
  }

  if (data.session) {
    const { error: rpcError } = await client.rpc('register_student_profile', {
      p_full_name: input.fullName.trim(),
      p_preferred_locale: input.preferredLocale,
      p_student_id_number: input.studentIdNumber.trim(),
      p_department: input.department.trim(),
      p_level_name: input.levelName.trim(),
      p_term_name: input.termName.trim(),
      p_course_name: input.courseName.trim(),
      p_course_code: input.courseCode.trim(),
    });
    if (rpcError) {
      return { ok: false, code: 'AUTH_ERROR', error: rpcError.message };
    }
  }

  return {
    ok: true,
    data: { needsEmailConfirmation: !data.session },
  };
}

export async function signUpExaminerAccount(input: {
  email: string;
  password: string;
  fullName: string;
  preferredLocale: Locale;
}): Promise<AuthResult<{ needsEmailConfirmation: boolean }>> {
  if (!input.email.includes('@')) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'valid_email_required' };
  }
  if (input.password.length < 8) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'password_min_8' };
  }
  if (input.fullName.trim().length < 2) {
    return { ok: false, code: 'VALIDATION_ERROR', error: 'full_name_required' };
  }

  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured()) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'Supabase URL and Anon Key are not configured in this environment.',
    };
  }

  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      data: {
        full_name: input.fullName.trim(),
        preferred_locale: input.preferredLocale,
      },
    },
  });

  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: error.message };
  }

  return {
    ok: true,
    data: { needsEmailConfirmation: !data.session },
  };
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<AuthResult<AuthenticatedUserProfile>> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured()) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'Supabase URL and Anon Key are not configured in this environment.',
    };
  }

  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: error.message };
  }

  return fetchCurrentUserProfile();
}

export async function signOutUser(): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: true };
  }
  const { error } = await client.auth.signOut();
  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: error.message };
  }
  return { ok: true };
}

export async function sendPasswordReset(email: string): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured()) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'Supabase is not configured yet.',
    };
  }
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: window.location.origin,
  });
  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: error.message };
  }
  return { ok: true };
}

export async function fetchCurrentUserProfile(): Promise<AuthResult<AuthenticatedUserProfile>> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured()) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'Supabase is not configured.',
    };
  }

  const {
    data: { session },
    error: sessionError,
  } = await client.auth.getSession();

  if (sessionError || !session) {
    return { ok: false, code: 'AUTH_ERROR', error: sessionError?.message ?? 'No active session' };
  }

  const userId = session.user.id;
  const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;

  let [{ data: profile }, { data: roleRow }, { data: studentRow }, { data: teacherRow }] =
    await Promise.all([
      client.from('profiles').select('full_name, preferred_locale').eq('id', userId).maybeSingle(),
      client.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
      client
        .from('student_profiles')
        .select('student_id_number, department, level_name, term_name, course_name, course_code')
        .eq('user_id', userId)
        .maybeSingle(),
      client.from('teacher_profiles').select('approval_status').eq('user_id', userId).maybeSingle(),
    ]);

  // Complete student_profiles on first post-email-confirmation sign-in if deferred
  if (
    !studentRow &&
    !teacherRow &&
    typeof meta.student_id_number === 'string' &&
    typeof meta.course_code === 'string'
  ) {
    const { error: syncErr } = await client.rpc('register_student_profile', {
      p_full_name: typeof meta.full_name === 'string' ? meta.full_name : session.user.email ?? 'Student',
      p_preferred_locale: meta.preferred_locale === 'bn' ? 'bn' : 'en',
      p_student_id_number: meta.student_id_number,
      p_department: typeof meta.department === 'string' ? meta.department : '',
      p_level_name: typeof meta.level_name === 'string' ? meta.level_name : '',
      p_term_name: typeof meta.term_name === 'string' ? meta.term_name : '',
      p_course_name: typeof meta.course_name === 'string' ? meta.course_name : '',
      p_course_code: meta.course_code,
    });
    if (!syncErr) {
      const refreshed = await Promise.all([
        client.from('profiles').select('full_name, preferred_locale').eq('id', userId).maybeSingle(),
        client.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
        client
          .from('student_profiles')
          .select('student_id_number, department, level_name, term_name, course_name, course_code')
          .eq('user_id', userId)
          .maybeSingle(),
      ]);
      profile = refreshed[0].data;
      roleRow = refreshed[1].data;
      studentRow = refreshed[2].data;
    }
  }

  const role = (roleRow?.role as UserRole | undefined) ?? 'student';

  return {
    ok: true,
    data: {
      userId,
      email: session.user.email ?? '',
      fullName: (profile?.full_name as string | undefined) ?? session.user.email ?? 'User',
      role,
      preferredLocale: profile?.preferred_locale === 'bn' ? 'bn' : 'en',
      teacherApprovalStatus: teacherRow?.approval_status as
        | 'pending'
        | 'approved'
        | 'suspended'
        | undefined,
      studentProfile: studentRow
        ? {
            studentIdNumber: studentRow.student_id_number,
            department: studentRow.department,
            levelName: studentRow.level_name,
            termName: studentRow.term_name,
            courseName: studentRow.course_name,
            courseCode: studentRow.course_code,
          }
        : undefined,
    },
  };
}

export async function redeemTeacherInviteCode(
  inviteCode: string,
  fullName: string,
  department: string,
): Promise<AuthResult> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseConfigured()) {
    return {
      ok: false,
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'Supabase is not configured.',
    };
  }
  const { error } = await client.rpc('redeem_teacher_invite', {
    p_invite_code: inviteCode.trim(),
    p_full_name: fullName.trim(),
    p_department: department.trim(),
  });
  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: error.message };
  }
  return { ok: true };
}
