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
if (picker) $('#upload-photo').onclick = chooseFile;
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
    statusText.textContent = 'Center one treat in the frame.';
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
if (picker) $('#open-camera').onclick = startCamera;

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
  stage.append(image);
  if (getExperience) {
    statusText.textContent = 'Ready to send this photo for recognition?';
    action('Scan treat', () => showResult({ photo }, image, 'Your treat'), true);
  } else {
    statusText.textContent = 'Your photo stays on this device. What treat is in the picture?';
    const form = $('#treat-form').cloneNode(true);
    form.removeAttribute('id');
    const field = form.querySelector('input');
    field.id = 'photo-name';
    form.querySelector('label').htmlFor = field.id;
    form.querySelector('button').removeAttribute('aria-haspopup');
    media.append(form);
    bindEntry(form, name => showResult({}, image, name));
    field.focus();
  }
  action(fromCamera ? 'Retake photo' : 'Choose another photo', fromCamera ? startCamera : chooseFile);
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
    description: 'A round golden cookie with a craggy edge and dark chocolate chips.',
    colors: ['#edb15c', '#ab6026', '#48251e']
  },
  'ice-cream': {
    description: 'A scoop of strawberry pink ice cream with creamy white streaks on a golden waffle cone.',
    colors: ['#ff9794', '#ffebda', '#bd722f']
  },
  cupcake: {
    description: 'A pink paper wrapper holds a cupcake topped with a swirl of white frosting and a red cherry.',
    colors: ['#ef9e92', '#fff4df', '#ae1228']
  },
  macaron: {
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
  action('Try another treat', () => viewer.close(), true);

  // Only the existing review action sends a photo to a configured service.
  // A returned name is enough to synthesize sound if no recording was supplied.
  let data = input.result;
  if (!data && getExperience && (input.photo || sample)) {
    try {
      data = await getExperience({ ...input, mode, signal });
      if (signal.aborted) return;
      if (!data?.name && !sample) {
        statusText.textContent = 'No treat found. Try another photo or enter a name.';
        return;
      }
    } catch {
      if (signal.aborted) return;
      if (!sample) {
        statusText.textContent = 'Could not load this experience. Check your connection and try again.';
        action('Try again', () => showResult(input, image, name));
        return;
      }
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
  const next = { sampleId: input.sampleId, result: data || {} };
  const remix = updated => showResult(next, image, name, updated);
  try {
    const info = mix || await SamsoraSound.analyze(nameToMix, {
      signal, endpoint: window.samsora?.flavorEndpoint || ''
    });
    if (signal.aborted) return;
    statusText.textContent = info.needsDescription
      ? 'We don’t know this treat yet. Choose its flavors below or try a more descriptive name.'
      : description;
    await presentTreat({ name: nameToMix, info, synthesize, palette, sample, signal, remix });
  } catch {
    if (signal.aborted) return;
    statusText.textContent = 'Could not prepare this treat. Try the name with a few flavor words.';
    action('Try again', () => remix(mix));
  }
}

document.querySelectorAll('.sample').forEach(button => {
  button.setAttribute('aria-haspopup', 'dialog');
  button.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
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
  history.replaceState(null, '', location.pathname);
}
