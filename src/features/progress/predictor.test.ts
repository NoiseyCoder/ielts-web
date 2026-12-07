import { describe, expect, it } from 'vitest';
import { normalizePredictorInputs, predictedBandFromOutput, roundPredictedBand } from './predictor';

describe('band predictor input helpers', () => {
  it('normalizes each slider to its model range', () => {
    expect(normalizePredictorInputs({ studyHours: 20, mockCount: 10, accuracy: 50, vocabulary: 25, confidence: 100 })).toEqual([
      0.5, 0.5, 0.5, 0.25, 1,
    ]);
  });

  it('clamps predictions to bands 4–9 and rounds halves upward', () => {
    expect(roundPredictedBand(3.2)).toBe(4);
    expect(roundPredictedBand(6.25)).toBe(6.5);
    expect(roundPredictedBand(8.75)).toBe(9);
    expect(roundPredictedBand(9.8)).toBe(9);
  });

  it('maps the model sigmoid output back to the band range', () => {
    expect(predictedBandFromOutput(0)).toBe(4);
    expect(predictedBandFromOutput(0.5)).toBe(6.5);
    expect(predictedBandFromOutput(1)).toBe(9);
  });
});
