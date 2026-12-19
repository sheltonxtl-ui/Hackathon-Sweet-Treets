'use strict';

// Optional team integration, loaded before this script. See README for the contract.
const getExperience = window.samsora?.getExperience;
const viewer = $('#viewer');
const title = $('#viewer-title');
const stage = $('#stage');
const statusText = $('#message');
const media = $('#media');
const options = $('#options');
const picker = $('#picker');
if ($('#guide')) $('#guide').onclick = () => $('#how').showModal();
if (getExperience) document.querySelectorAll('.prototype').forEach(note => note.hidden = true);

let camera;
let photoURL;
let request;

function stopCamera() {
  camera?.getTracks().forEach(track => track.stop());
  camera = null;
}

function releasePhoto() {
  if (photoURL) URL.revokeObjectURL(photoURL);
  photoURL = null;
}

function resetViewer() {
  request?.abort();
  stopCamera();
  viewer.querySelectorAll('audio, video').forEach(output => output.pause());
  stage.replaceChildren();
  media.replaceChildren();
  options.replaceChildren();
  statusText.replaceChildren();
  viewer.scrollTop = 0;
}

function showScreen(heading, message = '') {
  resetViewer();
  request = new AbortController();
  title.textContent = heading;
  statusText.textContent = message;
  if (!viewer.open) viewer.showModal();
  title.focus();
  return request.signal;
}

viewer.addEventListener('close', () => {
  if (viewer.open) return;
  resetViewer();
  releasePhoto();
});
window.addEventListener('pagehide', () => {
  if (viewer.open) viewer.close();
  resetViewer();
  releasePhoto();
});

function action(label, handler, primary = false) {
  const button = document.createElement('button');
  button.textContent = label;
  if (primary) button.className = 'btn primary';
  button.onclick = handler;
  options.append(button);
  return button;
}

function chooseFile() {
  picker.value = '';
  picker.click();
}
if (picker) {
  $('#upload-photo').onclick = chooseFile;
  $('#upload-photo').disabled = false;
}
if (picker) picker.onchange = () => {
  const file = picker.files[0];
  picker.value = '';
  if (file) reviewPhoto(file, false);
};

function photoError(message) {
  releasePhoto();
  showScreen('Photo unavailable', message);
  action('Choose another photo', chooseFile, true);
  action('Back to scanner', () => viewer.close());
}

function cameraError(message) {
  showScreen('Camera unavailable', message);
  action('Upload photo', chooseFile, true);
  action('Try camera again', startCamera);
  action('Choose a sample instead', () => {
    viewer.addEventListener('close', () => $('#samples-title').focus(), { once: true });
    viewer.close();
  });
}

async function startCamera() {
  releasePhoto();
  const signal = showScreen('Open camera', 'Allow camera access to take a photo of your treat.');
  action('Upload photo instead', chooseFile);
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraError('Use a browser with camera access on HTTPS or localhost, or upload a photo instead.');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false
    });
    if (signal.aborted || !viewer.open) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    camera = stream;
    const video = document.createElement('video');
    if (!getExperience) video.className = 'scan-frame';
    video.playsInline = true;
    video.muted = true;
    video.srcObject = camera;
    video.setAttribute('aria-label', 'Live camera preview');
    camera.getVideoTracks()[0].onended = () => {
      if (!signal.aborted) cameraError('Camera access ended. Try again or choose a photo.');
    };
    stage.append(video);
    await video.play();
    if (signal.aborted) return;
    statusText.textContent = 'Center one treat in the frame. Move close enough to see the details.';
    const take = action('Take photo', () => {
      const frame = document.createElement('canvas');
      frame.width = video.videoWidth;
      frame.height = video.videoHeight;
      frame.getContext('2d').drawImage(video, 0, 0);
      take.disabled = true;
      stopCamera();
      frame.toBlob(blob => {
        if (signal.aborted) return;
        if (blob) reviewPhoto(new File([blob], 'treat.jpg', { type: blob.type }), true);
        else cameraError('Couldn’t capture a photo. Try again or upload one.');
      }, 'image/jpeg', 0.92);
    }, true);
    options.prepend(take);
  } catch (error) {
    if (!signal.aborted) cameraError(error.name === 'NotAllowedError'
      ? 'Camera access is blocked. Allow access in your browser settings or upload a photo.'
      : 'No camera is available. Check that another app isn’t using it, or upload a photo.');
  }
}
if (picker) {
  $('#open-camera').onclick = startCamera;
  $('#open-camera').disabled = false;
}

