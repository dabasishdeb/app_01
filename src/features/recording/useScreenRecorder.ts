import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseClient } from '../../lib/supabase';
import { registerConsentedRecording } from '../../services/monitoringRepository';

export type RecordingState =
  | 'idle'
  | 'awaiting_consent'
  | 'recording'
  | 'uploading'
  | 'saved'
  | 'unsupported'
  | 'denied'
  | 'error';

export const MAX_RECORDING_BYTES = 50 * 1024 * 1024; // 50 MB private bucket ceiling

export function isDisplayCaptureSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getDisplayMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function selectSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const candidate of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return 'video/webm';
}

export function useScreenRecorder(sessionId: string | null) {
  const supported = isDisplayCaptureSupported();
  const [state, setState] = useState<RecordingState>(supported ? 'idle' : 'unsupported');
  const [consentChecked, setConsentChecked] = useState(false);
  const [retentionDays, setRetentionDays] = useState(30);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [savedRecordingId, setSavedRecordingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const consentTimestampRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupStreams = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cleanupStreams();
    };
  }, [cleanupStreams]);

  const uploadRecordedBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      if (!sessionId) return;
      const client = getSupabaseClient();
      if (!client) {
        setState('error');
        setStatusMessage('Supabase client is unavailable for recording upload.');
        return;
      }

      if (blob.size <= 0) {
        setState('error');
        setStatusMessage('Captured recording was empty.');
        return;
      }

      if (blob.size > MAX_RECORDING_BYTES) {
        setState('error');
        setStatusMessage('Recording exceeded the 50 MB private storage limit.');
        return;
      }

      setState('uploading');
      const { data: userData } = await client.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) {
        setState('error');
        setStatusMessage('Sign in session expired during recording upload.');
        return;
      }

      const fileUuid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}`;
      const objectPath = `${userId}/${sessionId}/${fileUuid}.webm`;

      const { error: uploadErr } = await client.storage
        .from('session-recordings')
        .upload(objectPath, blob, {
          contentType: mimeType.split(';')[0] || 'video/webm',
          upsert: false,
        });

      if (uploadErr) {
        setState('error');
        setStatusMessage(uploadErr.message);
        return;
      }

      const regRes = await registerConsentedRecording({
        sessionId,
        storageObjectPath: objectPath,
        mimeType: mimeType.split(';')[0] || 'video/webm',
        byteSize: blob.size,
        consentGrantedAt: consentTimestampRef.current ?? new Date().toISOString(),
        retentionDays,
      });

      if (!regRes.ok || !regRes.data) {
        setState('error');
        setStatusMessage(regRes.error ?? 'Failed to register recording metadata.');
        return;
      }

      setSavedRecordingId(regRes.data.recordingId);
      setState('saved');
      setStatusMessage(
        `Private recording saved (${(blob.size / (1024 * 1024)).toFixed(2)} MB · expires ${new Date(
          regRes.data.retentionUntil,
        ).toLocaleDateString()}).`,
      );
    },
    [retentionDays, sessionId],
  );

  const startRecording = useCallback(async () => {
    if (!supported) {
      setState('unsupported');
      setStatusMessage(
        'Screen recording via getDisplayMedia is not supported on this browser/device.',
      );
      return;
    }
    if (!sessionId) {
      setState('error');
      setStatusMessage('Start or join a Viva session before enabling recording.');
      return;
    }
    if (!consentChecked) {
      setState('awaiting_consent');
      setStatusMessage('Please confirm explicit screen-recording consent first.');
      return;
    }

    try {
      const consentTime = new Date().toISOString();
      consentTimestampRef.current = consentTime;
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 15 } },
        audio: false,
      });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = selectSupportedRecorderMime();
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 450_000,
      });
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType.split(';')[0] || 'video/webm' });
        cleanupStreams();
        void uploadRecordedBlob(blob, mimeType);
      };

      // Handle user stopping screen share via browser chrome button
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        };
      }

      setElapsedSeconds(0);
      setStatusMessage(null);
      recorder.start(1000);
      setState('recording');
      timerRef.current = setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      cleanupStreams();
      const msg = err instanceof Error ? err.message : 'Display capture denied or cancelled.';
      setState('denied');
      setStatusMessage(msg);
    }
  }, [cleanupStreams, consentChecked, sessionId, supported, uploadRecordedBlob]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      cleanupStreams();
      setState(supported ? 'idle' : 'unsupported');
    }
  }, [cleanupStreams, supported]);

  return {
    supported,
    state,
    consentChecked,
    setConsentChecked,
    retentionDays,
    setRetentionDays,
    elapsedSeconds,
    savedRecordingId,
    statusMessage,
    startRecording,
    stopRecording,
  };
}
