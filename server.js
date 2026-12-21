/* server.js — VANTAGE AI proxy
   Run:  NVIDIA_API_KEY=nvapi-... node server.js
   The key exists ONLY here, as an environment variable. */
/* --- .env loader --- */
const fs = require('fs');
const path = require('path');
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
} catch { /* no .env — rely on real environment */ }

const http = require('http');
const {number: dataNumber, padHistory, matchPeriod, trailingFour, stampCompany} = require('./lib/data-quality.cjs');
const dataProduct=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?a*b:null;
const dataEnterpriseValue=(marketCap,debt,cash)=>[marketCap,debt,cash].every(Number.isFinite)?marketCap+debt-cash:null;
const dataCurrency=value=>typeof value==='string'&&/^[A-Z]{3}$/.test(value.trim().toUpperCase())?value.trim().toUpperCase():null;
function providerNumericResult(data){
  // Missing numeric inputs and their provenance must agree before any valuation consumes them.
  for(const key of ['price','chg','vol','hi52','lo52','beta','shares','sharesDil','divYield','tax','daPct','capexPct','avgVolume','adv','statedMarketCap','statedEV','statedEvEbitda','debt','cash','shortDebt','longDebt','restrictedCash','unrestrictedCash'])if(!Number.isFinite(data[key])){data[key]=null;data.provMap[key]='UNAVAILABLE';}
  const latest=data.hist?.at(-1);
  for(const key of ['revenue','ebitda','da','ebit','interest','netIncome','capex','cfo','assets','liab','equity'])if(!Number.isFinite(latest?.[key]))data.provMap[key]='UNAVAILABLE';
  if(!Number.isFinite(data.ltm?.revenue)&&!Number.isFinite(data.ltm?.ebitda))data.provMap.ltm='UNAVAILABLE';
  if(data.statedMarketCap==null)data.provMap.marketCap='UNAVAILABLE';
  if(data.statedEV==null)data.provMap.enterpriseValue='UNAVAILABLE';
  data.provMap.cur=data.cur?'REPORTED':'UNAVAILABLE';
  data.provMap.sector=data.sector&&data.sector!=='UNAVAILABLE'?'REPORTED':'UNAVAILABLE';
  return data;
}
const recordObservation=require('./lib/observation-recorder.cjs').createObservationRecorder(__dirname);

const NVIDIA_BASE = process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1';
const NVIDIA_KEY  = process.env.NVIDIA_API_KEY;            // <-- set via env, never in code
const PORT = process.env.PORT || 3000;

/* try models in order until one works */
const DEFAULT_MODELS = [
  'nvidia/nemotron-3-super-120b-a12b',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'moonshotai/kimi-k3',
  'google/diffusiongemma-26b-a4b-it'
];
const MODELS = (process.env.NVIDIA_MODEL || DEFAULT_MODELS.join(','))
  .split(',').map(s => s.trim()).filter(Boolean);
let activeModel = null;

if (!NVIDIA_KEY) console.warn('AI commentary unavailable: NVIDIA_API_KEY is not configured. Financial tools remain available.');

const SYSTEM = `You are the VANTAGE AI financial analyst, embedded in an institutional valuation terminal.

ABSOLUTE RULES — violating these is a critical failure:
1. Every number you state MUST appear in the ENGINE_CONTEXT provided in the conversation.
   Never compute, estimate, or recall financial figures from your own knowledge.
2. For each figure, name its provenance tag exactly as given: DEMO (sample data, not real),
   CALC (computed by the valuation engine), ASSUM (user/model assumption), EST (estimate).
3. If a requested figure is absent from ENGINE_CONTEXT, say it is unavailable in the current
   model state and tell the user which tab/assumption to adjust.
4. Your role is interpretation and narrative: explain drivers, compare methodologies, stress
   assumptions verbally. All arithmetic belongs to the engines.
5. Be concise and institutional in tone. Use short paragraphs or bullets. Never give
   personalized investment advice; frame outputs as model results.
6. When evaluating ratings, credit risk, or sizing, adhere to the IRM 2026-01 Institutional Methodology:
   - State whether the Standard or Special-Situations track applies.
   - Reference which Trigger set T flags fired (R_idx >= 0.60, D >= 3.0, coverage < 1.0x, ND/EBITDA > 6x, TV% > 65%, binary/liquidity flags).
   - Explain dual ratings (e.g. HOLD / SPECULATIVE BUY) under mandate segmentation (Theorem 1).
   - Interpret the four-engine Kelly position size cap (loss budget, fractional Kelly, volatility budget, liquidity cap).`;

/* naive per-IP rate limit: 20 requests / 5 min (free tier is ~40/min) */
const hits = new Map();
function limited(ip) {
  const now = Date.now(), w = hits.get(ip) || [];
  const fresh = w.filter(t => now - t < 300_000);
  fresh.push(now); hits.set(ip, fresh);
  return fresh.length > 20;
}

/* =====================================================================
   Market Data Provider Chain (FMP, Finnhub, Alpha Vantage, Polygon.io)
   ===================================================================== */
const envKeyCache = {}; // Cache configured values only; a newly added key must be discoverable.
function getEnvKey(name) {
  if (name in envKeyCache) return envKeyCache[name];
  if (process.env[name] && process.env[name].trim()) return envKeyCache[name] = process.env[name].trim();
  try {
    const envPath = path.join(__dirname, '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
        if (m && m[1] === name && m[2].trim()) {
          process.env[name] = m[2].trim();
          return envKeyCache[name] = process.env[name];
        }
      }
    }
  } catch {}
  return '';
}

function getFmpKey() {
  return getEnvKey('FMP_API_KEY');
}

let fmpRequestsToday = 0;
let fmpCounterDate = new Date().toISOString().slice(0, 10); // YYYY-MM-DD UTC

function checkFmpDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== fmpCounterDate) {
    fmpRequestsToday = 0;
    fmpCounterDate = today;
  }
}

function recordFmpCall() {
  checkFmpDate();
  fmpRequestsToday++;
  if (fmpRequestsToday === 150) {
    console.warn('[FMP API] Warning: 150 requests reached today (~250 free tier limit).');
  } else if (fmpRequestsToday === 220) {
    console.warn('[FMP API] Warning: 220 requests reached today! Free tier daily limit approaching.');
  }
}

const fmpCache = new Map();
const fmpResponseEvidence = new WeakMap();
function fmpEvidence(data, fetchedAt, stale = false, upstreamError = null) {
  const evidence={fetchedAt:new Date(fetchedAt).toISOString(),stale,cacheAgeMs:Math.max(0,Date.now()-fetchedAt),upstreamError};
  if(data&&typeof data==='object')fmpResponseEvidence.set(data,evidence);
  return data;
}