async function reviewPhoto(photo, fromCamera) {
  releasePhoto();
  const signal = showScreen('Review photo', 'Opening your photo…');
  if (!photo.type.startsWith('image/') || photo.type === 'image/svg+xml') {
    photoError('Choose a photo in a format like JPEG, PNG, or WebP.');
    return;
  }
  photoURL = URL.createObjectURL(photo);
  const image = new Image();
  image.src = photoURL;
  image.alt = 'Your selected treat photo';
  try {
    await image.decode();
  } catch {
    if (!signal.aborted) photoError('This image couldn’t be opened. Try a JPEG, PNG, or WebP photo.');
    return;
  }
  if (signal.aborted) return;
  const scan = { photo, image, fromCamera, choices: [] };
  if (!getExperience) image.className = 'scan-frame';
  stage.append(image);
  statusText.textContent = getExperience
    ? 'Ready to send this photo for recognition?'
    : 'Is one treat clearly visible? Samsora scans this square on your device.';
  if (!getExperience) {
    const label = element('label', '', 'option web-option');
    const online = element('input');
    online.type = 'checkbox';
    online.checked = scan.online = true;
    online.onchange = () => { scan.online = online.checked; };
    label.append(online, 'Compare with web photos if unsure');
    media.append(label, element('p', 'Wikipedia receives search words only. Your photo stays here. The first scan loads about 52 MB.', 'fine'));
  }
  action('Scan treat', () => scanPhoto(scan), true).classList.add('scan-action');
  replacePhotoAction(fromCamera);
  action('Enter name instead', () => choosePhotoTreat(scan));
}

function replacePhotoAction(fromCamera) {
  action(fromCamera ? 'Retake photo' : 'Choose another photo', fromCamera ? startCamera : chooseFile);
}

async function scanPhoto(scan) {
  const { photo, image } = scan;
  const signal = showScreen('Scanning treat', getExperience ? 'Looking for a match…' : 'Loading the scanner…');
  image.classList.remove('mini');
  stage.append(image);
  action('Enter name instead', () => choosePhotoTreat(scan));
  replacePhotoAction(scan.fromCamera);
  try {
    if (getExperience) {
      const result = await getExperience({ photo, mode: preferences.mode, signal });
      if (signal.aborted) return;
      if (result?.name) return showResult({ scan, result, suggested: true }, image, result.name);
    } else {
      const progress = element('progress', '', 'scan-progress');
      progress.setAttribute('aria-label', 'Loading recognition files');
      media.append(progress);
      const { recognize } = await import('./scan.mjs');
      if (signal.aborted) return;
      const result = await recognize(image, signal, ({ fraction, matching, interpreting, searching }) => {
        if (signal.aborted) return;
        if (searching) {
          statusText.textContent = 'Comparing your treat with photos from Wikipedia…';
        } else if (interpreting) {
          statusText.textContent = 'Looking at the shape, topping and texture…';
        } else if (matching) {
          progress.remove();
          statusText.textContent = 'Matching your photo to the treat library…';
        } else if (fraction != null) progress.value = fraction;
      }, scan.online);
      if (signal.aborted) return;
      scan.choices = result.choices;
      if (result.match) return showResult({ scan, suggested: true }, image, result.match);
      scan.estimate = result.estimate;
      scan.web = result.web;
      scan.alternatives = result.alternatives || [];
      scan.choices = [...new Set([...scan.alternatives.map(item => item.name), ...scan.choices])];
      scan.unavailable = result.unavailable;
      if (result.web) return showResult({ scan, web: result.web }, image, result.web.name);
      if (result.estimate) {
        return showResult({ scan, estimate: result.estimate }, image, result.estimate.name);
      }
    }
    choosePhotoTreat(scan, scan.unavailable ? 'Web photos unavailable. Choose a suggestion or enter a name.' : scan.choices.length
      ? 'These are the closest matches. Choose one or enter a name.'
      : 'No clear match. Try a closer photo, or describe the treat below to search for similar images.');
  } catch {
    if (!signal.aborted) choosePhotoTreat(scan, 'Couldn’t finish the scan. Check your connection or enter a name.', true);
  }
}

