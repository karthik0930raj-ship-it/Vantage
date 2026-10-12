import { UNIVERSE, genCo, byTicker } from './data.js';
import { S, invalidateModel } from './state.js';
import { toastMsg, settingsHTML } from './settings.js';
import { render } from './views/shell.js';

const companyCache = new Map();
const peerCache = new Map();
const COMPANY_CLIENT_TTL=60*1000;

/* Determine API base path */
const API_BASE = (typeof location !== 'undefined' && location.protocol === 'file:') ? 'http://localhost:3000' : '';

/* Live risk-free rates from FRED */
export const LIVE_RATES = {};

export async function loadRates(fresh = false) {
  try {
    const res = await fetch(`${API_BASE}/api/rates${fresh ? '?fresh=1' : ''}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && typeof data === 'object' && !data.error && data.configured !== false) {
      for (const k of Object.keys(LIVE_RATES)) delete LIVE_RATES[k];
      Object.assign(LIVE_RATES, data);
      return LIVE_RATES;
    }
  } catch (err) {
    console.warn('[FRED Loader] Rate fetch failed:', err.message);
  }
  return null;
}

export async function refreshLiveRates() {
  toastMsg('Refreshing risk-free rates from FRED...', 'ok');
  const rates = await loadRates(true);
  if (rates) {
    try {
      const res = await fetch(API_BASE + '/api/rates/status');
      if (res.ok) {
        const status = await res.json();
        if (window.__fred) {
          window.__fred.configured = Boolean(status.configured);
          window.__fred.lastFetch = status.lastFetch;
          window.__fred.seriesOk = status.seriesOk;
        }
      }
    } catch {}
    if (S.dcf) {
      for (const [tk, b] of Object.entries(S.dcf)) {
        if (!b.rfUserModified) {
          const co = byTicker(tk);
          const live = rates[co.cur];
          if (live && live.rate > 0) {
            b.rf = live.rate;
            b.rfProv = `REPORTED · FRED ${live.series} · as of ${live.asOf}`;
            b.rfSeries = live.series;
            b.rfAsOf = live.asOf;
            b.rfIsLive = true;
            b.wacc = null;
            delete S.scen[tk];
          }
        }
      }
    }
    S.mc.res=null;S.mc.running=false;S.mc.generation=(S.mc.generation||0)+1;
    render();
    const m = document.querySelector('#modal'), t = document.querySelector('#mtitle'), b = document.querySelector('#mbody');
    if (m && m.style.display === 'block' && t && t.textContent === 'DATA PROVIDERS' && b) {
      b.innerHTML = settingsHTML();
    }
    const usd = rates.USD ? (rates.USD.rate * 100).toFixed(2) + '%' : 'N/A';
    const inr = rates.INR ? (rates.INR.rate * 100).toFixed(2) + '%' : 'N/A';
    toastMsg(`Live rates updated: USD 10Y ${usd}, INR 10Y ${inr}`, 'ok');
  } else {
    toastMsg('Failed to refresh rates from FRED', 'warn');
  }
}

export async function fetchCompanyData(ticker) {
  const tk = ticker.toUpperCase();
  const hasLive = (window.__providers?.some(p => p.configured)) || Boolean(window.__fmp?.configured);
  if (!hasLive) {
    if (!UNIVERSE[tk]) UNIVERSE[tk] = genCo(tk);
    return UNIVERSE[tk];
  }

  if (companyCache.has(tk)) {
    const cached = companyCache.get(tk);
    const quoteTime=Date.parse(cached.quoteRetrievedAt||cached.retrievedAt);
    if(!cached.stale&&Number.isFinite(quoteTime)&&quoteTime<=Date.now()&&Date.now()-quoteTime<COMPANY_CLIENT_TTL){
      UNIVERSE[tk] = cached;
      return cached;
    }
    companyCache.delete(tk);
  }

  try {
    const res = await fetch(`${API_BASE}/api/company/${encodeURIComponent(tk)}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data || !data.ticker) {
      throw new Error('Invalid company payload');
    }

    data.prov = data.prov || 'LIVE';
    data.isLoadingLive = false;
    UNIVERSE[tk] = data;
    companyCache.set(tk, data);

    // Reset DCF and scenario models to recalculate from live numbers
    invalidateModel(tk);
    if(S.irm)delete S.irm[tk];

    // Notification if fallback provider or stale cache served data
    if (data.stale) {
      toastMsg(`Live providers unavailable — served ${tk} from cache (${data.staleAge || 0}s old)`, 'warn');
    } else if (data.source && data.source !== 'fmp') {
      const srcName = data.source === 'finnhub' ? 'Finnhub' : data.source === 'alphavantage' ? 'Alpha Vantage' : data.source === 'polygon' ? 'Polygon.io' : data.source === 'tiingo' ? 'Tiingo' : data.source.toUpperCase();
      toastMsg(`FMP unavailable for ${tk} — served by ${srcName}`, 'ok');
    }

    return data;
  } catch (err) {
    console.warn(`[Market Data Loader] Fetch failed for ${tk}:`, err.message);
    toastMsg(`Live fetch failed for ${tk} — financial data unavailable unless a prior live response is retained`, 'warn');
    if (UNIVERSE[tk]?.prov==='LIVE'){UNIVERSE[tk].stale=true;UNIVERSE[tk].isLoadingLive=false;return UNIVERSE[tk];}
    UNIVERSE[tk] = genCo(tk);
    UNIVERSE[tk].isLoadingLive = false;
    return UNIVERSE[tk];
  }
}

