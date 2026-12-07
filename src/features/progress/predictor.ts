export interface PredictorInputs {
  studyHours: number;
  mockCount: number;
  accuracy: number;
  vocabulary: number;
  confidence: number;
}

export function normalizePredictorInputs(inputs: PredictorInputs) {
  return [
    inputs.studyHours / 40,
    inputs.mockCount / 20,
    inputs.accuracy / 100,
    inputs.vocabulary / 100,
    inputs.confidence / 100,
  ];
}

export function roundPredictedBand(value: number) {
  const rounded = Math.round(value * 2) / 2;
  return Math.min(9, Math.max(4, rounded));
}

export function predictedBandFromOutput(output: number) {
  return roundPredictedBand(4 + Math.min(1, Math.max(0, output)) * 5);
}

export function fallbackBand(inputs: PredictorInputs) {
  const estimate = 4
    + (inputs.studyHours / 40) * 1.5
    + (inputs.mockCount / 20)
    + (inputs.accuracy / 100)
    + (inputs.vocabulary / 100)
    + (inputs.confidence / 100) * 0.5;
  return roundPredictedBand(estimate);
}
