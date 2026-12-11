// Precision Fit Studio's sign-in (functions/_fitstudio.js): a name and a password, then the app. The browser's own
// password manager fills both (the fields say they're a username and a password), so on the studio's iPad it's a tap.
'use strict';
const form = document.getElementById('si-form'), msg = document.getElementById('si-msg'), go = document.getElementById('si-go');
const pass = document.getElementById('si-pass'), show = document.getElementById('si-show'), name = document.getElementById('si-name');
const desktop = window.fitStudioDesktop;
const say = (t) => { msg.textContent = t; msg.hidden = !t; };
show.addEventListener('click', () => {
  const on = pass.type === 'password'; pass.type = on ? 'text' : 'password';
  show.textContent = on ? 'Hide' : 'Show'; show.setAttribute('aria-pressed', String(on)); pass.focus();
});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!name.value.trim() || !pass.value){ say('Enter your name and password.'); (name.value.trim() ? pass : name).focus(); return; }
  say(''); go.disabled = true; go.textContent = 'Signing in…';
  try {
    let error;
    if (desktop){
      const result = await desktop.signIn(name.value.trim(), pass.value);
      if (result?.name){ pass.value = ''; location.replace('fitstudio://local/index.html'); return; }
      error = result?.error;
    } else {
      const r = await fetch('api/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({name:name.value.trim(), password:pass.value}), credentials:'same-origin'});
      if (r.ok){
        const target = new URL('./', location.href), fit = new URL(location.href).searchParams.get('fit');
        if (fit && /^[A-Za-z0-9_-]{1,96}$/.test(fit)) target.searchParams.set('fit', fit);
        if (location.hash.startsWith('#connect-windows=')) target.hash = location.hash;
        location.replace(target.href);
        return;
      }
      try { error = (await r.json()).error; } catch (_) {}
    }
    say(error || 'That didn’t work. Try again.'); pass.select();
  } catch (_){
    say('No connection. Check the Wi-Fi and try again.');
  }
  go.disabled = false; go.textContent = 'Sign in';
});
name.focus();
