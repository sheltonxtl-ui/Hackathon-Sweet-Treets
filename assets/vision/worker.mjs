import * as ort from './ort.wasm.min.mjs';

import { rankMatches, describePhoto } from './match.mjs';

function loadBinary(path, report) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', path);
    xhr.responseType = 'arraybuffer';
    xhr.onprogress = report;
    xhr.onerror = () => reject(new Error('Download failed'));
    xhr.onload = () => {
      if (xhr.status !== 200) return reject(new Error('Missing scanner file'));
      resolve(new Uint8Array(xhr.response));
    };
    xhr.send();
  });
}

self.onmessage = async ({ data: { pixels: rgba, online } }) => {
  try {
    const files = [];
    const progress = index => ({ loaded, total }) => {
      files[index] = { loaded, total };
      // Keep the progress bar indeterminate when the host omits Content-Length.
      const fraction = files[0]?.total && files[1]?.total
        ? (files[0].loaded + files[1].loaded) / (files[0].total + files[1].total)
        : null;
      self.postMessage({ fraction });
    };
    const [model, wasm, names, features] = await Promise.all([
      loadBinary('treats.onnx', progress(0)),
      loadBinary('ort-wasm-simd-threaded.wasm', progress(1)),
      fetch('names.json').then(response => response.json()),
      fetch('features.json').then(response => response.json())
    ]);
    self.postMessage({ matching: true });
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = wasm;
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    function inputFor(rgba) {
      // TinyCLIP expects normalized RGB planes, in channel-first order.
      const mean = [0.48145466, 0.4578275, 0.40821073];
      const std = [0.26862954, 0.26130258, 0.27577711];
      const size = 224 * 224;
      const pixels = new Float32Array(3 * size);
      for (let c = 0; c < 3; c++) {
        for (let i = 0; i < size; i++) {
          pixels[c * size + i] = (rgba[4 * i + c] / 255 - mean[c]) / std[c];
        }
      }
      return new ort.Tensor('float32', pixels, [1, 3, 224, 224]);
    }
    const output = await session.run({ pixel_values: inputFor(rgba) });
    const scores = output.scores.data;
    const result = rankMatches(names, scores);
    if (!result.match) {
      result.estimate = describePhoto({ names, scores, features, clues: output.clues.data });
      if (online) {
        try {
          const { searchPhotos } = await import('./web-match.mjs');
          const terms = await fetch('search-terms.json').then(response => response.json());
          const found = await searchPhotos({
            ...result, names, scores, terms, hints: output.hints.data, scan: output.image_embeds.data,
            onSearch: () => self.postMessage({ searching: true }),
            encode: async pixels => {
              const reference = await session.run({ pixel_values: inputFor(pixels) }, ['image_embeds']);
              return reference.image_embeds.data;
            }
          });
          Object.assign(result, found);
        } catch {
          result.unavailable = true;
        }
      }
    }
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
