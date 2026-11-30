/* Ti-Coq Gestion — app du cellulaire de Kevin (v1.0.0, 25 nov. 2026)
   Commandes de poulet à approuver / refuser + notifications.
   Les données restent sur ti-coq.com (fonction /_functions/tcapp); ce dépôt ne contient aucune donnée. */
'use strict';
const API = 'https://www.ti-coq.com/_functions/tcapp';
const LS_T = 'tcapp_t';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
let ORDERS = [];
let busy = false;

function tok() { try { return localStorage.getItem(LS_T) || ''; } catch (e) { return ''; } }
function setTok(t) { try { if (t) localStorage.setItem(LS_T, t); else localStorage.removeItem(LS_T); } catch (e) {} }

function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, err ? 5000 : 2800);
}

async function api(m) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(m), cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch (e) { j = null; }
  if (!j) throw new Error('Pas de réponse de ti-coq.com (' + r.status + ')');
  if (!j.ok) {
    if (/non jumel/i.test(j.error || '')) { setTok(''); show(); }
    throw new Error(j.error || 'Erreur');
  }
  return j;
}

// ---------- Écrans ----------
function show() {
  const t = tok();
  $('scrInstall').hidden = !(isIOS && !standalone);
  $('scrPair').hidden = !!t || (isIOS && !standalone);
  $('scrMain').hidden = !t || (isIOS && !standalone);
  $('btnRefresh').hidden = !t;
  if (t && !(isIOS && !standalone)) { notifUi(); load(); }
}

// ---------- Jumelage ----------
$('btnPair').onclick = async () => {
  const code = $('pairCode').value.trim();
  if (!code) { $('pairMsg').textContent = 'Entre ton code.'; return; }
  $('btnPair').disabled = true; $('pairMsg').textContent = 'Vérification…';
  try {
    const r = await api({ a: 'pair', code, dev: navigator.userAgent });
    setTok(r.t); $('pairCode').value = ''; $('pairMsg').textContent = '';
    toast('Cellulaire jumelé 👍'); show();
  } catch (e) { $('pairMsg').textContent = e.message; }
  $('btnPair').disabled = false;
};
$('btnUnpair').onclick = async () => {
  if ($('btnUnpair').dataset.arm !== '1') { $('btnUnpair').dataset.arm = '1'; $('btnUnpair').textContent = 'Touche encore pour confirmer'; setTimeout(() => { $('btnUnpair').dataset.arm = ''; $('btnUnpair').textContent = 'Déjumeler ce cellulaire'; }, 4000); return; }
  try { await api({ a: 'unpair', t: tok() }); } catch (e) {}
  setTok(''); show();
};

// ---------- Notifications ----------
function notifOk() { return 'Notification' in window && Notification.permission === 'granted'; }
function notifUi() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  $('notifBanner').hidden = !supported || (notifOk() && localStorage.getItem('tcapp_sub') === '1');
  $('btnTest').hidden = !notifOk();
  if (notifOk() && localStorage.getItem('tcapp_sub') !== '1') subscribe().catch(() => {});
}
function b64ToU8(s) { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); }
async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  const { pub } = await api({ a: 'vapid' });
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(pub) });
  await api({ a: 'sub', t: tok(), sub: sub.toJSON() });
  localStorage.setItem('tcapp_sub', '1');
  notifUi();
}
$('btnNotif').onclick = async () => {
  try {
    const p = await Notification.requestPermission();
    if (p !== 'granted') { toast('Notifications refusées. Réglages › Notifications › Ti-Coq pour les permettre.', true); return; }
    await subscribe(); toast('Notifications activées 🔔');
  } catch (e) { toast(e.message, true); }
};
$('btnTest').onclick = async () => {
  try { await subscribe(); await api({ a: 'test', t: tok() }); toast('Test envoyé — la notification arrive dans quelques secondes.'); }
  catch (e) { toast(e.message, true); }
};

// ---------- Commandes ----------
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function frD(iso) { if (!iso) return ''; const d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? iso : JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]; }
function hm(s) { return String(s || '').slice(11, 16); }
const STATUS = { a_approuver: 'À approuver', approuvee: 'À placer', placee: 'Placée chez Exceldor', confirmee: 'Confirmée', recue: 'Reçue', refusee: 'Refusée' };
function chipOf(o) { const sg = stageOf(o); if (sg === 'done') return ['recue', 'Reçue' + (o.diff ? ' · écart' : '')]; return [o.status, STATUS[o.status] || o.status]; }
const n = (v) => (v == null || v === '' ? '—' : esc(v));

