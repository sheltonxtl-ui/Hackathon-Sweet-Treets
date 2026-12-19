// Cosine similarities, not probabilities. Require a margin over non-treats
// and over the next best treat before opening an experience automatically.
export function rankMatches(names, scores) {
  if (scores.length <= names.length || !scores.every(Number.isFinite)) {
    throw new Error('Invalid scanner output');
  }
  const other = Math.max(...scores.slice(names.length));
  const ranked = names.map((name, i) => ({ name, score: scores[i] }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0].score;
  if (best < 0.265 || best - other < 0.025) return { choices: [] };
  const choices = ranked.slice(0, 3)
    .filter(item => item.score >= best - 0.045 && item.score > other)
    .map(item => item.name);
  const clear = best >= 0.295 && best - other >= 0.05 && best - ranked[1].score >= 0.018;
  return { choices, match: clear ? choices[0] : null };
}

// A form and a visible detail can be useful even when none of the named
// treats fits. Keep the same non-food competition as the first pass.
export function describePhoto({ features, clues, scores, names }) {
  if (!clues || features.length !== clues.length || !clues.every(Number.isFinite)) return null;
  const other = Math.max(...scores.slice(names.length));
  const ranked = features.map((feature, i) => ({ ...feature, score: clues[i] }))
    .sort((a, b) => b.score - a.score);
  const [form, runnerUp] = ranked.filter(item => item.group === 'form');
  const detail = ranked.find(item => item.group === 'detail');
  if (!form || !detail || form.score < 0.26 || form.score <= other) return null;
  // A pastry can also score highly as bread. Require corroboration from
  // a strong texture cue if a competing subject is close.
  if (form.score - other < 0.02 && (form.score < 0.30 || detail.score < 0.29)) return null;
  const specific = !runnerUp || form.score - runnerUp.score >= 0.01;
  const noun = specific ? form.label : 'dessert';
  const useDetail = detail.score >= 0.245 && !noun.includes(detail.label.split('-')[0]);
  if (!specific && !useDetail) return null;
  const label = useDetail ? detail.label + ' ' + noun : noun;
  const traits = new Set(['sweet', ...(specific ? form.traits : []), ...(useDetail ? detail.traits : [])]);
  return { name: label[0].toUpperCase() + label.slice(1), traits: [...traits] };
}
