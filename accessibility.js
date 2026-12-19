'use strict';

// All seven pages use the same preferences. Keep the scanner's mode independent
// from layout, speech, and captions so people can combine them freely.
const defaults = {
  mode: 'both', size: '100', theme: 'cream', font: 'original', rate: '1',
  captions: true, simple: false, targets: false, still: false, spacing: false,
  links: false, focus: false, screenReader: false
};
const preferences = { ...defaults };
const storageKey = 'samsora-settings';
const modes = ['sound', 'visual', 'both'];
const modeNames = { sound: 'Sound', visual: 'Visuals', both: 'Both' };
const check = (id, label, hint = '') => `
  <label class="option"><input type="checkbox" id="${id}">
    <span>${label}${hint ? `<small>${hint}</small>` : ''}</span>
  </label>`;
const closeButton = '<button class="close" aria-label="Close"><svg aria-hidden="true"><use href="#close"/></svg></button>';
const listenIcon = '<svg aria-hidden="true"><use href="#sound"/></svg>';

$('#settings').insertAdjacentHTML('beforebegin',
  `<button id="listen" aria-label="Read page aloud" title="Read page aloud" aria-haspopup="dialog">${listenIcon}</button>`);
document.body.insertAdjacentHTML('beforeend', `
  <dialog id="preferences" aria-labelledby="pref-title">
    <div class="pref-body">
      <button class="close" aria-label="Close settings" autofocus><svg aria-hidden="true"><use href="#close"/></svg></button>
      <h2 id="pref-title">Accessibility</h2>
      <p class="fine">Choose what feels comfortable. Changes apply right away.</p>
      <div class="quick-options">
        <button id="read-page" class="btn" aria-haspopup="dialog">${listenIcon} Read page aloud</button>
        ${check('screenReader', 'Screen reader mode', 'Large controls and shortcuts for VoiceOver and TalkBack.')}
      </div>
      <details open>
        <summary>Text &amp; contrast</summary>
        <label class="choice">Text size
          <select id="size">
            <option value="100">100%</option><option value="125">125%</option>
            <option value="150">150%</option><option value="200">200%</option>
          </select>
        </label>
        <label class="choice">Colors
          <select id="theme">
            <option value="cream">Warm cream</option><option value="contrast">High contrast</option>
            <option value="night">Dark</option><option value="yellow">Yellow on black</option>
          </select>
        </label>
        <label class="choice">Font
          <select id="font"><option value="original">Original</option><option value="plain">Simple sans serif</option>
            <option value="dyslexic">OpenDyslexic</option></select>
        </label>
        ${check('spacing', 'More space between letters, words and lines')}
      </details>
      <details>
        <summary>Audio &amp; captions</summary>
        <label class="choice">Reading speed
          <select id="rate"><option value="0.65">Slower (0.65×)</option><option value="0.85">Slow (0.85×)</option>
            <option value="1">Normal (1×)</option><option value="1.25">Fast (1.25×)</option><option value="1.5">Faster (1.5×)</option></select>
        </label>
        ${check('captions', 'Closed captions', 'Show timed descriptions of generated sounds. A transcript is always available.')}
        <p class="fine">Speech uses your browser’s voices. It only starts when you ask.</p>
      </details>
      <details>
        <summary>Navigation &amp; motion</summary>
        ${check('targets', 'Larger touch targets')}
        ${check('links', 'Underline links')}
        ${check('focus', 'Extra keyboard focus highlight')}
        ${check('still', 'Reduce motion')}
        ${check('simple', 'Hide decorative images')}
      </details>
      <details id="mode-options">
        <summary>Scanner mode · <span id="mode-name"></span></summary>
        <fieldset class="presets">
          <legend>How would you like to explore?</legend>
          <label><input type="radio" name="preset" value="sound"><span>Sound<small>Audio only</small></span></label>
          <label><input type="radio" name="preset" value="visual"><span>Visuals<small>No audio</small></span></label>
          <label><input type="radio" name="preset" value="both"><span>Both<small>Sound and visuals</small></span></label>
        </fieldset>
      </details>
      <p class="fine" id="save-note" role="status">This browser remembers your choices.</p>
    </div>
    <div class="pref-actions"><button id="reset-access" aria-label="Reset all settings">Reset</button><button class="btn primary done">Done</button></div>
  </dialog>
  <dialog id="reader" aria-labelledby="reader-title">
    ${closeButton}
    <h2 id="reader-title">Read aloud</h2>
    <p id="reader-position" class="fine"></p>
    <p id="reader-text" tabindex="0"></p>
    <div class="reader-controls">
      <button id="previous" aria-label="Previous passage" title="Previous passage"><svg aria-hidden="true"><use href="#next"/></svg><span>Previous</span></button>
      <button id="play" class="btn primary">Pause</button>
      <button id="next-part" aria-label="Next passage" title="Next passage"><span>Next</span><svg aria-hidden="true"><use href="#next"/></svg></button>
    </div>
    <p class="fine" id="speech-note" role="status"></p>
    <button class="btn done">Stop and close</button>
  </dialog>
`);

