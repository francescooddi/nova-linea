'use strict';
/* Documentazione tecnica sul server personale (laptop) — ricerca per nome, sfoglia cartelle, apri / condividi.
   I documenti aperti restano nel telefono (cache) e si rileggono anche senza rete.
   Indirizzo e chiave si impostano aprendo il link con #srv=…&key=… oppure a mano dalla schermata Server. */
const DOCS = (() => {
  const RADICE = 'Documentazione';
  const g = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const s = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
  const normUrl = u => { u = (u || '').trim().replace(/\/+$/, ''); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u; return u; };
  const on = () => !!(g('srv_url') && g('srv_key'));
  const MIME = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', txt: 'text/plain', csv: 'text/csv', png: 'image/png',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', zip: 'application/zip' };
  const ext = n => (n.split('.').pop() || '').toLowerCase();
  const icona = n => ({ pdf: '📕', doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', ppt: '📙', pptx: '📙', png: '🖼️', jpg: '🖼️', jpeg: '🖼️', zip: '🗜️' }[ext(n)] || '📄');
  const dim = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

  // link di collegamento: …/#srv=INDIRIZZO&key=CHIAVE
  function dalLink() {
    const m = location.hash.match(/srv=([^&]+)&key=([^&]+)/);
    if (!m) return false;
    s('srv_url', normUrl(decodeURIComponent(m[1]))); s('srv_key', decodeURIComponent(m[2]).trim());
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    return true;
  }
  async function call(path, opt = {}) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), opt.timeout || 20000);
    try {
      const r = await fetch(g('srv_url') + path, { method: opt.method || 'GET', body: opt.body, signal: ctl.signal,
        headers: { Authorization: 'Bearer ' + g('srv_key'), ...(opt.headers || {}) } });
      if (!r.ok) {
        let m = ''; try { m = (await r.json()).error; } catch {}
        throw new Error(r.status === 401 ? 'Chiave non valida' : (m || 'Errore ' + r.status));
      }
      return r;
    } catch (e) {
      if (e.name === 'AbortError' || /Failed to fetch|Load failed|NetworkError/i.test(e.message)) throw new Error('Server non raggiungibile (Tailscale acceso?)');
      throw e;
    } finally { clearTimeout(to); }
  }
  const q = p => encodeURIComponent(p);

  // ---------- documenti già aperti: restano nel telefono ----------
  const CK = 'nova-docs-v1', ckey = p => new Request('https://docs.invalid/' + p.split('/').map(encodeURIComponent).join('/'));
  async function daCache(p) { try { const r = await (await caches.open(CK)).match(ckey(p)); return r ? await r.blob() : null; } catch { return null; } }
  async function inCache(p, blob) { try { await (await caches.open(CK)).put(ckey(p), new Response(blob)); } catch {} }
  async function scaricato(p, nome) {
    let blob = null, offline = false;
    try { blob = await (await call('/api/file?path=' + q(p), { timeout: 120000 })).blob(); await inCache(p, blob); }
    catch (e) { blob = await daCache(p); if (!blob) throw e; offline = true; }
    return { blob: new Blob([blob], { type: MIME[ext(nome)] || 'application/octet-stream' }), offline };
  }

  // ---------- stato e schermate ----------
  const st = { v: 'cerca', dir: RADICE, items: null, ris: null, err: '', tot: 0, qt: 0 };
  let urls = [];
  const area = () => document.getElementById('app');
  const back = '<button class="sec" data-act="dhome" style="margin-top:14px">← Indietro</button>';
  const stile = () => {
    if (document.getElementById('docs-css')) return;
    const e = document.createElement('style'); e.id = 'docs-css';
    e.textContent = `.dr{display:block;width:100%;text-align:left;text-transform:none;letter-spacing:0;font-weight:600;font-size:1rem;padding:11px 12px;margin:5px 0;
      background:rgba(2,8,12,.78);color:var(--arg);border:1px solid #18c0ff55;box-shadow:none}
      .dr small{display:block;font-weight:400;word-break:break-all}.dr.dir{border-color:#4cff1a55}
      #dmod{position:fixed;inset:0;background:#000c;display:flex;align-items:center;justify-content:center;padding:18px;z-index:20}
      #dmod .box{width:100%;max-width:420px;margin:0;background:rgba(2,8,12,.97)}
      #dmod a.btn{margin:6px 0}`;
    document.head.appendChild(e);
  };
  function chiudiMod() { const m = document.getElementById('dmod'); if (m) m.remove(); urls.forEach(URL.revokeObjectURL); urls = []; }

  function vista() {
    stile();
    if (!on()) { area().innerHTML = vistaServer(); return; }
    if (st.v === 'server') { area().innerHTML = vistaServer(); return; }
    if (st.v === 'sfoglia') { area().innerHTML = vistaSfoglia(); return; }
    area().innerHTML = `<h1>📚 Documentazione</h1>
      <small>Cerca per nome o per cartella (anche solo una parte)</small>
      <input type="text" id="dq" placeholder="es. siemens manuale, powerflex…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
      <div id="dris"></div>
      <button class="sec" data-act="dsfoglia" style="margin-top:14px">📂 Sfoglia le cartelle</button>
      <button class="sec" data-act="dserver">💻 Server</button>${back}`;
    const i = document.getElementById('dq'); i.value = st.qv || '';
    i.addEventListener('input', () => { st.qv = i.value; clearTimeout(vista.t); vista.t = setTimeout(cerca, 300); });
    rRis();
  }
  function rRis() {
    const el = document.getElementById('dris'); if (!el) return;
    if (st.err) { el.innerHTML = `<div class="msg">${esc(st.err)}</div>`; return; }
    if (!st.ris) { el.innerHTML = ''; return; }
    el.innerHTML = `<small>${st.tot} ${st.tot === 1 ? 'risultato' : 'risultati'}${st.tot > st.ris.length ? ' (mostro i primi ' + st.ris.length + ': scrivi di più)' : ''}</small>` +
      (st.ris.map(r => `<button class="dr" data-act="dapri" data-p="${esc(r.path)}" data-n="${esc(r.name)}">${icona(r.name)} ${esc(r.name)}<small>${esc(r.path.split('/').slice(1, -1).join(' / ') || 'Documentazione')} · ${dim(r.size)}</small></button>`).join('')
        || '<div class="msg">Nessun risultato. Prova con meno parole.</div>');
  }
  async function cerca() {
    const t = (st.qv || '').trim(), n = ++st.qt;
    if (!t) { st.ris = null; st.err = ''; return rRis(); }
    try {
      const j = await (await call('/api/search?path=' + q(RADICE) + '&q=' + q(t), { timeout: 12000 })).json();
      if (n !== st.qt) return;
      st.ris = j.items; st.tot = j.total; st.err = '';
    } catch (e) { if (n !== st.qt) return; st.ris = null; st.err = e.message; }
    rRis();
  }
  async function sfoglia(dir) {
    st.dir = dir; st.items = null; st.err = ''; st.v = 'sfoglia'; vista();
    try {
      let r; try { r = await call('/api/list?path=' + q(dir)); }
      catch (e) { if (dir !== RADICE || !/inesistente/.test(e.message)) throw e; await call('/api/mkdir?path=' + q(RADICE), { method: 'POST' }); r = await call('/api/list?path=' + q(dir)); }
      const j = await r.json(); st.items = j.items.filter(x => !x.name.startsWith('.') && !x.name.endsWith('.part')); }
    catch (e) { st.err = e.message; st.items = []; }
    vista();
  }
  function vistaSfoglia() {
    const parti = st.dir.split('/'), su = parti.length > 1 ? parti.slice(0, -1).join('/') : null;
    const lista = st.items === null ? '<small>Carico…</small>' : [...st.items].sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, 'it')).map(x => x.dir
      ? `<button class="dr dir" data-act="dcartella" data-p="${esc(st.dir + '/' + x.name)}">📁 ${esc(x.name)}</button>`
      : `<button class="dr" data-act="dapri" data-p="${esc(st.dir + '/' + x.name)}" data-n="${esc(x.name)}">${icona(x.name)} ${esc(x.name)}<small>${dim(x.size)}</small></button>`).join('');
    return `<h1>📂 ${esc(parti.slice(1).join(' / ') || 'Documentazione')}</h1>
      ${st.err ? `<div class="msg">${esc(st.err)}</div>` : ''}
      ${su ? `<button class="sec small" data-act="dcartella" data-p="${esc(su)}">⬆️ Livello superiore</button>` : ''}
      ${lista}${st.items && !st.items.length && !st.err ? '<div class="msg">Cartella vuota.</div>' : ''}
      <input type="file" id="dfile" multiple hidden>
      <button class="sec" data-act="dcarica" style="margin-top:10px">➕ Aggiungi documenti qui</button>
      <button class="sec" data-act="dcerca">🔎 Torna alla ricerca</button>${back}`;
  }
  function vistaServer() {
    return `<h1>💻 Server</h1><div class="box"><small>${on() ? 'Collegato a ' + esc(g('srv_url')) : 'Non collegato. Apri il link personale che ti ho dato, oppure inserisci i dati qui.'}</small>
      <input type="text" id="surl" placeholder="Indirizzo del server" value="${esc(g('srv_url'))}" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false">
      <input type="text" id="skey" placeholder="Chiave" value="${esc(g('srv_key'))}" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false">
      <button data-act="dsalva">Salva e prova</button>${on() ? '<button class="sec" data-act="dscollega">Scollega</button>' : ''}</div>
      <small>Serve l'app Tailscale accesa sul telefono. I documenti già aperti si leggono anche senza collegamento.</small>
      ${on() ? '<button class="sec" data-act="dcerca" style="margin-top:14px">← Documentazione</button>' : ''}${back}`;
  }

  async function apri(p, nome) {
    stile(); chiudiMod();
    const m = document.createElement('div'); m.id = 'dmod';
    m.innerHTML = `<div class="box"><h1>${icona(nome)} ${esc(nome)}</h1><small>Scarico il documento…</small></div>`;
    document.body.appendChild(m);
    try {
      const { blob, offline } = await scaricato(p, nome);
      const u = URL.createObjectURL(blob); urls.push(u);
      const puoCond = !!(navigator.canShare && navigator.canShare({ files: [new File([blob], nome, { type: blob.type })] }));
      m.innerHTML = `<div class="box"><h1>${icona(nome)} ${esc(nome)}</h1>
        <small>${dim(blob.size)}${offline ? ' · copia salvata nel telefono (server non raggiungibile)' : ''}</small>
        <a class="btn" href="${u}" target="_blank" rel="noopener">📖 Apri</a>
        ${puoCond ? '<button class="sec" data-act="dcond">📤 Condividi / Salva</button>' : `<a class="btn sec" href="${u}" download="${esc(nome)}">⬇️ Scarica</a>`}
        <button class="sec" data-act="dchiudi">Chiudi</button></div>`;
      m._f = new File([blob], nome, { type: blob.type });
    } catch (e) {
      m.innerHTML = `<div class="box"><h1>${icona(nome)} ${esc(nome)}</h1><div class="msg">${esc(e.message)}</div><button class="sec" data-act="dchiudi">Chiudi</button></div>`;
    }
  }
  async function carica(files) {
    if (!files.length) return;
    let ok = 0, err = '';
    for (const f of files) {
      try { await call('/api/upload?path=' + q(st.dir) + '&name=' + q(f.name), { method: 'POST', body: f, headers: { 'Content-Type': 'application/octet-stream' }, timeout: 180000 }); ok++; }
      catch (e) { err = f.name + ': ' + e.message; break; }
    }
    toast(err ? err : ok + (ok === 1 ? ' documento aggiunto' : ' documenti aggiunti'));
    sfoglia(st.dir);
  }

  document.addEventListener('click', async e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (a === 'docs') { st.v = 'cerca'; st.ris = null; st.qv = ''; st.err = ''; vista(); }
    else if (a === 'dhome') { chiudiMod(); avvia(); }
    else if (a === 'dcerca') { st.v = 'cerca'; vista(); }
    else if (a === 'dserver') { st.v = 'server'; vista(); }
    else if (a === 'dsfoglia') sfoglia(RADICE);
    else if (a === 'dcartella') sfoglia(el.dataset.p);
    else if (a === 'dapri') apri(el.dataset.p, el.dataset.n);
    else if (a === 'dchiudi') chiudiMod();
    else if (a === 'dcond') { const f = document.getElementById('dmod')._f; try { await navigator.share({ files: [f], title: f.name }); } catch {} }
    else if (a === 'dcarica') document.getElementById('dfile').click();
    else if (a === 'dsalva') {
      s('srv_url', normUrl(document.getElementById('surl').value)); s('srv_key', (document.getElementById('skey').value || '').trim());
      if (!on()) return toast('Inserisci indirizzo e chiave');
      try { await call('/api/list?path=' + q(RADICE), { timeout: 8000 }); toast('Server collegato'); st.v = 'cerca'; vista(); }
      catch (err) { toast(err.message.slice(0, 60)); }
    }
    else if (a === 'dscollega') { s('srv_url', ''); s('srv_key', ''); vista(); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'dfile') { const fs = [...e.target.files]; e.target.value = ''; carica(fs); } });
  dalLink();
  return { dalLink, on };
})();
