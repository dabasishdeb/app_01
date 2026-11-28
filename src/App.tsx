/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import type { PortalEntry } from './domain/types';
import { I18nProvider } from './i18n/I18nContext';
import { getSupabaseClient, initSupabaseConfig } from './lib/supabase';
import {
  fetchCurrentUserProfile,
  type AuthenticatedUserProfile,
} from './services/authRepository';
import { useOnlineStatus } from './services/connectivityGuard';
import { OnlineRequiredGate } from './components/ui/OnlineRequiredGate';
import { PortalSelectionScreen } from './features/portal/PortalSelectionScreen';
import { StudentWorkspace } from './features/student/StudentWorkspace';
import { TeacherAdminWorkspace } from './features/teacher/TeacherAdminWorkspace';

function extractInitialJoinToken(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/join\/([A-Za-z0-9_-]+)/);
  if (match?.[1]) return match[1];
  const params = new URLSearchParams(window.location.search);
  return params.get('campaign');
}

function AppShell() {
  const online = useOnlineStatus();
  const [joinToken] = useState<string | null>(extractInitialJoinToken);
  const [portal, setPortal] = useState<PortalEntry>(() =>
    extractInitialJoinToken() ? 'student' : 'welcome',
  );
  const [currentUser, setCurrentUser] = useState<AuthenticatedUserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [supabaseReady, setSupabaseReady] = useState<boolean>(() => Boolean(getSupabaseClient()));

  useEffect(() => {
    if (joinToken) {
      setPortal('student');
    }
  }, [joinToken]);

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | null = null;

    void initSupabaseConfig().then((ready) => {
      if (!mounted) return;
      setSupabaseReady(ready);
      const client = getSupabaseClient();
      if (!client) {
        setAuthChecking(false);
        return;
      }

      void fetchCurrentUserProfile().then((res) => {
        if (!mounted) return;
        if (res.ok && res.data) {
          setCurrentUser(res.data);
        } else {
          setCurrentUser(null);
        }
        setAuthChecking(false);
      });

      const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
        if (!session) {
          setCurrentUser(null);
          setAuthChecking(false);
          return;
        }
        void fetchCurrentUserProfile().then((res) => {
          if (!mounted) return;
          if (res.ok && res.data) {
            setCurrentUser(res.data);
          }
          setAuthChecking(false);
        });
      });

      unsubscribe = () => sub.subscription.unsubscribe();
    });

    return () => {
      mounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, [supabaseReady]);

  return (
    <>
      {portal === 'welcome' && (
        <PortalSelectionScreen
          online={online}
          onSelectPortal={(selected) => setPortal(selected)}
        />
      )}

      {portal === 'student' && (
        <StudentWorkspace
          online={online}
          initialJoinToken={joinToken}
          currentUser={currentUser}
          authChecking={authChecking}
          onAuthChange={setCurrentUser}
          onSwitchPortal={() => setPortal('welcome')}
        />
      )}

      {portal === 'teacher_admin' && (
        <TeacherAdminWorkspace
          online={online}
          currentUser={currentUser}
          authChecking={authChecking}
          onAuthChange={setCurrentUser}
          onSwitchPortal={() => setPortal('welcome')}
        />
      )}

      <OnlineRequiredGate online={online} />
    </>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
}
