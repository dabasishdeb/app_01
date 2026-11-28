import { AlertCircle, CheckCircle2, MonitorPlay, ShieldCheck, Square } from 'lucide-react';
import type { Locale } from '../../domain/types';
import { useScreenRecorder } from './useScreenRecorder';

interface ScreenRecordingControlsProps {
  sessionId: string | null;
  isOnline: boolean;
  locale: Locale;
}

export function ScreenRecordingControls({
  sessionId,
  isOnline,
  locale,
}: ScreenRecordingControlsProps) {
  const rec = useScreenRecorder(sessionId);

  if (!sessionId) return null;

  return (
    <div className="p-4 rounded-xl bg-canvas border border-line space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-ink">
          <MonitorPlay className="w-4 h-4 text-burgundy shrink-0" aria-hidden="true" />
          <span>
            {locale === 'bn'
              ? 'ঐচ্ছিক স্ক্রিন রেকর্ডিং (স্পষ্ট সম্মতি সাপেক্ষে · RECORD-01)'
              : 'Optional Consented Screen Recording (RECORD-01)'}
          </span>
        </div>
        <span className="font-mono text-muted tabular-nums-data">
          {rec.state === 'recording'
            ? `REC ${Math.floor(rec.elapsedSeconds / 60)}m ${rec.elapsedSeconds % 60}s`
            : rec.supported
              ? 'Private Storage · 50 MB max'
              : 'Unsupported on this browser'}
        </span>
      </div>

      {!rec.supported && (
        <p className="text-muted leading-relaxed">
          {locale === 'bn'
            ? 'এই ব্রাউজার বা ডিভাইসে getDisplayMedia স্ক্রিন রেকর্ডিং সমর্থিত নয়। আপনি রেকর্ডিং ছাড়াই ভাইভা চালিয়ে যেতে পারবেন।'
            : 'Browser display capture (getDisplayMedia) is unsupported on this device/browser. You may continue your Viva session normally without recording.'}
        </p>
      )}

      {rec.supported && rec.state !== 'recording' && (
        <div className="space-y-2.5">
          <label className="flex items-start gap-2 text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={rec.consentChecked}
              onChange={(e) => rec.setConsentChecked(e.target.checked)}
              className="mt-0.5 accent-[#74283F]"
            />
            <span>
              {locale === 'bn'
                ? 'আমি স্বেচ্ছায় আমার ভাইভা স্ক্রিন প্রাইভেট রিভিউয়ের জন্য রেকর্ড করার সম্মতি দিচ্ছি (শুধুমাত্র অনুমোদিত শিক্ষক ও আমি দেখতে পাব)।'
                : 'I explicitly consent to recording my shared screen for supervised review (private bucket; accessible only to me and my course teacher).'}
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="rec-retention-select" className="text-muted">
                {locale === 'bn' ? 'সংরক্ষণ মেয়াদ:' : 'Retention:'}
              </label>
              <select
                id="rec-retention-select"
                value={rec.retentionDays}
                onChange={(e) => rec.setRetentionDays(Number(e.target.value))}
                className="px-2.5 py-1.5 bg-surface border border-line rounded-lg text-xs text-ink"
              >
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
              </select>
            </div>

            <button
              type="button"
              disabled={!isOnline || !rec.consentChecked || rec.state === 'uploading'}
              onClick={() => void rec.startRecording()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-burgundy" aria-hidden="true" />
              <span>
                {rec.state === 'uploading'
                  ? 'Uploading...'
                  : locale === 'bn'
                    ? 'সম্মতিসহ স্ক্রিন রেকর্ডিং শুরু'
                    : 'Start Consented Recording'}
              </span>
            </button>
          </div>
        </div>
      )}

      {rec.state === 'recording' && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-rose-card/70 border border-burgundy/40">
          <span className="font-medium text-burgundy">
            {locale === 'bn'
              ? 'স্ক্রিন রেকর্ডিং চলছে — ভাইভা শেষে বা যেকোনো সময় থামাতে পারবেন।'
              : 'Screen recording active — stop anytime or when your Viva finishes to upload privately.'}
          </span>
          <button
            type="button"
            onClick={rec.stopRecording}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] text-xs font-medium bg-burgundy text-surface rounded-lg hover:bg-burgundy-deep cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{locale === 'bn' ? 'থামান ও সেভ করুন' : 'Stop & Save'}</span>
          </button>
        </div>
      )}

      {rec.statusMessage && (
        <div
          role="status"
          className={`flex items-center gap-2 font-medium ${
            rec.state === 'saved' ? 'text-ink' : 'text-burgundy'
          }`}
        >
          {rec.state === 'saved' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-burgundy shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{rec.statusMessage}</span>
        </div>
      )}
    </div>
  );
}