const OPEN = {};   // succursales ouvertes (triangle)
const DET = {};    // commandes dont les détails sont ouverts
function todoCard(o) {
  const c = o.calc || {};
  const k = o.st + '|' + o.id;
  const why = [o.reason && 'Raison du gérant : ' + o.reason, o.stdWhy && 'Standing : ' + o.stdWhy, o.erWhy && 'En route : ' + o.erWhy, o.stkCalc && 'Stock : ' + o.stkCalc]
    .filter(Boolean).map((w) => '<div class="why">' + esc(w) + '</div>').join('');
  const diff = c.sug != null && Number(c.sug) !== Number(o.qty);
  const head = '<div class="row"><div><div class="qty">' + esc(o.qty) + ' <small>caisses</small></div><div class="small mut" style="margin-top:4px">Livraison ' + esc(frD(o.delivery)) + ' · envoyée à ' + esc(hm(o.at)) + '</div></div>' +
    (c.sug != null ? '<div class="small ' + (diff ? '' : 'mut') + '" style="text-align:right' + (diff ? ';color:var(--jaune);font-weight:700' : '') + '">Suggéré<br><b style="font-size:20px">' + esc(c.sug) + '</b></div>' : '') + '</div>' + histHtml(o);
  if (!DET[k]) {
    return '<div class="todo-box" data-k="' + esc(k) + '">' + head +
      '<div class="acts"><button class="btn sec" data-act="det">Détails</button><button class="btn ok" data-act="ok">Approuver</button></div></div>';
  }
  return '<div class="todo-box" data-k="' + esc(k) + '">' + head +
    '<div class="small mut" style="margin-top:6px">Envoyée par ' + esc(o.by || '—') + '</div>' +
    calcHtml(o) +
    '<div class="step"><button data-d="-1">−</button><input type="number" inputmode="numeric" class="q" value="' + esc(o.qty) + '"><button data-d="1">+</button><span class="small mut">caisses à approuver</span></div>' +
    '<textarea class="com" placeholder="Commentaire au gérant (obligatoire pour refuser)"></textarea>' +
    '<div class="acts"><button class="btn no" data-act="refuse">Refuser</button><button class="btn ok" data-act="ok">Approuver</button></div>' +
    '<div class="center" style="margin-top:8px"><button class="btn sec small" data-act="det">Masquer les détails</button></div></div>';
}
// Historique : la même commande a été refusée puis refaite
function histHtml(o) {
  return (o.hist || []).filter((h) => h.status === 'refusee').map((h) => '<div class="small" style="margin-top:4px;color:#ff8a8d">Refusée ' + esc(hm(h.decidedAt)) + ' (' + esc(h.qty) + ' caisses)' + (h.kComment ? ' : « ' + esc(h.kComment) + ' »' : '') + ' — refaite par le gérant</div>').join('');
}
// Heure en début de ligne : « 10:41 » si aujourd'hui, sinon « 20 nov. 10:41 »
function tAt(ts) {
  if (!ts) return '';
  const d = String(ts).slice(0, 10), today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (d === today) return hm(ts);
  const x = new Date(d + 'T12:00:00');
  return (isNaN(x) ? d : x.getDate() + ' ' + MOIS[x.getMonth()]) + ' ' + hm(ts);
}
// Chronologie : une ligne par événement, l'heure au début
// 30 nov. 2026 (Kevin) : commande approuvée à 0 caisse = « pas de poulet », pas un refus (même règle que la console : gjPZero).
function isZero(o) { return !!(o && o.status === 'refusee' && !o.refused && (o.zero || o.approvedQty === 0)); }
function timeline(o) {
  const ev = [];
  (o.hist || []).filter((h) => h.status === 'refusee').forEach((h) => {
    if (h.at) ev.push([h.at, 'Envoyée' + (h.by ? ' par ' + h.by : '') + ' · ' + h.qty + ' caisses', '']);
    if (h.decidedAt) ev.push([h.decidedAt, 'Refusée' + (h.kComment ? ' : « ' + h.kComment + ' »' : ''), 'r']);
  });
  if (o.at) ev.push([o.at, ((o.hist || []).length ? 'Refaite' : 'Envoyée') + (o.by ? ' par ' + o.by : '') + ' · ' + o.qty + ' caisses', '']);
  if (o.decidedAt) {
    if (isZero(o)) ev.push([o.decidedAt, 'Approuvée · 0 caisse (pas de poulet)' + (o.kComment ? ' : « ' + o.kComment + ' »' : ''), 'g']);
    else if (o.status === 'refusee') ev.push([o.decidedAt, 'Refusée' + (o.kComment ? ' : « ' + o.kComment + ' »' : ''), 'r']);
    else ev.push([o.decidedAt, 'Approuvée' + (o.auto ? ' automatiquement' : '') + ' · ' + (o.approvedQty != null ? o.approvedQty : o.qty) + ' caisses' + (o.kComment ? ' : « ' + o.kComment + ' »' : ''), 'g']);
  }
  if (isZero(o) && o.zeroOk) ev.push([o.zeroOk.at, 'Vue par ' + (o.zeroOk.by || 'le gérant') + ' · rien à commander chez Exceldor', 'g']);
  if (o.placedAt) ev.push([o.placedAt, 'Placée chez Exceldor', '']);
  if (o.recvAt) ev.push([o.recvAt, 'Reçue' + (o.recvBy ? ' par ' + o.recvBy : '') + (o.diff ? ' · avec écart' : ''), 'g']);
  else if (stageOf(o) === 'done') ev.push(['', 'Reçue' + (o.diff ? ' · avec écart' : ''), 'g']);
  ev.sort((a, b) => (a[0] && b[0] ? String(a[0]).localeCompare(String(b[0])) : (a[0] ? -1 : 1)));
  return '<div class="tl">' + ev.map((e) => '<div class="ev ' + e[2] + '"><span class="t">' + esc(tAt(e[0]) || '—') + '</span><span>' + esc(e[1]) + '</span></div>').join('') + '</div>';
}
// Détail du calcul (le même que dans la console)
function calcHtml(o) {
  const c = o.calc || {};
  const why = [o.reason && 'Raison du gérant : ' + o.reason, o.stdWhy && 'Standing : ' + o.stdWhy, o.erWhy && 'En route : ' + o.erWhy, o.stkCalc && 'Stock : ' + o.stkCalc]
    .filter(Boolean).map((w) => '<div class="why">' + esc(w) + '</div>').join('');
  return '<div class="grid"><div><span>Standing</span><b>' + n(c.standing) + '</b></div><div><span>Moyenne</span><b>' + n(c.avg) + '</b></div><div><span>Dernière</span><b>' + n(c.last) + '</b></div>' +
    '<div><span>Stock</span><b>' + n(c.stk) + '</b></div><div><span>En route</span><b>' + n(c.er) + '</b></div><div><span>Besoin</span><b>' + n(c.need) + '</b></div></div>' +
    (c.sug != null ? '<div class="small">Suggéré par le calcul : <b>' + esc(c.sug) + ' caisses</b> · demandé : <b>' + esc(o.qty) + '</b></div>' : '') +
    (c.below ? '<div class="why" style="border-color:var(--rouge)">Standing sous la moyenne</div>' : '') + why;
}
function restLine(o) {
  const q = isZero(o) ? 0 : (o.status === 'refusee' ? o.qty : (o.approvedQty != null ? o.approvedQty : o.qty));
  const sg = stageOf(o);
  const cls = isZero(o) ? 'past done' : o.status === 'refusee' ? 'past ref' : (sg === 'done' ? 'past done' : 'past open');
  const k = o.st + '|' + o.id;
  return '<div class="' + cls + '" data-past="' + esc(k) + '"><div class="row"><b>Livraison ' + esc(frD(o.delivery)) + '</b><b>' + esc(q) + ' caisses</b></div>' +
    timeline(o) + (DET[k] ? '<div class="pcalc">' + calcHtml(o) + '</div>' : '<div class="small mut" style="margin-top:6px">Touche pour voir le calcul</div>') + '</div>';
}
const ST_ORDER = ['stl', 'cap', 'bel', 'j23'];
function stageOf(o) { if (isZero(o)) return 'done'; return o.stage || (o.status === 'a_approuver' || o.status === 'refusee' ? 'todo' : (['recue', 'recu', 'ferme'].indexOf(o.status) >= 0 ? 'done' : 'recv')); }
const NAMES = { stl: 'St-Louis', cap: 'Cap', bel: 'Bellefeuille', j23: 'Jean-XXIII' };
function storeCard(st) {
  const L = ORDERS.filter((o) => o.st === st);
  const todo = L.filter((o) => o.status === 'a_approuver');
  const past = L.filter((o) => o.status !== 'a_approuver').sort((a, b) => {
    const r = (o) => (o.status === 'refusee' && !isZero(o) ? 0 : stageOf(o) === 'recv' ? 1 : 2);
    return r(a) - r(b) || String(b.delivery || '').localeCompare(String(a.delivery || ''));
  });
  const nOpen = past.filter((o) => stageOf(o) === 'recv').length;
  const open = !!OPEN[st];
  return '<div class="card st' + (todo.length ? ' todo' : '') + '">' +
    '<button class="sthead" data-st="' + st + '"><span class="tri' + (open ? ' on' : '') + '">▸</span><span class="store">' + esc(NAMES[st]) + '</span>' +
    (todo.length ? '<span class="chip c-a_approuver">' + todo.length + ' à approuver</span>' : (past.some((o) => o.status === 'refusee' && !isZero(o)) ? '<span class="small" style="color:#ff8a8d;font-weight:700">Refusée · à refaire</span>' : (nOpen ? '<span class="small mut">' + nOpen + ' à recevoir</span>' : ''))) + '</button>' +
    todo.map(todoCard).join('') +
    (open ? (past.length ? '<div class="pastlist">' + past.map(restLine).join('') + '</div>' : '<div class="small mut" style="padding:10px 4px 2px">Aucune commande ces 10 derniers jours.</div>') : '') +
    '</div>';
}
function render() {
  const todo = ORDERS.filter((o) => o.status === 'a_approuver');
  $('todo').innerHTML = ST_ORDER.map(storeCard).join('');
  $('rest').innerHTML = '';
  try { if (navigator.setAppBadge) { if (todo.length) navigator.setAppBadge(todo.length); else navigator.clearAppBadge(); } } catch (e) {}
}
async function load() {
  if (busy) return; busy = true; $('btnRefresh').textContent = '…';
  try {
    const r = await api({ a: 'list', t: tok() });
    ORDERS = r.orders || [];
    // Ne pas effacer un commentaire en cours d'écriture
    const typing = Array.from(document.querySelectorAll('#todo .com')).some((x) => x.value.trim()) || ($('todo').contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName));
    if (!typing) render();
    $('foot').textContent = 'Mis à jour à ' + hm(r.now);
  } catch (e) { toast(e.message, true); }
  busy = false; $('btnRefresh').textContent = '↻';
}
$('btnRefresh').onclick = load;

