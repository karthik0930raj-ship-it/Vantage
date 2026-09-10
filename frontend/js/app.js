import { $ } from './utils.js';
import { render } from './views/shell.js';
import { toastMsg, settingsHTML } from './settings.js';
import { loadRates, LIVE_RATES } from './loader.js';
import { S } from './state.js';
import { byTicker } from './data.js';
import './events.js';

/* =====================================================================
   VANTAGE — entry point
   ===================================================================== */

/* probe the AI proxy and market data provider chain */
export const API_BASE = (typeof location !== 'undefined' && (location.protocol === 'file:' || (location.port && location.port !== '3000'))) ? 'http://localhost:3000' : '';
window.__llmStatus = 'CONFIGURED · NVIDIA NIM';
window.__fmp = { configured: false, requestsToday: 0 };
window.__providers = [];
window.__fred = { configured: false, lastFetch: null, seriesOk: [] };
window.__edgar = { configured: false, userAgentOk: false, requestsToday: 0 };

export function updateModeBadge() {
  const badge = document.querySelector('#modebadge');
  if (!badge) return;
  const marketProviders = (window.__providers || []).filter(p => p.configured && p.category?.includes('market'));
  const newsProvider = (window.__providers || []).find(p => p.id === 'newsapi' && p.configured);

  if (marketProviders.length > 0) {
    const primary = marketProviders[0];
    const more = marketProviders.length > 1 ? ` (+${marketProviders.length - 1})` : '';
    badge.textContent = `LIVE DATA · ${primary.name.toUpperCase()}${more}`;
    badge.className = 'badge b-live';
  } else if (window.__fmp?.configured) {
    badge.textContent = 'LIVE DATA · FMP';
    badge.className = 'badge b-live';
  } else if (window.__fred?.configured) {
    badge.textContent = newsProvider ? 'DEMO DATA · LIVE RATES & NEWS' : 'DEMO DATA · LIVE RATES';
    badge.className = 'badge b-live';
  } else if (newsProvider) {
    badge.textContent = 'DEMO DATA · NEWS LIVE';
    badge.className = 'badge b-live';
  } else {
    badge.textContent = 'DEMO MODE';
    badge.className = 'badge b-demo';
  }
}

export function updateProvidersModal(){
  const m = $('#modal'), t = $('#mtitle'), b = $('#mbody');
  if(m && m.style.display === 'block' && t && t.textContent === 'DATA PROVIDERS' && b){
    b.innerHTML = settingsHTML();
  }
}

export async function probeProviders() {
  try {
    const res = await fetch(API_BASE + '/api/providers/status');
    if (res.ok) {
      const data = await res.json();
      window.__providers = Array.isArray(data) ? data : [];
      const fmp = window.__providers.find(p => p.id === 'fmp');
      if (fmp) {
        window.__fmp = { configured: Boolean(fmp.configured), requestsToday: fmp.requestsToday || 0 };
      }
      updateModeBadge();
      updateProvidersModal();
    }
  } catch (e) {
    console.warn('Providers probe failed, falling back to legacy FMP probe:', e);
    await probeFmp();
  }
}

export async function probeFmp() {
  try {
    const res = await fetch(API_BASE + '/api/fmp/status');
    if (res.ok) {
      const data = await res.json();
      window.__fmp = {
        configured: Boolean(data.configured),
        requestsToday: data.requestsToday || 0
      };
      updateModeBadge();
      updateProvidersModal();
    }
  } catch (e) {
    console.warn('FMP probe failed:', e);
    window.__fmp = { configured: false, requestsToday: 0 };
    updateModeBadge();
    updateProvidersModal();
  }
}

export async function probeFred() {
  try {
    const res = await fetch(API_BASE + '/api/rates/status');
    if (res.ok) {
      const data = await res.json();
      window.__fred = {
        configured: Boolean(data.configured),
        lastFetch: data.lastFetch || null,
        seriesOk: Array.isArray(data.seriesOk) ? data.seriesOk : []
      };
      updateModeBadge();
      updateProvidersModal();
      if (window.__fred.configured) {
        const rates = await loadRates();
        if (rates && Object.keys(rates).length > 0) {
          window.__fred.seriesOk = Object.keys(rates);
          if (!window.__fred.lastFetch) window.__fred.lastFetch = new Date().toISOString();
          updateModeBadge();
          updateProvidersModal();
        }
        if (S.t && S.dcf && S.dcf[S.t] && !S.dcf[S.t].rfUserModified) {
          const co = byTicker(S.t);
          const live = LIVE_RATES[co.cur];
          if (live && live.rate > 0) {
            const b = S.dcf[S.t];
            b.rf = live.rate;
            b.rfProv = `REPORTED · FRED ${live.series} · as of ${live.asOf}`;
            b.rfSeries = live.series;
            b.rfAsOf = live.asOf;
            b.rfIsLive = true;
            b.wacc = null;
          }
        }
        render();
      }
    }
  } catch (e) {
    console.warn('FRED probe failed:', e);
    window.__fred = { configured: false, lastFetch: null, seriesOk: [] };
    updateModeBadge();
    updateProvidersModal();
  }
}

export async function probeEdgar() {
  try {
    const res = await fetch(API_BASE + '/api/edgar/status');
    if (res.ok) {
      const data = await res.json();
      window.__edgar = {
        configured: Boolean(data.configured),
        userAgentOk: Boolean(data.userAgentOk),
        requestsToday: data.requestsToday || 0
      };
      updateProvidersModal();
      if (window.__edgar.configured && S.t && S.tab === 'filings') {
        const co = byTicker(S.t);
        if (co && co.country === 'United States') {
          render();
        }
      }
    }
  } catch (e) {
    console.warn('EDGAR probe failed:', e);
    window.__edgar = { configured: false, userAgentOk: false, requestsToday: 0 };
    updateProvidersModal();
  }
}

fetch(API_BASE + '/api/ai/analyst', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ engineContext: { probe: true }, messages: [{ role: 'user', content: 'ping' }] })
})
  .then(r => r.json())
  .then(j => {
    window.__llmStatus = j.reply ? 'CONFIGURED · NVIDIA NIM' : ('ERROR · ' + (j.error || 'no reply'));
    updateProvidersModal();
  })
  .catch(() => {
    window.__llmStatus = 'OFFLINE — run server.js';
    updateProvidersModal();
  });

probeProviders();
probeFred();
probeEdgar();
render();
toastMsg('VANTAGE ready. Press / to search, ⌘K for commands.','ok');