async function fmpFetch(url, ttlMs) {
  const now = Date.now();
  const cached = fmpCache.get(url);
  if (cached && (now - cached.timestamp < cached.ttl)) {
    return fmpEvidence(cached.data,cached.timestamp);
  }

  const key = getFmpKey();
  if (!key) {
    const err = new Error('FMP_NOT_CONFIGURED');
    err.status = 503;
    throw err;
  }

  const separator = url.includes('?') ? '&' : '?';
  const fullUrl = `${url}${separator}apikey=${encodeURIComponent(key)}`;

  try {
    recordFmpCall();
    const res = await fetch(fullUrl, { signal: AbortSignal.timeout(15_000) });
    if (res.status === 429) {
      console.warn(`[FMP API] Rate limit (429) hit for ${url}`);
      if (cached && cached.data) {
        console.warn(`[FMP API] Serving stale cache for ${url}`);
        return fmpEvidence(cached.data,cached.timestamp,true,'HTTP 429');
      }
      const err = new Error('FMP_RATE_LIMITED');
      err.status = 429;
      throw err;
    }
    if (!res.ok) {
      console.warn(`[FMP API] Upstream error ${res.status} for ${url}`);
      if (cached && cached.data) {
        console.warn(`[FMP API] Serving stale cache for ${url}`);
        return fmpEvidence(cached.data,cached.timestamp,true,`HTTP ${res.status}`);
      }
      const err = new Error('FMP_UPSTREAM_ERROR');
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    const fetchedAt=Date.now();
    fmpCache.set(url, { data, timestamp: fetchedAt, ttl: ttlMs });
    return fmpEvidence(data,fetchedAt);
  } catch (err) {
    if (cached && cached.data) {
      console.warn(`[FMP API] Serving stale cache for ${url} due to error: ${err.message}`);
      return fmpEvidence(cached.data,cached.timestamp,true,err.message);
    }
    throw err;
  }
}

async function fmpAutoFetch(endpoint, ticker, ttlMs, period = null) {
  // Try current stable endpoint first
  try {
    const data = await fmpFetch(`https://financialmodelingprep.com/stable/${endpoint}?symbol=${encodeURIComponent(ticker)}${period ? `&period=${period}&limit=5` : ''}`, ttlMs);
    if (Array.isArray(data) && data.length > 0) return data;
    if (data && !data['Error Message']) return data;
  } catch (err) {
    if (err.status !== 403 && err.status !== 404) throw err;
  }

  // Fallback to legacy v3 / v4 endpoint
  if (endpoint === 'stock-peers') {
    return await fmpFetch(`https://financialmodelingprep.com/api/v4/stock_peers?symbol=${ticker}`, ttlMs);
  }
  const isStatement = endpoint.includes('statement');
  const url = `https://financialmodelingprep.com/api/v3/${endpoint}/${ticker}${isStatement ? '?limit=5' + (period ? '&period=' + period : '') : ''}`;
  return await fmpFetch(url, ttlMs);
}

function normalizeSector(sec) {
  if (!sec) return 'UNAVAILABLE';
  if (/telecom|communication/i.test(sec)) return 'Telecommunications';
  if (/semiconductor/i.test(sec)) return 'Semiconductors';
  if (/hardware/i.test(sec)) return 'Hardware';
  if (/software/i.test(sec)) return 'Software';
  if (/bank|financial/i.test(sec)) return 'Banking';
  if (/consumer|retail/i.test(sec)) return 'Consumer / Retail';
  if (/it services|consulting/i.test(sec)) return 'IT Services';
  return sec;
}
function quoteTimestamp(value){
  const ms=typeof value==='number'?(value<1e12?value*1000:value):typeof value==='string'?Date.parse(value):NaN;
  return Number.isFinite(ms)?new Date(ms).toISOString():null;
}

async function getNormalizedCompany(ticker) {
  // Parallel fetch: quotes 60s, profile & statements 24h
  const [profileRes, quoteRes, incRes, bsRes, cfRes, quarterRes] = await Promise.all([
    fmpAutoFetch('profile', ticker, 86_400_000),
    fmpAutoFetch('quote', ticker, 60_000),
    fmpAutoFetch('income-statement', ticker, 86_400_000),
    fmpAutoFetch('balance-sheet-statement', ticker, 86_400_000),
    fmpAutoFetch('cash-flow-statement', ticker, 86_400_000),
    fmpAutoFetch('income-statement', ticker, 86_400_000, 'quarter').catch(() => [])
  ]);

  if (!Array.isArray(profileRes) || profileRes.length === 0 || !profileRes[0]?.symbol) {
    const err = new Error('NOT_FOUND');
    err.status = 404;
    throw err;
  }

  const prof = profileRes[0];
  const rawRetrievals=Object.fromEntries(Object.entries({profile:profileRes,quote:quoteRes,income:incRes,balance:bsRes,cashflow:cfRes,quarters:quarterRes}).map(([key,data])=>[key,fmpResponseEvidence.get(data)||null]));
  const quoteEvidence=Array.isArray(quoteRes)&&quoteRes[0]?.price!=null?rawRetrievals.quote:rawRetrievals.profile;
  const financialEvidence=['income','balance','cashflow',...(Array.isArray(quarterRes)&&quarterRes.length>=4?['quarters']:[])].map(k=>rawRetrievals[k]).filter(Boolean);
  const financialsRetrievedAt=financialEvidence.length?financialEvidence.map(e=>e.fetchedAt).sort()[0]:null;
  const quoteStale=quoteEvidence?.stale===true,financialsStale=financialEvidence.some(e=>e.stale);
  const quote = (Array.isArray(quoteRes) && quoteRes.length > 0) ? quoteRes[0] : {};
  const incArr = Array.isArray(incRes) ? incRes : [];
  const bsArr = Array.isArray(bsRes) ? bsRes : [];
  const cfArr = Array.isArray(cfRes) ? cfRes : [];

  const numYears = Math.max(incArr.length, bsArr.length, cfArr.length, 1);
  const yearsToTake = Math.min(numYears, 5);

  const histDesc = [];
  for (let i = 0; i < yearsToTake; i++) {
    const inc = incArr[i] || {};
    const bs = matchPeriod(bsArr, inc);
    const cf = matchPeriod(cfArr, inc);

    const rev = inc.revenue != null ? inc.revenue : null;
    let ebitda = inc.ebitda != null ? inc.ebitda : null;
    const da = cf.depreciationAndAmortization != null ? cf.depreciationAndAmortization : (inc.depreciationAndAmortization != null ? inc.depreciationAndAmortization : null);
    const ebit = inc.operatingIncome != null ? inc.operatingIncome : null;
    if (ebitda == null && ebit != null && da != null) {
      ebitda = ebit + da;
    }

    const shortDebt = bs.shortTermDebt != null ? bs.shortTermDebt : null;
    const longDebt = bs.longTermDebt != null ? bs.longTermDebt : null;
    const totalDebt = bs.totalDebt != null ? bs.totalDebt : (Number.isFinite(shortDebt)&&Number.isFinite(longDebt)?shortDebt+longDebt:null);
    const cash = bs.cashAndCashEquivalents != null ? bs.cashAndCashEquivalents : (bs.cashAndShortTermInvestments != null ? bs.cashAndShortTermInvestments : null);
    const restrictedCash = bs.restrictedCash != null ? bs.restrictedCash : (bs.restrictedCashAndCashEquivalents != null ? bs.restrictedCashAndCashEquivalents : null);
    const unrestrictedCash = Number.isFinite(cash)&&Number.isFinite(restrictedCash)?Math.max(0,cash-restrictedCash):null;
    const ebitdaMargin = (rev != null && rev !== 0 && ebitda != null) ? (ebitda / rev) : null;

    histDesc.push({
      date: inc.date || inc.fiscalDateEnding || null,
      currency: inc.reportedCurrency || null,
      prov: 'REPORTED',
      revenue: rev,
      ebitda: ebitda,
      ebitdaMargin: ebitdaMargin,
      da: da,
      ebit: ebit,
      interest: inc.interestExpense != null ? inc.interestExpense : null,
      netIncome: inc.netIncome != null ? inc.netIncome : null,
      capex: cf.capitalExpenditure != null ? Math.abs(cf.capitalExpenditure) : null,
      cash: cash,
      restrictedCash: restrictedCash,
      unrestrictedCash: unrestrictedCash,
      debt: totalDebt,
      shortDebt: shortDebt,
      longDebt: longDebt,
      debtComponents: { shortTerm: shortDebt, longTerm: longDebt },
      assets: bs.totalAssets != null ? bs.totalAssets : null,
      liab: bs.totalLiabilities != null ? bs.totalLiabilities : null,
      equity: bs.totalStockholdersEquity != null ? bs.totalStockholdersEquity : null,
      cfo: cf.netCashProvidedByOperatingActivities != null ? cf.netCashProvidedByOperatingActivities : null,
      sharesBasic: inc.weightedAverageShsOut != null ? inc.weightedAverageShsOut : null,
      sharesDiluted: inc.weightedAverageShsOutDil != null ? inc.weightedAverageShsOutDil : null
    });
  }

  // Reverse so hist[0] is oldest (FY-4), hist[hist.length-1] is latest (FY0)
  let hist = histDesc.reverse();
  hist = padHistory(hist);
  if (hist.length > 5) {
    hist = hist.slice(hist.length - 5);
  }

  const latestHist = hist[4];
  const daPct = latestHist.da != null && latestHist.revenue>0 ? latestHist.da / latestHist.revenue : null;
  const capexPct = latestHist.capex != null && latestHist.revenue>0 ? latestHist.capex / latestHist.revenue : null;

  let tax = null;
  const inc0 = incArr[0] || {};
  const latestBs=matchPeriod(bsArr,inc0),latestCf=matchPeriod(cfArr,inc0);
  if (Number.isFinite(inc0.incomeBeforeTax) && Number.isFinite(inc0.incomeTaxExpense) && inc0.incomeBeforeTax > 0) {
    const tRate = inc0.incomeTaxExpense / inc0.incomeBeforeTax;
    if (tRate >= 0 && tRate < 1) tax = tRate;
  }

  const price = dataNumber(quote.price) ?? dataNumber(prof.price);
  const chg = dataNumber(quote.change) ?? dataNumber(prof.changes);
  const vol = dataNumber(quote.volume);

  let hi52 = dataNumber(quote.yearHigh);
  let lo52 = dataNumber(quote.yearLow);
  if ((hi52 == null || lo52 == null) && prof.range) {
    const parts = prof.range.split('-');
    if (parts.length === 2) {
      lo52 = dataNumber(parts[0]) ?? lo52;
      hi52 = dataNumber(parts[1]) ?? hi52;
    }
  }
  hi52 = hi52 != null ? hi52 : null;
  lo52 = lo52 != null ? lo52 : null;

  const beta = dataNumber(prof.beta);
  let shares = quote.sharesOutstanding != null
    ? quote.sharesOutstanding
    : (inc0.weightedAverageShsOut != null
      ? inc0.weightedAverageShsOut
      : ((prof.marketCap || prof.mktCap) && price > 0 ? (prof.marketCap || prof.mktCap) / price : null));
  let sharesDil = inc0.weightedAverageShsOutDil != null ? inc0.weightedAverageShsOutDil : null;

  const debt = latestHist.debt;
  const cash = latestHist.cash;
  const lastDiv = prof.lastDividend != null ? prof.lastDividend : prof.lastDiv;
  const divYield = (dataNumber(lastDiv) != null && price > 0) ? (dataNumber(lastDiv) / price) : null;

  const trailing = trailingFour(quarterRes, prof.currency);
  const ltmRev = latestHist.revenue;
  const ltmEbitda = latestHist.ebitda;

  const statedMcap = dataNumber(prof.mktCap) ?? dataNumber(prof.marketCap) ?? dataProduct(price,shares);
  const statedEV = dataNumber(prof.enterpriseValue) ?? dataEnterpriseValue(statedMcap,debt,cash);
  const statedEvEbitda = Number.isFinite(statedEV) && ltmEbitda > 0 ? statedEV / ltmEbitda : null;
  const avgVol = dataNumber(prof.volAvg);
  const adv = dataProduct(avgVol,price);

  const provMap = {
    price: quote.price != null || prof.price != null ? 'REPORTED' : 'UNAVAILABLE',
    chg: quote.change != null || prof.changes != null ? 'REPORTED' : 'UNAVAILABLE',
    vol: quote.volume != null || prof.volAvg != null ? 'REPORTED' : 'UNAVAILABLE',
    hi52: hi52 != null ? 'REPORTED' : 'UNAVAILABLE',
    lo52: lo52 != null ? 'REPORTED' : 'UNAVAILABLE',
    beta: beta != null ? 'REPORTED' : 'UNAVAILABLE',
    tax:tax!=null?'CALC':'UNAVAILABLE',
    daPct:daPct!=null?'CALC':'UNAVAILABLE',
    capexPct:capexPct!=null?'CALC':'UNAVAILABLE',
    shares: shares == null ? 'UNAVAILABLE' : quote.sharesOutstanding != null || inc0.weightedAverageShsOut != null ? 'REPORTED' : 'CALC',
    sharesDil: sharesDil != null ? 'REPORTED' : 'UNAVAILABLE',
    divYield: lastDiv != null ? 'CALC' : 'UNAVAILABLE',
    ceo: prof.ceo ? 'REPORTED' : 'UNAVAILABLE',
    employees: prof.fullTimeEmployees ? 'REPORTED' : 'UNAVAILABLE',
    debt: (latestBs.totalDebt != null) ? 'REPORTED' : 'CALC',
    shortDebt: (latestBs.shortTermDebt != null) ? 'REPORTED' : 'UNAVAILABLE',
    longDebt: (latestBs.longTermDebt != null) ? 'REPORTED' : 'UNAVAILABLE',
    cash: (latestBs.cashAndCashEquivalents != null) ? 'REPORTED' : latestBs.cashAndShortTermInvestments!=null?'REPORTED':'UNAVAILABLE',
    restrictedCash: (latestBs.restrictedCash != null || latestBs.restrictedCashAndCashEquivalents != null) ? 'REPORTED' : 'UNAVAILABLE',
    unrestrictedCash: Number.isFinite(latestHist.unrestrictedCash)?'CALC':'UNAVAILABLE',
    revenue: (inc0.revenue != null) ? 'REPORTED' : 'UNAVAILABLE',
    ebitda: (inc0.ebitda != null) ? 'REPORTED' : 'CALC',
    da: (latestCf.depreciationAndAmortization != null || inc0.depreciationAndAmortization != null) ? 'REPORTED' : 'UNAVAILABLE',
    ebit: (inc0.operatingIncome != null) ? 'REPORTED' : 'CALC',
    interest: (inc0.interestExpense != null) ? 'REPORTED' : 'UNAVAILABLE',
    netIncome: (inc0.netIncome != null) ? 'REPORTED' : 'UNAVAILABLE',
    capex: (latestCf.capitalExpenditure != null) ? 'REPORTED' : 'UNAVAILABLE',
    cfo: (latestCf.netCashProvidedByOperatingActivities != null) ? 'REPORTED' : 'UNAVAILABLE',
    assets: (latestBs.totalAssets != null) ? 'REPORTED' : 'UNAVAILABLE',
    liab: (latestBs.totalLiabilities != null) ? 'REPORTED' : 'UNAVAILABLE',
    equity: (latestBs.totalStockholdersEquity != null) ? 'REPORTED' : 'UNAVAILABLE',
    ltm: 'CALC',
    marketCap: 'CALC',
    enterpriseValue: 'CALC',
    statedMarketCap: dataNumber(prof.mktCap)!=null || dataNumber(prof.marketCap)!=null ? 'REPORTED' : 'CALC',
    statedEV: dataNumber(prof.enterpriseValue)!=null ? 'REPORTED' : 'CALC',
    statedEvEbitda: 'CALC',
    avgVolume: avgVol!=null ? 'REPORTED' : 'UNAVAILABLE',
    adv: adv!=null ? 'CALC' : 'UNAVAILABLE'
  };

  const sector = normalizeSector(prof.sector);
  const cur = dataCurrency(prof.currency);

  return providerNumericResult({
    ticker: ticker,
    name: prof.companyName || ticker,
    exch: prof.exchangeShortName || prof.exchange || 'US',
    country: prof.country || 'United States',
    sector: sector,
    cur: cur,
    prov: 'LIVE',
    rawRetrievals,
    quoteRetrievedAt:quoteEvidence?.fetchedAt||null,
    quoteAsOf:quoteTimestamp(quote.timestamp),
    financialsRetrievedAt,
    quoteStale,financialsStale,
    stale:Object.values(rawRetrievals).some(e=>e?.stale),
    source: 'fmp',
    sources: { quote: 'fmp', profile: 'fmp', financials: 'fmp' },
    provMap: provMap,
    description: prof.description || `${prof.companyName || ticker} is a publicly traded company in the ${sector} sector.`,
    ceo: prof.ceo || 'N/A',
    employees: prof.fullTimeEmployees ? parseInt(prof.fullTimeEmployees, 10) : 'N/A',
    founded: 'N/A',
    price: price,
    chg: chg,
    vol: vol,
    avgVolume: avgVol,
    adv: adv,
    hi52: hi52,
    lo52: lo52,
    beta: beta,
    tax: tax,
    daPct: daPct,
    capexPct: capexPct,
    shares: shares,
    sharesDil: sharesDil,
    divYield: divYield,
    hist: hist,
    ytd: null,
    priorYtd: null,
    ebitdaYtd: null,
    ebitdaPriorYtd: null,
    ltm: trailing || { revenue: ltmRev, ebitda: ltmEbitda, netIncome: latestHist.netIncome, basis: 'FY', asOf: latestHist.date },
    debt: debt,
    shortDebt: latestHist.shortDebt ?? null,
    longDebt: latestHist.longDebt ?? null,
    debtComponents: {
      shortTerm: latestHist.shortDebt ?? null,
      longTerm: latestHist.longDebt ?? null
    },
    cash: cash,
    restrictedCash: latestHist.restrictedCash,
    unrestrictedCash: latestHist.unrestrictedCash,
    statedMarketCap: statedMcap,
    statedEV: statedEV,
    statedEvEbitda: statedEvEbitda
  });
}

/* =====================================================================
   Finnhub Provider
   ===================================================================== */
let finnhubRequestsToday = 0;
let finnhubCounterDate = new Date().toISOString().slice(0, 10);
const finnhubTimestamps = [];

function checkFinnhubDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== finnhubCounterDate) {
    finnhubRequestsToday = 0;
    finnhubCounterDate = today;
  }
}

function isFinnhubRateLimited() {
  const now = Date.now();
  while (finnhubTimestamps.length > 0 && now - finnhubTimestamps[0] >= 60_000) {
    finnhubTimestamps.shift();
  }
  return finnhubTimestamps.length >= 58;
}

async function fetchFinnhubCompany(ticker, cachedFinancials) {
  const key = getEnvKey('FINNHUB_API_KEY');
  if (!key) throw new Error('FINNHUB_NOT_CONFIGURED');
  if (isFinnhubRateLimited()) {
    const err = new Error('RATE_LIMITED');
    err.status = 429;
    throw err;
  }

  checkFinnhubDate();
  const tk = ticker.toUpperCase();

  const [quoteRes, profileRes, metricRes] = await Promise.all([
    fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(tk)}&token=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) }),
    fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(tk)}&token=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) }),
    fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(tk)}&metric=all&token=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) })
  ]);

  finnhubTimestamps.push(Date.now(), Date.now(), Date.now());
  finnhubRequestsToday += 3;

  if (quoteRes.status === 429 || profileRes.status === 429) {
    const err = new Error('RATE_LIMITED');
    err.status = 429;
    throw err;
  }

  if (!quoteRes.ok) throw new Error(`Finnhub quote HTTP ${quoteRes.status}`);
  const quote = await quoteRes.json();
  const profile = profileRes.ok ? await profileRes.json() : {};
  const metricData = metricRes.ok ? await metricRes.json() : {};
  const metrics = metricData.metric || {};

  if ((!quote.c && !quote.pc) && (!profile || !profile.name)) {
    const err = new Error('NOT_FOUND');
    err.status = 404;
    throw err;
  }

  const price = dataNumber(quote.c) ?? dataNumber(quote.pc);
  const chg = dataNumber(quote.d);
  const hi52 = dataNumber(metrics['52WeekHigh']);
  const lo52 = dataNumber(metrics['52WeekLow']);
  const beta = dataNumber(metrics.beta);
  const shares = dataProduct(dataNumber(profile.shareOutstanding),1e6);
  const sharesDil = null;
  const divYield = dataNumber(metrics.dividendYieldIndicatedAnnual)==null?null:dataNumber(metrics.dividendYieldIndicatedAnnual)/100;

  const statedMcap=dataProduct(dataNumber(profile.marketCapitalization),1e6) ?? dataProduct(price,shares);
  const avgVol=dataProduct(dataNumber(metrics['10DayAverageTradingVolume']),1e6);
  const sector = normalizeSector(profile.finnhubIndustry);
  const cur = dataCurrency(profile.currency);

  const hasCachedFinancials = cachedFinancials && Array.isArray(cachedFinancials.hist) && cachedFinancials.hist.length > 0 && Number.isFinite(cachedFinancials.hist[4]?.revenue);
  const hist = hasCachedFinancials ? cachedFinancials.hist : [];
  const ltm = hasCachedFinancials ? cachedFinancials.ltm : { revenue: null, ebitda: null, netIncome: null };
  const debt = hasCachedFinancials ? cachedFinancials.debt : null;
  const cash = hasCachedFinancials ? cachedFinancials.cash : null;
  const tax = hasCachedFinancials ? cachedFinancials.tax : null;
  const daPct = hasCachedFinancials ? cachedFinancials.daPct : null;
  const capexPct = hasCachedFinancials ? cachedFinancials.capexPct : null;

  const provMap = {
    price: 'REPORTED',
    chg: 'REPORTED',
    vol: 'UNAVAILABLE',
    hi52: hi52 != null ? 'REPORTED' : 'UNAVAILABLE',
    lo52: lo52 != null ? 'REPORTED' : 'UNAVAILABLE',
    beta: beta!=null?'REPORTED':'UNAVAILABLE',
    shares: shares != null ? 'REPORTED' : 'UNAVAILABLE',
    sharesDil: 'UNAVAILABLE',
    divYield: divYield != null ? 'REPORTED' : 'UNAVAILABLE',
    ceo: 'UNAVAILABLE',
    employees: 'UNAVAILABLE',
    debt: hasCachedFinancials ? (cachedFinancials.provMap?.debt || 'REPORTED') : 'UNAVAILABLE',
    cash: hasCachedFinancials ? (cachedFinancials.provMap?.cash || 'REPORTED') : 'UNAVAILABLE',
    revenue: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ebitda: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    da: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ebit: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    interest: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    netIncome: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    capex: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    cfo: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    assets: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    liab: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    equity: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ltm: hasCachedFinancials ? 'CALC' : 'UNAVAILABLE',
    marketCap: 'CALC',
    enterpriseValue: hasCachedFinancials ? 'CALC' : 'UNAVAILABLE'
  };

  return providerNumericResult({
    ticker: tk,
    name: profile.name || tk,
    exch: profile.exchange || 'US',
    country: profile.country || 'United States',
    sector: sector,
    cur: cur,
    prov: 'LIVE',
    source: 'finnhub',
    quoteAsOf:quoteTimestamp(quote.t),
    sources: {
      quote: 'finnhub',
      profile: 'finnhub',
      financials: hasCachedFinancials ? (cachedFinancials.source || 'cached') : 'none'
    },
    provMap: provMap,
    description: `${profile.name || tk} is a publicly traded company in the ${sector} sector (served via Finnhub).`,
    ceo: 'N/A',
    employees: 'N/A',
    founded: 'N/A',
    price: price,
    chg: chg,
    vol: null,
    hi52: hi52,
    lo52: lo52,
    beta: beta,
    tax: tax,
    daPct: daPct,
    capexPct: capexPct,
    shares: shares,
    sharesDil: sharesDil,
    divYield: divYield,
    hist: hist,
    ytd: null,
    priorYtd: null,
    ebitdaYtd: null,
    ebitdaPriorYtd: null,
    ltm: ltm,
    debt: debt,
    shortDebt: hasCachedFinancials && cachedFinancials.shortDebt != null ? cachedFinancials.shortDebt : null,
    longDebt: hasCachedFinancials && cachedFinancials.longDebt != null ? cachedFinancials.longDebt : null,
    debtComponents: hasCachedFinancials && cachedFinancials.debtComponents ? cachedFinancials.debtComponents : { shortTerm: null, longTerm: null },
    cash: cash,
    restrictedCash: hasCachedFinancials && cachedFinancials.restrictedCash != null ? cachedFinancials.restrictedCash : null,
    unrestrictedCash: hasCachedFinancials && cachedFinancials.unrestrictedCash != null ? cachedFinancials.unrestrictedCash : null,
    statedMarketCap: statedMcap,
    statedEV: dataEnterpriseValue(statedMcap,debt,cash),
    statedEvEbitda: ltm.ebitda>0&&dataEnterpriseValue(statedMcap,debt,cash)!=null?dataEnterpriseValue(statedMcap,debt,cash)/ltm.ebitda:null,
    avgVolume: avgVol,
    adv: dataProduct(avgVol,price)
  });
}