const settings = $('#preferences');
const reader = $('#reader');
const shortcuts = document.createElement('nav');
shortcuts.className = 'quick-links wrap';
shortcuts.setAttribute('aria-label', 'Page shortcuts');
shortcuts.innerHTML = `<a href="#main">Main content</a>
  ${$('#samples-title') ? '<a href="#samples-title">Sample treats</a>' : ''}
  ${$('#scanner') ? '<a href="#scanner-controls">Scanner controls</a>' : '<a href="scanner.html">Treat scanner</a>'}
  <button data-preferences aria-haspopup="dialog">Accessibility settings</button>`;
$('.masthead').after(shortcuts);

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved) return;
    // Migrate the first version's large-text and contrast checkboxes.
    if (saved.large) preferences.size = '125';
    if (saved.contrast) preferences.theme = 'contrast';
    for (const [key, value] of Object.entries(defaults)) {
      if (key === 'mode') {
        if (modes.includes(saved.mode)) preferences.mode = saved.mode;
      } else if (typeof value === 'boolean' ? typeof saved[key] === 'boolean'
        : Array.from($('#' + key).options).some(o => o.value === saved[key])) {
        preferences[key] = saved[key];
      }
    }
  } catch {
    $('#save-note').textContent = 'Settings may only last for this page.';
  }
}

function applyPreferences(save = false) {
  const root = document.documentElement;
  for (const key of Object.keys(defaults)) {
    if (key === 'mode') continue;
    const control = $('#' + key);
    if (control.type === 'checkbox') {
      control.checked = preferences[key];
      root.classList.toggle(key, preferences[key]);
    } else control.value = preferences[key];
  }
  root.classList.toggle('large', preferences.size !== '100');
  root.classList.toggle('contrast', preferences.theme === 'contrast');
  root.classList.toggle('roomy', Number(preferences.size) >= 150 || preferences.font === 'dyslexic');
  root.dataset.theme = preferences.theme;
  root.dataset.font = preferences.font;
  root.style.fontSize = preferences.size + '%';
  shortcuts.hidden = !preferences.screenReader;
  $('#mode-name').textContent = modeNames[preferences.mode];
  const create = $('#treat-form button');
  if (create) {
    const quiet = preferences.mode === 'visual';
    create.querySelector('span').textContent = quiet ? 'See colors' : 'Hear it';
    create.querySelector('use').setAttribute('href', quiet ? '#eye' : '#sound');
  }
  document.querySelectorAll('.modes input, .presets input').forEach(input => {
    input.checked = input.value === preferences.mode;
  });
  if (save) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      $('#save-note').textContent = 'Storage unavailable. Changes apply to this page only.';
    }
  }
}
loadSettings();
const requestedMode = new URLSearchParams(location.search).get('mode');
if ($('#scanner') && modes.includes(requestedMode)) {
  preferences.mode = requestedMode;
  history.replaceState(null, '', location.pathname);
}
applyPreferences();
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    loadSettings();
    applyPreferences();
  }
});
// Keep the whole label in view when a preference reflows the panel.
function revealSetting(input) {
  if (!settings.open || !settings.contains(input)) return;
  const row = input.closest('label');
  const fits = row && row.offsetHeight + 24 <= $('.pref-body').clientHeight;
  (fits ? row : input).scrollIntoView({ block: 'nearest' });
}
settings.addEventListener('focusin', event => {
  if (event.target.closest('.pref-body')) revealSetting(event.target);
});
document.querySelectorAll('#preferences input, #preferences select, .modes input').forEach(input => {
  input.addEventListener('change', () => {
    if (input.type === 'radio') preferences.mode = input.value;
    else preferences[input.id] = input.type === 'checkbox' ? input.checked : input.value;
    applyPreferences(true);
    // A native picker can change the value without moving DOM focus.
    if (settings.open && document.activeElement !== input) input.focus({ preventScroll: true });
    revealSetting(input);
    if (input.id === 'font') {
      document.fonts.ready.then(() => {
        if (document.activeElement === input) revealSetting(input);
      });
    }
  });
});
$('#reset-access').onclick = () => {
  Object.assign(preferences, defaults);
  $('#save-note').textContent = 'All settings reset to defaults.';
  applyPreferences(true);
};
document.querySelectorAll('#settings, [data-preferences]').forEach(button => {
  button.onclick = () => {
    const modeFirst = !!button.closest('.samples, .hero-actions');
    $('#mode-options').open = modeFirst;
    settings.showModal();
    $('.pref-body').scrollTop = 0;
    if (modeFirst) $('.presets input:checked').focus();
  };
});

