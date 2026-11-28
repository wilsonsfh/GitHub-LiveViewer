// The PIN screen shared by /private and /skills (title from <html data-lock-title>).
// `attempt(pin)` resolves to '' when the PIN worked, or to the message to show. showLock resolves once the unlock animation is done.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function showLock(attempt) {
  const screen = document.createElement('div');
  screen.className = 'lockscreen';
  screen.innerHTML = '<div class="lock-form" role="group" aria-label="Unlock"><div class="lock-titlebar">Locked</div><div class="lock-body"><h1 class="lock-title"></h1><svg class="lock-art" viewBox="0 0 24 24" aria-hidden="true"><path class="lock-shackle" d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="5" y="11" width="14" height="10" rx="2"/></svg>'
    + '<input type="search" name="access-code" inputmode="numeric" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore aria-label="PIN" maxlength="128">'
    + '<button type="button" aria-label="Unlock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button>'
    + '<p class="lock-error" role="status"></p></div></div>';
  screen.querySelector('.lock-title').textContent = document.documentElement.dataset.lockTitle || '';
  document.body.append(screen);
  const form = screen.firstChild, input = form.querySelector('input'), button = form.querySelector('button'), error = form.querySelector('.lock-error');
  input.focus();
  return new Promise(resolve => {
  const submit = async () => {
    if (button.disabled || !input.value) return;
    button.disabled = true; error.textContent = '';
    const message = await attempt(input.value);
    if (message) {
      error.textContent = message; button.disabled = false;
      input.classList.remove('wrong'); void input.offsetWidth; input.classList.add('wrong');
      input.select(); input.focus();
      return;
    }
    input.disabled = true;
    if (!calm()) { screen.classList.add('open'); await wait(300); }
    screen.classList.add('leaving');
    await wait(calm() ? 150 : 200);
    screen.remove();
    resolve();
  };
  button.addEventListener('click', submit);
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); submit(); } });
  });
}

export const unlockPage = () => document.documentElement.classList.remove('locked');
