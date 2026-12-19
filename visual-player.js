'use strict';

// One result owns one renderer. The dialog's AbortSignal releases it on close or remix.
function createFlavorScene({ name, info, sample, signal, paired }) {
  const descriptions = {
    sweet: 'Sweetness opens into glowing flowers.',
    tart: 'Sharp zigzags trace the tart notes.',
    bitter: 'Dark jagged cuts mark the bitterness.',
    rich: 'Deep layers ripple out from the center.',
    crunchy: 'The crunch bursts into fragments.',
    creamy: 'Creamy ribbons fold over each other.',
    fizzy: 'Bubbles rise and pop.',
    chewy: 'Elastic loops stretch and recoil.'
  };
  const panel = element('figure', '', 'flavor-scene');
  const canvas = element('canvas');
  canvas.width = 800;
  canvas.height = 450;
  canvas.setAttribute('role', 'img');
  const strip = element('div', '', 'swatches');
  strip.setAttribute('aria-hidden', 'true');
  const caption = element('figcaption');
  const dot = element('span', '', 'scene-dot');
  const label = element('strong');
  const hex = element('span', '', 'scene-hex');
  caption.append(dot, label, hex);
  const story = element('details', '', 'scene-story');
  const description = element('p');
  story.append(element('summary', 'Visual description'), description);
  const transport = element('div', '', 'visual-transport');
  panel.append(canvas, strip, caption, transport, story);

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => preferences.still || preferences.simple || preferences.screenReader || motion.matches;
  const duration = window.FlavorEngine?.DURATION || 12;
  const poster = info.profile.crunchy ? 1.42 : 3.28;
  let engine, frame, audio, lastPaint = -Infinity, position = 0, start = 0, running = false;
  let independent = !paired;
  const play = element('button', 'Play visual', 'btn primary');
  const seek = element('input');
  seek.type = 'range';
  seek.min = '0';
  seek.max = String(duration);
  seek.step = '0.05';
  seek.setAttribute('aria-label', 'Visual position in seconds');
  const time = element('output');
  time.setAttribute('aria-live', 'off');
  const stillNote = element('p', 'Still image shown with reduced motion.', 'fine');
  transport.append(play, seek, time);
  panel.insertBefore(stillNote, story);
  const active = SamsoraSound.fields.filter(k => info.profile[k]);
  const colorKey = info.corrected || name;
  const automatic = SamsoraSound.appearance(colorKey, info.profile, undefined, info.predicted);
  function recolor(color) {
    const style = SamsoraSound.appearance(colorKey, info.profile, color, info.predicted);
    label.textContent = style.accents.length ? 'Rainbow with a ' + style.colorName + ' base' : style.colorName;
    hex.textContent = style.color.toUpperCase();
    dot.style.backgroundColor = style.color;
    const accent = style.accents;
    const palette = style.color !== automatic.color ? null : sample?.colors || (accent.length ? accent : null);
    strip.replaceChildren();
    const colors = palette || [style.color, style.color, style.color, style.color, style.color];
    colors.forEach((value, i) => {
      const swatch = element('span');
      swatch.style.backgroundColor = value;
      if (!palette) {
        swatch.style.backgroundImage = [
          'linear-gradient(#170a21aa,#170a21aa)', 'linear-gradient(#260c1d55,#260c1d55)',
          'none', 'linear-gradient(#fff4df55,#fff4df55)', 'linear-gradient(#fff4dfaa,#fff4dfaa)'
        ][i];
      }
      strip.append(swatch);
    });
    description.textContent = 'The base color is ' + style.colorName + '. ' +
      (accent.length ? 'The candy pieces span a rainbow of colors. ' : '') +
      active.map(key => descriptions[key]).join(' ');
    canvas.setAttribute('aria-label', name + '. ' + description.textContent);
    if (engine && engine.profile.color !== style.color) {
      engine.setColor(style.color);
      paint();
    }
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    running = false;
    play.textContent = position >= duration ? 'Replay' : 'Play visual';
  }
  function fallback() {
    stop();
    engine?.destroy();
    engine = null;
    canvas.hidden = transport.hidden = stillNote.hidden = true;
    story.open = true;
  }
  // The first impact lines up with the snap, fizz or bend in each arrangement.
  // Sample recordings have their own six-second clock.
  function visualTime() {
    if (!audio || independent) return position;
    const length = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : audio.dataset.sample ? 6 : 9;
    const beat = length === 6 ? 0.32 : info.preset
      ? [0.83, 1.01, 0.78, 0.69, 1.18, 0.88, 1.11][info.index]
      : [0.89, 1.01, 0.99, 0.93, 1.2, 0.88][info.index];
    const onset = FlavorEngine.ON;
    const elapsed = audio.currentTime;
    return elapsed <= beat ? onset * elapsed / beat
      : onset + (duration - onset) * (elapsed - beat) / (length - beat);
  }
  function paint() {
    if (signal.aborted || !engine) return;
    const t = visualTime();
    const preview = reduced() || (t === 0 && !running) || t >= duration;
    try {
      engine.draw(preview ? poster : t);
    } catch {
      fallback();
      return;
    }
    if (independent) {
      seek.value = String(position);
      time.textContent = Math.floor(position) + ' / ' + duration + 's';
    }
  }
  function tick(now) {
    if (!running || signal.aborted) return;
    if (independent) position = Math.max(0, Math.min(duration, (now - start) / 1000));
    if (now - lastPaint >= 1000 / 30 || position >= duration) {
      paint();
      lastPaint = now;
    }
    if (independent && position >= duration) stop();
    if (running) frame = requestAnimationFrame(tick);
  }
  function begin() {
    if (!engine || reduced() || signal.aborted || running) return;
    if (independent && position >= duration) position = 0;
    start = performance.now() - position * 1000;
    running = true;
    lastPaint = -Infinity;
    play.textContent = 'Pause';
    frame = requestAnimationFrame(tick);
  }
  function syncMotion() {
    if (!engine) return;
    if (reduced()) stop();
    transport.hidden = !independent || reduced();
    stillNote.hidden = !reduced();
    paint();
    if (!independent && audio && !audio.paused) begin();
  }
  play.onclick = () => running ? stop() : begin();
  seek.oninput = () => {
    position = Number(seek.value);
    stop();
    paint();
  };
  function follow(player) {
    if (!engine || !player) return;
    independent = false;
    audio = player;
    const sync = () => {
      if (independent) return;
      if (player.paused || player.ended) stop();
      paint();
    };
    player.addEventListener('playing', () => { if (!independent) begin(); }, { signal });
    for (const event of ['pause', 'seeked', 'ended', 'loadedmetadata', 'ratechange']) {
      player.addEventListener(event, sync, { signal });
    }
    syncMotion();
  }
  function silent() {
    stop();
    independent = true;
    audio = null;
    syncMotion();
  }
  recolor(info.color);
  try {
    engine = FlavorEngine.create(canvas, { ...info.profile, color: info.color, seed: info.seed },
      { accents: automatic.accents, accentBase: automatic.color });
    syncMotion();
  } catch {
    fallback();
  }
  motion.addEventListener?.('change', syncMotion, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && independent) stop();
  }, { signal });
  signal.addEventListener('abort', () => {
    stop();
    engine?.destroy();
    engine = null;
  }, { once: true });
  return { panel, follow, silent, recolor, pause: stop, describe: () => description.textContent };
}
