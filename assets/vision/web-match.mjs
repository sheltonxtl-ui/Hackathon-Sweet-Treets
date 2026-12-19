// Retrieve candidate article photos. Only model vocabulary goes into these GETs.
// Both the scan and its normalized image vector stay inside the worker.
const requestOptions = { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' };
const food = /\b(?:desserts?|sweets?|pastr(?:y|ies)|cakes?|buns?|pies?|bread|custard|chocolate|biscuits?|cookies?|cand(?:y|ies)|confection\w*|fruit\w*|pudding|drinks?|beverage|ice cream|doughnuts?|dumplings?|snacks?|waffles?|fritters?|tarts?|syrup)\b/i;
const exclude = /\b(?:disambiguation|film|television|song|band|album|company|chef|restaurant|list of|character|kitchen|utensil|equipment|meat|chicken|pot pie|savou?ry)\b/i;

async function pages(params, signal) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    prop: 'pageimages|description', pithumbsize: '250', pilimit: '12', ...params
  });
  const response = await fetch(url, { ...requestOptions, signal });
  if (!response.ok) throw Error('Web search unavailable');
  const data = await response.json();
  if (data.error) throw Error('Web search unavailable');
  return data.query?.pages || [];
}

function candidate(page, direct) {
  const { title, description = '', thumbnail, pageid } = page;
  if (!Number.isSafeInteger(pageid) || pageid <= 0 || typeof title !== 'string' || !title || title.length > 80 ||
      typeof description !== 'string' || !/^\p{L}/u.test(title) ||
      !thumbnail || !/^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/thumb\/[^?]+\.(?:jpe?g|png|webp)(?:\?|$)/i.test(thumbnail.source)) return;
  if (exclude.test(title + ' ' + description) || (!direct && !food.test(description))) return;
  const name = title.replace(/ \([^()]*\)$/, '');
  if (/^(?:pie|cake|dessert|pastry|confectionery|candy|fruit|snack|food|bread)$/i.test(name)) return;
  return { name, description: description.slice(0, 160), pageid, url: thumbnail.source };
}

async function thumbnailPixels(url, signal) {
  const response = await fetch(url, { ...requestOptions, signal });
  if (!response.ok || !/^image\/(?:jpeg|png|webp)\b/i.test(response.headers.get('content-type'))) throw Error();
  const blob = await response.blob();
  if (blob.size > 1024 * 1024) throw Error();
  const bitmap = await createImageBitmap(blob);
  try {
    const ctx = new OffscreenCanvas(224, 224).getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 224, 224);
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 224, 224);
    return ctx.getImageData(0, 0, 224, 224).data;
  } finally {
    bitmap.close();
  }
}

// Never take a text search result as an identification. Compare normalized
// vectors from the same vision encoder and reject close or weak neighbors.
export function rankPhotos(scan, references) {
  const ranked = references.map(({ vector, page, hint = 0 }) => {
    const similarity = vector.reduce((sum, value, i) => sum + scan[i] * value, 0);
    // A matching caption can break a visual tie, but can't rescue a weak photo.
    const score = similarity + Math.min(0.08, Math.max(0, hint - 0.28));
    return { page, hint, similarity, score };
  }).filter(item => Number.isFinite(item.score)).sort((a, b) => b.score - a.score);
  const [first, second] = ranked;
  const possible = item => item.similarity >= 0.84 || (item.similarity >= 0.70 && item.hint >= 0.29);
  const matches = ranked.filter(possible).slice(0, 3).map(({ page }) => {
    const { name, description, pageid } = page;
    return { name, description, pageid };
  });
  const clear = first && possible(first) && (second
    ? first.score - second.score >= 0.035
    : first.similarity >= 0.9);
  return { web: clear ? matches[0] : null, alternatives: clear ? matches.slice(1) : matches };
}

export async function searchPhotos({ scan, terms, hints, names, scores, estimate, choices, encode, onSearch }) {
  const signal = AbortSignal.timeout(9000);
  const labels = [...terms, ...names].map((name, i) => ({
    name, score: i < terms.length ? hints[i] : scores[i - terms.length]
  })).sort((a, b) => b.score - a.score);
  // Skip empty frames and unrelated subjects, even if a search term is first.
  const other = Math.max(...scores.slice(names.length));
  if (!estimate && !choices.length && (labels[0].score < 0.275 || labels[0].score < other + 0.025)) return {};
  onSearch();
  const titles = [...new Set([...choices, ...labels.slice(0, 5).map(item => item.name)])];
  const query = estimate?.name || choices[0] || titles[0];
  const [direct, related] = await Promise.allSettled([
    pages({ titles: titles.join('|'), redirects: '1' }, signal),
    pages({ generator: 'search', gsrsearch: query, gsrlimit: '12', gsrnamespace: '0' }, signal)
  ]);
  if (!direct.value && !related.value) return { unavailable: true };
  const unique = new Map();
  for (const result of [direct, related]) {
    for (const raw of (result.value || []).sort((a, b) => a.index - b.index)) {
      const page = candidate(raw, result === direct);
      if (page && !unique.has(page.url)) unique.set(page.url, page);
    }
  }
  const queue = [...unique.values()].slice(0, 10);
  const references = [];
  // Bound downloads and run one inference at a time in the existing session.
  while (queue.length && !signal.aborted) {
    const batch = queue.splice(0, 3);
    const images = await Promise.allSettled(batch.map(page => thumbnailPixels(page.url, signal)));
    for (const [i, image] of images.entries()) {
      if (!image.value || signal.aborted) continue;
      const page = batch[i];
      const hint = labels.find(item => item.name.toLowerCase() === page.name.toLowerCase())?.score || 0;
      references.push({ page, hint, vector: await encode(image.value) });
    }
  }
  return { ...rankPhotos(scan, references), unavailable: !references.length && unique.size > 0 };
}