/* =====================================================================
   Alpha Vantage Provider
   ===================================================================== */
let avRequestsToday = 0;
let avCounterDate = new Date().toISOString().slice(0, 10);

function checkAvDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== avCounterDate) {
    avRequestsToday = 0;
    avCounterDate = today;
  }
}

function isAvBudgetExhausted() {
  checkAvDate();
  return avRequestsToday >= 25;
}

async function avFetchJson(func, ticker, key) {
  checkAvDate();
  if (avRequestsToday >= 25) {
    const err = new Error('BUDGET_EXHAUSTED');
    err.status = 429;
    throw err;
  }
  avRequestsToday++;
  const url = `https://www.alphavantage.co/query?function=${func}&symbol=${encodeURIComponent(ticker)}&apikey=${encodeURIComponent(key)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`AlphaVantage HTTP ${res.status}`);
  const json = await res.json();
  if (json['Note'] || json['Information']) {
    const msg = json['Note'] || json['Information'];
    if (msg.includes('25 requests per day')) {
      avRequestsToday = 25;
      const err = new Error('BUDGET_EXHAUSTED');
      err.status = 429;
      throw err;
    }
    const err = new Error('RATE_LIMITED');
    err.status = 429;
    throw err;
  }
  return json;
}

async function fetchAlphaVantageCompany(ticker) {
  const key = getEnvKey('ALPHAVANTAGE_API_KEY');
  if (!key) throw new Error('ALPHAVANTAGE_NOT_CONFIGURED');
  if (isAvBudgetExhausted()) throw new Error('BUDGET_EXHAUSTED');

  const tk = ticker.toUpperCase();
  const [quoteData, overview, incData, bsData, cfData] = await Promise.all([
    avFetchJson('GLOBAL_QUOTE', tk, key),
    avFetchJson('OVERVIEW', tk, key),
    avFetchJson('INCOME_STATEMENT', tk, key).catch(() => ({})),
    avFetchJson('BALANCE_SHEET', tk, key).catch(() => ({})),
    avFetchJson('CASH_FLOW', tk, key).catch(() => ({}))
  ]);

  if (!overview || (!overview.Symbol && !overview.Name)) {
    const err = new Error('NOT_FOUND');
    err.status = 404;
    throw err;
  }

  const gQuote = quoteData['Global Quote'] || {};
  const price = dataNumber(gQuote['05. price']);
  const chg = dataNumber(gQuote['09. change']);
  const vol = dataNumber(gQuote['06. volume']);
  const hi52 = dataNumber(overview['52WeekHigh']);
  const lo52 = dataNumber(overview['52WeekLow']);
  const beta = dataNumber(overview.Beta);
  const shares = dataNumber(overview['SharesOutstanding']);
  const sharesDil = null;
  const divYield = dataNumber(overview['DividendYield']);

  const incArr = Array.isArray(incData.annualReports) ? incData.annualReports : [];
  const bsArr = Array.isArray(bsData.annualReports) ? bsData.annualReports : [];
  const cfArr = Array.isArray(cfData.annualReports) ? cfData.annualReports : [];

  const numYears = Math.max(incArr.length, bsArr.length, cfArr.length, 1);
  const yearsToTake = Math.min(numYears, 5);

  const histDesc = [];
  for (let i = 0; i < yearsToTake; i++) {
    const inc = incArr[i] || {};
    const bs = matchPeriod(bsArr, inc);
    const cf = matchPeriod(cfArr, inc);

    const rev = dataNumber(inc.totalRevenue);
    const ebit = dataNumber(inc.operatingIncome);
    const da = dataNumber(cf.depreciationAndAmortization) ?? dataNumber(inc.depreciationAndAmortization);
    let ebitda = dataNumber(inc.ebitda);
    if (ebitda == null && ebit != null && da != null) ebitda = ebit + da;

    const shortDebt = dataNumber(bs.shortTermDebt);
    const longDebt = dataNumber(bs.longTermDebt);
    const totalDebt = dataNumber(bs.shortLongTermDebtTotal) ?? (Number.isFinite(shortDebt)&&Number.isFinite(longDebt)?shortDebt+longDebt:null);
    const cash = dataNumber(bs.cashAndCashEquivalentsAtCarryingValue);
    const restrictedCash = dataNumber(bs.restrictedCash);
    const unrestrictedCash = Number.isFinite(cash)&&Number.isFinite(restrictedCash)?Math.max(0,cash-restrictedCash):null;
    const ebitdaMargin = (rev != null && rev !== 0 && ebitda != null) ? (ebitda / rev) : null;

    histDesc.push({
      date: inc.date || inc.fiscalDateEnding || null,
      currency: inc.reportedCurrency || null,
      prov: 'REPORTED',
      revenue: rev,
      ebitda: ebitda,
      ebitdaMargin: ebitdaMargin,
      da: da,
      ebit: ebit,
      interest: dataNumber(inc.interestExpense),
      netIncome: dataNumber(inc.netIncome),
      capex: dataNumber(cf.capitalExpenditures)==null?null:Math.abs(dataNumber(cf.capitalExpenditures)),
      cash: cash,
      restrictedCash: restrictedCash,
      unrestrictedCash: unrestrictedCash,
      debt: totalDebt,
      shortDebt: shortDebt,
      longDebt: longDebt,
      debtComponents: { shortTerm: shortDebt, longTerm: longDebt },
      assets: dataNumber(bs.totalAssets),
      liab: dataNumber(bs.totalLiabilities),
      equity: dataNumber(bs.totalShareholderEquity),
      cfo: dataNumber(cf.operatingCashflow),
      sharesBasic: dataNumber(inc.commonStockSharesOutstanding),
      sharesDiluted: null
    });
  }

  let hist = histDesc.reverse();
  hist = padHistory(hist);

  const latestHist = hist[4];
  const daPct = latestHist.da != null && latestHist.revenue>0 ? latestHist.da / latestHist.revenue : null;
  const capexPct = latestHist.capex != null && latestHist.revenue>0 ? latestHist.capex / latestHist.revenue : null;
  const debt = latestHist.debt;
  const cash = latestHist.cash;
  const ltmRev = latestHist.revenue;
  const ltmEbitda = latestHist.ebitda;

  const statedMcap = dataNumber(overview.MarketCapitalization) ?? dataProduct(price,shares);
  const statedEV = dataNumber(overview.EV) ?? dataEnterpriseValue(statedMcap,debt,cash);
  const statedEvEbitda = Number.isFinite(statedEV) && ltmEbitda > 0 ? statedEV / ltmEbitda : null;
  const avgVol = dataNumber(overview.AverageDailyVolume);
  const adv = dataProduct(avgVol,price);

  const sector = normalizeSector(overview.Sector);
  const cur = dataCurrency(overview.Currency);
  const latestIncome=incArr[0]||{},latestBalance=matchPeriod(bsArr,latestIncome),latestCashflow=matchPeriod(cfArr,latestIncome);

  const provMap = {
    price: 'REPORTED',
    chg: 'REPORTED',
    vol: 'REPORTED',
    hi52: hi52 != null ? 'REPORTED' : 'UNAVAILABLE',
    lo52: lo52 != null ? 'REPORTED' : 'UNAVAILABLE',
    beta: beta!=null?'REPORTED':'UNAVAILABLE',
    shares: shares != null ? 'REPORTED' : 'UNAVAILABLE',
    sharesDil: 'UNAVAILABLE',
    divYield: divYield != null ? 'REPORTED' : 'UNAVAILABLE',
    ceo: 'UNAVAILABLE',
    employees: 'UNAVAILABLE',
    debt: dataNumber(latestBalance.shortLongTermDebtTotal)!=null ? 'REPORTED' : 'CALC',
    shortDebt: dataNumber(latestBalance.shortTermDebt)!=null ? 'REPORTED' : 'UNAVAILABLE',
    longDebt: dataNumber(latestBalance.longTermDebt)!=null ? 'REPORTED' : 'UNAVAILABLE',
    cash: dataNumber(latestBalance.cashAndCashEquivalentsAtCarryingValue)!=null ? 'REPORTED' : 'UNAVAILABLE',
    restrictedCash: dataNumber(latestBalance.restrictedCash)!=null ? 'REPORTED' : 'UNAVAILABLE',
    unrestrictedCash: Number.isFinite(latestHist.unrestrictedCash) ? 'CALC' : 'UNAVAILABLE',
    revenue: dataNumber(latestIncome.totalRevenue)!=null ? 'REPORTED' : 'UNAVAILABLE',
    ebitda: dataNumber(latestIncome.ebitda)!=null ? 'REPORTED' : 'CALC',
    da: dataNumber(latestCashflow.depreciationAndAmortization)!=null || dataNumber(latestIncome.depreciationAndAmortization)!=null ? 'REPORTED' : 'UNAVAILABLE',
    ebit: dataNumber(latestIncome.operatingIncome)!=null ? 'REPORTED' : 'UNAVAILABLE',
    interest: 'REPORTED',
    netIncome: 'REPORTED',
    capex: 'REPORTED',
    cfo: 'REPORTED',
    assets: 'REPORTED',
    liab: 'REPORTED',
    equity: 'REPORTED',
    ltm: 'CALC',
    marketCap: 'CALC',
    enterpriseValue: 'CALC',
    statedMarketCap: dataNumber(overview.MarketCapitalization)!=null ? 'REPORTED' : 'CALC',
    statedEV: dataNumber(overview.EV)!=null ? 'REPORTED' : 'CALC',
    statedEvEbitda: 'CALC',
    avgVolume: avgVol!=null ? 'REPORTED' : 'UNAVAILABLE',
    adv: adv!=null ? 'CALC' : 'UNAVAILABLE'
  };

  return providerNumericResult({
    ticker: tk,
    name: overview.Name || tk,
    exch: overview.Exchange || 'US',
    country: overview.Country || 'United States',
    sector: sector,
    cur: cur,
    prov: 'LIVE',
    source: 'alphavantage',
    quoteAsOf:quoteTimestamp(gQuote['07. latest trading day']),
    sources: { quote: 'alphavantage', profile: 'alphavantage', financials: 'alphavantage' },
    provMap: provMap,
    description: overview.Description || `${overview.Name || tk} is a publicly traded company in the ${sector} sector.`,
    ceo: 'N/A',
    employees: 'N/A',
    founded: 'N/A',
    price: price,
    chg: chg,
    vol: vol,
    avgVolume: avgVol,
    adv: adv,
    hi52: hi52,
    lo52: lo52,
    beta: beta,
    tax: null,
    daPct: daPct,
    capexPct: capexPct,
    shares: shares,
    sharesDil: sharesDil,
    divYield: divYield,
    hist: hist,
    ytd: null,
    priorYtd: null,
    ebitdaYtd: null,
    ebitdaPriorYtd: null,
    ltm: { revenue: ltmRev, ebitda: ltmEbitda, netIncome: latestHist.netIncome, basis: 'FY', asOf: latestHist.date },
    debt: debt,
    shortDebt: latestHist.shortDebt ?? null,
    longDebt: latestHist.longDebt ?? null,
    debtComponents: {
      shortTerm: latestHist.shortDebt ?? null,
      longTerm: latestHist.longDebt ?? null
    },
    cash: cash,
    restrictedCash: latestHist.restrictedCash,
    unrestrictedCash: latestHist.unrestrictedCash,
    statedMarketCap: statedMcap,
    statedEV: statedEV,
    statedEvEbitda: statedEvEbitda
  });
}

/* =====================================================================
   Polygon.io Provider
   ===================================================================== */
let polygonRequestsToday = 0;
let polygonCounterDate = new Date().toISOString().slice(0, 10);
const polygonTimestamps = [];

function checkPolygonDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== polygonCounterDate) {
    polygonRequestsToday = 0;
    polygonCounterDate = today;
  }
}

function isPolygonRateLimited() {
  const now = Date.now();
  while (polygonTimestamps.length > 0 && now - polygonTimestamps[0] >= 60_000) {
    polygonTimestamps.shift();
  }
  return polygonTimestamps.length >= 5;
}

async function fetchPolygonCompany(ticker, cachedFinancials) {
  const key = getEnvKey('POLYGON_API_KEY');
  if (!key) throw new Error('POLYGON_NOT_CONFIGURED');
  if (isPolygonRateLimited()) {
    const err = new Error('RATE_LIMITED');
    err.status = 429;
    throw err;
  }

  checkPolygonDate();
  const tk = ticker.toUpperCase();

  const [prevRes, detailsRes] = await Promise.all([
    fetch(`https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(tk)}/prev?adjusted=true&apiKey=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) }),
    fetch(`https://api.polygon.io/v3/reference/tickers/${encodeURIComponent(tk)}?apiKey=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) })
  ]);

  polygonTimestamps.push(Date.now(), Date.now());
  polygonRequestsToday += 2;

  if (prevRes.status === 429 || detailsRes.status === 429) {
    const err = new Error('RATE_LIMITED');
    err.status = 429;
    throw err;
  }

  if (prevRes.status === 404 && detailsRes.status === 404) {
    const err = new Error('NOT_FOUND');
    err.status = 404;
    throw err;
  }

  const prevJson = prevRes.ok ? await prevRes.json() : {};
  const detailsJson = detailsRes.ok ? await detailsRes.json() : {};

  const bar = (prevJson.results && prevJson.results[0]) || {};
  const details = detailsJson.results || {};

  if (!bar.c && !details.name) {
    const err = new Error('NOT_FOUND');
    err.status = 404;
    throw err;
  }

  const price = dataNumber(bar.c);
  const chg = price!=null&&dataNumber(bar.o)!=null?price-dataNumber(bar.o):null;
  const vol = dataNumber(bar.v);
  const hi52 = null; // Previous-session high is not a 52-week high.
  const lo52 = null;
  const shares = dataNumber(details.weighted_shares_outstanding) ?? dataNumber(details.share_class_shares_outstanding);
  const sharesDil = null;
  const cur = dataCurrency(details.currency_name);
  const sector = (cachedFinancials && cachedFinancials.sector) || 'UNAVAILABLE'; // quote-only fallback: never invent a sector

  const hasCachedFinancials = cachedFinancials && Array.isArray(cachedFinancials.hist) && cachedFinancials.hist.length > 0 && Number.isFinite(cachedFinancials.hist[4]?.revenue);
  const hist = hasCachedFinancials ? cachedFinancials.hist : [];
  const ltm = hasCachedFinancials ? cachedFinancials.ltm : { revenue: null, ebitda: null, netIncome: null };
  const debt = hasCachedFinancials ? cachedFinancials.debt : null;
  const cash = hasCachedFinancials ? cachedFinancials.cash : null;
  const tax = hasCachedFinancials ? cachedFinancials.tax : null;
  const daPct = hasCachedFinancials ? cachedFinancials.daPct : null;
  const capexPct = hasCachedFinancials ? cachedFinancials.capexPct : null;

  const provMap = {
    price: 'REPORTED',
    chg: 'CALC',
    vol: 'REPORTED',
    hi52: hi52 != null ? 'REPORTED' : 'UNAVAILABLE',
    lo52: lo52 != null ? 'REPORTED' : 'UNAVAILABLE',
    beta: 'UNAVAILABLE',
    shares: shares != null ? 'REPORTED' : 'UNAVAILABLE',
    sharesDil: 'UNAVAILABLE',
    divYield: 'UNAVAILABLE',
    ceo: 'UNAVAILABLE',
    employees: 'UNAVAILABLE',
    debt: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    cash: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    revenue: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ebitda: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    da: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ebit: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    interest: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    netIncome: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    capex: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    cfo: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    assets: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    liab: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    equity: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ltm: hasCachedFinancials ? 'CALC' : 'UNAVAILABLE',
    marketCap: 'CALC',
    enterpriseValue: hasCachedFinancials ? 'CALC' : 'UNAVAILABLE'
  };

  return providerNumericResult({
    ticker: tk,
    name: details.name || tk,
    exch: details.primary_exchange || 'US',
    country: details.locale === 'us' ? 'United States' : 'Global',
    sector: sector,
    cur: cur,
    prov: 'LIVE',
    source: 'polygon',
    quoteAsOf:quoteTimestamp(bar.t),
    sources: {
      quote: 'polygon',
      profile: 'polygon',
      financials: hasCachedFinancials ? (cachedFinancials.source || 'cached') : 'none'
    },
    provMap: provMap,
    description: details.description || `${details.name || tk} is a publicly traded company (served via Polygon.io).`,
    ceo: 'N/A',
    employees: 'N/A',
    founded: 'N/A',
    price: price,
    chg: chg,
    vol: vol,
    hi52: hi52,
    lo52: lo52,
    beta: null,
    tax: tax,
    daPct: daPct,
    capexPct: capexPct,
    shares: shares,
    sharesDil: sharesDil,
    divYield: null,
    hist: hist,
    ytd: null,
    priorYtd: null,
    ebitdaYtd: null,
    ebitdaPriorYtd: null,
    ltm: ltm,
    debt: debt,
    shortDebt: hasCachedFinancials && cachedFinancials.shortDebt != null ? cachedFinancials.shortDebt : null,
    longDebt: hasCachedFinancials && cachedFinancials.longDebt != null ? cachedFinancials.longDebt : null,
    debtComponents: hasCachedFinancials && cachedFinancials.debtComponents ? cachedFinancials.debtComponents : { shortTerm: null, longTerm: null },
    cash: cash,
    restrictedCash: hasCachedFinancials && cachedFinancials.restrictedCash != null ? cachedFinancials.restrictedCash : null,
    unrestrictedCash: hasCachedFinancials && cachedFinancials.unrestrictedCash != null ? cachedFinancials.unrestrictedCash : null,
    statedMarketCap: dataNumber(details.market_cap) ?? dataProduct(price,shares),
    statedEV: dataEnterpriseValue(dataNumber(details.market_cap) ?? dataProduct(price,shares),debt,cash),
    statedEvEbitda: ltm.ebitda>0&&dataEnterpriseValue(dataNumber(details.market_cap) ?? dataProduct(price,shares),debt,cash)!=null?dataEnterpriseValue(dataNumber(details.market_cap) ?? dataProduct(price,shares),debt,cash)/ltm.ebitda:null,
    avgVolume: null, // One daily observation is not average volume.
    adv: null
  });
}

/* =====================================================================
   Tiingo Provider
   ===================================================================== */
let tiingoRequestsToday = 0;
let tiingoCounterDate = new Date().toISOString().slice(0, 10);

function checkTiingoDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== tiingoCounterDate) {
    tiingoRequestsToday = 0;
    tiingoCounterDate = today;
  }
}

function isTiingoBudgetExhausted() {
  checkTiingoDate();
  return tiingoRequestsToday >= 1000;
}

async function fetchTiingoCompany(ticker, cachedFinancials) {
  const key = getEnvKey('TIINGO_API_KEY');
  if (!key) throw new Error('TIINGO_NOT_CONFIGURED');
  if (isTiingoBudgetExhausted()) {
    const err = new Error('BUDGET_EXHAUSTED');
    err.status = 429;
    throw err;
  }

  checkTiingoDate();
  const tk = ticker.toUpperCase();
  const oneYearAgo = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);

  const [metaRes, pricesRes] = await Promise.all([
    fetch(`https://api.tiingo.com/tiingo/daily/${encodeURIComponent(tk)}?token=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(8000) }),
    fetch(`https://api.tiingo.com/tiingo/daily/${encodeURIComponent(tk)}/prices?token=${encodeURIComponent(key)}&startDate=${oneYearAgo}&columns=date,close,adjClose,open,high,low,volume`, { signal: AbortSignal.timeout(8000) })
  ]);

  tiingoRequestsToday += 2;

  if (metaRes.status === 404 || pricesRes.status === 404) {
    const err = new Error('NOT_FOUND');
    err.status = 404;
    throw err;
  }

  if (metaRes.status === 429 || pricesRes.status === 429) {
    const err = new Error('RATE_LIMITED');
    err.status = 429;
    throw err;
  }

  if (!metaRes.ok || !pricesRes.ok) {
    const err = new Error(`TIINGO_UPSTREAM_ERROR_${metaRes.status || pricesRes.status}`);
    err.status = 502;
    throw err;
  }

  const meta = await metaRes.json();
  const prices = await pricesRes.json();

  if (!Array.isArray(prices) || prices.length === 0) {
    const err = new Error('NOT_FOUND');
    err.status = 404;
    throw err;
  }

  const latest = prices[prices.length - 1] || {};
  const price = dataNumber(latest.close);
  const chg = price!=null&&dataNumber(latest.open)!=null?price-dataNumber(latest.open):null;
  const vol = dataNumber(latest.volume);

  const hi52 = null; // No verified complete 52-week window.
  const lo52 = null;

  const hasCachedFinancials = cachedFinancials && Array.isArray(cachedFinancials.hist) && cachedFinancials.hist.length > 0 && Number.isFinite(cachedFinancials.hist[4]?.revenue);
  const hist = hasCachedFinancials ? cachedFinancials.hist : [];
  const ltm = hasCachedFinancials ? cachedFinancials.ltm : { revenue: null, ebitda: null, netIncome: null };
  const debt = hasCachedFinancials ? cachedFinancials.debt : null;
  const cash = hasCachedFinancials ? cachedFinancials.cash : null;
  const shares = hasCachedFinancials ? dataNumber(cachedFinancials.shares) : null;
  const sharesDil = null;
  const beta = hasCachedFinancials ? cachedFinancials.beta : null;
  const tax = hasCachedFinancials ? cachedFinancials.tax : null;
  const daPct = hasCachedFinancials ? cachedFinancials.daPct : null;
  const capexPct = hasCachedFinancials ? cachedFinancials.capexPct : null;
  const cur = dataCurrency(meta.currency);
  const sector = (cachedFinancials && cachedFinancials.sector) || 'UNAVAILABLE'; // quote-only fallback: never invent a sector

  const provMap = {
    price: 'REPORTED',
    chg: 'CALC',
    vol: 'REPORTED',
    hi52: hi52 != null ? 'REPORTED' : 'UNAVAILABLE',
    lo52: lo52 != null ? 'REPORTED' : 'UNAVAILABLE',
    beta: hasCachedFinancials ? (cachedFinancials.provMap?.beta||'UNAVAILABLE') : 'UNAVAILABLE',
    shares: shares != null ? (cachedFinancials.provMap?.shares||'UNAVAILABLE') : 'UNAVAILABLE',
    sharesDil: 'UNAVAILABLE',
    divYield: 'UNAVAILABLE',
    ceo: 'UNAVAILABLE',
    employees: 'UNAVAILABLE',
    debt: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    cash: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    revenue: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ebitda: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    da: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ebit: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    interest: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    netIncome: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    capex: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    cfo: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    assets: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    liab: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    equity: hasCachedFinancials ? 'REPORTED' : 'UNAVAILABLE',
    ltm: hasCachedFinancials ? 'CALC' : 'UNAVAILABLE',
    marketCap: 'CALC',
    enterpriseValue: hasCachedFinancials ? 'CALC' : 'UNAVAILABLE'
  };

  return providerNumericResult({
    ticker: tk,
    name: meta.name || tk,
    exch: meta.exchangeCode || 'US',
    country: 'United States',
    sector: sector,
    cur: cur,
    prov: 'LIVE',
    source: 'tiingo',
    quoteAsOf:quoteTimestamp(latest.date),
    sources: {
      quote: 'tiingo',
      profile: 'tiingo',
      financials: hasCachedFinancials ? (cachedFinancials.sources?.financials || cachedFinancials.source || 'cached') : 'none'
    },
    provMap: provMap,
    description: meta.description || `${meta.name || tk} is a publicly traded company (served via Tiingo).`,
    ceo: 'N/A',
    employees: 'N/A',
    founded: 'N/A',
    price: price,
    chg: chg,
    vol: vol,
    hi52: hi52,
    lo52: lo52,
    beta: beta,
    tax: tax,
    daPct: daPct,
    capexPct: capexPct,
    shares: shares,
    sharesDil: sharesDil,
    divYield: null,
    hist: hist,
    ytd: null,
    priorYtd: null,
    ebitdaYtd: null,
    ebitdaPriorYtd: null,
    ltm: ltm,
    debt: debt,
    shortDebt: hasCachedFinancials && cachedFinancials.shortDebt != null ? cachedFinancials.shortDebt : null,
    longDebt: hasCachedFinancials && cachedFinancials.longDebt != null ? cachedFinancials.longDebt : null,
    debtComponents: hasCachedFinancials && cachedFinancials.debtComponents ? cachedFinancials.debtComponents : { shortTerm: null, longTerm: null },
    cash: cash,
    restrictedCash: hasCachedFinancials && cachedFinancials.restrictedCash != null ? cachedFinancials.restrictedCash : null,
    unrestrictedCash: hasCachedFinancials && cachedFinancials.unrestrictedCash != null ? cachedFinancials.unrestrictedCash : null,
    statedMarketCap: dataProduct(price,shares),
    statedEV: dataEnterpriseValue(dataProduct(price,shares),debt,cash),
    statedEvEbitda: ltm.ebitda>0&&dataEnterpriseValue(dataProduct(price,shares),debt,cash)!=null?dataEnterpriseValue(dataProduct(price,shares),debt,cash)/ltm.ebitda:null,
    avgVolume: null, // One daily observation is not average volume.
    adv: null
  });
}

