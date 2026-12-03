/* Cuisinier Ti-Coq — app de l'iPad du cuisinier (v1.0.0, 3 déc. 2026, Kevin)
   - Affiche www.ti-coq.com/cuisinier en plein écran, sans la barre de Safari (rien n'est copié : un changement
     publié dans la page Wix CUISINIER est aussitôt dans l'app).
   - Safari efface la mémoire de la page affichée dans l'app : l'app garde le réglage de l'iPad (succursale + code)
     et le redonne à la page (messages cuisapp-hello / cuisapp-pair / cuisapp-unpair, seulement avec www-ti-coq-com.filesusr.com).
   - Garde l'écran allumé, bandeau « Hors ligne », recharge l'écran au retour du réseau et chaque nuit à 3 h 30. */
'use strict';
const VERSION = '1.0.0';
const PAGE = 'https://www.ti-coq.com/cuisinier';
const EMBED_O = 'https://www-ti-coq-com.filesusr.com';
const NAMES = { stl: 'St-Louis-de-France', cap: 'Cap-de-la-Madeleine', bel: 'Bellefeuille', j23: 'Jean-XXIII' };
const $ = (id) => document.getElementById(id);
const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: (k) => { try { localStorage.removeItem(k); } catch (e) {} } };

if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('sw.js'); } catch (e) {} }

let dev = null;
try { dev = JSON.parse(LS.get('tcu_dev') || 'null'); } catch (e) { dev = null; }
let loadedAt = 0, offSince = 0, wake = null, unpairAsk = 0;

function load() {
  $('load').classList.remove('hide');
  $('loadSub').textContent = navigator.onLine === false ? 'Pas de réseau — l’écran se chargera au retour d’Internet.' : 'Chargement de l’écran du cuisinier…';
  if (navigator.onLine === false) return;
  $('frame').src = PAGE + '?app=cuis&t=' + Date.now();
  loadedAt = Date.now();
}
$('frame').addEventListener('load', () => { setTimeout(() => $('load').classList.add('hide'), 600); });

// Envoie un message à l'élément HTML de la page Wix (cadre dans le cadre).
function toPage(msg) {
  try { const w = $('frame').contentWindow; for (let i = 0; i < w.frames.length; i++) { try { w.frames[i].postMessage(msg, EMBED_O); } catch (x) {} } } catch (x) {}
}
window.addEventListener('message', (e) => {
  if (e.origin !== EMBED_O) return;
  const d = e.data || {};
  if (d.tc === 'cuisapp-hello') {
    if (d.paired && d.st) {
      // La page est réglée : on garde son réglage pour le lui redonner.
      if (!dev || dev.st !== d.st || dev.g !== String(d.g || '')) { dev = { st: d.st, g: String(d.g || '') }; LS.set('tcu_dev', JSON.stringify(dev)); }
    } else if (dev && dev.st) {
      toPage({ tc: 'cuisapp-pair', st: dev.st, g: dev.g });
    }
  }
});

// ---------- Écran allumé ----------
async function keepAwake() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { wake = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
document.addEventListener('touchstart', keepAwake, { passive: true });

// ---------- Réseau ----------
function net() {
  const st = $('st');
  if (navigator.onLine === false) {
    if (!offSince) offSince = Date.now();
    const m = Math.floor((Date.now() - offSince) / 60000);
    st.textContent = '⚠ Hors ligne' + (m ? ' depuis ' + m + ' min' : '') + ' — ne ferme pas l’app, elle se remet à jour au retour d’Internet';
    st.classList.remove('hide');
  } else {
    st.classList.add('hide');
    if (offSince) { offSince = 0; if (!loadedAt || Date.now() - loadedAt > 5000) load(); }
  }
}
window.addEventListener('online', net);
window.addEventListener('offline', net);
setInterval(net, 30000);

// Rechargement de nuit (3 h 30) pour repartir avec la bonne journée et la dernière version de la page.
setInterval(() => {
  const d = new Date();
  if (d.getHours() === 3 && d.getMinutes() >= 30 && Date.now() - loadedAt > 3 * 3600 * 1000 && navigator.onLine !== false) load();
}, 60000);

// ---------- Menu ----------
$('dot').addEventListener('click', () => {
  unpairAsk = 0; $('mun').textContent = 'Retirer le réglage de cet iPad';
  $('minfo').textContent = (dev && dev.st ? 'Réglé pour ' + (NAMES[dev.st] || dev.st) + '. ' : 'Pas encore réglé : choisis la succursale et le code dans l’écran. ') + 'Version ' + VERSION + '.';
  $('menu').classList.remove('hide');
});
$('mclose').addEventListener('click', () => $('menu').classList.add('hide'));
$('menu').addEventListener('click', (e) => { if (e.target === $('menu')) $('menu').classList.add('hide'); });
$('mrel').addEventListener('click', () => { $('menu').classList.add('hide'); load(); });
$('mun').addEventListener('click', () => {
  if (!unpairAsk) { unpairAsk = 1; $('mun').textContent = 'Toucher encore pour confirmer'; return; }
  dev = null; LS.del('tcu_dev'); toPage({ tc: 'cuisapp-unpair' }); $('menu').classList.add('hide');
});

net();
load();
keepAwake();
