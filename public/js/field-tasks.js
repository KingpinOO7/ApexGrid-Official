/* B: "My tasks" on the Field screen. Uses the existing /api/tasks. Needs a connection. */
(() => {
  const AR = { 'My tasks': 'مهامي', 'No open tasks': 'لا توجد مهام مفتوحة', 'Start': 'ابدأ', 'Done': 'تم', 'Open': 'مفتوحة', 'In Progress': 'قيد التنفيذ', 'Due': 'الموعد', 'Tasks need a connection': 'المهام تحتاج إلى اتصال' };
  const t = s => document.documentElement.dir === 'rtl' && AR[s] || s;
  const box = document.createElement('section'); box.id = 'mytasks'; document.getElementById('menu').after(box);
  const add = (tag, text, parent, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; parent.appendChild(e); return e; };
  let mine = [], offline = false, loading = false;
  const api = async (url, body) => { const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined), j = await r.json(); if (!r.ok) throw new Error(j.error || 'Failed'); return j; };
  function draw() {
    box.textContent = ''; add('h1', t('My tasks'), box);
    if (offline) return void add('div', t('Tasks need a connection'), box, 'c');
    if (!mine.length) return void add('div', t('No open tasks'), box, 'c');
    mine.forEach(k => {
      const c = add('div', '', box, 'c'); add('b', k.title, c);
      add('div', `${t(k.status)} · ${t('Due')} ${k.due} · ${k.priority}`, c);
      if (k.location) add('div', k.location, c); if (k.details) add('div', k.details, c);
      const next = k.status === 'Open' ? ['Start', 'In Progress'] : ['Done', 'Done'], b = add('button', t(next[0]), c, 'g');
      b.onclick = async () => { b.disabled = true; try { await api('/api/tasks', { id: k.id, status: next[1] }); await load(); } catch (e) { b.disabled = false; add('div', e.message, c); } };
    });
  }
  async function load() {
    if (loading) return;
    loading = true;
    try {
      const [me, all] = await Promise.all([api('/api/me'), api('/api/tasks')]); offline = false;
      mine = all.tasks.filter(k => me.user && k.assignees.includes(me.user.id) && (k.status === 'Open' || k.status === 'In Progress')).sort((a, b) => a.due.localeCompare(b.due));
    } catch (e) { offline = true; }
    finally { loading = false; }
    draw();
  }
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
  window.addEventListener('online', load);
  window.addEventListener('focus', load);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  window.setInterval(() => { if (!document.hidden && navigator.onLine) load(); }, 30000);
  load();
})();