export async function fetchPeers(ticker) {
  const tk = ticker.toUpperCase();
  if (peerCache.has(tk)) return peerCache.get(tk);
  const hasLive = (window.__providers?.some(p => p.configured)) || Boolean(window.__fmp?.configured);
  if (!hasLive) return [];

  try {
    const res = await fetch(`${API_BASE}/api/peers/${encodeURIComponent(tk)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const peers = Array.isArray(data.peers) ? data.peers : [];
    peerCache.set(tk, peers);
    return peers;
  } catch (err) {
    console.warn(`[Market Data Loader] Peer fetch failed for ${tk}:`, err.message);
    return [];
  }
}

export async function loadCompsPeers(subjectCo) {
  const hasLive = (window.__providers?.some(p => p.configured)) || Boolean(window.__fmp?.configured);
  if (!hasLive || !subjectCo) return false;
  const tk = subjectCo.ticker;
  const peerTickers = await fetchPeers(tk);
  if (!peerTickers || !peerTickers.length) return false;

  const targetPeers = peerTickers.slice(0, 5);
  let loadedAny = false;
  for (const pTk of targetPeers) {
    const upTk = pTk.toUpperCase();
    if (upTk === tk) continue;
    if (!UNIVERSE[upTk] || UNIVERSE[upTk].prov !== 'LIVE') {
      try {
        await fetchCompanyData(upTk);
        loadedAny = true;
      } catch {}
    }
  }
  return loadedAny;
}

export const FILINGS_CACHE = new Map();

export async function fetchFilings(ticker) {
  const tk = ticker.toUpperCase();
  if (FILINGS_CACHE.has(tk)) return FILINGS_CACHE.get(tk);
  if (!window.__edgar?.configured) return null;

  try {
    const res = await fetch(`${API_BASE}/api/edgar/filings/${encodeURIComponent(tk)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    FILINGS_CACHE.set(tk, data);
    return data;
  } catch (err) {
    console.warn(`[EDGAR Loader] Filing fetch failed for ${tk}:`, err.message);
    toastMsg(`Live SEC filing retrieval failed for ${tk}`, 'warn');
    return null;
  }
}

export const NEWS_CACHE = new Map();

export async function fetchNews(ticker, companyName) {
  const tk = ticker ? ticker.toUpperCase() : '';
  if (!tk) return null;
  if (NEWS_CACHE.has(tk)) return NEWS_CACHE.get(tk);
  const newsProv = window.__providers?.find(p => p.id === 'newsapi');
  if (newsProv && !newsProv.configured) return null;

  try {
    const res = await fetch(`${API_BASE}/api/news/${encodeURIComponent(tk)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    NEWS_CACHE.set(tk, data);
    return data;
  } catch (err) {
    console.warn(`[News Loader] Fetch failed for ${tk}:`, err.message);
    toastMsg(`Live news unavailable — showing sample headlines`, 'warn');
    return null;
  }
}

/* ---- Analyst Estimates ---- */
const ESTIMATES_CLIENT_TTL  = 30 * 60 * 1000; // 30 min
const ESTIMATES_ERR_TTL_CLI =  2 * 60 * 1000; //  2 min
if (!window.__estimates)      window.__estimates      = {};
if (!window.__estimatesTs)    window.__estimatesTs    = {};
if (!window.__estimatesFlght) window.__estimatesFlght = {};

export async function fetchEstimates(ticker) {
  const tk = ticker ? ticker.toUpperCase() : '';
  if (!tk) return null;
  const now = Date.now();
  const cached = window.__estimates[tk];
  const ts     = window.__estimatesTs[tk] || 0;
  const ageMs  = now - ts;

  if (cached) {
    if (!cached.error && ageMs < ESTIMATES_CLIENT_TTL) return cached;
    if (cached.error && ageMs < ESTIMATES_ERR_TTL_CLI) return cached;
  }

  // In-flight dedup
  if (window.__estimatesFlght[tk]) return await window.__estimatesFlght[tk];

  const promise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/estimates/${encodeURIComponent(tk)}`);
      const data = await res.json();
      window.__estimates[tk]   = data;
      window.__estimatesTs[tk] = Date.now();
      return data;
    } catch (err) {
      console.warn(`[Estimates Loader] Fetch failed for ${tk}:`, err.message);
      return { error: 'UPSTREAM_ERROR', reason: err.message };
    } finally {
      delete window.__estimatesFlght[tk];
    }
  })();

  window.__estimatesFlght[tk] = promise;
  return await promise;
}

