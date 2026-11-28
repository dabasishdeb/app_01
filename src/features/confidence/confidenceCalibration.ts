export interface CalibrationObservation {
  confidence: number; // 1..5 optional student self-rating
  score: number;
  maxScore: number;
}

export interface CalibrationSummary {
  sampleCount: number;
  averageConfidencePercent: number;
  averageAccuracyPercent: number;
  calibrationBiasPercent: number; // positive => overconfident, negative => underconfident
  band: 'well_calibrated' | 'overconfident' | 'underconfident' | 'insufficient_data';
}

/**
 * DIF-05: Optional Confidence Calibration analytics.
 * Purely diagnostic reflection metadata — strictly never alters marks or ranks.
 */
export function computeConfidenceCalibration(
  observations: CalibrationObservation[],
): CalibrationSummary {
  const valid = observations.filter(
    (o) =>
      Number.isInteger(o.confidence) &&
      o.confidence >= 1 &&
      o.confidence <= 5 &&
      Number.isFinite(o.score) &&
      Number.isFinite(o.maxScore) &&
      o.maxScore > 0,
  );

  if (valid.length === 0) {
    return {
      sampleCount: 0,
      averageConfidencePercent: 0,
      averageAccuracyPercent: 0,
      calibrationBiasPercent: 0,
      band: 'insufficient_data',
    };
  }

  const avgConfPct =
    valid.reduce((sum, o) => sum + ((o.confidence - 1) / 4) * 100, 0) / valid.length;
  const avgAccPct =
    valid.reduce((sum, o) => sum + Math.min(100, Math.max(0, (o.score / o.maxScore) * 100)), 0) /
    valid.length;

  const roundedConf = Math.round(avgConfPct * 10) / 10;
  const roundedAcc = Math.round(avgAccPct * 10) / 10;
  const bias = Math.round((roundedConf - roundedAcc) * 10) / 10;

  let band: CalibrationSummary['band'] = 'well_calibrated';
  if (valid.length < 2) {
    band = 'insufficient_data';
  } else if (bias >= 15) {
    band = 'overconfident';
  } else if (bias <= -15) {
    band = 'underconfident';
  }

  return {
    sampleCount: valid.length,
    averageConfidencePercent: roundedConf,
    averageAccuracyPercent: roundedAcc,
    calibrationBiasPercent: bias,
    band,
  };
}
