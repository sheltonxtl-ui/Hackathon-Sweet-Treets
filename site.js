'use strict';

// Shared site navigation, dialogs and display settings. No external requests.
const page = document.body.dataset.page;
const logo = '<a class="logo" href="index.html"><img src="assets/cherries.svg" width="46" height="46" alt="">Samsora</a>';
const links = [
  ['home', 'Home', 'index.html'],
  ['experiences', 'Experiences', 'experiences.html'],
  ['about', 'About', 'about.html'],
  ['contact', 'Contact', 'contact.html']
];
function navLink([id, name, href]) {
  return `<a href="${href}"${page === id ? ' aria-current="page"' : ''}>${name}</a>`;
}

document.body.insertAdjacentHTML('afterbegin', `
  <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="symbols">
    <symbol id="camera" viewBox="0 0 24 24"><path d="M8 6 9.5 3.5h5L16 6h3.5A2.5 2.5 0 0 1 22 8.5v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-9A2.5 2.5 0 0 1 4.5 6Z"/><circle cx="12" cy="13" r="4"/></symbol>
    <symbol id="upload" viewBox="0 0 24 24"><path d="M12 15V3m-5 5 5-5 5 5M3.5 14v4.5a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V14"/></symbol>
    <symbol id="sparkles" viewBox="0 0 24 24"><path d="M10 4q1.4 8 8 9-6.6 1-8 9-1.4-8-8-9 6.6-1 8-9ZM19 2v6m-3-3h6"/></symbol>
    <symbol id="eye" viewBox="0 0 24 24"><path d="M1.5 12Q5 4.5 12 4.5T22.5 12Q19 19.5 12 19.5T1.5 12Z"/><circle cx="12" cy="12" r="3.6"/></symbol>
    <symbol id="sound" viewBox="0 0 24 24"><path d="M3 17v-5a9 9 0 1 1 18 0v5"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/></symbol>
    <symbol id="help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.7"/><path d="M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 2.5M12 17v.2"/></symbol>
    <symbol id="access" viewBox="0 0 24 24"><circle cx="12" cy="4" r="2"/><path d="M3 8q9 3 18 0m-9 2v4m-5 7 5-7 5 7"/></symbol>
    <symbol id="next" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></symbol>
    <symbol id="close" viewBox="0 0 24 24"><path d="m5 5 14 14M5 19 19 5"/></symbol>
    <symbol id="menu" viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></symbol>
    <symbol id="mail" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/></symbol>
    <symbol id="down" viewBox="0 0 24 24"><path d="M12 4v16m-7-7 7 7 7-7"/></symbol>
  </svg>
  <a class="skip" href="#main">Skip to content</a>
  <header class="masthead">
    <div class="wrap topbar">
      ${logo}
      <button class="menu-toggle" aria-expanded="false" aria-controls="primary-nav" aria-label="Menu">
        <svg aria-hidden="true"><use href="#menu"/></svg>
      </button>
      <nav aria-label="Main" id="primary-nav">
        ${links.map(navLink).join('')}
        <a class="mobile-scan" href="scanner.html">Scan a treat</a>
      </nav>
      <div class="tools">
        <button id="settings" aria-label="Accessibility" aria-haspopup="dialog"><svg aria-hidden="true"><use href="#access"/></svg><span>Accessibility</span></button>
        ${page === 'scanner'
          ? '<button id="guide" aria-label="How it works" aria-haspopup="dialog"><svg aria-hidden="true"><use href="#help"/></svg><span>How it works</span></button>'
          : '<a class="btn primary nav-scan" href="scanner.html">Scan a treat</a>'}
      </div>
    </div>
  </header>`);

