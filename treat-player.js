'use strict';

// Each original has its own arrangement. Times mark audible changes in the score.
const originalCues = [
  [[0, 'A tone swells.'], [0.83, 'A tab clicks open. Bubbles rush over a low chord.'], [3.6, 'A second wave of fizz rises.'], [6.3, 'Two notes descend as the bubbles fade.']],
  [[0, 'A soft chord swells.'], [1, 'A crisp snap scatters crumbs over plucked strings.'], [3.55, 'Another crack, then a low, warm chord.'], [5, 'Three softer crumbles trail into ringing strings.']],
  [[0, 'A bright tone bends upward.'], [1.1, 'Short notes scatter like crumbs over soft strings.'], [3.5, 'A smooth chord slides down.'], [6, 'A high note curls up and settles into the chord.']],
  [[0, 'A quick swell.'], [0.7, 'Five candy shells pop with bending notes.'], [4.3, 'A fast trail of pops sweeps across the stereo field.'], [6.4, 'Three notes drop and fade.']],
  [[0, 'A low sound swells.'], [1, 'A soft draw gives way to rounded, sliding tones.'], [3.4, 'Two thick gulps over a slowly turning chord.'], [6.4, 'The organ sound melts away.']],
  [[0, 'A rising chord.'], [0.9, 'A juicy crunch and a sharp pitch bend.'], [3.6, 'Muted brass slides up and down.'], [6.3, 'Two open notes hang in the air.']],
  [[0, 'A low note and chimes swell together.'], [1.1, 'A single snap. Three chimes fall into a deep hum.'], [3.5, 'A second swell opens into a softer chord.'], [6.4, 'Two low notes linger and fade.']]
];

