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
$('#guide').onclick = () => $('#how').showModal();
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
$('#upload-photo').onclick = chooseFile;
picker.onchange = () => {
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
$('#open-camera').onclick = startCamera;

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
  statusText.textContent = getExperience
    ? 'Ready to send this photo for recognition?'
    : 'Your photo stays on this device. Recognition isn’t connected yet, but you can preview the result screen.';
  action(getExperience ? 'Scan treat' : 'Preview result', () => showResult({ photo }, image, 'Your treat'), true);
  action(fromCamera ? 'Retake photo' : 'Choose another photo', fromCamera ? startCamera : chooseFile);
}

// Original six-second sound sketches. Each caption covers two seconds.
const sampleLibrary = {
  cookie: {
    description: 'A round golden cookie with a craggy edge and dark chocolate chips.',
    colors: ['#edb15c', '#ab6026', '#48251e'],
    cues: ['Two crisp snaps.', 'Tiny crumbs patter and fade.', 'Three soft notes step down.']
  },
  'ice-cream': {
    description: 'A scoop of strawberry pink ice cream with creamy white streaks on a golden waffle cone.',
    colors: ['#ff9794', '#ffebda', '#bd722f'],
    cues: ['Two notes glide upward together.', 'A smooth tone slides down.', 'Two high chimes ring out.']
  },
  cupcake: {
    description: 'A pink paper wrapper holds a cupcake topped with a swirl of white frosting and a red cherry.',
    colors: ['#ef9e92', '#fff4df', '#ae1228'],
    cues: ['Three soft taps.', 'Four rising notes curl upward.', 'High notes sparkle and fade.']
  },
  macaron: {
    description: 'Two pale pistachio green shells sandwich a thick cream filling. Darker green nut pieces dot the top.',
    colors: ['#d0cf70', '#fff0c1', '#758134'],
    cues: ['Three light crackles.', 'A mellow chord swells.', 'Four bell notes drift downward.']
  }
};

function showSample(id, name, mode) {
  const sample = sampleLibrary[id];
  const sound = mode !== 'visual';
  const visual = mode !== 'sound';
  statusText.textContent = sample.description;
  if (visual) {
    const strip = document.createElement('div');
    strip.className = 'swatches';
    strip.setAttribute('aria-hidden', 'true');
    for (const color of sample.colors) {
      const swatch = document.createElement('span');
      swatch.style.backgroundColor = color;
      strip.append(swatch);
    }
    media.append(strip);
  }
  const describe = document.createElement('button');
  describe.className = 'btn';
  describe.textContent = 'Read description aloud';
  describe.setAttribute('aria-haspopup', 'dialog');
  describe.onclick = () => readAloud([name + '. ' + sample.description]);
  media.append(describe);
  if (!sound) return;
  const audio = document.createElement('audio');
  audio.controls = true;
  audio.preload = 'metadata';
  audio.src = 'assets/audio/' + id + '.wav';
  audio.setAttribute('aria-label', name + ' sound sketch');
  const caption = document.createElement('p');
  caption.className = 'timed-caption';
  caption.hidden = !preferences.captions;
  const update = () => {
    const line = audio.ended ? 'End of sound' : audio.paused && !audio.currentTime
      ? 'Press play for sound.' : sample.cues[Math.min(2, Math.floor(audio.currentTime / 2))];
    if (caption.textContent !== line) caption.textContent = line;
  };
  for (const event of ['play', 'timeupdate', 'seeked', 'ended']) audio.addEventListener(event, update);
  update();
  const label = document.createElement('label');
  label.className = 'option';
  const cc = document.createElement('input');
  cc.type = 'checkbox';
  cc.checked = preferences.captions;
  cc.onchange = () => {
    caption.hidden = !cc.checked;
    preferences.captions = cc.checked;
    applyPreferences(true);
  };
  label.append(cc, 'Closed captions');
  const transcript = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Sound transcript';
  const text = document.createElement('p');
  text.textContent = sample.cues.join(' ');
  transcript.append(summary, text);
  audio.onerror = () => {
    transcript.open = true;
    audio.replaceWith('Audio unavailable. The transcript is below.');
    label.remove();
    caption.remove();
  };
  media.append(audio, caption, label, transcript);
}

function addOutput(kind, data) {
  const audio = kind === 'sound';
  const heading = document.createElement('h3');
  const icon = document.querySelector('.modes input[value="' + kind + '"] + span svg').cloneNode(true);
  heading.append(icon, audio ? 'Sound effect' : 'Visual effect');
  media.append(heading);

  if (!getExperience) {
    heading.className = 'pending';
    const state = document.createElement('small');
    state.textContent = 'Selected';
    heading.append(state);
    return;
  }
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

async function showResult(input, image, name) {
  const signal = showScreen(name, getExperience ? 'Finding your treat…' : '');
  const mode = preferences.mode;
  image.classList.add('mini');
  stage.append(image);
  action('Back to scanner', () => viewer.close(), true);
  if (!getExperience && input.sampleId) {
    showSample(input.sampleId, name, mode);
    return;
  }
  let data = {};
  if (getExperience) {
    try {
      data = await getExperience({ ...input, mode, signal });
      if (signal.aborted) return;
      if (!data?.name) {
        statusText.textContent = 'No treat found. Try another photo with one treat in the center.';
        return;
      }
      title.textContent = data.name;
      statusText.textContent = 'Ready to explore ' + data.name + '.';
    } catch {
      if (signal.aborted) return;
      statusText.textContent = 'Couldn’t load this experience. Check your connection and try again.';
      action('Try again', () => showResult(input, image, name));
      return;
    }
  } else {
    statusText.textContent = 'This preview shows your choices. The effects aren’t available yet.';
  }
  if (mode !== 'visual') addOutput('sound', data);
  if (mode !== 'sound') addOutput('visual', data);
}

document.querySelectorAll('.sample').forEach(button => {
  button.setAttribute('aria-haspopup', 'dialog');
  button.onclick = () => {
    const image = button.querySelector('.pastry').cloneNode();
    showResult({ sampleId: button.dataset.id }, image, button.textContent.trim());
  };
});

// Sample links on the homepage open the same preview as the scanner buttons.
const sampleId = new URLSearchParams(location.search).get('sample');
const sampleButton = [...document.querySelectorAll('.sample')].find(button => button.dataset.id === sampleId);
if (sampleButton) {
  sampleButton.focus({ preventScroll: true });
  sampleButton.click();
  history.replaceState(null, '', location.pathname);
}
