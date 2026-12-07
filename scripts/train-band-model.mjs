import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as tf from '@tensorflow/tfjs';

const OUT = resolve('public/ml');
mkdirSync(OUT, { recursive: true });

// Deterministic synthetic cohort. The model is a study-effort -> band estimator,
// not an official IELTS predictor.
let seed = 20261207;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const SAMPLES = 2400;
const xs = [];
const ys = [];
for (let index = 0; index < SAMPLES; index += 1) {
  const study = random();
  const mocks = random();
  const accuracy = 0.35 + random() * 0.6;
  const vocabulary = 0.3 + random() * 0.7;
  const confidence = 0.2 + random() * 0.8;
  const noise = (random() - 0.5) * 0.45;
  const band = Math.max(4, Math.min(9, 4 + 1.6 * study + 0.9 * mocks + 1.4 * accuracy + 0.8 * vocabulary + 0.5 * confidence + noise));
  xs.push([study, mocks, accuracy, vocabulary, confidence]);
  ys.push([(band - 4) / 5]);
}

const input = tf.tensor2d(xs);
const output = tf.tensor2d(ys);

const model = tf.sequential();
model.add(tf.layers.dense({ inputShape: [5], units: 16, activation: 'relu' }));
model.add(tf.layers.dense({ units: 8, activation: 'relu' }));
model.add(tf.layers.dense({ units: 1, activation: 'sigmoid' }));
model.compile({ optimizer: tf.train.adam(0.01), loss: 'meanSquaredError' });

console.log('Training band model on', SAMPLES, 'synthetic samples…');
await model.fit(input, output, { epochs: 60, batchSize: 64, shuffle: true, verbose: 0 });
const lossTensor = model.evaluate(input, output);
const loss = Number((await lossTensor.data())[0]);
lossTensor.dispose();
console.log('Final loss:', loss.toFixed(5));

await model.save(
  tf.io.withSaveHandler(async (artifacts) => {
    const modelJson = {
      modelTopology: artifacts.modelTopology,
      format: artifacts.format,
      generatedBy: artifacts.generatedBy,
      convertedBy: artifacts.convertedBy,
      weightsManifest: [{ paths: ['./weights.bin'], weights: artifacts.weightSpecs }],
    };
    writeFileSync(resolve(OUT, 'model.json'), JSON.stringify(modelJson));
    writeFileSync(resolve(OUT, 'weights.bin'), Buffer.from(artifacts.weightData));
    return {
      modelArtifactsInfo: {
        dateSaved: new Date(),
        modelTopologyType: 'JSON',
        modelTopologyBytes: 0,
        weightSpecsBytes: 0,
        weightDataBytes: artifacts.weightData.byteLength,
      },
    };
  }),
);

writeFileSync(
  resolve(OUT, 'metadata.json'),
  JSON.stringify(
    {
      name: 'IELTS band estimator',
      features: ['studyHours', 'mockCount', 'accuracy', 'vocabulary', 'confidence'],
      ranges: { studyHours: [0, 40], mockCount: [0, 20], accuracy: [0, 100], vocabulary: [0, 100], confidence: [0, 100] },
      output: 'band 4.0–9.0',
      samples: SAMPLES,
      loss,
      trainedAt: new Date().toISOString(),
      note: 'Synthetic training data. An estimate for practice, not an official IELTS result.',
    },
    null,
    2,
  ),
);

console.log('Wrote public/ml/model.json, weights.bin, metadata.json');
