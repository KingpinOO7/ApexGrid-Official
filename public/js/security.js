(() => {
  const $ = id => document.getElementById(id), say = t => { $('msg').textContent = t; };
  const call = async (u, b) => { const r = await fetch(u, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : undefined), j = await r.json(); if (!r.ok) throw new Error(j.error || 'Failed'); return j; };
  const show = on => { $('on').hidden = !on; $('off').hidden = on; $('setup').hidden = true; say(on ? 'Two-step sign-in is ON.' : 'Two-step sign-in is OFF.'); };
  const run = f => () => f().catch(e => say(e.message));
  call('/api/me').then(j => { if (j.user) show(j.user.twoStep); else say('Please sign in first.'); }).catch(e => say(e.message));
  $('start').onclick = run(async () => { const j = await call('/api/2fa/start', {}); $('key').textContent = j.secret.match(/.{4}/g).join(' '); $('off').hidden = true; $('setup').hidden = false; });
  $('enable').onclick = run(async () => { await call('/api/2fa/enable', { code: $('code').value }); show(true); });
  $('disable').onclick = run(async () => { await call('/api/2fa/disable', { password: $('pw').value }); $('pw').value = ''; show(false); });
})();