/* ---- Recommendation Trends ---- */
const REC_CLIENT_TTL = 60 * 60 * 1000; // 1h
if (!window.__recommendations)    window.__recommendations    = {};
if (!window.__recommendationsTs)  window.__recommendationsTs  = {};
if (!window.__recommendationsFlg) window.__recommendationsFlg = {};

export async function fetchRecommendations(ticker) {
  const tk = ticker ? ticker.toUpperCase() : '';
  if (!tk) return null;
  const now    = Date.now();
  const cached = window.__recommendations[tk];
  const ts     = window.__recommendationsTs[tk] || 0;

  if (cached && (now - ts) < REC_CLIENT_TTL) return cached;
  if (window.__recommendationsFlg[tk]) return await window.__recommendationsFlg[tk];

  const promise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/estimates/recommendation/${encodeURIComponent(tk)}`);
      const data = await res.json();
      if (!data.error) {
        window.__recommendations[tk]   = data;
        window.__recommendationsTs[tk] = Date.now();
      }
      return data;
    } catch {
      return { error: 'UNAVAILABLE' };
    } finally {
      delete window.__recommendationsFlg[tk];
    }
  })();

  window.__recommendationsFlg[tk] = promise;
  return await promise;
}

/* ---- Market Indices ---- */
const INDICES_CLIENT_TTL = 5 * 60 * 1000; // 5 min
let __indicesTs = 0;
let __indicesFlgt = null;

export async function fetchMarketIndices() {
  const now = Date.now();
  if (window.__liveIndices && (now - __indicesTs) < INDICES_CLIENT_TTL) {
    return window.__liveIndices;
  }
  if (__indicesFlgt) return await __indicesFlgt;

  __indicesFlgt = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/market/indices`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && Array.isArray(data.indices)) {
        window.__liveIndices = data;
        __indicesTs = Date.now();
        return data;
      }
      return null;
    } catch (err) {
      console.warn('[Indices Loader] Fetch failed:', err.message);
      return null;
    } finally {
      __indicesFlgt = null;
    }
  })();

  return await __indicesFlgt;
}