document.body.insertAdjacentHTML('beforeend', `
  <footer>
    <div class="wrap">
      <div class="footer-main">
        <div>${logo}<p>Sweet treats, your way. Sound, color, or both.</p></div>
        <nav aria-label="Explore">
          <strong>Explore</strong>
          <a href="scanner.html">Treat scanner</a>
          <a href="index.html#how-it-works">How it works</a>
          ${navLink(links[1])}
        </nav>
        <nav aria-label="About Samsora">
          <strong>Samsora</strong>
          ${navLink(links[2])}
          ${navLink(links[3])}
          <button data-preferences aria-haspopup="dialog">Accessibility</button>
        </nav>
      </div>
      <div class="footer-base">
        <span>© ${new Date().getFullYear()} Samsora</span>
        ${navLink(['privacy', 'Privacy Policy', 'privacy.html'])}
        ${navLink(['terms', 'Terms of Service', 'terms.html'])}
      </div>
    </div>
  </footer>
  <dialog id="preferences" aria-labelledby="pref-title">
    <button class="close" aria-label="Close"><svg aria-hidden="true"><use href="#close"/></svg></button>
    <h2 id="pref-title">Accessibility</h2>
    <p>Choose what feels comfortable today. You can switch modes for any treat in the scanner.</p>
    <fieldset class="presets">
      <legend>How would you like to explore?</legend>
      <label><input type="radio" name="preset" value="sound"><span>Sound<small>Audio only</small></span></label>
      <label><input type="radio" name="preset" value="visual"><span>Visuals<small>Colors and shapes, no sound</small></span></label>
      <label><input type="radio" name="preset" value="both"><span>Both<small>Sound and visuals together</small></span></label>
    </fieldset>
    <fieldset class="display">
      <legend>Display preferences</legend>
      <label>Large text<input type="checkbox" id="large"></label>
      <label>High contrast<input type="checkbox" id="contrast"></label>
      <label>Reduce motion<input type="checkbox" id="still"></label>
    </fieldset>
    <p class="fine">This browser remembers your experience and display choices.</p>
    <button class="btn primary done">Done</button>
  </dialog>
`);

const toggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#primary-nav');
function menu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('open', open);
  toggle.querySelector('use').setAttribute('href', open ? '#close' : '#menu');
}
toggle.onclick = () => menu(!navigation.classList.contains('open'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && navigation.classList.contains('open')) {
    menu(false);
    toggle.focus();
  }
});
for (const event of ['focusin', 'click']) {
  document.addEventListener(event, ({ target }) => {
    if (!target.closest('#primary-nav, .menu-toggle')) menu(false);
  });
}
window.addEventListener('pageshow', () => menu(false));

document.querySelectorAll('#settings, [data-preferences]').forEach(button => {
  button.onclick = () => document.querySelector('#preferences').showModal();
});
document.querySelectorAll('.close, .done').forEach(button => {
  button.onclick = () => button.closest('dialog').close();
});

const $ = selector => document.querySelector(selector);
const displayKeys = ['large', 'contrast', 'still'];
const modes = ['sound', 'visual', 'both'];

let preferences = { mode: 'both' };
try {
  const saved = JSON.parse(localStorage.getItem('samsora-settings'));
  if (modes.includes(saved?.mode)) preferences.mode = saved.mode;
  for (const key of displayKeys) preferences[key] = saved?.[key] === true;
} catch {
  // Preferences continue to work in memory when storage is blocked.
}

function applyPreferences() {
  document.querySelectorAll('.modes input, .presets input').forEach(input => {
    input.checked = input.value === preferences.mode;
  });
  for (const key of displayKeys) {
    document.documentElement.classList.toggle(key, Boolean(preferences[key]));
    $('#' + key).checked = Boolean(preferences[key]);
  }
}
const mode = new URLSearchParams(location.search).get('mode');
if ($('#scanner') && modes.includes(mode)) {
  preferences.mode = mode;
  history.replaceState(null, '', location.pathname);
}
applyPreferences();

document.querySelectorAll('.modes input, #preferences input').forEach(input => {
  input.addEventListener('change', () => {
    if (input.type === 'radio') preferences.mode = input.value;
    else preferences[input.id] = input.checked;
    applyPreferences();
    try {
      localStorage.setItem('samsora-settings', JSON.stringify(preferences));
    } catch {
      $('#preferences .fine').textContent = 'Your settings apply for this visit only.';
    }
  });
});

