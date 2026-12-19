import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sound from '../samsora-sound.js';
import { rankMatches, describePhoto } from '../scan.mjs';
import { rankPhotos } from '../assets/vision/web-match.mjs';

const names = JSON.parse(readFileSync(new URL('../assets/vision/names.json', import.meta.url)));
assert.equal(new Set(names).size, names.length);
for (const name of names) {
  assert.equal(sound.searchLibrary(name)[0].name, name);
  const info = await sound.analyze(name, { device: false });
  assert.ok(!info.needsDescription && Object.values(info.profile).some(Boolean), name);
}
for (const item of sound.searchLibrary()) assert.ok(names.includes(item.name), item.name);

const labels = ['Macaron', 'Eclair', 'Oreo', 'Cupcake'];
const rank = scores => rankMatches(labels, new Float32Array(scores));
// Last two scores represent competing non-treat descriptions.
assert.equal(rank([.23, .21, .25, .34, .22, .19]).match, 'Cupcake');
const close = rank([.32, .31, .24, .21, .22, .19]);
assert.ok(!close.match);
assert.deepEqual(close.choices, ['Macaron', 'Eclair']);
assert.deepEqual(rank([.23, .21, .25, .22, .17, .19]).choices, []);
assert.deepEqual(rank([.33, .23, .24, .21, .34, .19]).choices, []);
assert.throws(() => rank([NaN, .23, .24, .21, .34, .19]));
assert.throws(() => rank([.35, .23, .24, .21]));
console.log(names.length + ' library matches, original tracks and ranking checks passed.');

const features = JSON.parse(readFileSync(new URL('../assets/vision/features.json', import.meta.url)));
for (const feature of features) assert.ok(feature.traits.every(trait => sound.fields.includes(trait)));
const clues = features.map(({label}) => ({ pastry: .315, flaky: .322 }[label] || .15));
const raw = { names: labels, scores: [.2, .22, .21, .18, .304, .12], features, clues };
assert.deepEqual(rank(raw.scores).choices, []);
const estimate = describePhoto(raw);
assert.equal(estimate.name, 'Flaky pastry');
assert.deepEqual(estimate.traits, ['sweet', 'rich', 'crunchy']);
assert.equal(describePhoto({ ...raw, scores: [...raw.scores, .38] }), null);
assert.equal(describePhoto({ ...raw, clues: clues.map(() => .12) }), null);
const photoTraits = estimate.traits;
const info = await sound.analyze('Unlisted sweet', { photoTraits });
assert.equal(info.source, 'Photo estimate');
assert.ok(info.profile.crunchy && info.profile.rich && !info.needsDescription);
assert.equal((await sound.analyze('Pepsi', { photoTraits })).preset, true);
sound.remember('Unlisted sweet', { ...info.profile, crunchy: false });
assert.equal((await sound.analyze('Unlisted sweet', { photoTraits })).profile.crunchy, false);
sound.forget('Unlisted sweet');
console.log('Visual cues, unfamiliar names and profile precedence passed.');

// An article title alone is insufficient. A strong visual match can be a
// completely new name, and close matches must remain choices.
const reference = (name, cosine, hint = 0) => ({
  page: { name, description: 'Sweet pastry', pageid: 14 },
  vector: [cosine, Math.sqrt(1 - cosine ** 2)], hint
});
const compare = (...refs) => rankPhotos([1, 0], refs);
assert.equal(compare(reference('Chocolate', .52, .38)).web, null);
assert.equal(compare(reference('New pastry', .94), reference('Chocolate', .5, .37)).web.name, 'New pastry');
assert.equal(compare(reference('Croissant', .78, .33), reference('Pastry', .75, .3)).web.name, 'Croissant');
const tie = compare(reference('Apple pie', .74, .32), reference('Danish pastry', .73, .32));
assert.equal(tie.web, null);
assert.deepEqual(tie.alternatives.map(item => item.name), ['Apple pie', 'Danish pastry']);
assert.equal((await sound.analyze('Croissant', {device:false})).profile.crunchy, true);
assert.equal((await sound.analyze('Apple pie', {device:false})).profile.tart, true);
console.log('Web photo ranking and name-based sound generation passed.');