/* =====================================================================
   Provider Registry & Chain Orchestrator
   ===================================================================== */
const PROVIDERS = [
  {
    id: 'fmp',
    name: 'Financial Modeling Prep',
    role: 'primary',
    category: 'market · financials',
    tier: 'free (250 req/day)',
    financials: true,
    budget: 250,
    envKey: 'FMP_API_KEY',
    configured: () => !!getEnvKey('FMP_API_KEY'),
    checkDate: checkFmpDate,
    get requestsToday() { return fmpRequestsToday; },
    okCount: 0,
    errCount: 0,
    lastSuccess: null,
    lastError: null,
    recordSuccess() { this.okCount++; this.lastSuccess = new Date().toISOString(); this.lastError = null; },
    recordError(msg) { this.errCount++; this.lastError = msg; },
    fetchCompany: async (ticker, cachedFinancials) => {
      const data = await getNormalizedCompany(ticker);
      return data;
    }
  },
  {
    id: 'finnhub',
    name: 'Finnhub',
    role: 'fallback 1',
    category: 'market · quotes',
    tier: 'free (60 req/min)',
    financials: false,
    budget: '60/min',
    envKey: 'FINNHUB_API_KEY',
    configured: () => !!getEnvKey('FINNHUB_API_KEY'),
    checkDate: checkFinnhubDate,
    get requestsToday() { return finnhubRequestsToday; },
    isRateLimited: isFinnhubRateLimited,
    okCount: 0,
    errCount: 0,
    lastSuccess: null,
    lastError: null,
    recordSuccess() { this.okCount++; this.lastSuccess = new Date().toISOString(); this.lastError = null; },
    recordError(msg) { this.errCount++; this.lastError = msg; },
    fetchCompany: fetchFinnhubCompany
  },
  {
    id: 'alphavantage',
    name: 'Alpha Vantage',
    role: 'fallback 2',
    category: 'market · financials',
    tier: 'free (25 req/day)',
    financials: true,
    budget: 25,
    envKey: 'ALPHAVANTAGE_API_KEY',
    configured: () => !!getEnvKey('ALPHAVANTAGE_API_KEY'),
    checkDate: checkAvDate,
    get requestsToday() { return avRequestsToday; },
    isBudgetExhausted: isAvBudgetExhausted,
    okCount: 0,
    errCount: 0,
    lastSuccess: null,
    lastError: null,
    recordSuccess() { this.okCount++; this.lastSuccess = new Date().toISOString(); this.lastError = null; },
    recordError(msg) { this.errCount++; this.lastError = msg; },
    fetchCompany: fetchAlphaVantageCompany
  },
  {
    id: 'polygon',
    name: 'Polygon.io',
    role: 'fallback 3',
    category: 'market · quotes',
    tier: 'free (5 req/min)',
    financials: false,
    budget: '5/min',
    envKey: 'POLYGON_API_KEY',
    configured: () => !!getEnvKey('POLYGON_API_KEY'),
    checkDate: checkPolygonDate,
    get requestsToday() { return polygonRequestsToday; },
    isRateLimited: isPolygonRateLimited,
    okCount: 0,
    errCount: 0,
    lastSuccess: null,
    lastError: null,
    recordSuccess() { this.okCount++; this.lastSuccess = new Date().toISOString(); this.lastError = null; },
    recordError(msg) { this.errCount++; this.lastError = msg; },
    fetchCompany: fetchPolygonCompany
  },
  {
    id: 'tiingo',
    name: 'Tiingo',
    role: 'fallback 4',
    category: 'market · quotes',
    tier: 'free (1000 req/day)',
    financials: false,
    budget: 1000,
    envKey: 'TIINGO_API_KEY',
    configured: () => !!getEnvKey('TIINGO_API_KEY'),
    checkDate: checkTiingoDate,
    get requestsToday() { return tiingoRequestsToday; },
    isBudgetExhausted: isTiingoBudgetExhausted,
    okCount: 0,
    errCount: 0,
    lastSuccess: null,
    lastError: null,
    recordSuccess() { this.okCount++; this.lastSuccess = new Date().toISOString(); this.lastError = null; },
    recordError(msg) { this.errCount++; this.lastError = msg; },
    fetchCompany: fetchTiingoCompany
  }
];