// Only the visible description goes into the search URL. The visitor opens
// the search in another tab and can come back to correct the name.
function imageSearch() {
  const link = element('a', 'Search Google Images', 'inline');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const block = element('div', '', 'photo-search');
  const hint = element('span', '', 'fine');
  block.append(link, hint);
  return {
    block,
    update(query) {
      link.textContent = query ? 'Search Google Images' : 'Open Google Images';
      if (!query) {
        link.href = 'https://images.google.com/';
        hint.textContent = 'Type a description above to search by text. No photo is sent when you open Google Images.';
        return;
      }
      const url = new URL('https://www.google.com/search');
      url.searchParams.set('udm', '2');
      url.searchParams.set('q', query);
      link.href = url.href;
      hint.textContent = 'Opens a new tab with “' + query + '”. Your photo stays on this device.';
    }
  };
}

function choosePhotoTreat(scan, message = '', retry = false) {
  showScreen('Choose your treat', message);
  scan.image.classList.add('mini');
  stage.append(scan.image);
  const select = name => {
    const web = name === scan.web?.name ? scan.web : scan.alternatives?.find(item => item.name === name);
    if (web) return showResult({ scan, web }, scan.image, name);
    const estimate = name === scan.estimate?.name ? scan.estimate : null;
    return showResult({ scan, estimate }, scan.image, name);
  };
  const search = imageSearch();
  const list = element('ul', '', 'library-list');
  list.setAttribute('aria-label', 'Treat suggestions');
  const form = $('#treat-form').cloneNode(true);
  form.removeAttribute('id');
  form.querySelector('#browse-library').remove();
  const field = form.querySelector('input');
  field.id = 'photo-name';
  field.value = '';
  form.querySelector('label').htmlFor = field.id;
  form.querySelector('label').textContent = 'Name or describe the treat';
  field.placeholder = 'e.g. spiral pastry';
  form.querySelector('button').removeAttribute('aria-haspopup');
  bindEntry(form, select);
  function refresh() {
    const query = field.value.trim();
    search.update(query || scan.web?.name || scan.estimate?.name || scan.choices[0]);
    const names = query
      ? SamsoraSound.searchLibrary(query).slice(0, 4).map(item => item.name)
      : [...new Set([scan.web?.name, scan.estimate?.name, ...scan.choices].filter(Boolean))];
    list.replaceChildren();
    for (const name of names) {
      const item = element('li');
      const button = element('button', name);
      button.onclick = () => select(name);
      item.append(button);
      list.append(item);
    }
  }
  refresh();
  field.addEventListener('input', refresh);
  media.append(form, list, search.block);
  if (retry) action('Try scan again', () => scanPhoto(scan), true);
  replacePhotoAction(scan.fromCamera);
}

function bindEntry(form, submit) {
  const input = form.querySelector('input');
  input.oninput = () => input.setCustomValidity('');
  form.onsubmit = event => {
    event.preventDefault();
    const name = input.value.trim();
    try {
      SamsoraSound.normalize(name);
    } catch {
      input.setCustomValidity('Enter a treat name, like dark chocolate.');
      input.reportValidity();
      return;
    }
    submit(name);
  };
}
bindEntry($('#treat-form'), name => showResult({}, null, name));

function showLibrary(query = '', previousName) {
  const quiet = preferences.mode === 'visual';
  showScreen($('#browse-library').textContent);
  const label = element('label', 'Search by treat name', 'library-search');
  const search = element('input');
  search.type = 'search';
  search.maxLength = 100;
  search.placeholder = 'Try chocolate or mochi';
  search.value = query;
  label.append(search);
  const count = element('p', '', 'fine');
  count.setAttribute('role', 'status');
  const list = element('ul', '', 'library-list');
  media.append(label, count, list);
  function refresh() {
    const matches = SamsoraSound.searchLibrary(search.value);
    const shown = matches.slice(0, 10);
    count.textContent = !search.value.trim() ? 'Samsora originals'
      : !matches.length ? 'No matches. Try a shorter name or close the library to enter your own treat.'
      : matches.length > shown.length ? 'Showing 10 of ' + matches.length + ' matches. Keep typing to narrow the list.'
      : matches.length + (matches.length === 1 ? ' match' : ' matches');
    list.replaceChildren();
    for (const { name, instrument } of shown) {
      const item = element('li');
      const button = element('button');
      button.append(element('span', name));
      if (!quiet && instrument) button.append(element('small', instrument));
      button.onclick = () => showResult({ libraryQuery: search.value }, null, name);
      item.append(button);
      list.append(item);
      if (name === previousName) button.focus();
    }
  }
  search.oninput = refresh;
  refresh();
  if (!previousName) search.focus();
}
$('#browse-library').onclick = () => showLibrary();

