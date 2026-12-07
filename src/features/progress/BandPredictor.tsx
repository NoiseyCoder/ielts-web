import { useEffect, useState } from 'react';
import * as tf from '@tensorflow/tfjs';
import { Badge, BandScale, Card, Field, Skeleton } from '../../components/design';
import { fallbackBand, normalizePredictorInputs, predictedBandFromOutput, type PredictorInputs } from './predictor';

const initialInputs: PredictorInputs = {
  studyHours: 10,
  mockCount: 4,
  accuracy: 65,
  vocabulary: 60,
  confidence: 60,
};

const sliders: Array<{ key: keyof PredictorInputs; label: string; min: number; max: number; suffix: string }> = [
  { key: 'studyHours', label: 'Study hours per week', min: 0, max: 40, suffix: ' hrs' },
  { key: 'mockCount', label: 'Mock tests taken', min: 0, max: 20, suffix: '' },
  { key: 'accuracy', label: 'Accuracy', min: 0, max: 100, suffix: '%' },
  { key: 'vocabulary', label: 'Vocabulary', min: 0, max: 100, suffix: '%' },
  { key: 'confidence', label: 'Confidence', min: 0, max: 100, suffix: '%' },
];

export function BandPredictor() {
  const [inputs, setInputs] = useState(initialInputs);
  const [model, setModel] = useState<tf.LayersModel | null>(null);
  const [modelState, setModelState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [predictedBand, setPredictedBand] = useState(() => fallbackBand(initialInputs));

  useEffect(() => {
    let active = true;
    let loadedModel: tf.LayersModel | undefined;

    void tf.loadLayersModel('/ml/model.json').then((result) => {
      loadedModel = result;
      const warmupInput = tf.zeros([1, 5]);
      const warmupResult = result.predict(warmupInput);
      warmupInput.dispose();
      (Array.isArray(warmupResult) ? warmupResult : [warmupResult]).forEach((tensor) => tensor.dispose());
      if (active) {
        setModel(result);
        setModelState('ready');
      } else {
        result.dispose();
      }
    }).catch(() => {
      loadedModel?.dispose();
      loadedModel = undefined;
      if (active) setModelState('error');
    });

    return () => {
      active = false;
      loadedModel?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!model) {
      setPredictedBand(fallbackBand(inputs));
      return;
    }

    const input = tf.tensor2d([normalizePredictorInputs(inputs)], [1, 5]);
    try {
      const prediction = model.predict(input);
      const outputs = Array.isArray(prediction) ? prediction : [prediction];
      const value = outputs[0].dataSync()[0];
      outputs.forEach((output) => output.dispose());
      setPredictedBand(predictedBandFromOutput(value));
    } catch {
      model.dispose();
      setModel(null);
      setModelState('error');
      setPredictedBand(fallbackBand(inputs));
    } finally {
      input.dispose();
    }
  }, [inputs, model]);

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[22px] leading-tight text-ink">Band predictor</h2>
          <p className="mt-1 text-sm text-muted">Adjust your study profile to estimate a band.</p>
        </div>
        {modelState === 'loading' ? <Skeleton className="h-6 w-24 rounded-full" /> : (
          <Badge tone={modelState === 'ready' ? 'forest' : 'neutral'}>
            {modelState === 'ready' ? 'Model loaded' : 'model not loaded'}
          </Badge>
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="grid gap-4 sm:grid-cols-2">
          {sliders.map(({ key, label, min, max, suffix }) => (
            <Field key={key} label={label} htmlFor={`predictor-${key}`}>
              <div className="flex items-center gap-3">
                <input
                  id={`predictor-${key}`}
                  type="range"
                  min={min}
                  max={max}
                  step={1}
                  value={inputs[key]}
                  aria-label={label}
                  aria-valuetext={`${inputs[key]}${suffix}`}
                  onChange={(event) => setInputs((current) => ({ ...current, [key]: Number(event.target.value) }))}
                  className="min-h-11 w-full accent-indigo"
                />
                <output htmlFor={`predictor-${key}`} className="w-14 shrink-0 text-right text-sm font-semibold tabular text-ink">
                  {inputs[key]}{suffix}
                </output>
              </div>
            </Field>
          ))}
        </div>

        <div className="rounded-card border border-rule bg-bone p-4 text-center">
          <p className="text-sm font-semibold text-muted">Estimated band</p>
          <p className="mt-1 font-display text-[42px] leading-none tabular text-ink" aria-live="polite">{predictedBand.toFixed(1)}</p>
          <BandScale current={predictedBand} className="mt-3" />
          {modelState === 'error' ? <p className="mt-3 text-xs text-muted">Estimated from a linear fallback (model unavailable).</p> : null}
          <p className="mt-3 text-xs text-muted">Estimated from your inputs. Not a test result.</p>
        </div>
      </div>
    </Card>
  );
}