// Use short passages so pause/resume works even on mobile browsers that
// implement speechSynthesis.pause() as a cancellation. Never read form values.
let passages = [];
let position = 0;
let currentSpeech = null;
function stopSpeech() {
  if (!currentSpeech) return;
  currentSpeech = null;
  window.speechSynthesis.cancel();
}
function readPart(play) {
  stopSpeech();
  $('#reader-position').textContent = `Passage ${position + 1} of ${passages.length}`;
  $('#previous').disabled = position === 0;
  $('#next-part').disabled = position === passages.length - 1;
  $('#reader-text').textContent = passages[position];
  $('#reader-text').scrollTop = 0;
  $('#speech-note').textContent = '';
  $('#play').textContent = 'Read';
  if (!play) return;
  function unavailable() {
    currentSpeech = null;
    $('#play').textContent = 'Retry';
    $('#speech-note').textContent = 'Speech unavailable. You can still read each passage with Previous and Next.';
  }
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return unavailable();
  const speech = new SpeechSynthesisUtterance(passages[position]);
  speech.lang = document.documentElement.lang;
  speech.rate = Number(preferences.rate);
  speech.onend = () => {
    if (currentSpeech !== speech) return;
    currentSpeech = null;
    if (position + 1 < passages.length) {
      position++;
      readPart(true);
    } else {
      $('#play').textContent = 'Replay';
      $('#speech-note').textContent = 'End of reading.';
    }
  };
  speech.onerror = () => { if (currentSpeech === speech) unavailable(); };
  currentSpeech = speech;
  $('#play').textContent = 'Pause';
  try { window.speechSynthesis.speak(speech); } catch { unavailable(); }
}
function readAloud(texts) {
  passages = texts.flatMap(text => text.split(/(?<=[.!?])\s+/))
    .map(text => text.trim()).filter(Boolean);
  if (!passages.length) return;
  document.querySelectorAll('audio, video[controls]').forEach(el => el.pause());
  position = 0;
  reader.showModal();
  readPart(true);
}
function readPage() {
  if (settings.open) settings.close();
  // Read each visible block once, including its inline links. Skip editable
  // fields and their contents, but keep static form instructions and labels.
  const blocks = 'h1,h2,h3,p,legend,.sample,.btn,.text-link,label,li:not(:has(p))';
  const content = document.querySelectorAll(`main :is(${blocks})`);
  readAloud([...content].filter(el => el.getClientRects().length &&
    !el.closest('[hidden], [aria-hidden="true"], [contenteditable], textarea, select') &&
    !el.parentElement.closest(blocks))
    .map(el => el.innerText.replace(/\s+/g, ' ')));
}
$('#listen').onclick = $('#read-page').onclick = readPage;
$('#play').onclick = () => {
  if (currentSpeech) {
    stopSpeech();
    $('#play').textContent = 'Resume';
    $('#speech-note').textContent = 'Resume repeats this passage.';
  } else {
    if ($('#play').textContent === 'Replay') position = 0;
    readPart(true);
  }
};
for (const [id, step] of [['previous', -1], ['next-part', 1]]) {
  $('#' + id).onclick = () => {
    position += step;
    readPart(!!currentSpeech);
  };
}
reader.addEventListener('close', stopSpeech);
window.addEventListener('pagehide', () => { if (reader.open) reader.close(); stopSpeech(); });