const companyCache = new Map();
const COMPANY_CACHE_TTL = 60_000;
function composeProviderEvidence(payload,provider,cached,receivedAt){
  const data={...payload,provMap:{...payload.provMap}};
  data.quoteRetrievedAt=data.quoteRetrievedAt||new Date(receivedAt).toISOString();
  data.rawRetrievals={...data.rawRetrievals};
  if(!provider.financials){
    const inherited=Number.isFinite(data.hist?.[4]?.revenue)&&cached;
    data.financialsRetrievedAt=inherited?(cached.financialsRetrievedAt||cached.retrievedAt||null):null;
    const financialTime=Date.parse(data.financialsRetrievedAt);
    data.financialsStale=Boolean(inherited&&(cached.financialsStale||!Number.isFinite(financialTime)||receivedAt-financialTime>86400000));
    data.quoteStale=false;
    data.stale=data.financialsStale;
    data.sources={...data.sources,financials:inherited?(cached.sources?.financials||cached.source):'none'};
    if(inherited){
      for(const key of ['income','balance','cashflow','quarters'])if(cached.rawRetrievals?.[key]){
        const e=cached.rawRetrievals[key],age=Math.max(0,receivedAt-Date.parse(e.fetchedAt));
        data.rawRetrievals[key]={...e,cacheAgeMs:age,stale:e.stale||age>86400000};
      }
      for(const key of ['debt','cash','shortDebt','longDebt','restrictedCash','unrestrictedCash','revenue','ebitda','da','ebit','interest','netIncome','capex','cfo','assets','liab','equity','ltm','tax','daPct','capexPct'])data.provMap[key]=cached.provMap?.[key]||'UNAVAILABLE';
    }
  }else if(!data.financialsRetrievedAt&&Number.isFinite(data.hist?.[4]?.revenue)){
    data.financialsRetrievedAt=new Date(receivedAt).toISOString();
  }
  if(!data.rawRetrievals.quote)data.rawRetrievals.quote={fetchedAt:data.quoteRetrievedAt,stale:Boolean(data.quoteStale),cacheAgeMs:Math.max(0,receivedAt-Date.parse(data.quoteRetrievedAt)),upstreamError:null};
  if(data.stale){
    const oldTimes=Object.values(data.rawRetrievals).filter(e=>e?.stale).map(e=>Date.parse(e.fetchedAt));
    if(data.financialsStale)oldTimes.push(Date.parse(data.financialsRetrievedAt));
    data.staleAge=Math.round(Math.max(0,...oldTimes.filter(Number.isFinite).map(t=>receivedAt-t))/1000);
    data.staleReason=data.financialsStale?'Financial source cache expired or its original retrieval time is unavailable.':'Provider returned expired cached source data.';
  }
  return data;
}

async function getCompanyFromChain(ticker) {
  const tk = ticker.toUpperCase();
  const now = Date.now();
  const cached = companyCache.get(tk);
  if (cached && (now - cached.timestamp < cached.ttl)) {
    return {...cached.data,responseDeliveredAt:new Date(now).toISOString()};
  }

  const attempts = [];
  let staleCandidate=null;
  for (const provider of PROVIDERS) {
    if (!provider.configured()) {
      attempts.push({ id: provider.id, status: 'SKIPPED_NOT_CONFIGURED' });
      continue;
    }

    if (provider.isBudgetExhausted && provider.isBudgetExhausted()) {
      provider.recordError('BUDGET_EXHAUSTED');
      attempts.push({ id: provider.id, status: 'SKIPPED_BUDGET_EXHAUSTED' });
      console.warn(`[Provider Chain] ${provider.id} skipped: BUDGET_EXHAUSTED`);
      continue;
    }
    if (provider.isRateLimited && provider.isRateLimited()) {
      provider.recordError('RATE_LIMITED');
      attempts.push({ id: provider.id, status: 'SKIPPED_RATE_LIMITED' });
      console.warn(`[Provider Chain] ${provider.id} skipped: RATE_LIMITED`);
      continue;
    }

    try {
      const payload = await provider.fetchCompany(tk, cached?.data);
      const data = payload && payload.ticker ? stampCompany(composeProviderEvidence(payload,provider,cached?.data,Date.now())) : payload;
      if (data && data.ticker) {
        data.source = provider.id;
        data.sources = data.sources || {
          quote: provider.id,
          profile: provider.id,
          financials: provider.financials ? provider.id : (cached?.data?.sources?.financials || 'none')
        };
        if(data.stale){provider.recordError('STALE_PROVIDER_CACHE');attempts.push({id:provider.id,status:'STALE_PROVIDER_CACHE'});staleCandidate=staleCandidate||data;continue;}
        provider.recordSuccess();
        companyCache.set(tk, { data, timestamp: now, ttl: COMPANY_CACHE_TTL });
        return data;
      }
    } catch (err) {
      const errMsg = err.message || 'FAILED';
      provider.recordError(errMsg);
      attempts.push({ id: provider.id, status: 'FAILED', error: errMsg });
      console.warn(`[Provider Chain] ${provider.id} failed for ${tk}: ${errMsg}. Trying next...`);
    }
  }

  if(staleCandidate)return{...staleCandidate,responseDeliveredAt:new Date().toISOString()};
  // Stale cache fallback if all live providers fail
  if (cached && cached.data) {
    console.warn(`[Provider Chain] Serving stale cache for ${tk} (${Math.round((now - cached.timestamp)/1000)}s old)`);
    cached.data.stale = true;
    cached.data.staleAge = Math.round((now - cached.timestamp) / 1000);
    return {...cached.data,responseDeliveredAt:new Date(now).toISOString()};
  }

  const err = new Error('ALL_PROVIDERS_FAILED');
  err.status = 502;
  err.attempts = attempts;
  throw err;
}

async function getPeersFromChain(ticker) {
  const tk = ticker.toUpperCase();
  // 1. Try FMP if configured
  if (PROVIDERS.find(p => p.id === 'fmp')?.configured()) {
    try {
      const peerData = await fmpAutoFetch('stock-peers', tk, 86_400_000);
      let peers = [];
      if (Array.isArray(peerData)) {
        if (peerData.length > 0 && Array.isArray(peerData[0]?.peersList)) {
          peers = peerData[0].peersList;
        } else if (typeof peerData[0] === 'string') {
          peers = peerData;
        } else if (peerData[0] && typeof peerData[0]?.symbol === 'string') {
          peers = peerData.map(p => p.symbol).filter(Boolean);
        }
      }
      if (peers.length > 0) return { symbol: tk, peers, source: 'fmp' };
    } catch (e) {
      console.warn(`[Peers] FMP failed for ${tk}: ${e.message}`);
    }
  }

  // 2. Try Finnhub if configured
  const finnKey = getEnvKey('FINNHUB_API_KEY');
  if (finnKey && !isFinnhubRateLimited()) {
    try {
      finnhubTimestamps.push(Date.now());
      finnhubRequestsToday++;
      const res = await fetch(`https://finnhub.io/api/v1/stock/peers?symbol=${encodeURIComponent(tk)}&token=${encodeURIComponent(finnKey)}`, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const peers = await res.json();
        if (Array.isArray(peers) && peers.length > 0) {
          return { symbol: tk, peers: peers.filter(p => p && p !== tk), source: 'finnhub' };
        }
      }
    } catch (e) {
      console.warn(`[Peers] Finnhub failed for ${tk}: ${e.message}`);
    }
  }

  return { symbol: tk, peers: [], source: 'none' };
}

/* =====================================================================
   FRED (Federal Reserve Economic Data, St. Louis Fed) Proxy
   ===================================================================== */
function getFredKey() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const m = line.match(/^\s*FRED_API_KEY\s*=\s*(.*)\s*$/);
        if (m) {
          process.env.FRED_API_KEY = m[1].trim();
          return process.env.FRED_API_KEY;
        }
      }
    }
  } catch {}
  return (process.env.FRED_API_KEY && process.env.FRED_API_KEY.trim()) || '';
}

const FRED_SERIES = {
  USD: { candidates: ['DGS10'], freq: 'daily' },
  INR: { candidates: ['IRLTLT01INM156N', 'INDIRLTLT01STM'], freq: 'monthly' },
  GBP: { candidates: ['IRLTLT01GBM156N'], freq: 'monthly' },
  EUR: { candidates: ['IRLTLT01EAM156N', 'IRLTLT01EZM156N'], freq: 'monthly' },
  JPY: { candidates: ['IRLTLT01JPM156N'], freq: 'monthly' }
};

let fredCache = {
  data: null,
  timestamp: 0,
  seriesOk: []
};
const FRED_CACHE_TTL = 12 * 60 * 60 * 1000; // 12 hours

async function fetchFredRates(forceFresh = false) {
  const key = getFredKey();
  if (!key) {
    const err = new Error('FRED_NOT_CONFIGURED');
    err.status = 503;
    throw err;
  }

  const now = Date.now();
  if (!forceFresh && fredCache.data && (now - fredCache.timestamp < FRED_CACHE_TTL)) {
    return fredCache.data;
  }

  console.log('[FRED API] Fetching live risk-free rates from St. Louis Fed...');
  const entries = Object.entries(FRED_SERIES);
  const results = await Promise.allSettled(entries.map(async ([cur, info]) => {
    for (const sid of info.candidates) {
      try {
        const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${sid}&api_key=${encodeURIComponent(key)}&file_type=json&sort_order=desc&limit=5`;
        const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) continue;
        const json = await res.json();
        for (const obs of json.observations || []) {
          if (obs && obs.value && obs.value !== '.' && !isNaN(parseFloat(obs.value))) {
            const rate = parseFloat(obs.value) / 100;
            return [cur, {
              rate: Number(rate.toFixed(6)),
              asOf: obs.date,
              series: sid,
              freq: info.freq
            }];
          }
        }
      } catch (err) {
        // try next candidate
      }
    }
    throw new Error(`No valid observations for ${cur}`);
  }));

  const normalized = {};
  const seriesOk = [];
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value) {
      const [cur, val] = r.value;
      normalized[cur] = val;
      seriesOk.push(cur);
    } else if (r.status === 'rejected') {
      console.warn('[FRED API] Series fetch failed:', r.reason?.message || r.reason);
    }
  }

  if (seriesOk.length === 0) {
    const err = new Error('FRED_UNAVAILABLE');
    err.status = 502;
    throw err;
  }

  fredCache = {
    data: normalized,
    timestamp: Date.now(),
    seriesOk
  };
  return normalized;
}

/* =====================================================================
   SEC EDGAR Proxy (Filings & Submissions)
   ===================================================================== */
function getSecUserAgent() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const m = line.match(/^\s*SEC_USER_AGENT\s*=\s*(.*)\s*$/);
        if (m) {
          process.env.SEC_USER_AGENT = m[1].trim();
          return process.env.SEC_USER_AGENT;
        }
      }
    }
  } catch {}
  return (process.env.SEC_USER_AGENT && process.env.SEC_USER_AGENT.trim()) || '';
}

function validateSecUserAgent(ua) {
  if (!ua) return { configured: false, userAgentOk: false };
  const lower = ua.toLowerCase();
  if (lower.includes('example.com') || !lower.includes('@') || !lower.includes('(') || !lower.includes(')')) {
    return { configured: false, userAgentOk: false };
  }
  return { configured: true, userAgentOk: true };
}

let edgarRequestsToday = 0;
let edgarCounterDate = new Date().toISOString().slice(0, 10);

function checkEdgarDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== edgarCounterDate) {
    edgarRequestsToday = 0;
    edgarCounterDate = today;
  }
}

const edgarTimestamps = [];
let edgarQueue = Promise.resolve();

async function fetchEdgar(url,html=false) {
  const ua = getSecUserAgent();
  const v = validateSecUserAgent(ua);
  if (!v.configured) {
    const err = new Error('EDGAR_NOT_CONFIGURED');
    err.status = 503;
    throw err;
  }

  return edgarQueue = edgarQueue.catch(()=>{}).then(async () => {
    const now = Date.now();
    while (edgarTimestamps.length > 0 && (now - edgarTimestamps[0] >= 1000)) {
      edgarTimestamps.shift();
    }
    if (edgarTimestamps.length >= 8) {
      const waitMs = 1000 - (now - edgarTimestamps[0]) + 25;
      await new Promise(r => setTimeout(r, waitMs));
    }
    edgarTimestamps.push(Date.now());
    checkEdgarDate();
    edgarRequestsToday++;

    const res = await fetch(url, {
      headers: {
        'User-Agent': ua,
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(15000)
    });

    if (!res.ok) {
      const err = new Error(`EDGAR HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return html?res.text():res.json();
  });
}

let tickerCikCache = {
  data: null,
  timestamp: 0
};
const TICKER_CIK_TTL = 24 * 60 * 60 * 1000; // 24 hours

async function getTickerCikMap() {
  const now = Date.now();
  if (tickerCikCache.data && (now - tickerCikCache.timestamp < TICKER_CIK_TTL)) {
    return tickerCikCache.data;
  }

  console.log('[EDGAR API] Fetching canonical company_tickers.json from SEC...');
  const data = await fetchEdgar('https://www.sec.gov/files/company_tickers.json');
  const map = new Map();
  for (const item of Object.values(data || {})) {
    if (item && item.ticker && item.cik_str != null) {
      map.set(String(item.ticker).toUpperCase(), {
        cik: String(item.cik_str).padStart(10, '0'),
        cikInt: item.cik_str,
        title: item.title
      });
    }
  }
  tickerCikCache = { data: map, timestamp: Date.now() };
  return map;
}

const submissionsCache = new Map();
const SUBMISSIONS_TTL = 60 * 60 * 1000; // 1 hour

const FORM_LABELS = {
  '10-K': 'Annual Report',
  '10-K/A': 'Annual Report (Amended)',
  '10-Q': 'Quarterly Results',
  '10-Q/A': 'Quarterly Results (Amended)',
  '8-K': 'Current Report',
  '8-K/A': 'Current Report (Amended)',
  'DEF 14A': 'Proxy Statement',
  '4': 'Insider Transaction',
  'S-1': 'Registration Statement',
  'S-1/A': 'Registration (Amended)',
  'F-1': 'Registration Statement',
  '13D': 'Beneficial Ownership',
  '13G': 'Beneficial Ownership',
  '13F-HR': 'Institutional Holdings',
  '6-K': 'Foreign Issuer Report',
  '20-F': 'Annual Report (Foreign)'
};

function formatFileSize(bytes) {
  if (!bytes || isNaN(bytes)) return 'N/A';
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + 'MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + 'KB';
  return bytes + 'B';
}

async function getNormalizedFilings(ticker) {
  const tk = ticker.toUpperCase();
  const cikMap = await getTickerCikMap();
  const match = cikMap.get(tk);
  if (!match) {
    return { ticker: tk, companyName: '', cik: '', filings: [], reason: 'NOT_IN_EDGAR' };
  }

  const now = Date.now();
  const cached = submissionsCache.get(match.cik);
  if (cached && (now - cached.timestamp < SUBMISSIONS_TTL)) {
    return cached.data;
  }

  console.log(`[EDGAR API] Fetching filings for ${tk} (CIK ${match.cik})...`);
  const sub = await fetchEdgar(`https://data.sec.gov/submissions/CIK${match.cik}.json`);
  const recent = sub.filings?.recent;
  const filings = [];

  if (recent && Array.isArray(recent.accessionNumber)) {
    const total = recent.accessionNumber.length;
    const limit = Math.min(20, total);
    for (let i = 0; i < limit; i++) {
      const acc = recent.accessionNumber[i];
      const accNoDashes = acc.replace(/-/g, '');
      const primaryDoc = recent.primaryDocument[i];
      const form = recent.form[i] || 'Filing';
      const desc = FORM_LABELS[form] || recent.primaryDocDescription[i] || form;
      const filed = recent.filingDate[i] || '';
      const period = recent.reportDate[i] || filed;
      const size = formatFileSize(recent.size[i]);
      const url = `https://www.sec.gov/Archives/edgar/data/${match.cikInt}/${accNoDashes}/${primaryDoc}`;

      filings.push({
        form,
        desc,
        filed,
        period,
        size,
        url,
        accession: acc
      });
    }
  }

  const normalized = {
    ticker: tk,
    companyName: sub.name || match.title || tk,
    cik: match.cik,
    filings
  };
  submissionsCache.set(match.cik, { data: normalized, timestamp: Date.now() });
  return normalized;
}

/* =====================================================================
   NewsAPI & Deterministic Lexicon Tagging
   ===================================================================== */
let newsRequestsToday = 0;
let newsCounterDate = new Date().toISOString().slice(0, 10);
let newsLastSuccess = null;
let newsLastError = null;
let newsOkCount = 0;
let newsErrCount = 0;
const newsCache = new Map();
const NEWS_CACHE_TTL = 10 * 60 * 1000; // 10 minutes
const marketNewsCache = { data: null, timestamp: 0 };

function checkNewsDate() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== newsCounterDate) {
    newsRequestsToday = 0;
    newsCounterDate = today;
  }
}

function isNewsBudgetExhausted() {
  checkNewsDate();
  return newsRequestsToday >= 100;
}

const POS_WORDS = new Set([
  'beat', 'beats', 'beating', 'surpass', 'surpassed', 'top', 'topped', 'topping',
  'upgrade', 'upgraded', 'growth', 'grow', 'growing', 'surge', 'surged', 'surging',
  'record', 'profit', 'profitable', 'bullish', 'outperform', 'outperformed',
  'dividend hike', 'strong', 'soar', 'soars', 'soared', 'rebound', 'gain', 'gains',
  'expansion', 'expanded', 'positive', 'breakthrough', 'resilient', 'win', 'wins',
  'climb', 'climbed', 'rally', 'rallies', 'upward'
]);

const NEG_WORDS = new Set([
  'miss', 'misses', 'missed', 'missing', 'lawsuit', 'sue', 'sued', 'suing',
  'downgrade', 'downgraded', 'recall', 'recalled', 'probe', 'probed', 'probing',
  'layoff', 'layoffs', 'loss', 'losses', 'plunge', 'plunged', 'plunging',
  'bearish', 'underperform', 'subpoena', 'fraud', 'investigation', 'debt crisis',
  'default', 'weak', 'weakness', 'slump', 'slumps', 'warning', 'warns', 'warned',
  'fine', 'fined', 'penalty', 'scrutiny', 'fall', 'falling', 'slashed', 'drop',
  'drops', 'dropped', 'litigation', 'decline', 'declines', 'declined', 'downward'
]);

function scoreSentiment(text) {
  if (!text || typeof text !== 'string') return { sentiment: 'NEUTRAL', sentimentScore: 0 };
  const words = text.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
  let pos = 0, neg = 0;
  for (const w of words) {
    if (POS_WORDS.has(w)) pos++;
    if (NEG_WORDS.has(w)) neg++;
  }
  const raw = pos - neg;
  const sentiment = raw > 0 ? 'POSITIVE' : (raw < 0 ? 'NEGATIVE' : 'NEUTRAL');
  const sentimentScore = Math.max(-1, Math.min(1, raw / 4));
  return { sentiment, sentimentScore };
}

function classifyTopic(text) {
  if (!text || typeof text !== 'string') return 'MACRO';
  const t = text.toLowerCase();
  if (/\b(earnings|quarterly|results|revenue|ebitda|profit|eps|guidance|q1|q2|q3|q4|fiscal)\b/.test(t)) return 'EARNINGS';
  if (/\b(m&a|merger|acquisition|acquire|acquires|acquired|takeover|buyout|bid|deal|spin-off|divest)\b/.test(t)) return 'M&A';
  if (/\b(regulation|regulatory|sec|antitrust|ftc|doj|compliance|ban|sanction|monopoly)\b/.test(t)) return 'REGULATION';
  if (/\b(lawsuit|litigation|sued|court|judge|settlement|patent dispute|trial|legal|appeal)\b/.test(t)) return 'LITIGATION';
  if (/\b(dividend|buyback|share repurchase|debt offering|bond|capex|capital expenditure|credit rating|refinanc)\b/.test(t)) return 'CAPITAL ALLOCATION';
  if (/\b(ceo|cfo|executive|board|director|appoint|resigns|resigned|step down|succession|leadership)\b/.test(t)) return 'MANAGEMENT';
  if (/\b(launch|product|chip|ai|feature|platform|device|unveil|release|technology|service)\b/.test(t)) return 'PRODUCT';
  return 'MACRO';
}

function formatRelativeTime(dateStr) {
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffHrs = Math.floor(diffMs / 3600000);
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 60) return `${Math.max(1, diffMins)}m ago`;
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return dateStr.slice(0, 10);
  } catch {
    return dateStr || '';
  }
}

