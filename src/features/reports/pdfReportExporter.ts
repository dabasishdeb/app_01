import { jsPDF } from 'jspdf';
import type { SessionReportPayload } from '../../services/reportsRepository';

/**
 * Generates a real downloadable academic Viva PDF report via jsPDF.
 * Strictly includes only student-safe/report-authorized prompts, answers, scores,
 * matched/missing concepts, and integrity summaries (never private rubrics).
 */
export function buildVivaPdfDocument(report: SessionReportPayload): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 52;
    }
  };

  const writeWrapped = (text: string, fontSize = 10, color: [number, number, number] = [28, 25, 23]) => {
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(fontSize + 5);
      doc.text(line, margin, y);
      y += fontSize + 4;
    }
  };

  // Header Banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(116, 40, 63); // Academic Burgundy (#74283F)
  doc.text('Viva Examiner — Official Oral Assessment Report', margin, y);
  y += 22;

  doc.setDrawColor(214, 206, 194);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  // Metadata Summary
  doc.setFont('helvetica', 'normal');
  const totalScore = report.attempts.reduce((sum, a) => sum + (a.score ?? 0), 0);
  const totalMax = report.attempts.reduce((sum, a) => sum + (a.maxScore ?? 0), 0);
  const pct = totalMax > 0 ? ((totalScore / totalMax) * 100).toFixed(1) : '0.0';

  writeWrapped(`Course: ${report.session.courseCode} — ${report.session.courseTitleEn}`, 11);
  if (report.session.campaignTitle) {
    writeWrapped(`Campaign: ${report.session.campaignTitle}`, 10);
  }
  writeWrapped(
    `Candidate: ${report.student.fullName}${
      report.student.studentIdNumber ? ` (${report.student.studentIdNumber})` : ''
    }${report.student.department ? ` · ${report.student.department}` : ''}`,
    10,
  );
  writeWrapped(
    `Mode: ${report.session.mode.toUpperCase()} (${report.session.preset}) · Status: ${report.session.status} · Total Score: ${totalScore.toFixed(
      2,
    )} / ${totalMax.toFixed(2)} (${pct}%)`,
    10,
  );
  writeWrapped(
    `Integrity Strikes: ${report.session.integrityStrikes} / ${report.session.integrityMaxStrikes} · Retakes: ${report.session.retakeCount} · Protected Ambiguous Signals: ${report.session.falsePositiveProtectedEvents}`,
    9,
    [95, 86, 78],
  );
  writeWrapped(
    `Session ID: ${report.session.id} · Generated: ${new Date(report.generatedAtIso).toLocaleString()}`,
    8,
    [120, 110, 100],
  );

  y += 10;
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  // Per-Attempt Rubric Evidence Breakdown
  report.attempts.forEach((att, idx) => {
    ensureSpace(90);
    doc.setFont('helvetica', 'bold');
    writeWrapped(
      `Attempt #${idx + 1} (${att.isFollowup ? 'Follow-Up Probe' : 'Main Question'} · ${att.topicTitleEn}) — ${
        att.classification ?? 'Evaluated'
      } [${(att.score ?? 0).toFixed(2)} / ${(att.maxScore ?? 0).toFixed(2)}]`,
      11,
      [116, 40, 63],
    );

    doc.setFont('helvetica', 'normal');
    writeWrapped(`Prompt: ${att.studentVisiblePrompt}`, 10);
    writeWrapped(`Response: ${att.answerText}`, 9.5, [60, 54, 49]);
    if (att.feedbackText) {
      writeWrapped(`Examiner Feedback: ${att.feedbackText}`, 9.5, [45, 42, 38]);
    }
    if (att.matchedConcepts.length > 0) {
      writeWrapped(`Matched Concepts: ${att.matchedConcepts.join(', ')}`, 9, [40, 100, 70]);
    }
    if (att.missingConcepts.length > 0) {
      writeWrapped(`Concept Gaps: ${att.missingConcepts.join(', ')}`, 9, [145, 48, 60]);
    }
    if (att.studentConfidence !== null) {
      writeWrapped(
        `Optional Self-Confidence Rating (DIF-05, non-grading metadata): ${att.studentConfidence}/5`,
        8.5,
        [100, 92, 85],
      );
    }
    if (att.appealStatus) {
      writeWrapped(
        `Human Review Appeal Status: ${att.appealStatus.toUpperCase()}${
          att.appealReviewerNotes ? ` — ${att.appealReviewerNotes}` : ''
        }`,
        9,
        [116, 40, 63],
      );
    }
    y += 10;
  });

  return doc;
}

export function downloadVivaPdfReport(report: SessionReportPayload): string {
  const doc = buildVivaPdfDocument(report);
  const safeCode = (report.session.courseCode || 'VIVA').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeCode}_Report_${report.session.id.slice(0, 8)}.pdf`;
  doc.save(filename);
  return filename;
}

export function buildPdfBlobArrayBuffer(report: SessionReportPayload): ArrayBuffer {
  const doc = buildVivaPdfDocument(report);
  return doc.output('arraybuffer');
}
