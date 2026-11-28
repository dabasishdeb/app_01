import { useEffect, useState } from 'react';
import { Lock, LogOut, KeyRound, UserCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { PortalEntry } from '../../domain/types';
import { useI18n } from '../../i18n/I18nContext';
import { initSupabaseConfig, isSupabaseConfigured } from '../../lib/supabase';
import {
  fetchCurrentUserProfile,
  redeemTeacherInviteCode,
  sendPasswordReset,
  signInWithEmail,
  signOutUser,
  signUpExaminerAccount,
  signUpStudent,
  type AuthenticatedUserProfile,
} from '../../services/authRepository';

interface AuthPanelProps {
  portalContext: Exclude<PortalEntry, 'welcome'>;
  currentUser: AuthenticatedUserProfile | null;
  onAuthSuccess: (profile: AuthenticatedUserProfile | null) => void;
}

type AuthTab =
  | 'signin'
  | 'register_student'
  | 'register_examiner'
  | 'redeem_invite'
  | 'reset_password';

export function AuthPanel({
  portalContext,
  currentUser,
  onAuthSuccess,
}: AuthPanelProps) {
  const { locale } = useI18n();
  const [configured, setConfigured] = useState<boolean>(() => isSupabaseConfigured());

  useEffect(() => {
    if (!configured) {
      void initSupabaseConfig().then((ready) => {
        if (ready) setConfigured(true);
      });
    }
  }, [configured]);

  const [tab, setTab] = useState<AuthTab>('signin');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'ok'; text: string } | null>(null);

  // Shared credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Student registration fields (STUDENT-01 mandatory 6 fields + full name)
  const [fullName, setFullName] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [levelName, setLevelName] = useState('4');
  const [termName, setTermName] = useState('1');
  const [courseName, setCourseName] = useState('Artificial Intelligence');
  const [courseCode, setCourseCode] = useState('CSE 4101');

  // Teacher invite redemption
  const [inviteCode, setInviteCode] = useState('');

  if (currentUser) {
    return (
      <div className="bg-surface border border-line rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-ink">
            <UserCheck className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
            <span>{currentUser.fullName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-xs text-burgundy">{currentUser.role}</span>
          </div>
          <p className="text-xs text-muted">
            {currentUser.email}
            {currentUser.studentProfile &&
              ` · ID: ${currentUser.studentProfile.studentIdNumber} · ${currentUser.studentProfile.courseCode}`}
            {currentUser.teacherApprovalStatus &&
              ` · Teacher status: ${currentUser.teacherApprovalStatus}`}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            setBusy(true);
            try {
              await signOutUser();
              onAuthSuccess(null);
            } finally {
              setBusy(false);
            }
          }}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-medium border border-line bg-canvas text-ink rounded-lg hover:border-burgundy hover:text-burgundy cursor-pointer disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{locale === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
        </button>
      </div>
    );
  }

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await signInWithEmail(email, password);
      if (!res.ok || !res.data) {
        setFeedback({ type: 'error', text: res.error ?? 'Sign-in failed.' });
        return;
      }
      onAuthSuccess(res.data);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Sign-in failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStudentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await signUpStudent({
        email,
        password,
        fullName,
        preferredLocale: locale,
        studentIdNumber,
        department,
        levelName,
        termName,
        courseName,
        courseCode,
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Registration failed.' });
        return;
      }
      if (res.data?.needsEmailConfirmation) {
        setFeedback({
          type: 'ok',
          text:
            locale === 'bn'
              ? 'যাচাইকরণ ইমেইল পাঠানো হয়েছে। ইমেইল নিশ্চিত করে তারপর সাইন ইন করুন।'
              : 'Verification email sent. Confirm your email, then sign in.',
        });
        return;
      }
      const profileRes = await fetchCurrentUserProfile();
      if (profileRes.ok && profileRes.data) {
        onAuthSuccess(profileRes.data);
      } else {
        setFeedback({
          type: 'ok',
          text:
            locale === 'bn'
              ? 'শিক্ষার্থী প্রোফাইল যাচাই ও নিবন্ধিত হয়েছে।'
              : 'Student profile verified and registered.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Registration failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExaminerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await signUpExaminerAccount({
        email,
        password,
        fullName,
        preferredLocale: locale,
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Account creation failed.' });
        return;
      }
      if (res.data?.needsEmailConfirmation) {
        setFeedback({
          type: 'ok',
          text:
            locale === 'bn'
              ? 'যাচাইকরণ ইমেইল পাঠানো হয়েছে। কনফার্ম করে সাইন ইন করার পর কোড বা পাসকোড দিন।'
              : 'Verification email sent. Confirm your email, sign in, then redeem your invite or bootstrap passcode.',
        });
        return;
      }
      const profileRes = await fetchCurrentUserProfile();
      if (profileRes.ok && profileRes.data) {
        onAuthSuccess(profileRes.data);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Account creation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await redeemTeacherInviteCode(inviteCode, fullName, department);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Invite redemption failed.' });
        return;
      }
      const profileRes = await fetchCurrentUserProfile();
      if (profileRes.ok && profileRes.data) {
        onAuthSuccess(profileRes.data);
      } else {
        setFeedback({ type: 'ok', text: 'Teacher role verified. Refreshing profile...' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Invite redemption failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await sendPasswordReset(email);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error ?? 'Reset failed.' });
        return;
      }
      setFeedback({ type: 'ok', text: 'Password reset link sent if account exists.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Reset failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="auth-panel-heading"
      className="bg-surface border border-line rounded-xl p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <h2 id="auth-panel-heading" className="font-display-serif text-xl font-semibold text-ink flex items-center gap-2">
            <Lock className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
            <span>
              {locale === 'bn'
                ? 'সার্ভার-যাচাইকৃত Supabase অ্যাকাউন্ট'
                : 'Server-Verified Supabase Authentication'}
            </span>
          </h2>
          <p className="text-xs text-muted mt-1">
            {portalContext === 'student'
              ? locale === 'bn'
                ? 'শিক্ষার্থী সাইন-ইন অথবা অনুমোদিত একাডেমিক তথ্যসহ নিবন্ধন।'
                : 'Student sign-in or verified academic registration (ID, Level, Term, Dept, Course).'
              : locale === 'bn'
                ? 'শিক্ষক ও অ্যাডমিন অ্যাকাউন্টের জন্য আমন্ত্রণ কোড বা অনুমোদিত সেশন আবশ্যক।'
                : 'Teacher & Platform Admin access requires server-verified role & invite approval.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 bg-parchment-card border border-line rounded-lg text-xs">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setFeedback(null);
            }}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
              tab === 'signin' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted'
            }`}
          >
            {locale === 'bn' ? 'সাইন ইন' : 'Sign In'}
          </button>
          {portalContext === 'student' ? (
            <button
              type="button"
              onClick={() => {
                setTab('register_student');
                setFeedback(null);
              }}
              className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                tab === 'register_student' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted'
              }`}
            >
              {locale === 'bn' ? 'নিবন্ধন' : 'Register'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTab('register_examiner');
                setFeedback(null);
              }}
              className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                tab === 'register_examiner' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted'
              }`}
            >
              {locale === 'bn' ? 'নতুন অ্যাকাউন্ট' : 'Create Account'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTab('reset_password');
              setFeedback(null);
            }}
            className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
              tab === 'reset_password' ? 'bg-surface text-burgundy shadow-xs' : 'text-muted'
            }`}
          >
            {locale === 'bn' ? 'রিসেট' : 'Reset'}
          </button>
        </div>
      </div>

      {!configured && (
        <div className="p-4 rounded-lg bg-parchment-card border border-line text-xs text-ink space-y-1">
          <div className="font-medium flex items-center gap-2 text-burgundy">
            <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {locale === 'bn'
                ? 'Supabase প্রজেক্ট এখনো কনফিগার করা হয়নি'
                : 'Supabase Project Not Yet Configured'}
            </span>
          </div>
          <p className="text-muted leading-relaxed">
            {locale === 'bn'
              ? 'লাইভ Auth ও RLS চালু করতে আপনার Supabase প্রজেক্টের VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY এবং সার্ভারের SUPABASE_SERVICE_ROLE_KEY পরিবেশ ভ্যারিয়েবলে যোগ করুন এবং supabase/migrations/202611250001_phase2_core_schema_rls.sql রান করুন। নিরাপত্তা নীতি অনুযায়ী কোনো ভুয়া লগইন দেখানো হচ্ছে না।'
              : 'Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and server-side SUPABASE_SERVICE_ROLE_KEY, then apply supabase/migrations/202611250001_phase2_core_schema_rls.sql to activate live authentication. Fake login is disabled by policy.'}
          </p>
        </div>
      )}

      {tab === 'signin' && (
        <form onSubmit={handleSignIn} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-ink mb-1">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              className="w-full px-3.5 py-2.5 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <div>
            <label htmlFor="auth-pass" className="block text-xs font-medium text-ink mb-1">
              Password
            </label>
            <input
              id="auth-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !configured}
            className="px-5 py-2.5 min-h-[42px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors disabled:opacity-50 cursor-pointer"
          >
            {busy ? '...' : locale === 'bn' ? 'সাইন ইন করুন' : 'Sign In'}
          </button>
        </form>
      )}

      {tab === 'register_student' && (
        <form onSubmit={handleStudentRegister} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Password (min 8)</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Student ID</label>
              <input
                type="text"
                required
                value={studentIdNumber}
                onChange={(e) => setStudentIdNumber(e.target.value)}
                placeholder="e.g. 2104012"
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm tabular-nums-data"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Department</label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Level</label>
              <input
                type="text"
                required
                value={levelName}
                onChange={(e) => setLevelName(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Term</label>
              <input
                type="text"
                required
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Course Code</label>
              <input
                type="text"
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-ink mb-1">Subject / Course Name</label>
              <input
                type="text"
                required
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !configured}
              className="px-5 py-2.5 min-h-[42px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {busy ? '...' : locale === 'bn' ? 'শিক্ষার্থী নিবন্ধন করুন' : 'Register Student'}
            </button>
          </div>
        </form>
      )}

      {tab === 'register_examiner' && (
        <form onSubmit={handleExaminerRegister} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Rahman"
              className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="faculty@university.edu"
              className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Password (min 8)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !configured}
            className="px-5 py-2.5 min-h-[42px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors disabled:opacity-50 cursor-pointer"
          >
            {busy ? '...' : locale === 'bn' ? 'অ্যাকাউন্ট খুলুন' : 'Create Account'}
          </button>
        </form>
      )}

      {tab === 'redeem_invite' && (
        <form onSubmit={handleRedeemInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Invite Code</label>
            <input
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="TCH-XXXXXXXXXXXX"
              className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Department</label>
            <input
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !configured}
            className="px-5 py-2.5 min-h-[42px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors disabled:opacity-50 cursor-pointer"
          >
            {locale === 'bn' ? 'কোড যাচাই করুন' : 'Redeem Invite'}
          </button>
        </form>
      )}

      {tab === 'reset_password' && (
        <form onSubmit={handlePasswordReset} className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-ink mb-1">Account Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[42px] bg-canvas border border-line rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !configured}
            className="px-5 py-2.5 min-h-[42px] text-sm font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep transition-colors disabled:opacity-50 cursor-pointer"
          >
            {locale === 'bn' ? 'রিসেট লিংক পাঠান' : 'Send Reset Link'}
          </button>
        </form>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 text-xs font-medium ${
            feedback.type === 'error' ? 'text-burgundy' : 'text-ink'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
}
