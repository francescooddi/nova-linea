'use strict';
/* Nova Linea — codice del giorno + ricerca nella tabella macchine/IP.
   Tutto nel telefono, funziona anche senza rete. La tabella sta in dati.js. */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignora */ } }
};

// ---------- calcolo: giorno*100 + mese + anno + 3891 (anno a 4 cifre) ----------
const calcola = (g, m, a) => g * 100 + m + a + 3891;
function dataValida(g, m, a) {
  if (!(g >= 1 && m >= 1 && m <= 12 && a >= 1900 && a <= 2999)) return false;
  const d = new Date(a, m - 1, g);
  return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === g;
}

// ---------- ricerca ----------
// l'ip può essere scritto per intero o solo come ultimo numero: qui lo portiamo sempre a forma completa
for (const r of MACCHINE) if (!r.ip.includes('.')) r.ip = PREFISSO + r.ip;
const ultimo = ip => ip.split('.').pop();
const norm = s => String(s).toLowerCase().replace(/[\s_\-.]+/g, '');

function cerca(oct, nome) {
  oct = oct.trim(); nome = nome.trim();
  if (oct) {                                              // per ultimo numero dell'IP
    const out = [];
    for (const r of MACCHINE) {
      const u = ultimo(r.ip);
      const s = u === oct ? 0 : u.startsWith(oct) ? 1 : u.includes(oct) ? 2 : -1;
      if (s >= 0) out.push({ r, s });
    }
    return out.sort((a, b) => a.s - b.s || +ultimo(a.r.ip) - +ultimo(b.r.ip));
  }
  if (nome) {                                             // per nome macchina
    const nq = norm(nome), ql = nome.toLowerCase(), out = [];
    for (const r of MACCHINE) {
      if (r.libero) continue;
      const n = r.nome.toLowerCase(), nn = norm(r.nome);
      const s = (n === ql || nn === nq) ? 0 : (n.startsWith(ql) || nn.startsWith(nq)) ? 1 : (n.includes(ql) || nn.includes(nq)) ? 2 : -1;
      if (s >= 0) out.push({ r, s });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  return MACCHINE.map(r => ({ r, s: 3 }));
}

// ---------- interfaccia ----------
let manuale = null;                                 // {g, m, a} se la data è stata impostata a mano (emergenza)
const pad2 = n => String(n).padStart(2, '0');

function disegnaCalcolo() {
  $('#calc').innerHTML = `
    <div class="code" id="codice" data-act="copia"><span class="vuoto">· · · ·</span></div>
    <button data-act="calcola">Calcola</button>
    <div class="piede">
      <small id="nota"></small>
      <button class="cal" data-act="apridata" aria-label="Imposta la data a mano" title="Imposta la data a mano">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>
          <circle cx="8.5" cy="14.5" r=".9" fill="currentColor"/><circle cx="12" cy="14.5" r=".9" fill="currentColor"/><circle cx="15.5" cy="14.5" r=".9" fill="currentColor"/>
        </svg>
      </button>
    </div>`;
  aggiornaNota();
}
function aggiornaNota() {
  $('#nota').innerHTML = manuale ? `<span class="manuale">Data impostata: ${pad2(manuale.g)}/${pad2(manuale.m)}/${manuale.a}</span>` : '';
}
function nascondiCodice() {
  const c = $('#codice'); if (!c) return;
  c.innerHTML = '<span class="vuoto">· · · ·</span>'; c.removeAttribute('data-v');
}
function dataUsata() {
  if (manuale) return manuale;
  const d = new Date();
  return { g: d.getDate(), m: d.getMonth() + 1, a: d.getFullYear() };
}
function mostraCodice() {
  const { g, m, a } = dataUsata(), c = $('#codice');
  c.textContent = calcola(g, m, a); c.dataset.v = calcola(g, m, a);
}

// ---------- popup inserimento data ----------
function apriPopup() {
  const d = dataUsata();
  const el = document.createElement('div');
  el.id = 'popup';
  el.innerHTML = `
    <div class="box dlg" role="dialog" aria-modal="true" aria-label="Imposta la data">
      <h1>Imposta la data</h1>
      <small>Da usare se il sistema ha la data sbagliata.</small>
      <div class="row">
        <input type="text" inputmode="numeric" maxlength="2" id="dg" placeholder="GG" aria-label="Giorno" class="num" value="${d.g}">
        <input type="text" inputmode="numeric" maxlength="2" id="dm" placeholder="MM" aria-label="Mese" class="num" value="${d.m}">
        <input type="text" inputmode="numeric" maxlength="4" id="da" placeholder="AAAA" aria-label="Anno" class="num" value="${d.a}" style="flex:1.6">
      </div>
      <div id="errdata"></div>
      <button data-act="confermadata">Conferma</button>
      <div class="row">
        <button class="sec small" data-act="usatel">Data del telefono</button>
        <button class="sec small" data-act="chiudipopup">Annulla</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  for (const id of ['#dg', '#dm', '#da']) {
    const i = $(id);
    i.addEventListener('focus', () => i.select());
    i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, ''); $('#errdata').innerHTML = ''; });
  }
  el.addEventListener('click', e => { if (e.target === el) chiudiPopup(); });
  $('#dg').focus();
}
function chiudiPopup() { const p = $('#popup'); if (p) p.remove(); }
function confermaData() {
  const g = +$('#dg').value, m = +$('#dm').value, a = +$('#da').value;
  if (!dataValida(g, m, a)) { $('#errdata').innerHTML = '<div class="msg">Data non valida: controlla giorno, mese e anno.</div>'; return; }
  const oggi = new Date();
  manuale = (g === oggi.getDate() && m === oggi.getMonth() + 1 && a === oggi.getFullYear()) ? null : { g, m, a };
  chiudiPopup(); aggiornaNota(); nascondiCodice();
}

function disegnaLista() {
  const oct = $('#qo').value, nome = $('#qn').value, ris = cerca(oct, nome), filtro = oct.trim() || nome.trim();
  const righe = ris.map(({ r }) => `
    <button class="res${r.libero ? ' lib' : ''}" data-act="copia" data-v="${esc(r.ip)}">
      <span class="n">${esc(r.nome)}</span><span class="ip">${esc(r.ip)}</span>
      ${r.note && r.note !== 'esempio' ? `<span class="nt">${esc(r.note)}</span>` : ''}
    </button>`).join('');
  if (!filtro) { $('#lista').innerHTML = ''; return; }
  $('#lista').innerHTML = `<small>${ris.length + (ris.length === 1 ? ' risultato' : ' risultati')}</small>` +
    (righe || '<div class="msg">Nessun risultato. Prova con meno caratteri.</div>');
}

function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 1400);
}
async function copia(v) {
  try { await navigator.clipboard.writeText(v); toast('Copiato: ' + v); }
  catch (e) { toast(v); }
}

function avvia() {
  $('#app').innerHTML = `
    <div class="box calc" id="calc"></div>
    <button class="sec" data-act="docs">📚 Documentazione tecnica</button>
    <h1>Cerca macchina / IP</h1>
    ${DATI_ESEMPIO ? '<div class="msg">Dati di esempio: sostituiscili in dati.js con la tabella vera.</div>' : ''}
    <small>Indirizzo IP</small>
    <label class="ipbox"><span class="pre">${esc(PREFISSO)}</span>
      <input type="text" id="qo" inputmode="decimal" placeholder="xxx" autocomplete="off" aria-label="Ultimo numero dell'indirizzo IP"></label>
    <small>Oppure nome macchina</small>
    <input type="text" id="qn" placeholder="nome macchina" autocomplete="off" autocapitalize="off" spellcheck="false">
    <div id="lista"></div>`;
  disegnaCalcolo(); disegnaLista();
  $('#qo').addEventListener('input', e => {
    // se incolli un IP intero tengo solo l'ultimo numero; solo cifre
    e.target.value = e.target.value.split('.').pop().replace(/\D/g, '').slice(0, 3);
    if (e.target.value) $('#qn').value = '';
    disegnaLista();
  });
  $('#qn').addEventListener('input', e => { if (e.target.value) $('#qo').value = ''; disegnaLista(); });
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'copia') { if (el.dataset.v) copia(el.dataset.v); }
  else if (a === 'calcola') mostraCodice();
  else if (a === 'apridata') apriPopup();
  else if (a === 'confermadata') confermaData();
  else if (a === 'usatel') { manuale = null; chiudiPopup(); aggiornaNota(); nascondiCodice(); }
  else if (a === 'chiudipopup') chiudiPopup();
});
// riaprendo l'app il codice sparisce (la data impostata a mano resta indicata)
document.addEventListener('visibilitychange', () => { if (!document.hidden) nascondiCodice(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
avvia();