$('todo').addEventListener('click', async (ev) => {
  const pb = ev.target.closest('[data-past]');
  if (pb) { DET[pb.dataset.past] = !DET[pb.dataset.past]; render(); return; }
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.st) { OPEN[b.dataset.st] = !OPEN[b.dataset.st]; render(); return; }
  const card = b.closest('.todo-box'); if (!card) return;
  const qi = card.querySelector('.q');
  if (b.dataset.d) { qi.value = Math.max(0, (Number(qi.value) || 0) + Number(b.dataset.d)); return; }
  const act = b.dataset.act; if (!act) return;
  if (act === 'det') { DET[card.dataset.k] = !DET[card.dataset.k]; render(); return; }
  const [st, id] = card.dataset.k.split('|');
  const cm = card.querySelector('.com');
  const com = cm ? cm.value.trim() : '';
  const o = ORDERS.find((x) => x.st === st && x.id === id) || {};
  if (act === 'refuse' && !com) { toast('Écris la raison du refus pour le gérant.', true); if (cm) cm.focus(); return; }
  card.querySelectorAll('button').forEach((x) => { x.disabled = true; });
  try {
    await api({ a: 'decide', t: tok(), st, id, action: act, qty: qi ? qi.value : o.qty, comment: com });
    toast(act === 'ok' ? 'Approuvée ✅' : 'Refusée — le gérant verra ta raison');
    await load();
  } catch (e) { toast(e.message, true); card.querySelectorAll('button').forEach((x) => { x.disabled = false; }); load(); }
});

// ---------- Démarrage ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'refresh' && tok()) load(); });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && tok() && !$('scrMain').hidden) load(); });
show();