document.querySelectorAll('.treat-picks button').forEach(button => {
  button.onclick = () => {
    const input = $('#treat-name');
    input.value = button.textContent;
    input.setCustomValidity('');
    $('#treat-form').requestSubmit();
  };
});

// The artwork and descriptions stay paired with the original four sample cards.
const sampleLibrary = {
  cookie: {
    flavor: 'Chocolate chip cookie',
    cues: ['Two crisp snaps.', 'Tiny crumbs patter and fade.', 'Three soft notes step down.'],
    description: 'A round golden cookie with a craggy edge and dark chocolate chips.',
    colors: ['#edb15c', '#ab6026', '#48251e']
  },
  'ice-cream': {
    flavor: 'Strawberry ice cream',
    cues: ['Two notes glide upward together.', 'A smooth tone slides down.', 'Two high chimes ring out.'],
    description: 'A scoop of strawberry pink ice cream with creamy white streaks on a golden waffle cone.',
    colors: ['#ff9794', '#ffebda', '#bd722f']
  },
  cupcake: {
    cues: ['Three soft taps.', 'Four rising notes curl upward.', 'High notes sparkle and fade.'],
    description: 'A pink paper wrapper holds a cupcake topped with a swirl of white frosting and a red cherry.',
    colors: ['#ef9e92', '#fff4df', '#ae1228']
  },
  macaron: {
    cues: ['Three light crackles.', 'A mellow chord swells.', 'Four bell notes drift downward.'],
    description: 'Two pale pistachio green shells sandwich a thick cream filling. Darker green nut pieces dot the top.',
    colors: ['#d0cf70', '#fff0c1', '#758134']
  }
};

function addOutput(kind, data) {
  const audio = kind === 'sound';
  const heading = document.createElement('h3');
  heading.textContent = audio ? 'Sound effect' : 'Visual effect';
  media.append(heading);

  const source = audio ? data.audioUrl : data.visualUrl;
  const fallback = document.createElement('p');
  fallback.className = 'fine';
  fallback.textContent = audio ? 'Sound unavailable.' : 'Visual unavailable.';
  if (!source) {
    media.append(fallback);
    return;
  }
  const type = audio ? 'audio' : data.visualType === 'video' ? 'video' : 'img';
  const output = document.createElement(type);
  if (type === 'img') output.alt = data.visualDescription || 'Treat visualization';
  else {
    output.controls = true;
    output.playsInline = true;
    output.preload = 'metadata';
    output.setAttribute('aria-label', heading.textContent);
  }
  if (type === 'video' && data.captionsUrl) {
    const track = document.createElement('track');
    track.kind = 'captions';
    track.label = 'English';
    track.srclang = 'en';
    track.default = preferences.captions;
    track.src = data.captionsUrl;
    output.append(track);
  }
  output.onerror = () => output.replaceWith(fallback);
  output.src = source;
  media.append(output);
  const description = audio ? data.audioDescription : data.visualDescription;
  if (description && type !== 'img') {
    const caption = document.createElement('p');
    caption.textContent = description;
    media.append(caption);
  }
}