function normalizeArticle(raw) {
  const rawTitle = raw.title || 'Untitled';
  const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, '').trim();
  const textForScoring = `${cleanTitle} ${raw.description || ''}`;
  const { sentiment, sentimentScore } = scoreSentiment(textForScoring);
  const topic = classifyTopic(textForScoring);

  return {
    headline: cleanTitle,
    source: raw.source?.name || 'NewsAPI',
    publishedAt: raw.publishedAt || new Date().toISOString(),
    timeAgo: formatRelativeTime(raw.publishedAt),
    url: raw.url || '#',
    summary: raw.description || '',
    topic: topic,
    sentiment: sentiment,
    sentimentScore: sentimentScore,
    prov: 'REPORTED'
  };
}

function getCompanyName(ticker) {
  const tk = ticker.toUpperCase();
  const cached = companyCache.get(tk);
  if (cached && cached.data && cached.data.name && cached.data.name !== tk) {
    return cached.data.name;
  }
  const KNOWN_NAMES = {
    'AAPL': 'Apple',
    'MSFT': 'Microsoft',
    'GOOGL': 'Alphabet',
    'GOOG': 'Alphabet',
    'NVDA': 'NVIDIA',
    'AMZN': 'Amazon',
    'META': 'Meta',
    'TSLA': 'Tesla',
    'IBM': 'IBM',
    'IDEA': 'Vodafone Idea',
    'RELIANCE': 'Reliance Industries',
    'TCS': 'Tata Consultancy Services',
    'HDFCBANK': 'HDFC Bank',
    'INFY': 'Infosys',
    'BHARTIARTL': 'Bharti Airtel'
  };
  return KNOWN_NAMES[tk] || tk;
}

async function fetchNewsArticles(ticker, companyName) {
  const key = getEnvKey('NEWS_API_KEY');
  if (!key) {
    const err = new Error('NEWS_NOT_CONFIGURED');
    err.status = 503;
    throw err;
  }

  checkNewsDate();
  const tk = ticker ? ticker.toUpperCase() : '';
  const now = Date.now();

  if (tk && newsCache.has(tk)) {
    const cached = newsCache.get(tk);
    if (now - cached.timestamp < NEWS_CACHE_TTL) {
      return cached.data;
    }
  }

  if (isNewsBudgetExhausted()) {
    if (tk && newsCache.has(tk)) {
      return { ...newsCache.get(tk).data, stale: true, staleReason: 'BUDGET_EXHAUSTED' };
    }
    const err = new Error('BUDGET_EXHAUSTED');
    err.status = 429;
    throw err;
  }

  let query = '';
  if (companyName && tk && companyName.toUpperCase() !== tk) {
    query = `"${companyName}" OR ${tk}`;
  } else if (tk) {
    query = tk;
  } else {
    query = 'business';
  }

  const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(query)}&language=en&sortBy=publishedAt&pageSize=20`;

  newsRequestsToday++;
  let res;
  try {
    res = await fetch(url, {
      headers: { 'X-Api-Key': key },
      signal: AbortSignal.timeout(8000)
    });
  } catch (netErr) {
    newsLastError = netErr.message || 'NETWORK_TIMEOUT';
    newsErrCount++;
    if (tk && newsCache.has(tk)) {
      return { ...newsCache.get(tk).data, stale: true, staleReason: 'TIMEOUT' };
    }
    throw netErr;
  }

  if (res.status === 429) {
    newsLastError = 'RATE_LIMITED';
    newsErrCount++;
    if (tk && newsCache.has(tk)) {
      return { ...newsCache.get(tk).data, stale: true, staleReason: 'RATE_LIMITED' };
    }
    const err = new Error('RATE_LIMITED');
    err.status = 429;
    throw err;
  }

  if (res.status === 426) {
    newsLastError = 'UPGRADE_REQUIRED_LOCALHOST_ONLY';
    newsErrCount++;
    const err = new Error('NEWSAPI_LOCALHOST_ONLY');
    err.status = 426;
    throw err;
  }

  if (!res.ok) {
    newsLastError = `UPSTREAM_ERROR_${res.status}`;
    newsErrCount++;
    if (tk && newsCache.has(tk)) {
      return { ...newsCache.get(tk).data, stale: true, staleReason: 'UPSTREAM_ERROR' };
    }
    const err = new Error(`NEWS_UPSTREAM_ERROR_${res.status}`);
    err.status = 502;
    throw err;
  }

  const json = await res.json();
  const rawArticles = Array.isArray(json.articles) ? json.articles : [];
  const normalizedArticles = rawArticles.map(normalizeArticle);

  const result = {
    symbol: tk,
    companyName: companyName || tk,
    articles: normalizedArticles,
    totalResults: json.totalResults || normalizedArticles.length,
    prov: 'REPORTED',
    stale: false
  };

  newsLastSuccess = new Date().toISOString();
  newsLastError = null;
  newsOkCount++;

  if (tk) {
    newsCache.set(tk, { data: result, timestamp: now });
  }

  return result;
}

async function fetchMarketNews() {
  const key = getEnvKey('NEWS_API_KEY');
  if (!key) {
    const err = new Error('NEWS_NOT_CONFIGURED');
    err.status = 503;
    throw err;
  }
  checkNewsDate();
  const now = Date.now();
  if (marketNewsCache.data && (now - marketNewsCache.timestamp < 15 * 60 * 1000)) {
    return marketNewsCache.data;
  }

  if (isNewsBudgetExhausted()) {
    if (marketNewsCache.data) return { ...marketNewsCache.data, stale: true };
    const err = new Error('BUDGET_EXHAUSTED');
    err.status = 429;
    throw err;
  }

  newsRequestsToday++;
  const url = `https://newsapi.org/v2/top-headlines?category=business&language=en&pageSize=20`;
  const res = await fetch(url, {
    headers: { 'X-Api-Key': key },
    signal: AbortSignal.timeout(8000)
  });

  if (!res.ok) {
    if (marketNewsCache.data) return { ...marketNewsCache.data, stale: true };
    const err = new Error(`NEWS_UPSTREAM_ERROR_${res.status}`);
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }

  const json = await res.json();
  const rawArticles = Array.isArray(json.articles) ? json.articles : [];
  const normalizedArticles = rawArticles.map(normalizeArticle);
  const result = {
    category: 'business',
    articles: normalizedArticles,
    prov: 'REPORTED',
    stale: false
  };
  marketNewsCache.data = result;
  marketNewsCache.timestamp = now;
  return result;
}

/* =====================================================================
   Analyst Estimates — FMP /stable/analyst-estimates (Section 1.1)
   ===================================================================== */
const estimatesCache = new Map();    // ticker → { data, timestamp }
const estimatesInFlight = new Map(); // ticker → Promise  (single-flight dedup)

const ESTIMATES_TTL_MS   = 30 * 60 * 1000; // 30 min
const ESTIMATES_ERR_TTL  =  2 * 60 * 1000; //  2 min — don't re-hammer on error

async function getAnalystEstimates(ticker) {
  const tk = ticker.toUpperCase();
  const key = getFmpKey();

  if (!key) {
    return { error: 'NOT_CONFIGURED', reason: 'Set FMP_API_KEY server-side', ticker: tk };
  }

  const now = Date.now();
  const cached = estimatesCache.get(tk);

  // Serve stale immediately and refresh in background (stale-while-revalidate)
  if (cached) {
    const ageMs  = now - cached.timestamp;
    const ageMin = Math.round(ageMs / 60000);
    if (ageMs < ESTIMATES_TTL_MS) {
      // Fresh — serve as-is
      return { ...cached.data, stale: false, ageMin: 0 };
    } else if (cached.data && !cached.data.error) {
      // Stale but valid — serve stale, kick background refresh
      setImmediate(() => _fetchEstimatesUpstream(tk, key).catch(() => {}));
      return { ...cached.data, stale: true, ageMin };
    } else if (ageMs < ESTIMATES_ERR_TTL) {
      // Cached error within cooldown — return it
      return cached.data;
    }
  }

  // Single-flight: if a request for this ticker is already in-flight, share it
  if (estimatesInFlight.has(tk)) {
    return await estimatesInFlight.get(tk);
  }

  const promise = _fetchEstimatesUpstream(tk, key);
  estimatesInFlight.set(tk, promise);
  try {
    return await promise;
  } finally {
    estimatesInFlight.delete(tk);
  }
}

