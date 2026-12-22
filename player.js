'use strict';
const video = document.querySelector('video');
const playButton = document.querySelector('.start');
const errorText = document.querySelector('#error');
const chapters = [...document.querySelectorAll('[data-at]')];
function markChapter() {
  const index = chapters.reduce((current, el, i) => video.currentTime + .04 >= Number(el.dataset.at) ? i : current, 0);
  chapters.forEach((item, i) => {
    if (i === index) item.setAttribute('aria-current','true');
    else item.removeAttribute('aria-current');
  });
}
function fallback() {
  video.controls = true;
  playButton.hidden = true;
  errorText.hidden = false;
}
function showPlayer() {
  playButton.hidden = true;
  video.controls = true;
  errorText.hidden = true;
}
async function playAt(seconds) {
  showPlayer();
  if (video.getBoundingClientRect().top < 0) video.scrollIntoView({block:'start'});
  try {
    video.currentTime = seconds;
    await video.play();
    markChapter();
  } catch(e) {
    if (e.name !== 'AbortError') fallback();
  }
}
if (video.error) fallback();
else {
  playButton.hidden = false;
  video.controls = false;
}
playButton.addEventListener('click',() => playAt(0));
chapters.forEach(button => button.addEventListener('click', () => playAt(Number(button.dataset.at))));
video.addEventListener('play',showPlayer);
video.addEventListener('timeupdate',markChapter);
video.addEventListener('seeked',markChapter);
video.addEventListener('error',fallback);
document.querySelectorAll('.copy').forEach(button => {
  if (!navigator.clipboard) return;
  button.hidden = false;
  let timer;
  button.addEventListener('click', async () => {
    const code = button.nextElementSibling.querySelector('code');
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = '已复制';
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = '请手动复制';
    }
    timer = setTimeout(() => {button.textContent = '复制命令';},2400);
  });
});