async function showResult(input, image, name, mix = null) {
  const mode = preferences.mode;
  let sample = sampleLibrary[input.sampleId];
  const signal = showScreen(name, 'Preparing your treat…');
  if (image) {
    image.classList.add('mini');
    stage.append(image);
  }
  if (input.libraryQuery !== undefined) {
    action('Back to library', () => showLibrary(input.libraryQuery, name), true);
  } else {
    action('Try another treat', () => viewer.close(), true);
  }

  if (input.scan) {
    const change = element('button', 'Change treat', 'inline');
    change.onclick = () => choosePhotoTreat(input.scan);
    const source = input.web ? 'Possible web match' : input.estimate ? 'Photo estimate' : input.suggested ? 'Suggested match' : 'Your selection';
    const match = element('div', source, 'photo-match');
    match.append(change);
    media.append(match);
    if (input.web) {
      const article = element('a', 'View on Wikipedia ↗', 'inline');
      article.href = 'https://en.wikipedia.org/?curid=' + input.web.pageid;
      article.target = '_blank';
      article.rel = 'noopener noreferrer';
      const details = element('div', '', 'photo-search');
      if (input.web.description) details.append(element('p', input.web.description, 'fine'));
      details.append(article);
      media.append(details);
    } else if (input.estimate) {
      if (input.scan.unavailable) media.append(element('p', 'Web photos unavailable. Showing an on-device estimate.', 'fine'));
      if (input.scan.alternatives.length) {
        const choices = element('div', '', 'treat-picks');
        choices.append(element('span', 'Similar web photos'));
        for (const web of input.scan.alternatives) {
          const button = element('button', web.name);
          button.onclick = () => showResult({ scan: input.scan, web }, image, web.name);
          choices.append(button);
        }
        media.append(choices);
      }
      const search = imageSearch();
      search.update(input.estimate.name);
      media.append(search.block);
    }
  }

  let data = input.result;
  if (!data && getExperience && sample) {
    try {
      data = await getExperience({ ...input, mode, signal });
      if (signal.aborted) return;
    } catch {
      if (signal.aborted) return;
    }
  }
  const label = data?.name || name;
  if (sample && data?.name && data.name !== name && data.name !== sample.flavor) {
    sample = null;
    stage.replaceChildren();
  }
  title.textContent = label;
  const nameToMix = data?.name || sample?.flavor || name;
  const sound = mode !== 'visual';
  const visual = mode !== 'sound';
  if (sound && data?.audioUrl) addOutput('sound', data);
  if (visual && data?.visualUrl) addOutput('visual', data);
  const synthesize = sound && !data?.audioUrl;
  const palette = visual && !data?.visualUrl;
  const description = sample?.description || '';
  if (!synthesize && !palette) {
    statusText.textContent = description || 'Ready to explore.';
    return;
  }
  const next = { ...input, result: data || {} };
  const remix = updated => showResult(next, image, name, updated);
  try {
    let info = mix || await SamsoraSound.analyze(nameToMix, {
      signal, color: data?.color, endpoint: window.samsora?.flavorEndpoint || '', photoTraits: input.estimate?.traits
    });
    if (signal.aborted) return;
    // Keep the exact name for originals, saved flavors and captions. For
    // unfamiliar names, let the text engine interpret the article summary.
    if (info.needsDescription && input.web?.description) {
      const words = (nameToMix + ' ' + input.web.description).slice(0, 100);
      info = await SamsoraSound.analyze(words, { signal, device: false });
      if (signal.aborted) return;
    }
    // A more precise name found through search may itself be unfamiliar.
    // Keep the photo's mix if the new name supplies no usable flavor clues.
    if (info.needsDescription && input.scan?.estimate && !input.estimate) {
      info = await SamsoraSound.analyze(nameToMix, { signal, photoTraits: input.scan.estimate.traits });
      if (signal.aborted) return;
      if (!info.needsDescription) info.note = 'Using the flavors estimated from your photo.';
    }
    statusText.textContent = info.needsDescription
      ? 'We don’t know this treat yet. Choose its flavors below or try a more descriptive name.'
      : description;
    const backup = sample && { url: 'assets/audio/' + input.sampleId + '.wav', cues: sample.cues };
    await presentTreat({ name: nameToMix, info, synthesize, palette, sample, backup, signal, remix });
  } catch {
    if (signal.aborted) return;
    statusText.textContent = 'Could not prepare this treat. Try the name with a few flavor words.';
    action('Try again', () => remix(mix));
  }
}

document.querySelectorAll('.sample').forEach(button => {
  button.setAttribute('aria-haspopup', 'dialog');
  if (button.matches('button')) button.disabled = false;
  button.onclick = event => {
    if (button.href && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    const id = button.dataset.id || new URL(button.href).searchParams.get('sample');
    const image = button.querySelector('.pastry').cloneNode();
    showResult({ sampleId: id }, image, button.textContent.trim());
  };
});

// Keep shared links to a particular sample working on the scanner.
const sampleId = new URLSearchParams(location.search).get('sample');
const sampleButton = [...document.querySelectorAll('.sample')].find(button => button.dataset.id === sampleId);
if (sampleButton) {
  sampleButton.focus({ preventScroll: true });
  sampleButton.click();
  const url = new URL(location.href);
  url.searchParams.delete('sample');
  history.replaceState(null, '', url);
}