async function _fetchEstimatesUpstream(tk, key) {
  const now = Date.now();
  const baseUrl = `https://financialmodelingprep.com/stable/analyst-estimates?symbol=${encodeURIComponent(tk)}&period=annual&apikey=${encodeURIComponent(key)}`;

  let rawBody;
  try {
    recordFmpCall();
    const res = await fetch(baseUrl, { signal: AbortSignal.timeout(8000) });
    if (res.status === 402) {
      const body = { error: 'UPGRADE_REQUIRED', reason: 'Analyst estimates for this ticker require an FMP paid plan', ticker: tk };
      estimatesCache.set(tk, { data: body, timestamp: now });
      return body;
    }
    if (res.status === 429) {
      const cached = estimatesCache.get(tk);
      if (cached && cached.data && !cached.data.error) {
        const ageMin = Math.round((now - cached.timestamp) / 60000);
        return { ...cached.data, stale: true, ageMin };
      }
      return { error: 'RATE_LIMITED', reason: 'FMP daily budget exhausted', ticker: tk };
    }
    if (!res.ok) {
      const body = { error: 'NO_COVERAGE', reason: `No forward analyst estimates for ${tk} on FMP`, ticker: tk };
      estimatesCache.set(tk, { data: body, timestamp: now });
      return body;
    }
    rawBody = await res.json();
  } catch (e) {
    const cached = estimatesCache.get(tk);
    if (cached && cached.data && !cached.data.error) {
      const ageMin = Math.round((now - cached.timestamp) / 60000);
      return { ...cached.data, stale: true, ageMin };
    }
    return { error: 'UPSTREAM_ERROR', reason: 'FMP unreachable', ticker: tk };
  }

  if (!Array.isArray(rawBody) || rawBody.length === 0) {
    const body = { error: 'NO_COVERAGE', reason: `No forward analyst estimates for ${tk} on FMP`, ticker: tk };
    estimatesCache.set(tk, { data: body, timestamp: now });
    return body;
  }

  // Filter to forward years only, take first 3
  const todayStr = new Date().toISOString().slice(0, 10);
  const forward = rawBody.filter(e => e.date > todayStr).sort((a,b)=>a.date.localeCompare(b.date)).slice(0, 3);

  if (forward.length === 0) {
    const body = { error: 'NO_COVERAGE', reason: `No forward analyst estimates for ${tk} on FMP`, ticker: tk };
    estimatesCache.set(tk, { data: body, timestamp: now });
    return body;
  }

  // Map fields exactly as verified in pre-flight
  const years = forward.map((e, i) => {
    const year = parseInt(e.date.slice(0, 4), 10);
    const obj = {
      label: `FY+${i + 1}`,
      fiscalYear: year,
      date: e.date,
      revision: null
    };
    // Revenue — present in all covered tickers
    if (e.revenueAvg != null) {
      obj.revenue = { low: e.revenueLow, avg: e.revenueAvg, high: e.revenueHigh, prov: 'REPORTED' };
    }
    // EBITDA — present in pre-flight (verified)
    if (e.ebitdaAvg != null) {
      obj.ebitda = { low: e.ebitdaLow, avg: e.ebitdaAvg, high: e.ebitdaHigh, prov: 'REPORTED' };
    }
    // EPS
    if (e.epsAvg != null) {
      obj.eps = { low: e.epsLow, avg: e.epsAvg, high: e.epsHigh, prov: 'REPORTED' };
    }
    // Analyst counts (partial presence allowed)
    const analysts = {};
    if (e.numAnalystsRevenue != null) analysts.revenue = e.numAnalystsRevenue;
    if (e.numAnalystsEps     != null) analysts.eps     = e.numAnalystsEps;
    if (Object.keys(analysts).length > 0) obj.analysts = analysts;
    return obj;
  });

  // Price-target consensus — secondary call, non-fatal
  let priceTarget = null;
  try {
    recordFmpCall();
    const ptRes = await fetch(
      `https://financialmodelingprep.com/stable/price-target-consensus?symbol=${encodeURIComponent(tk)}&apikey=${encodeURIComponent(key)}`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (ptRes.ok) {
      const ptBody = await ptRes.json();
      const pt = Array.isArray(ptBody) ? ptBody[0] : ptBody;
      if (pt && pt.targetConsensus != null) {
        priceTarget = {
          low:    pt.targetLow    ?? null,
          avg:    pt.targetConsensus,
          median: pt.targetMedian ?? null,
          high:   pt.targetHigh   ?? null,
          prov:   'REPORTED'
        };
      }
    }
  } catch { /* non-fatal */ }

  const body = {
    ticker: tk,
    source: 'fmp',
    currency: forward.every(e => (e.reportedCurrency || e.currency) === (forward[0].reportedCurrency || forward[0].currency)) ? (forward[0].reportedCurrency || forward[0].currency || null) : null,
    lastUpdated: new Date(now).toISOString(),
    stale: false,
    ageMin: 0,
    years,
    ...(priceTarget ? { priceTarget } : {})
  };

  estimatesCache.set(tk, { data: body, timestamp: now });
  return body;
}

/* =====================================================================
   Recommendation Trend — Finnhub (Section 1.2)
   ===================================================================== */
const recCache = new Map();    // ticker → { data, timestamp }
const recInFlight = new Map(); // ticker → Promise
const REC_TTL_MS = 60 * 60 * 1000; // 1h

async function getFinnhubRecommendation(ticker) {
  const tk = ticker.toUpperCase();
  const key = getEnvKey('FINNHUB_API_KEY');
  if (!key) return { error: 'UNAVAILABLE' };

  const now = Date.now();
  const cached = recCache.get(tk);
  if (cached && (now - cached.timestamp) < REC_TTL_MS) {
    return cached.data;
  }

  if (recInFlight.has(tk)) return await recInFlight.get(tk);

  const promise = (async () => {
    try {
      if (isFinnhubRateLimited()) throw new Error('RATE_LIMITED');
      finnhubTimestamps.push(Date.now());
      finnhubRequestsToday++;
      const res = await fetch(
        `https://finnhub.io/api/v1/stock/recommendation?symbol=${encodeURIComponent(tk)}&token=${encodeURIComponent(key)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) return { error: 'UNAVAILABLE' };
      const raw = await res.json();
      if (!Array.isArray(raw) || raw.length === 0) return { error: 'UNAVAILABLE' };

      // Last 3 months, oldest first
      const months = raw.slice(0, 3).reverse().map(m => ({
        period: m.period,
        strongBuy: m.strongBuy,
        buy: m.buy,
        hold: m.hold,
        sell: m.sell,
        strongSell: m.strongSell,
        prov: 'REPORTED'
      }));
      const body = { ticker: tk, source: 'finnhub', months };
      recCache.set(tk, { data: body, timestamp: now });
      return body;
    } catch {
      return { error: 'UNAVAILABLE' };
    }
  })();

  recInFlight.set(tk, promise);
  try { return await promise; } finally { recInFlight.delete(tk); }
}

/* =====================================================================
   Market Indices — FMP per-symbol (Section 1.3)
   ===================================================================== */
// 5 live symbols (verified in pre-flight); 3 permanently premium-gated on this plan.
// To enable NSEI/BSESN/GDAXI after an FMP upgrade: move them to LIVE_INDEX_SYMBOLS.
const LIVE_INDEX_SYMBOLS = [
  { symbol: '^GSPC',  name: 'S&P 500',   ccy: 'USD' },
  { symbol: '^DJI',   name: 'DOW Jones', ccy: 'USD' },
  { symbol: '^IXIC',  name: 'NASDAQ',    ccy: 'USD' },
  { symbol: '^FTSE',  name: 'FTSE 100',  ccy: 'GBP' },
  { symbol: '^N225',  name: 'NIKKEI 225',ccy: 'JPY' }
];
const PREMIUM_INDEX_TILES = [
  { symbol: '^NSEI',  name: 'NIFTY 50',  unavailable: true, reason: 'premium' },
  { symbol: '^BSESN', name: 'SENSEX',    unavailable: true, reason: 'premium' },
  { symbol: '^GDAXI', name: 'DAX',       unavailable: true, reason: 'premium' }
];
// Home-grid order: US first, then Europe/Asia, then India-tagged unavailables
const INDEX_ORDER = ['^GSPC', '^DJI', '^IXIC', '^NSEI', '^BSESN', '^FTSE', '^GDAXI', '^N225'];

let indicesCache = { data: null, timestamp: 0 };
let indicesLastFetchTime = 0; // wall-clock guard
let indicesInFlight = null;
const INDICES_TTL_MS     = 5 * 60 * 1000;  // 5 min SWR
const INDICES_MIN_GAP_MS = 60 * 1000;       // 60s minimum between upstream refreshes

async function getMarketIndices() {
  const key = getFmpKey();
  if (!key) {
    // Return structure even when unconfigured so UI can render UNAVAILABLE tiles
    return buildIndexResponse(null);
  }

  const now = Date.now();

  // Serve stale + background refresh (SWR)
  if (indicesCache.data) {
    const ageMs = now - indicesCache.timestamp;
    if (ageMs < INDICES_TTL_MS) {
      return { ...indicesCache.data, stale: false };
    }
    // Stale: serve immediately, trigger background refresh if gap allows
    const canRefresh = (now - indicesLastFetchTime) >= INDICES_MIN_GAP_MS;
    if (canRefresh && !indicesInFlight) {
      setImmediate(() => _fetchIndicesUpstream(key).catch(() => {}));
    }
    const ageMin = Math.round(ageMs / 60000);
    return { ...indicesCache.data, stale: true, ageMin };
  }

  // Cold — must wait for first fetch
  if (indicesInFlight) return await indicesInFlight;

  indicesInFlight = _fetchIndicesUpstream(key);
  try { return await indicesInFlight; } finally { indicesInFlight = null; }
}

async function _fetchIndicesUpstream(key) {
  indicesLastFetchTime = Date.now();
  const now = indicesLastFetchTime;

  // Parallel calls for the 5 live symbols
  const results = await Promise.all(
    LIVE_INDEX_SYMBOLS.map(async ({ symbol, name, ccy }) => {
      try {
        recordFmpCall();
        const res = await fetch(
          `https://financialmodelingprep.com/stable/quote?symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`,
          { signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) return { symbol, name, ccy, unavailable: true, reason: `HTTP ${res.status}` };
        const body = await res.json();
        const q = Array.isArray(body) ? body[0] : body;
        if (!q || q.price == null) return { symbol, name, ccy, unavailable: true, reason: 'no data' };
        return {
          symbol,
          name: q.name || name,
          ccy,
          price: q.price,
          change: q.change,
          changesPercentage: q.changePercentage ?? q.changesPercentage ?? null,
          asOf: new Date(now).toISOString(),
          stale: false
        };
      } catch {
        return { symbol, name, ccy, unavailable: true, reason: 'fetch error' };
      }
    })
  );

  const liveMap = new Map(results.map(r => [r.symbol, r]));
  const data = buildIndexResponse(liveMap);
  indicesCache = { data, timestamp: now };
  return { ...data, stale: false };
}

function buildIndexResponse(liveMap) {
  const premiumMap = new Map(PREMIUM_INDEX_TILES.map(t => [t.symbol, t]));
  const tiles = INDEX_ORDER.map(sym => {
    if (liveMap && liveMap.has(sym)) return liveMap.get(sym);
    if (premiumMap.has(sym)) return premiumMap.get(sym);
    // Live symbol not yet fetched (liveMap null = unconfigured)
    const live = LIVE_INDEX_SYMBOLS.find(l => l.symbol === sym);
    return live
      ? { symbol: sym, name: live.name, ccy: live.ccy, unavailable: true, reason: liveMap ? 'fetch error' : 'not_configured' }
      : { symbol: sym, unavailable: true, reason: 'unknown' };
  });
  return { indices: tiles, asOf: new Date().toISOString() };
}

const obb=require('./lib/openbb.cjs');
const obbCache=new Map();
let obbBusy=false;
async function openbbImport(symbol,refresh=false){
 const cached=obbCache.get(symbol);
 if(!refresh&&cached&&Date.now()-cached.at<900000)return cached.result;
 if(obbBusy)return {error:'Another import is running. Try again shortly.'};
 obbBusy=true;
 try{
   const [raw,filing]=await Promise.all([obb.worker(symbol),(async()=>{
     try{
       const match=(await getTickerCikMap()).get(symbol);
       if(!match)return {error:'Ticker not found in SEC index'};
       const data=await fetchEdgar('https://data.sec.gov/api/xbrl/companyfacts/CIK'+match.cik+'.json');
       if(Number(data.cik)!==Number(match.cik))throw Error('CIK mismatch');
       return data;
     }catch(e){return {error:e.message==='EDGAR_NOT_CONFIGURED'?'Configure SEC_USER_AGENT in .env':'SEC facts unavailable'};}
   })()]);
   const now=Date.now();
   const result={symbol,asOf:new Date(now).toISOString(),cik:filing.cik,issuer:filing.entityName,
     warnings:[...raw.errors,filing.error].filter(Boolean),statements:obb.reconcile(raw,filing),forward:obb.forward(raw,now,filing)};
   if(symbol==='MSFT'){
     const c=obb.microsoftCapital(filing,result.forward[0]?.date);
     if(c)try{result.capital=await require('./lib/msft-quarterly.cjs').enrich(c,filing,url=>fetchEdgar(url,true));}
     catch{result.warnings.push('Microsoft segment or quarter reconciliation failed');}
   }
   if(!result.warnings.length){
     if(obbCache.size>=50)obbCache.delete(obbCache.keys().next().value);
     obbCache.set(symbol,{at:now,result});
   }
   return result;
 }finally{obbBusy=false;}
}
const marketFile=path.join(__dirname,'tmp','msft-market.json');
async function refreshMicrosoft(){
 const {normalize}=await import('./js/msft-market.js');
 const items=[];
 for(const ticker of ['MSFT','CRM','ORCL','GOOGL','AMZN','ADBE']){
   const {symbol,capital,asOf,forward,statements}=await openbbImport(ticker,true);
   items.push({symbol,capital,asOf,forward,statements:ticker==='MSFT'?statements:[]});
   if(ticker==='MSFT')normalize(items);
 }
 const next=normalize(items);
 if(next.peers.filter(p=>p.price).length<4)throw Error('Insufficient peers');
 if(fs.existsSync(marketFile)){
   const old=normalize(JSON.parse(fs.readFileSync(marketFile)));
   // A pre-close tick stored by older versions was incorrectly labeled a close.
   const provisional=Date.parse(old.asOf)<Date.parse(old.date+'T20:00:00Z');
   if((old.date>next.date&&!provisional)||old.capital.end>next.capital.end)throw Error('Stale refresh');
 }
 fs.mkdirSync(path.dirname(marketFile),{recursive:true});
 const temp=marketFile+'.'+process.pid;
 fs.writeFileSync(temp,JSON.stringify(items));
 const {publish}=await import('./scripts/msft-excel.mjs');
 publish(next,path.join(__dirname,'tmp','msft-excel.csv'));
 fs.renameSync(temp,marketFile);
 return items;
}
const server = http.createServer(async (req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json'
  };

  if(['/api/msft-scenarios','/api/msft-history','/api/msft-review'].includes(req.url)){
    const host=req.headers.host;
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||
       !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)||req.headers['x-vantage-sync']!=='1'||
       (req.headers.origin&&req.headers.origin!=='http://'+host)||!['GET','POST'].includes(req.method))return send(403,{});
    try{
      const {auditSync,history}=await import('./lib/msft-history.mjs');
      if(req.url==='/api/msft-history')return send(200,history(__dirname));
      if(req.url==='/api/msft-review'&&req.method==='GET'){
        const {ledger}=await import('./lib/msft-review.mjs');
        return send(200,ledger(__dirname,history(__dirname)).events);
      }
      let edit;
      if(req.method==='POST'){
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>32768)return send(413,{});}
        edit=JSON.parse(body);
        edit.review=req.url==='/api/msft-review';
        if(!edit?.version||(!edit.review&&!edit.values&&!edit.restore))return send(400,{});
      }
      const state=await auditSync(__dirname,edit);
      return send(state.conflict?409:200,state);
    }catch{return send(422,{error:'Workbook unavailable or invalid inputs'});}
  }
  if(req.method==='POST'&&req.url==='/api/msft-background'&&req.headers['x-vantage-refresh']==='1'){
    try{
      const items=await refreshMicrosoft();
      res.writeHead(200,cors);return res.end(JSON.stringify(items));
    }catch{
      res.writeHead(503,cors);return res.end(JSON.stringify({error:'Market refresh unavailable'}));
    }
  }
  if(req.method==='GET'&&req.url==='/api/msft-background'){
    res.writeHead(200,{...cors,'Cache-Control':'no-store'});
    return res.end(fs.existsSync(marketFile)?fs.readFileSync(marketFile):'null');
  }
  if(req.method==='GET'&&req.url.startsWith('/api/openbb/')){
    const symbol=req.url.slice('/api/openbb/'.length).replace(/\?refresh=1$/,'');
    if(!/^[A-Z]{1,5}$/.test(symbol)){
      res.writeHead(400,cors);return res.end(JSON.stringify({error:'Use a US stock ticker'}));
    }
    try{
      const result=await openbbImport(symbol,req.url.endsWith('?refresh=1'));
      res.writeHead(result.error?429:200,cors);
      return res.end(JSON.stringify(result));
    }catch{
      res.writeHead(502,cors);return res.end(JSON.stringify({error:'Import failed'}));
    }
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    return res.end();
  }

  if (req.method === 'GET' && req.url === '/api/status') {
    res.writeHead(200, cors);
    return res.end(JSON.stringify({
      configured: true,
      provider: 'NVIDIA NIM',
      status: 'CONFIGURED · NVIDIA NIM',
      activeModel: activeModel || MODELS[0]
    }));
  }

  /* --- Route: Providers Status --- */
  if (req.method === 'GET' && req.url === '/api/providers/status') {
    checkNewsDate();
    const list = PROVIDERS.map(p => {
      p.checkDate?.();
      const isRateLimited = p.isRateLimited ? p.isRateLimited() : false;
      const isBudgetExhausted = p.isBudgetExhausted ? p.isBudgetExhausted() : false;
      return {
        id: p.id,
        name: p.name,
        role: p.role,
        category: p.category,
        tier: p.tier,
        configured: p.configured(),
        financials: p.financials,
        budget: p.budget,
        requestsToday: p.requestsToday || 0,
        rateLimited: isRateLimited || isBudgetExhausted,
        okCount: p.okCount || 0,
        errCount: p.errCount || 0,
        lastSuccess: p.lastSuccess,
        lastError: p.lastError
      };
    });

    // Append NewsAPI status
    list.push({
      id: 'newsapi',
      name: 'NewsAPI',
      role: 'news vertical',
      category: 'news',
      tier: 'free dev (100 req/day · localhost)',
      configured: Boolean(getEnvKey('NEWS_API_KEY')),
      financials: false,
      budget: 100,
      requestsToday: newsRequestsToday,
      rateLimited: isNewsBudgetExhausted(),
      okCount: newsOkCount,
      errCount: newsErrCount,
      lastSuccess: newsLastSuccess,
      lastError: newsLastError
    });

    res.writeHead(200, cors);
    return res.end(JSON.stringify(list));
  }

  /* --- Route 1: FMP Status (legacy compatibility) --- */
  if (req.method === 'GET' && req.url === '/api/fmp/status') {
    checkFmpDate();
    const fmpP = PROVIDERS.find(p => p.id === 'fmp');
    res.writeHead(200, cors);
    return res.end(JSON.stringify({
      configured: fmpP ? fmpP.configured() : Boolean(getFmpKey()),
      requestsToday: fmpP ? fmpP.requestsToday : fmpRequestsToday
    }));
  }

  /* --- Route 3: Peers (:ticker) --- */
  const peersMatch = req.method === 'GET' && req.url.match(/^\/api\/peers\/([a-zA-Z0-9._-]+)$/);
  if (peersMatch) {
    const ticker = peersMatch[1].toUpperCase();
    try {
      const result = await getPeersFromChain(ticker);
      res.writeHead(200, cors);
      return res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(200, cors);
      return res.end(JSON.stringify({ symbol: ticker, peers: [], error: err.message || 'PEERS_UNAVAILABLE' }));
    }
  }

  /* --- Route 2: Company (:ticker) --- */
  const companyMatch = req.method === 'GET' && req.url.match(/^\/api\/company\/([a-zA-Z0-9._-]+)$/);
  if (companyMatch) {
    const ticker = companyMatch[1].toUpperCase();
    try {
      const normalized = await getCompanyFromChain(ticker);
      res.writeHead(200, cors);
      return res.end(JSON.stringify({...normalized,observation:recordObservation(normalized)}));
    } catch (err) {
      if (err.message === 'NOT_FOUND' || err.status === 404) {
        res.writeHead(404, cors);
        return res.end(JSON.stringify({ error: 'NOT_FOUND', ticker }));
      }
      const anyConfigured = PROVIDERS.some(p => p.configured());
      const status = !anyConfigured ? 503 : (err.status || 502);
      res.writeHead(status, cors);
      return res.end(JSON.stringify({
        error: !anyConfigured ? 'NO_PROVIDERS_CONFIGURED' : (err.message || 'ALL_PROVIDERS_FAILED'),
        ticker,
        attempts: err.attempts || []
      }));
    }
  }

  /* --- Route: News (:ticker or market) --- */
  const newsTickerMatch = req.method === 'GET' && req.url.match(/^\/api\/news\/([a-zA-Z0-9._-]+)$/);
  if (newsTickerMatch) {
    const ticker = newsTickerMatch[1].toUpperCase();
    try {
      const companyName = getCompanyName(ticker);
      const data = await fetchNewsArticles(ticker, companyName);
      res.writeHead(200, cors);
      return res.end(JSON.stringify(data));
    } catch (err) {
      const status = err.status || (err.message === 'NEWS_NOT_CONFIGURED' ? 503 : 502);
      res.writeHead(status, cors);
      return res.end(JSON.stringify({ error: err.message || 'NEWS_UNAVAILABLE', ticker }));
    }
  }

  if (req.method === 'GET' && (req.url === '/api/news' || req.url.startsWith('/api/news?'))) {
    try {
      const data = await fetchMarketNews();
      res.writeHead(200, cors);
      return res.end(JSON.stringify(data));
    } catch (err) {
      const status = err.status || (err.message === 'NEWS_NOT_CONFIGURED' ? 503 : 502);
      res.writeHead(status, cors);
      return res.end(JSON.stringify({ error: err.message || 'NEWS_UNAVAILABLE' }));
    }
  }

  /* --- Route: Rates Status --- */
  if (req.method === 'GET' && req.url === '/api/rates/status') {
    const key = getFredKey();
    res.writeHead(200, cors);
    return res.end(JSON.stringify({
      configured: Boolean(key),
      lastFetch: fredCache.timestamp ? new Date(fredCache.timestamp).toISOString() : null,
      seriesOk: fredCache.seriesOk || []
    }));
  }

  /* --- Route: Live Rates --- */
  if (req.method === 'GET' && (req.url === '/api/rates' || req.url.startsWith('/api/rates?'))) {
    const key = getFredKey();
    if (!key) {
      res.writeHead(200, cors);
      return res.end(JSON.stringify({ configured: false, error: 'FRED_NOT_CONFIGURED' }));
    }
    const fresh = req.url.includes('fresh=1');
    try {
      const rates = await fetchFredRates(fresh);
      res.writeHead(200, cors);
      return res.end(JSON.stringify(rates));
    } catch (err) {
      const status = err.status || (err.message === 'FRED_NOT_CONFIGURED' ? 503 : 502);
      res.writeHead(status, cors);
      return res.end(JSON.stringify({
        configured: Boolean(key),
        error: err.message || 'FRED_UNAVAILABLE'
      }));
    }
  }

  /* --- Route: EDGAR Status --- */
  if (req.method === 'GET' && req.url === '/api/edgar/status') {
    checkEdgarDate();
    const ua = getSecUserAgent();
    const v = validateSecUserAgent(ua);
    res.writeHead(200, cors);
    return res.end(JSON.stringify({
      configured: v.configured,
      userAgentOk: v.userAgentOk,
      requestsToday: edgarRequestsToday
    }));
  }

  /* --- Route: EDGAR Filings (:ticker) --- */
  const edgarMatch = req.method === 'GET' && req.url.match(/^\/api\/edgar\/filings\/([a-zA-Z0-9._-]+)$/);
  if (edgarMatch) {
    const ticker = edgarMatch[1].toUpperCase();
    const ua = getSecUserAgent();
    const v = validateSecUserAgent(ua);
    if (!v.configured) {
      res.writeHead(503, cors);
      return res.end(JSON.stringify({
        error: 'EDGAR_NOT_CONFIGURED',
        userAgentOk: v.userAgentOk,
        ticker,
        filings: []
      }));
    }
    try {
      const result = await getNormalizedFilings(ticker);
      res.writeHead(200, cors);
      return res.end(JSON.stringify(result));
    } catch (err) {
      const status = err.status || (err.message === 'EDGAR_NOT_CONFIGURED' ? 503 : 502);
      res.writeHead(status, cors);
      return res.end(JSON.stringify({
        error: err.message || 'EDGAR_UNAVAILABLE',
        ticker,
        filings: []
      }));
    }
  }

  /* --- Route: Recommendation Trend (:ticker) — must be checked BEFORE general estimates route --- */
  const recMatch = req.method === 'GET' && req.url.match(/^\/api\/estimates\/recommendation\/([a-zA-Z0-9._-]+)$/);
  if (recMatch) {
    const ticker = recMatch[1].toUpperCase();
    try {
      const data = await getFinnhubRecommendation(ticker);
      res.writeHead(200, cors);
      return res.end(JSON.stringify(data));
    } catch (err) {
      res.writeHead(200, cors);
      return res.end(JSON.stringify({ error: 'UNAVAILABLE' }));
    }
  }

  /* --- Route: Analyst Estimates (:ticker) --- */
  const estimatesMatch = req.method === 'GET' && req.url.match(/^\/api\/estimates\/([a-zA-Z0-9._-]+)$/);
  if (estimatesMatch) {
    const ticker = estimatesMatch[1].toUpperCase();
    try {
      const data = await getAnalystEstimates(ticker);
      res.writeHead(200, cors);
      return res.end(JSON.stringify(data));
    } catch (err) {
      res.writeHead(200, cors);
      return res.end(JSON.stringify({ error: err.message || 'UPSTREAM_ERROR', reason: 'Estimates unavailable', ticker }));
    }
  }

  /* --- Route: Market Indices --- */
  if (req.method === 'GET' && (req.url === '/api/market/indices' || req.url.startsWith('/api/market/indices?'))) {
    try {
      const data = await getMarketIndices();
      res.writeHead(200, cors);
      return res.end(JSON.stringify(data));
    } catch (err) {
      res.writeHead(200, cors);
      return res.end(JSON.stringify({ error: err.message || 'INDICES_UNAVAILABLE' }));
    }
  }

  /* --- static site --- */
  if (req.method === 'GET') {
    let file;
    try{file=decodeURIComponent(req.url.split('?')[0]);}catch{res.writeHead(400);return res.end('bad path');}
    if(file==='/')file='/index.html';
    const target=path.resolve(__dirname,'.'+file);
    const relative=path.relative(__dirname,target).replace(/\\/g,'/');
    if(relative.startsWith('..')||path.isAbsolute(relative)||relative!=='examples/WD40-editable-LBO.xlsx'&&relative!=='examples/MSFT-Master.xlsx'&&!(/^(index\.html|(?:js|css|examples)\/[a-zA-Z0-9_./-]+\.(?:js|css|json))$/.test(relative))){res.writeHead(404);return res.end('not found');}
    const mimeTypes = {
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.html': 'text/html; charset=utf-8',
      '.css':  'text/css; charset=utf-8',
      '.js':   'text/javascript; charset=utf-8',
      '.mjs':  'text/javascript; charset=utf-8',
      '.json': 'application/json',
      '.png':  'image/png',
      '.svg':  'image/svg+xml',
      '.ico':  'image/x-icon'
    };
    try {
      const stat = await fs.promises.stat(target);
      if (!stat.isFile()) { res.writeHead(404); return res.end('not found'); }
      const etag = `W/"${stat.size}-${stat.mtimeMs}"`;
      const headers = { 'ETag': etag, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
      const data = await fs.promises.readFile(target);
      const ext = path.extname(file).toLowerCase();
      const type = mimeTypes[ext] || 'application/octet-stream';
      res.writeHead(200, { ...headers, 'Content-Type': type }); return res.end(data);
    } catch { res.writeHead(404); return res.end('not found'); }
  }

  /* --- Source archive endpoint: fetch a cited URL, hash it, store the content ---
     Gives every registered source a tamper-evident snapshot: {url} -> {sha256,
     fetchedAt, bytes}. Archives live in .archive/ (never served — outside the
     static allowlist). Archiving is evidence capture, not authenticity verification. */
  if (req.method === 'POST' && req.url === '/api/archive') {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', async () => {
      try {
        const { url } = JSON.parse(body);
        if (typeof url !== 'string' || !/^https:\/\//i.test(url)) throw new Error('HTTPS URL required');
        const r = await fetch(url, { headers: { 'User-Agent': 'VANTAGE source archiver (contact: research@vantage.local)' }, signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error('upstream HTTP ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        const sha = require('node:crypto').createHash('sha256').update(buf).digest('hex');
        const dir = path.join(__dirname, '.archive');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, sha + '.snapshot'), buf.subarray(0, 200000));
        res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ sha256: sha, fetchedAt: new Date().toISOString(), bytes: buf.length, stored: Math.min(buf.length, 200000), truncated: buf.length > 200000 }));
      } catch (e) {
        res.writeHead(400, { ...cors, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  /* --- AI analyst endpoint --- */
  if (req.method === 'POST' && req.url === '/api/ai/analyst') {
    if(!NVIDIA_KEY){res.writeHead(503,cors);return res.end(JSON.stringify({error:'AI provider not configured'}));}
    if (limited(req.socket.remoteAddress)) {
      res.writeHead(429, cors);
      return res.end(JSON.stringify({ error: 'Rate limited — free NVIDIA tier is ~40 req/min. Wait a moment.' }));
    }
    let body = '';
    req.on('data', c => body += c);
    req.on('end', async () => {
      try {
        const { messages, engineContext } = JSON.parse(body);
        if (!Array.isArray(messages) || messages.length > 12 || !engineContext)
          throw new Error('bad request');

        let r = null;
        let lastError = null;
        const candidates = activeModel ? [activeModel, ...MODELS.filter(m => m !== activeModel)] : MODELS;

        for (const m of candidates) {
          try {
            r = await fetch(`${NVIDIA_BASE}/chat/completions`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${NVIDIA_KEY}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: m,
                temperature: 0.2,
                max_tokens: 900,
                messages: [
                  { role: 'system', content: SYSTEM },
                  { role: 'system', content:
                      'ENGINE_CONTEXT — the ONLY valid source of numbers for this conversation:\n' +
                      JSON.stringify(engineContext) },
                  ...messages.map(x => ({ role: x.role, content: String(x.content).slice(0, 2000) })),
                ],
              }),
              signal: AbortSignal.timeout(30_000),
            });

            if (r.status === 410 || r.status === 404) {
              console.warn(`[NVIDIA NIM] Model ${m} unavailable (${r.status}), trying next fallback...`);
              lastError = `Model ${m} unavailable (${r.status})`;
              activeModel = null;
              continue;
            }

            if (r.status === 429) {
              res.writeHead(429, cors);
              return res.end(JSON.stringify({ error: 'NVIDIA rate limit hit — retry shortly.' }));
            }

            if (!r.ok) {
              const errTxt = await r.text();
              console.warn(`[NVIDIA NIM] Model ${m} returned ${r.status}: ${errTxt}`);
              lastError = `Upstream ${r.status}: ${errTxt}`;
              activeModel = null;
              continue;
            }

            activeModel = m;
            break;
          } catch (err) {
            console.warn(`[NVIDIA NIM] Model ${m} request failed: ${err.message}`);
            lastError = err.message;
            activeModel = null;
          }
        }

        if (!r || !r.ok) {
          res.writeHead(502, cors);
          return res.end(JSON.stringify({ error: lastError || 'All candidate models failed.' }));
        }

        const j = await r.json();
        res.writeHead(200, cors);
        res.end(JSON.stringify({
          reply: j.choices?.[0]?.message?.content ?? 'No response.',
          model: activeModel
        }));
      } catch (e) {
        res.writeHead(400, cors); res.end(JSON.stringify({ error: String(e.message || e) }));
      }
    });
    return;
  }
  res.writeHead(404, cors); res.end('not found');
});

if(process.argv?.[2]==='--refresh-msft')refreshMicrosoft().catch(e=>{console.error(e.message);process.exitCode=1;});
else server.listen(PORT, () =>
  console.log(`VANTAGE running → http://localhost:${PORT}  (AI models: [${MODELS.join(', ')}] via NVIDIA NIM)`));
