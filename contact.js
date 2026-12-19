'use strict';

const form = document.querySelector('#contact-form');
const note = document.querySelector('#note');
form.hidden = false;

note.addEventListener('input', () => note.setCustomValidity(''));
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!note.value.trim()) {
    note.setCustomValidity('Please enter a message.');
    note.reportValidity();
    return;
  }
  const subject = 'Samsora · ' + document.querySelector('#topic').value;
  const address = document.querySelector('.email').href;
  document.querySelector('#draft-status').textContent =
    'Send the draft in your email app. If it didn’t open, copy your message and email shelton.xtl@gmail.com.';
  location.href = address + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(note.value.trim());
});
