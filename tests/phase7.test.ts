import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectVoiceCapabilities,
  extractTranscriptFromRecognitionEvent,
  formatSpeechErrorMessage,
  mergeTranscriptDraft,
  resolveDefaultSttLocale,
  resolveTtsLocale,
  selectBestSpeechVoice,
  shouldAutoSpeakModality,
  shouldTriggerSingleUseTtsOffset,
  toBcp47SpeechTag,
} from '../src/features/voice/speechController.ts';

test('TQ-01 verbatim TTS & STT locale resolution locks to attempt language when neverAutoTranslate is true', () => {
  // Bangla teacher-pinned question viewed by student whose UI is English -> strictly bn-BD
  assert.equal(resolveTtsLocale('bn', 'en', true), 'bn-BD');
  assert.equal(resolveDefaultSttLocale('bn', 'en', true), 'bn-BD');

  // English teacher-pinned question viewed by student whose UI is Bangla -> strictly en-US
  assert.equal(resolveTtsLocale('en', 'bn', true), 'en-US');
  assert.equal(resolveDefaultSttLocale('en', 'bn', true), 'en-US');

  // Non-locked prompt uses UI locale as default dictation preference
  assert.equal(resolveDefaultSttLocale('en', 'bn', false), 'bn-BD');
  assert.equal(toBcp47SpeechTag('bn'), 'bn-BD');
  assert.equal(toBcp47SpeechTag('en'), 'en-US');
});

test('selectBestSpeechVoice prioritizes exact BCP-47 tag, then language prefix, then default voice', () => {
  const voices = [
    { name: 'System Default', lang: 'fr-FR', default: true },
    { name: 'Bangla India', lang: 'bn-IN' },
    { name: 'English UK', lang: 'en-GB' },
    { name: 'Bangla Bangladesh', lang: 'bn-BD' },
    { name: 'English US', lang: 'en-US' },
  ];

  assert.equal(selectBestSpeechVoice(voices, 'bn-BD')?.name, 'Bangla Bangladesh');
  assert.equal(selectBestSpeechVoice(voices, 'en-US')?.name, 'English US');

  // Fallback to regional prefix when exact bn-BD is absent
  const noExactBd = voices.filter((v) => v.lang !== 'bn-BD');
  assert.equal(selectBestSpeechVoice(noExactBd, 'bn-BD')?.name, 'Bangla India');

  // Fallback to default when target language completely missing
  const frenchOnly = [{ name: 'French', lang: 'fr-FR', default: true }];
  assert.equal(selectBestSpeechVoice(frenchOnly, 'bn-BD')?.name, 'French');
  assert.equal(selectBestSpeechVoice([], 'en-US'), null);
});

test('detectVoiceCapabilities degrades safely to text fallback in non-browser runtimes', () => {
  const caps = detectVoiceCapabilities();
  assert.deepEqual(caps, {
    ttsSupported: false,
    sttSupported: false,
    needsTextFallback: true,
  });
});

test('mergeTranscriptDraft preserves student manual edits while appending finalized speech segments', () => {
  assert.equal(mergeTranscriptDraft('', "Newton's second law"), "Newton's second law");
  assert.equal(
    mergeTranscriptDraft('Force equals mass ', 'times acceleration.'),
    'Force equals mass times acceleration.',
  );
  assert.equal(mergeTranscriptDraft('Edited answer', '   '), 'Edited answer');
});

test('extractTranscriptFromRecognitionEvent cleanly separates final and interim transcripts', () => {
  const evt = {
    resultIndex: 1,
    results: {
      length: 3,
      0: { isFinal: true, length: 1, 0: { transcript: 'already processed' } },
      1: { isFinal: true, length: 1, 0: { transcript: '  hash collision resolution ' } },
      2: { isFinal: false, length: 1, 0: { transcript: ' using chaining ' } },
    },
  };
  const extracted = extractTranscriptFromRecognitionEvent(evt);
  assert.equal(extracted.finalText, 'hash collision resolution');
  assert.equal(extracted.interimText, 'using chaining');
});

test('TIMER-01 single-use TTS completion offset guard prevents repeat resets and offline fires', () => {
  // First valid completion online
  assert.equal(
    shouldTriggerSingleUseTtsOffset({
      ttsCompletedAt: null,
      alreadyDispatched: false,
      isOnline: true,
    }),
    true,
  );

  // Replay button clicked after already dispatched -> blocked
  assert.equal(
    shouldTriggerSingleUseTtsOffset({
      ttsCompletedAt: null,
      alreadyDispatched: true,
      isOnline: true,
    }),
    false,
  );

  // Server already recorded tts_completed_at -> blocked
  assert.equal(
    shouldTriggerSingleUseTtsOffset({
      ttsCompletedAt: '2026-11-26T06:00:00Z',
      alreadyDispatched: false,
      isOnline: true,
    }),
    false,
  );

  // Offline connectivity drop (ONLINE-01) -> blocked
  assert.equal(
    shouldTriggerSingleUseTtsOffset({
      ttsCompletedAt: null,
      alreadyDispatched: false,
      isOnline: false,
    }),
    false,
  );
});

test('shouldAutoSpeakModality honors modality and mute toggle', () => {
  assert.equal(shouldAutoSpeakModality('voice', true), true);
  assert.equal(shouldAutoSpeakModality('text_and_voice', true), true);
  assert.equal(shouldAutoSpeakModality('text', true), false);
  assert.equal(shouldAutoSpeakModality('voice', false), false);
});

test('formatSpeechErrorMessage returns clear EN & BN text-fallback messages for all browser error codes', () => {
  const codes = [
    'not-allowed',
    'service-not-allowed',
    'audio-capture',
    'no-speech',
    'network',
    'stt-unsupported',
    'tts-unsupported',
    'tts-autoplay-blocked',
    'tts-failed',
  ];
  for (const code of codes) {
    const en = formatSpeechErrorMessage(code, 'en');
    const bn = formatSpeechErrorMessage(code, 'bn');
    assert.ok(en.length > 20, `EN message missing detail for ${code}`);
    assert.ok(bn.length > 20, `BN message missing detail for ${code}`);
  }
});

test('Both CampaignVivaRoom and IndividualVivaRoom wire Phase 7 Voice Console, single-use TTS timer, and transcript persistence', () => {
  const campaignRoom = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/student/CampaignVivaRoom.tsx'),
    'utf8',
  );
  const practiceRoom = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/student/IndividualVivaRoom.tsx'),
    'utf8',
  );

  for (const [label, src] of [
    ['CampaignVivaRoom', campaignRoom],
    ['IndividualVivaRoom', practiceRoom],
  ] as const) {
    assert.ok(src.includes('useVivaVoice'), `${label} must use useVivaVoice hook`);
    assert.ok(src.includes('<VivaVoiceBar'), `${label} must render VivaVoiceBar`);
    assert.ok(
      src.includes('markAttemptTtsCompleted'),
      `${label} must invoke markAttemptTtsCompleted single-use timer offset`,
    );
    assert.ok(
      src.includes('voiceTranscript:'),
      `${label} must forward captured voiceTranscript on turn submission`,
    );
    assert.ok(
      src.includes("translate={active.neverAutoTranslate ? 'no' : 'yes'}"),
      `${label} must preserve TQ-01 neverAutoTranslate verbatim lock`,
    );
  }
});