function soundCues(info) {
  if (info.preset) return originalCues[info.index];
  const p = info.profile;
  const impact = [];
  if (p.crunchy) impact.push('Two quick cracks scatter into crumbs.');
  if (p.fizzy) impact.push('Bubbles rise over a hiss.');
  if (p.tart) impact.push('A sharp note bends upward.');
  if (p.sweet) impact.push('Three chimes ring out.');
  const body = [];
  if (p.chewy) body.push('Short notes stretch and spring back.');
  if (p.bitter) body.push('A rough, low tone wavers.');
  if (p.creamy) body.push('Soft notes glide into each other.');
  if (p.rich) body.push('A deep bass note fills out the chord.');
  return [
    [0, 'A soft chord swells.'],
    [[0.89, 1.01, 0.99, 0.93, 1.2, 0.88][info.index], impact.join(' ') || 'A layered chord opens up.'],
    [2.5, body.join(' ') || 'The notes hang in the air.'],
    [4.2, p.crunchy ? 'Another crack over a new chord.' : 'A second chord rises underneath.'],
    [6.5, p.sweet ? 'One last chime rings as the chord fades.' : 'The low chord fades away.']
  ];
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function adjustFlavors(name, info, remix, scene, visual) {
  const details = element('details', '', 'adjust');
  details.open = Boolean(info.needsDescription);
  const form = element('form');
  const group = element('fieldset');
  group.append(element('legend', 'Which flavors and textures stand out?'));
  const grid = element('div', '', 'flavor-grid');
  const checkboxes = SamsoraSound.fields.map(key => {
    const label = element('label', '', 'option');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.name = key;
    checkbox.checked = info.profile[key];
    label.append(checkbox, key[0].toUpperCase() + key.slice(1));
    grid.append(label);
    return checkbox;
  });
  group.append(grid);
  let color;
  if (visual) {
    const row = element('div', '', 'color-choice');
    const label = element('label', 'Treat color');
    color = element('input');
    color.type = 'color';
    color.id = 'treat-color';
    color.value = info.color;
    label.htmlFor = color.id;
    const value = element('output', color.value.toUpperCase());
    value.htmlFor.add(color.id);
    color.oninput = () => {
      value.textContent = color.value.toUpperCase();
      scene?.recolor(color.value);
    };
    const reset = element('button', 'Reset color', 'inline');
    reset.type = 'button';
    reset.onclick = () => {
      color.value = SamsoraSound.appearance(info.corrected || name, info.profile, undefined, info.predicted).color;
      color.oninput();
    };
    row.append(label, color, value, reset);
    group.append(row);
  }

  const saved = info.source === 'Saved profile' || info.saved;
  const save = element('input');
  save.type = 'checkbox';
  const saveLabel = element('label', '', 'option save-choice');
  saveLabel.append(save, saved ? 'Update saved flavors' : 'Save flavors on this device');
  const update = element('button', 'Apply flavors', 'btn primary');
  const verify = () => { update.disabled = !checkboxes.some(box => box.checked); };
  grid.onchange = verify;
  verify();
  form.onsubmit = event => {
    event.preventDefault();
    if (update.disabled) return;
    const choices = Object.fromEntries(checkboxes.map(box => [box.name, box.checked]));
    const same = checkboxes.every(box => box.checked === info.profile[box.name]);
    const next = same ? { ...info } : SamsoraSound.recipe(choices);
    const chosen = color?.value || info.color;
    const override = info.needsDescription && chosen === info.color ? undefined : chosen;
    next.corrected = info.corrected;
    next.predicted = info.predicted;
    Object.assign(next, SamsoraSound.appearance(info.corrected || name, choices, override, info.predicted));
    next.saved = saved || save.checked;
    next.note = save.checked ? SamsoraSound.remember(name, choices, next.color) : '';
    remix(next);
  };
  form.append(group, saveLabel, update);
  if (saved) {
    const forget = element('button', 'Forget saved flavors', 'inline');
    forget.type = 'button';
    forget.onclick = () => {
      if (SamsoraSound.forget(name)) remix(null);
      else statusText.textContent = 'Could not clear this browser’s saved flavors.';
    };
    form.append(forget);
  }
  details.append(element('summary', visual ? 'Adjust flavors and color' : 'Adjust flavors'), form);
  media.append(details);
}

// Display the actual stereo peaks. Native controls handle keyboard playback and seeking.
function waveform(buffer) {
  const wave = element('div', '', 'sound-wave');
  wave.setAttribute('aria-hidden', 'true');
  const samples = new Int16Array(buffer, 44);
  const peaks = [];
  const count = 96;
  const span = Math.floor(samples.length / count);
  for (let i = 0; i < count; i++) {
    let peak = 0;
    for (let j = i * span; j < (i + 1) * span; j++) peak = Math.max(peak, Math.abs(samples[j]));
    peaks.push(peak);
  }
  const max = Math.max(1, ...peaks);
  for (const peak of peaks) {
    const bar = element('span');
    bar.style.height = Math.max(6, Math.sqrt(peak / max) * 100) + '%';
    wave.append(bar);
  }
  return wave;
}

async function playControls(name, info, signal, container, scene, backup) {
  let cues = soundCues(info);
  const score = element('p', info.instrument + ' · 9 seconds', 'score-name');
  const transcript = element('details');
  const text = element('p', cues.map(cue => cue[1]).join(' '));
  transcript.append(element('summary', 'Sound transcript'), text);
  const region = element('div', '', 'sound-controls');
  const state = element('p', 'Creating your sound…', 'render-state');
  state.setAttribute('role', 'status');
  region.append(state);
  container.append(score, region, transcript);
  const unavailable = () => {
    if (signal.aborted) return;
    state.textContent = 'Audio unavailable. Read the transcript below.';
    region.replaceChildren(state);
    transcript.open = true;
    scene?.silent();
  };
  try {
    let blob;
    try {
      blob = await SamsoraSound.render(info, { signal });
    } catch (error) {
      if (!backup) throw error;
    }
    if (signal.aborted) return;
    const wave = scene && blob ? waveform(await blob.arrayBuffer()) : null;
    if (signal.aborted) return;
    const url = blob && URL.createObjectURL(blob);
    const audio = element('audio');
    audio.controls = true;
    audio.preload = 'metadata';
    audio.setAttribute('aria-label', name + ', nine-second soundscape');
    signal.addEventListener('abort', () => {
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (url) URL.revokeObjectURL(url);
    }, { once: true });
    const caption = element('p', '', 'timed-caption');
    caption.hidden = !preferences.captions;
    const update = () => {
      let line = 'Press play for sound.';
      if (audio.ended) line = 'End of sound.';
      else if (!audio.paused || audio.currentTime) {
        for (const [time, text] of cues) if (audio.currentTime >= time) line = text;
      }
      if (caption.textContent !== line) caption.textContent = line;
      if (wave) {
        const played = audio.currentTime / 9 * wave.childElementCount;
        for (let i = 0; i < wave.childElementCount; i++) {
          wave.children[i].classList.toggle('played', i < played);
        }
      }
    };
    for (const event of ['play', 'timeupdate', 'seeked', 'ended']) audio.addEventListener(event, update);
    update();
    const label = element('label', '', 'option');
    const cc = element('input');
    cc.type = 'checkbox';
    cc.checked = preferences.captions;
    cc.onchange = () => {
      caption.hidden = !cc.checked;
      preferences.captions = cc.checked;
      applyPreferences(true);
    };
    label.append(cc, 'Closed captions');
    state.textContent = 'Your sound is ready. Press play to listen.';
    state.classList.add('sound-sr');
    if (wave) region.append(wave);
    region.append(audio, caption, label);
    // The original sketches have their own timing and do not reflect custom flavors.
    function useSketch() {
      if (signal.aborted) return;
      audio.onerror = unavailable;
      wave?.remove();
      score.textContent = 'Original sample · 6 seconds';
      state.classList.remove('sound-sr');
      state.textContent = 'Your mix is unavailable. You can play the original sample instead.';
      cues = backup.cues.map((line, index) => [index * 2, line]);
      text.textContent = backup.cues.join(' ');
      audio.setAttribute('aria-label', name + ', six-second sample');
      audio.dataset.sample = 'true';
      audio.src = backup.url;
      update();
    }
    scene?.follow(audio);
    audio.onerror = backup ? useSketch : unavailable;
    if (url) audio.src = url;
    else useSketch();
  } catch {
    unavailable();
  }
}

async function presentTreat({ name, info, synthesize, palette, sample, backup, signal, remix }) {
  if (info.needsDescription) {
    adjustFlavors(name, info, remix, null, palette);
    return;
  }
  const active = SamsoraSound.fields.filter(key => info.profile[key]);
  const traits = element('ul', '', 'flavor-list');
  traits.setAttribute('aria-label', 'Flavor and texture');
  for (const key of active) traits.append(element('li', key));
  if (info.note) statusText.textContent = info.note;
  else if (info.source === 'Saved profile') statusText.textContent += ' Using saved flavors.';
  else if (/Interpreted as /.test(info.source)) statusText.textContent += ' ' + info.source.split(' · ').pop() + '.';
  media.append(traits);
  const scene = palette && createFlavorScene({
    name, info, sample, signal, paired: synthesize || !!media.querySelector('audio')
  });
  const experience = element('div', '', scene && synthesize ? 'experience duet' : 'experience');
  if (scene) {
    experience.append(scene.panel);
    const existing = media.querySelector('audio');
    if (existing) scene.follow(existing);
  }
  const playback = element('div', '', 'playback-panel');
  if (synthesize) experience.append(playback);
  media.append(experience);
  const ready = synthesize && playControls(name, info, signal, playback, scene || null, backup);
  adjustFlavors(name, info, remix, scene, palette);
  const read = element('button', 'Read description aloud', 'btn');
  read.setAttribute('aria-haspopup', 'dialog');
  read.onclick = () => {
    if (scene) scene.pause();
    readAloud([
      name + '. ' + active.join(', ') + '.', sample?.description, scene && scene.describe()
    ].filter(Boolean));
  };
  media.append(read);
  await ready;
}
