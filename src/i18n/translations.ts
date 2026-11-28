import type { Locale } from '../domain/types';

export const TRANSLATIONS = {
  en: {
    brandName: 'Viva Examiner',
    brandDescriptor: 'AI Oral Assessment Agent',
    switchPortal: 'Switch Portal',
    langEnglish: 'English',
    langBangla: 'বাংলা',
    onlineStatusOnline: 'Online · Sync Ready',
    onlineStatusOffline: 'Offline · Connection Required',
    offlineOverlayTitle: 'Internet Connection Required',
    offlineOverlayBody:
      'Viva Examiner operates strictly online. Protected actions, Viva sessions, uploads, and answer submissions are disabled until connectivity returns.',
    offlineRetryBtn: 'Verify Connection',
    offlineCheckedIdle: 'Checking connection to server...',
    // Portal Selection
    portalEyebrow: 'Scholarly Oral Examination Platform',
    portalHeadline: 'Select your portal to enter.',
    portalLead:
      'One unified academic environment with strict server-verified permissions. Selecting a portal directs your sign-in flow; your verified Supabase role determines access.',
    studentPortalTitle: 'Student Portal',
    studentPortalDesc:
      'Practice topics, sit for mock or timed campaign vivas, inspect evaluation evidence, and track verified concept mastery.',
    studentPortalCta: 'Enter Student Workspace',
    teacherPortalTitle: 'Teacher & Admin Portal',
    teacherPortalDesc:
      'Manage courses and PDF Knowledge Vault materials, author and pin verbatim questions, configure campaigns, and monitor live vivas.',
    teacherPortalCta: 'Enter Teacher / Admin Workspace',
    onlineOnlyFootnote:
      'Online-Only Policy · No offline drafts or local queues · Server-authoritative deadlines',
    // Top Nav
    navWorkspace: 'Workspace',
    navHistory: 'Session History',
    navLibrary: 'Library',
    navCampaigns: 'Campaigns',
    navCourses: 'Courses & Vault',
    navQuestionBank: 'Question Bank',
    navMonitor: 'Live Monitor',
    navAdmin: 'Platform Admin',
    // Student Workspace
    studentHeroEyebrow: "The Scholar's Workspace",
    studentHeroHeadline: 'Your viva workspace',
    studentHeroDesc:
      'Prepare with source-grounded oral examinations, receive rubric-linked semantic feedback, or join a teacher-supervised campaign.',
    studentHeroCta: 'Start a new viva',
    practiceSectionIndex: '01. Practice Studio',
    practiceSectionHeading: 'Choose your practice mode',
    practiceSectionSub:
      'Three tailored entry presets powered by the same shared Viva engine, PEAS agent cycle, and rubric evaluator.',
    cardTopicKicker: 'Guided',
    cardTopicTitle: 'Topic Practice',
    cardTopicDesc:
      'Select specific course topics and practice with course-grounded explanations and permitted hints.',
    cardTopicCta: 'Configure Topic Practice',
    cardMockKicker: 'Immersive',
    cardMockTitle: 'Mock Viva',
    cardMockDesc:
      'A structured simulated examination under strict timed conditions with follow-up probing.',
    cardMockCta: 'Configure Mock Viva',
    cardRapidKicker: 'Quick Drill',
    cardRapidTitle: 'Rapid Fire',
    cardRapidDesc:
      'Short, high-focus timed prompts to test conceptual recall and precision under time pressure.',
    cardRapidCta: 'Configure Rapid Fire',
    // Join Campaign
    campaignSectionIndex: '02. Supervised Assessment',
    campaignSectionHeading: 'Join a teacher campaign',
    campaignSectionDesc:
      'Enter the campaign link or opaque invitation code shared by your instructor. Academic verification and atomic unique question allocation occur online upon enrollment.',
    campaignCodeLabel: 'Campaign Code or Invitation Link',
    campaignCodePlaceholder: 'e.g. CSE4101-MID-2026 or https://.../join/...',
    campaignJoinBtn: 'Verify & Join Campaign',
    campaignPhaseNotice:
      'Academic profile verification, seat capacity, and registration deadlines are enforced online via Supabase.',
    campaignCodeError: 'Enter a valid campaign code or HTTPS invitation link.',
    campaignCodeValidated: 'Campaign details loaded. Confirm below to enroll online.',
    // Viva Configurator Modal / Drawer
    configTitle: 'Individual Viva Setup',
    configSubtitle: 'Shared Viva Engine · Online-Only Session Contract',
    configCourseLabel: 'Course / Subject',
    configTopicsLabel: 'Select Topics',
    configModeLabel: 'Evaluation Policy',
    configModePractice: 'Practice (Hints & Explanations Allowed)',
    configModeExam: 'Exam (Strict · No Reference Leaks)',
    configModalityLabel: 'Interaction Modality',
    configModalityText: 'Text',
    configModalityVoice: 'Voice (TTS + Speech)',
    configModalityBoth: 'Text + Voice',
    configDifficultyLabel: 'Difficulty',
    configDiffEasy: 'Easy',
    configDiffNormal: 'Normal',
    configDiffHard: 'Hard',
    configSourcesLabel: 'Question Sources (Select One or Mixed)',
    configSourceA: 'A. Course Materials (Supabase PDF/Image)',
    configSourceB: 'B. Online Resources (Server Search)',
    configSourceC: 'C. Teacher-Authored Bank',
    configCountLabel: 'Main Questions',
    configTimerLabel: 'Seconds / Question',
    configValidationTitle: 'Configuration Checked',
    configLaunchPreviewBtn: 'Start Live Viva Session',
    configCloseBtn: 'Close',
    configLiveBlockedNote:
      'Strict Source Integrity: Selected sources (Course Materials, Online Search, Teacher Bank) execute live on the server with zero silent fallback.',
    // Student History & Library Empty States
    historyTitle: 'Session History & Reports',
    historyEmptyTitle: 'No recorded Viva sessions yet',
    historyEmptyBody:
      'Completed Practice and Campaign sessions, rubric evidence, and downloadable PDF reports appear here once evaluated.',
    libraryTitle: 'Authorized Course Library',
    libraryEmptyTitle: 'Course materials & knowledge vault',
    libraryEmptyBody:
      'Teacher-uploaded PDFs and OCR-indexed lecture notes appear here for enrolled courses. Private rubrics and reference answers remain strictly hidden from students.',
    // PEAS Inspector
    peasSectionTitle: 'PEAS Agent Cycle Verification',
    peasSectionDesc:
      'Interactive domain check demonstrating how Sensors, Intent Perception, Policy Guardrails, and Actuators behave deterministically.',
    peasRunBtn: 'Simulate PEAS Decision Step',
    // Teacher Workspace
    teacherHeroEyebrow: 'Instructor & Examiner Console',
    teacherHeroHeadline: 'Your teaching workspace',
    teacherHeroDesc:
      'Upload private course PDFs, author and pin verbatim questions, audit campaign capacity, and supervise live student vivas.',
    teacherPrimaryCta: 'Create Viva Campaign',
    teacherSecondaryCta: 'Upload Course Materials',
    teacherModeNotice: 'Teacher Workspace · Verified Instructor Console',
    teacherTabVault: 'Courses & Vault',
    teacherTabBank: 'Question Bank (TQ-01)',
    teacherTabCampaigns: 'Campaigns & Links',
    teacherTabMonitor: 'Live Monitor & POV',
    teacherTabAdmin: 'Platform Admin',
    // Teacher Question Preview (TQ-01)
    tqTitle: 'TQ-01 Verbatim Question & Private Rubric Separation',
    tqDesc:
      'Verify how student-visible wording stays isolated from evaluator-only rubrics and never gets auto-translated.',
    tqPromptLabel: 'Student-Visible Wording (Delivered Verbatim in Text & Voice)',
    tqRubricLabel: 'Evaluator-Only Reference Answer & Rubric (Blocked from Student via RLS)',
    tqCapacityTitle: 'Campaign Unique Capacity Calculator (ALLOC-01)',
    tqParticipantsLabel: 'Max Participants',
    tqMainCountLabel: 'Main Questions / Student',
    tqFollowUpLabel: 'Max Follow-Ups / Student',
    tqPinnedLabel: 'Teacher-Pinned Questions',
    tqPoolLabel: 'Approved Unique Bank Size',
    tqCanPublish: 'Capacity Sufficient for Campaign-Wide Uniqueness',
    tqBlockedPublish: 'Publication Blocked: Insufficient Unique Question Pool',
    // Admin Workspace
    adminTitle: 'Platform Administration & Governance',
    adminDesc:
      'Protected owner-provisioned role oversight. Teacher invitations, course policies, Supabase quota health, and immutable audit logs live here.',
    // Voice Console (Phase 7)
    voiceConsoleLabel: 'Voice Console (TTS & Speech)',
    voiceVerbatimLocked: 'TQ-01 Verbatim Locked',
    voiceAutoReadOn: 'Auto-Read On',
    voiceAutoReadOff: 'Auto-Read Muted',
    voiceSpeakPromptBtn: 'Speak / Replay Question',
    voiceStopAudioBtn: 'Stop Audio',
    voiceStartMicBtn: 'Speak Answer (Mic)',
    voiceStopMicBtn: 'Stop Listening',
    voiceDictationLangLabel: 'Speech Recognition Language',
    // Integrity Guard (Phase 8)
    integrityGuardTitle: 'Integrity Guard',
    integrityTerminatedTitle: 'Session Locked — Integrity Threshold Reached',
    integrityTerminatedBody:
      'Repeated tab/window departures were recorded during this supervised Viva. Submission is locked until your instructor reviews the audit log and approves a retake.',
    integrityRecheckBtn: 'Check Retake Approval',
  },
  bn: {
    brandName: 'Viva Examiner',
    brandDescriptor: 'এআই মৌখিক মূল্যায়ন এজেন্ট',
    switchPortal: 'পোর্টাল বদলান',
    langEnglish: 'English',
    langBangla: 'বাংলা',
    onlineStatusOnline: 'অনলাইন · সিঙ্ক প্রস্তুত',
    onlineStatusOffline: 'অফলাইন · ইন্টারনেট প্রয়োজন',
    offlineOverlayTitle: 'ইন্টারনেট সংযোগ প্রয়োজন',
    offlineOverlayBody:
      'Viva Examiner শুধুমাত্র অনলাইনে কাজ করে। সংযোগ ফিরে না আসা পর্যন্ত সুরক্ষিত কাজ, ভাইভা সেশন, ফাইল আপলোড এবং উত্তর জমা দেওয়া বন্ধ থাকবে।',
    offlineRetryBtn: 'সংযোগ যাচাই করুন',
    offlineCheckedIdle: 'সার্ভারের সাথে সংযোগ পরীক্ষা করা হচ্ছে...',
    portalEyebrow: 'একাডেমিক মৌখিক পরীক্ষা প্ল্যাটফর্ম',
    portalHeadline: 'প্রবেশের জন্য আপনার পোর্টাল বেছে নিন।',
    portalLead:
      'একই ডিজাইন সিস্টেম ও সার্ভার-যাচাইকৃত অনুমোদন। পোর্টাল নির্বাচন শুধু নেভিগেশনের জন্য; যাচাইকৃত Supabase রোল অনুযায়ী অ্যাক্সেস নির্ধারিত হয়।',
    studentPortalTitle: 'শিক্ষার্থী পোর্টাল',
    studentPortalDesc:
      'টপিক অনুযায়ী অনুশীলন করুন, মক বা সময়-নির্ধারিত ক্যাম্পেইন ভাইভায় অংশ নিন এবং প্রমাণ-ভিত্তিক মূল্যায়ন দেখুন।',
    studentPortalCta: 'শিক্ষার্থী ওয়ার্কস্পেসে প্রবেশ করুন',
    teacherPortalTitle: 'শিক্ষক ও অ্যাডমিন পোর্টাল',
    teacherPortalDesc:
      'কোর্স ও PDF নলেজ ভল্ট পরিচালনা করুন, প্রশ্ন তৈরি ও পিন করুন, ক্যাম্পেইন চালু করুন এবং লাইভ ভাইভা পর্যবেক্ষণ করুন।',
    teacherPortalCta: 'শিক্ষক / অ্যাডমিন ওয়ার্কস্পেসে প্রবেশ করুন',
    onlineOnlyFootnote:
      'অনলাইন-অনলি নীতি · কোনো অফলাইন ড্রাফট বা কিউ নেই · সার্ভার-নিয়ন্ত্রিত সময়সীমা',
    navWorkspace: 'ওয়ার্কস্পেস',
    navHistory: 'সেশন ইতিহাস',
    navLibrary: 'লাইব্রেরি',
    navCampaigns: 'ক্যাম্পেইন',
    navCourses: 'কোর্স ও ভল্ট',
    navQuestionBank: 'প্রশ্ন ব্যাংক',
    navMonitor: 'লাইভ মনিটর',
    navAdmin: 'প্ল্যাটফর্ম অ্যাডমিন',
    studentHeroEyebrow: 'শিক্ষার্থীর অধ্যয়ন ক্ষেত্র',
    studentHeroHeadline: 'আপনার ভাইভা ওয়ার্কস্পেস',
    studentHeroDesc:
      'কোর্সের উপকরণভিত্তিক মৌখিক পরীক্ষার প্রস্তুতি নিন, রুব্রিক-ভিত্তিক মূল্যায়ন পান অথবা শিক্ষকের ক্যাম্পেইনে যোগ দিন।',
    studentHeroCta: 'নতুন ভাইভা শুরু করুন',
    practiceSectionIndex: '০১. অনুশীলন স্টুডিও',
    practiceSectionHeading: 'আপনার অনুশীলনের ধরন বেছে নিন',
    practiceSectionSub:
      'একই শেয়ার্ড ভাইভা ইঞ্জিন, PEAS এজেন্ট সাইকেল ও রুব্রিক মূল্যায়নকারীর ওপর নির্মিত তিনটি কার্যকর মোড।',
    cardTopicKicker: 'নির্দেশিত',
    cardTopicTitle: 'টপিক প্র্যাকটিস',
    cardTopicDesc:
      'নির্দিষ্ট কোর্স টপিক বেছে নিয়ে কোর্স-ভিত্তিক ব্যাখ্যা ও অনুমোদিত হিন্টসহ অনুশীলন করুন।',
    cardTopicCta: 'টপিক প্র্যাকটিস সাজান',
    cardMockKicker: 'পূর্ণাঙ্গ অনুশীলন',
    cardMockTitle: 'মক ভাইভা',
    cardMockDesc:
      'সময়-নির্ধারিত পরীক্ষার পরিবেশে ফলো-আপ প্রশ্নসহ পূর্ণাঙ্গ মৌখিক পরীক্ষার অনুশীলন।',
    cardMockCta: 'মক ভাইভা সাজান',
    cardRapidKicker: 'দ্রুত অনুশীলন',
    cardRapidTitle: 'র‍্যাপিড ফায়ার',
    cardRapidDesc:
      'কম সময়ে মূল ধারণা ও তাৎক্ষণিক উত্তর দেওয়ার দক্ষতা যাচাইয়ের দ্রুত প্রশ্ন সেট।',
    cardRapidCta: 'র‍্যাপিড ফায়ার সাজান',
    campaignSectionIndex: '০২. তত্ত্বাবধানকৃত মূল্যায়ন',
    campaignSectionHeading: 'শিক্ষকের ক্যাম্পেইনে যোগ দিন',
    campaignSectionDesc:
      'আপনার শিক্ষকের দেওয়া ক্যাম্পেইন লিংক বা কোড দিন। ভর্তি হওয়ার সময় অনলাইনে একাডেমিক যাচাই ও স্বতন্ত্র প্রশ্ন বরাদ্দ সম্পন্ন হবে।',
    campaignCodeLabel: 'ক্যাম্পেইন কোড বা আমন্ত্রণ লিংক',
    campaignCodePlaceholder: 'যেমন: CSE4101-MID-2026 অথবা https://.../join/...',
    campaignJoinBtn: 'যাচাই ও যোগদান করুন',
    campaignPhaseNotice:
      'একাডেমিক প্রোফাইল, আসন সংখ্যা এবং রেজিস্ট্রেশনের সময়সীমা অনলাইনে Supabase-এ যাচাই করা হয়।',
    campaignCodeError: 'সঠিক ক্যাম্পেইন কোড বা HTTPS লিংক দিন।',
    campaignCodeValidated: 'ক্যাম্পেইনের তথ্য পাওয়া গেছে। নিচে নিশ্চিত করে এনরোল করুন।',
    configTitle: 'ব্যক্তিগত ভাইভা সেটআপ',
    configSubtitle: 'শেয়ার্ড ভাইভা ইঞ্জিন · অনলাইন-অনলি সেশন কন্ট্রাক্ট',
    configCourseLabel: 'কোর্স / বিষয়',
    configTopicsLabel: 'টপিক নির্বাচন করুন',
    configModeLabel: 'মূল্যায়ন নীতি',
    configModePractice: 'প্র্যাকটিস (হিন্ট ও ব্যাখ্যা অনুমোদিত)',
    configModeExam: 'পরীক্ষা (কঠোর · কোনো উত্তর ফাঁস নয়)',
    configModalityLabel: 'উত্তর দেওয়ার মাধ্যম',
    configModalityText: 'টেক্সট',
    configModalityVoice: 'ভয়েস (TTS + স্পিচ)',
    configModalityBoth: 'টেক্সট + ভয়েস',
    configDifficultyLabel: 'কঠিনতার স্তর',
    configDiffEasy: 'সহজ',
    configDiffNormal: 'মাঝারি',
    configDiffHard: 'কঠিন',
    configSourcesLabel: 'প্রশ্নের উৎস (একক বা মিক্সড)',
    configSourceA: 'ক. কোর্স উপকরণ (Supabase PDF/ছবি)',
    configSourceB: 'খ. অনলাইন রিসোর্স (সার্ভার সার্চ)',
    configSourceC: 'গ. শিক্ষকের তৈরি প্রশ্ন ব্যাংক',
    configCountLabel: 'মূল প্রশ্ন সংখ্যা',
    configTimerLabel: 'প্রতি প্রশ্নে সময় (সেকেন্ড)',
    configValidationTitle: 'কনফিগারেশন যাচাইকৃত',
    configLaunchPreviewBtn: 'লাইভ ভাইভা শুরু করুন',
    configCloseBtn: 'বন্ধ করুন',
    configLiveBlockedNote:
      'কঠোর সোর্স নীতি: নির্বাচিত উৎস (কোর্স উপকরণ, অনলাইন সার্চ, শিক্ষকের ব্যাংক) সার্ভারে সরাসরি যাচাই হয় এবং কখনো নীরব ফলব্যাক ব্যবহার করে না।',
    historyTitle: 'সেশন ইতিহাস ও রিপোর্ট',
    historyEmptyTitle: 'এখনো কোনো সংরক্ষিত ভাইভা সেশন নেই',
    historyEmptyBody:
      'মূল্যায়িত প্র্যাকটিস ও ক্যাম্পেইন সেশনের ফলাফল, রুব্রিক প্রমাণ এবং PDF রিপোর্ট এখানে দেখা যাবে।',
    libraryTitle: 'অনুমোদিত কোর্স লাইব্রেরি',
    libraryEmptyTitle: 'কোর্স উপকরণ ও নলেজ ভল্ট',
    libraryEmptyBody:
      'শিক্ষকের আপলোড করা PDF ও OCR-সূচিবদ্ধ নোট এখানে দেখা যাবে। ব্যক্তিগত রুব্রিক কখনোই শিক্ষার্থীর কাছে উন্মুক্ত হবে না।',
    peasSectionTitle: 'PEAS এজেন্ট সাইকেল যাচাইকরণ',
    peasSectionDesc:
      'সেন্সর, ইন্টেন্ট শনাক্তকরণ, পলিসি গার্ডরেইল ও অ্যাকচুয়েটর কীভাবে কাজ করে তার নির্ধারিত ডোমেইন যাচাই।',
    peasRunBtn: 'PEAS সিদ্ধান্ত ধাপ পরীক্ষা করুন',
    teacherHeroEyebrow: 'শিক্ষক ও পরীক্ষক কনসোল',
    teacherHeroHeadline: 'আপনার শিক্ষাদান ওয়ার্কস্পেস',
    teacherHeroDesc:
      'প্রাইভেট কোর্স PDF আপলোড করুন, প্রশ্ন তৈরি ও হুবহু পিন করুন, ক্যাম্পেইন সক্ষমতা যাচাই করুন এবং লাইভ ভাইভা তদারকি করুন।',
    teacherPrimaryCta: 'ভাইভা ক্যাম্পেইন তৈরি করুন',
    teacherSecondaryCta: 'কোর্স উপকরণ আপলোড করুন',
    teacherModeNotice: 'শিক্ষক ওয়ার্কস্পেস · যাচাইকৃত ইনস্ট্রাক্টর কনসোল',
    teacherTabVault: 'কোর্স ও ভল্ট',
    teacherTabBank: 'প্রশ্ন ব্যাংক (TQ-01)',
    teacherTabCampaigns: 'ক্যাম্পেইন ও লিংক',
    teacherTabMonitor: 'লাইভ মনিটর ও POV',
    teacherTabAdmin: 'প্ল্যাটফর্ম অ্যাডমিন',
    tqTitle: 'TQ-01 হুবহু প্রশ্ন ও প্রাইভেট রুব্রিক পৃথকীকরণ',
    tqDesc:
      'শিক্ষার্থীর জন্য দৃশ্যমান প্রশ্ন কীভাবে মূল্যায়ন রুব্রিক থেকে আলাদা থাকে এবং কখনো স্বয়ংক্রিয়ভাবে অনুবাদ হয় না তা দেখুন।',
    tqPromptLabel: 'শিক্ষার্থীর সামনে দৃশ্যমান প্রশ্ন (টেক্সট ও ভয়েসে হুবহু ব্যবহৃত)',
    tqRubricLabel: 'শুধুমাত্র মূল্যায়নকারীর রেফারেন্স উত্তর ও রুব্রিক (RLS দ্বারা সুরক্ষিত)',
    tqCapacityTitle: 'ক্যাম্পেইন স্বতন্ত্র প্রশ্ন সক্ষমতা হিসাব (ALLOC-01)',
    tqParticipantsLabel: 'সর্বোচ্চ শিক্ষার্থী',
    tqMainCountLabel: 'প্রতি শিক্ষার্থীর মূল প্রশ্ন',
    tqFollowUpLabel: 'প্রতি শিক্ষার্থীর ফলো-আপ',
    tqPinnedLabel: 'শিক্ষক-পিনকৃত প্রশ্ন',
    tqPoolLabel: 'অনুমোদিত স্বতন্ত্র প্রশ্ন সংখ্যা',
    tqCanPublish: 'সবার জন্য স্বতন্ত্র প্রশ্নের সক্ষমতা পর্যাপ্ত',
    tqBlockedPublish: 'প্রকাশনা অনুমোদিত নয়: পর্যাপ্ত স্বতন্ত্র প্রশ্ন নেই',
    adminTitle: 'প্ল্যাটফর্ম প্রশাসন ও নীতিমালা',
    adminDesc:
      'সুরক্ষিত ওনার-নিয়ন্ত্রিত অ্যাডমিন পর্যবেক্ষণ। শিক্ষক অনুমোদন, কোর্স নীতি, Supabase কোটা ও অডিট লগ এখানে থাকবে।',
    // Voice Console (Phase 7)
    voiceConsoleLabel: 'ভয়েস কনসোল (TTS ও স্পিচ)',
    voiceVerbatimLocked: 'TQ-01 হুবহু ভাষা লক',
    voiceAutoReadOn: 'অটো-পাঠ চালু',
    voiceAutoReadOff: 'অটো-পাঠ বন্ধ',
    voiceSpeakPromptBtn: 'প্রশ্ন শুনুন / রিপ্লে',
    voiceStopAudioBtn: 'অডিও থামান',
    voiceStartMicBtn: 'মুখে উত্তর বলুন (মাইক)',
    voiceStopMicBtn: 'শোনা থামান',
    voiceDictationLangLabel: 'স্পিচ রিকগনিশন ভাষা',
    // Integrity Guard (Phase 8)
    integrityGuardTitle: 'ইন্টিগ্রিটি গার্ড',
    integrityTerminatedTitle: 'সেশন লক হয়েছে — ইন্টিগ্রিটি সীমা অতিক্রম',
    integrityTerminatedBody:
      'তত্ত্বাবধানকৃত ভাইভার সময় একাধিকবার ট্যাব/উইন্ডো ত্যাগের সংকেত শনাক্ত হয়েছে। আপনার শিক্ষক অডিট লগ দেখে রিটেক অনুমোদন না দেওয়া পর্যন্ত সেশন লক থাকবে।',
    integrityRecheckBtn: 'রিটেক অনুমোদন যাচাই করুন',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

export function getTranslation(locale: Locale, key: TranslationKey): string {
  return TRANSLATIONS[locale][key];
}
