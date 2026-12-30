/* =====================================================================
 * S-Tec Performance Management System (에스텍 성과 관리 시스템) v1.0.0 — 핵심 로직
 *  · 일일 실적 기록 → 일일·주간·월간·연간 성과 산출(실적 · 계획 대비 달성률 · 환산가치 · SPI 지수)
 *  · 사업장 레지스트리(에스텍 그룹 기준정보 + 에스텍베스트 151곳 + 그룹 미화 월말보고 26곳 + 직접 추가)
 *  · 저장: 이 기기(localStorage) → 로그인 시 여러 기기 동기화(통합 로그인 user_data) → 공유 서버(pm_records)
 * Program & Design by Rat Rae Choi (제작자 서명 — 하드코딩)
 * ===================================================================== */
const APP = {
  name: 'S-Tec Performance Management System',
  ko: '에스텍 성과 관리 시스템',
  code: 'stpm',
  version: 'v1.4.1',
  build: '2026-11-28',
  shareUrl: 'https://sadness500-boop.github.io/S-Tec-Performance-Management-System/',
  apkUrl: 'https://github.com/sadness500-boop/S-Tec-Performance-Management-System/releases/download/app-latest/stpm-latest.apk',
  repo: 'https://github.com/sadness500-boop/S-Tec-Performance-Management-System',
  mainUrl: 'https://sadness500-boop.github.io/S-Tec-Operations-and-Sales-Integrated-Management-System/',
  maker: 'Rat Rae Choi',
  org: '에스텍 그룹',
  branch: '에스텍베스트 동부지사'
};

/* ---------- 유틸 ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0');
const WKK = ['일', '월', '화', '수', '목', '금', '토'];
function kstNow() { const d = new Date(); return new Date(d.getTime() + (d.getTimezoneOffset() + 540) * 60000); }
function isoD(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseD(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function fmtD(d) { if (typeof d === 'string') d = parseD(d); return d ? `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}(${WKK[d.getDay()]})` : '-'; }
function fmtDs(d) { if (typeof d === 'string') d = parseD(d); return d ? `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}` : '-'; }
const today = () => isoD(kstNow());
const nf = (n, dg = 0) => (n == null || isNaN(n)) ? '-' : Number(n).toLocaleString('ko-KR', { maximumFractionDigits: dg, minimumFractionDigits: 0 });
const won = n => (n == null || isNaN(n)) ? '-' : (Math.abs(n) >= 100000000 ? nf(n / 100000000, 2) + '억원' : Math.abs(n) >= 10000 ? nf(n / 10000, 1) + '만원' : nf(n) + '원');
const pct = n => (n == null || isNaN(n)) ? '-' : nf(n, 1) + '%';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function toast(msg, ms = 2600) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms); }
function busy(on, msg) { const b = $('#busy'); if (!b) return; b.classList.toggle('on', !!on); if (msg) $('#busyMsg').textContent = msg; }
function safeName(s) { return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 50); }
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
function b64ToU8(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
const dataUrlB64 = u => String(u).split(',')[1];
async function download(blob, name) {
  const P = window.Capacitor && window.Capacitor.Plugins;
  if (P && P.Filesystem) {
    try {
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
      const w = await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
      if (P.Share) await P.Share.share({ title: name, files: [w.uri], dialogTitle: '파일 저장·보내기' }); else toast('파일을 만들었습니다: ' + name);
      return;
    } catch (e) { if (e && /cancel/i.test(String(e.message || e))) return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
/* 사진: 긴 변 640px · JPEG 0.7로 줄여 저장(기기·서버 용량 절약) */
function shrinkPhoto(file, max = 640) {
  return new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onload = () => { const im = new Image(); im.onload = () => { const r = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * r); c.height = Math.round(im.height * r); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.7)); }; im.onerror = rej; im.src = rd.result; };
    rd.onerror = rej; rd.readAsDataURL(file);
  });
}

/* =====================================================================
 * 저장소
 * ===================================================================== */
const PM_KEY = 'stec_pm_data';
const AUTO_CACHE = new Map();
let PM = { recs: {}, qc: {}, cfg: {}, val: {}, usites: [], plans: {}, adj: {}, autoDef: null, iss: {}, csat: {}, exc: {}, chk: {}, kpiW: null, ver: 2 };
try { PM = Object.assign(PM, JSON.parse(localStorage.getItem(PM_KEY) || '{}')); } catch (e) { }
['iss', 'csat', 'exc', 'chk'].forEach(k => { if (!PM[k] || typeof PM[k] !== 'object') PM[k] = {}; });
Object.keys(PM.qc || {}).forEach(k => { if (/^qc2024_/.test(k)) delete PM.qc[k]; });   // v1.0.1 — 이전 버전 예시(실제 점수) 정리
function savePM() {                                             // 로그인 시 여러 기기 동기화(auth 모듈이 감쌈)
  AUTO_CACHE.clear();
  try { localStorage.setItem(PM_KEY, JSON.stringify(PM)); }
  catch (e) { toast('이 기기 저장 공간이 부족합니다 — 오래된 사진을 지우거나 「☁ 공유 서버」에 올려 두세요', 5000); }
}
function storeBytes() { try { return (localStorage.getItem(PM_KEY) || '').length * 2; } catch (e) { return 0; } }

/* =====================================================================
 * 사업장 레지스트리
 * ===================================================================== */
function indOf(name, type) {
  const t = (type || '') + ' ' + (name || '');
  const map = [['공장', 'mfg'], ['병원', 'hosp'], ['대학', 'univ'], ['학교', 'univ'], ['아파트', 'apt'], ['영사관', 'embassy'], ['물류', 'logi'], ['빌딩', 'office'], ['관공서', 'pub'], ['호텔', 'hotel'], ['리조트', 'hotel']];
  const f = map.find(([k]) => t.includes(k)); if (f) return f[1];
  for (const [k, v] of Object.entries(INDS)) if (v.kw.some(w => t.includes(w))) return k;
  return 'office';
}
function jobsOf(work, st) {
  const w = work || '', out = [];
  if (/보안|경비/.test(w) || (st && st.sec)) out.push('sec'); if (/미화/.test(w) || (st && st.cln)) out.push('cln');
  if (/시설/.test(w)) out.push('fac'); if (/주차/.test(w)) out.push('prk'); if (/안내/.test(w)) out.push('info'); if (/사무/.test(w)) out.push('off');
  return out.length ? [...new Set(out)] : ['sec'];
}
let SITE_LIST = [], SITE = {};
function buildSites() {
  const a = [];
  SITES.forEach(s => { const og = (s.company && !/베스트/.test(s.company)) ? ((ORGS.find(o => o.n === s.company) || {}).k || 'best') : 'best'; a.push({ key: 'b' + s.id, name: s.name, org: og, br: s.br, orgN: og === 'best' ? s.br + '지사' : (s.br || orgName(og)), ind: indOf(s.name, s.type), jobs: jobsOf(s.work, s), total: s.total || 0, hc: { sec: s.sec || 0, cln: s.cln || 0, etc: s.etc || 0 }, addr: s.addr || '', head: [s.pos, s.mgr].filter(Boolean).join(' '), since: s.since, shift: s.shift, work: s.work }); });
  GROUP_SITES.forEach((g, i) => { const o = ORGS.find(x => x.k === g[0]); a.push({ key: 'g' + i, name: g[1], org: g[0], br: '', orgN: o ? o.n : g[0], ind: g[2], jobs: ['cln'], total: g[4], hc: { cln: g[4] }, addr: '', head: g[3], work: '미화', shift: '주간' }); });
  (PM.usites || []).forEach(u => a.push(Object.assign({ jobs: ['sec'], total: 0, addr: '', head: '' }, u, { user: true })));
  // 사업장 성과 설정(산업·업종 변경) 반영
  a.forEach(s => { const c = PM.cfg[s.key]; if (c) { if (c.ind) s.ind = c.ind; if (c.jobs && c.jobs.length) s.jobs = c.jobs; if (c.area) s.area = c.area; if (c.shift) s.shift = c.shift; } });
  SITE_LIST = a; SITE = {}; a.forEach(s => SITE[s.key] = s);
}
const orgName = k => (ORGS.find(o => o.k === k) || { n: k }).n;
function siteOrgLabel(s) { return s.org === 'best' ? `에스텍베스트 ${s.br}지사` : orgName(s.org); }

/* ---------- 업무 항목: 사업장·업종·산업에 맞는 목록 · 계획량 · 환산가치 ---------- */
function tasksFor(job, ind, siteKey) { const off = siteKey && PM.cfg[siteKey] && PM.cfg[siteKey].off || {}; return (TASKS[job] || []).filter(t => (!t.i || !ind || t.i.includes(ind)) && !off[t.id]); }
function tasksAll(job, ind) { return (TASKS[job] || []).filter(t => !t.i || !ind || t.i.includes(ind)); }
const isOff = (siteKey, id) => !!(PM.cfg[siteKey] && PM.cfg[siteKey].off && PM.cfg[siteKey].off[id]);
function valOf(id) { const v = PM.val[id]; return v != null && v !== '' ? +v : (TASK[id] && TASK[id].v) || 0; }
function planOf(siteKey, id) { const c = PM.cfg[siteKey]; const p = c && c.plan && c.plan[id]; return p != null && p !== '' ? +p : (TASK[id] && TASK[id].p) || 0; }
function planMonthOf(siteKey, id) { const c = PM.cfg[siteKey]; const p = c && c.planM && c.planM[id]; return p != null && p !== '' ? +p : (TASK[id] && TASK[id].pm) || 0; }

/* =====================================================================
 * 일일 실적 기록  rec = {id, d, site, job, by, shift, q:{task:수량}, a:{task:금액}, ev:[...], note, at}
 *   한 사업장 · 한 업종 · 하루에 한 장(같은 날 다시 쓰면 그 기록을 고침)
 * ===================================================================== */
const COUNT_U = ['건', '회', '명', '대', '개층'];   // 「업무량」 합계는 건·회·명·대 단위만(㎡·kg·시간 등은 항목별로만 표시)
const recId = (site, job, d) => `${site}|${job}|${d}`;
function getRec(site, job, d) { return PM.recs[recId(site, job, d)] || null; }
function putRec(r, act) {
  r.id = recId(r.site, r.job, r.d); const old = PM.recs[r.id], now = new Date().toISOString(), who = (UI.manager && [UI.manager.title, UI.manager.name].filter(Boolean).join(' ')) || r.by || '';
  r.at = now; r.by = r.by || (UI.manager && UI.manager.name) || ''; r.first = (old && old.first) || now;
  const ch = {}; const oq = (old && old.q) || {}, nq = r.q || {}; new Set(Object.keys(oq).concat(Object.keys(nq))).forEach(k => { if ((+oq[k] || 0) !== (+nq[k] || 0)) ch[k] = [+oq[k] || 0, +nq[k] || 0]; });
  // 내용이 바뀌면 확인·승인은 다시 받아야 함(변경 이력에 남김)
  if (old && act !== 'ok' && act !== 'cust' && Object.keys(ch).length && old.st) { r.st = ''; r.okBy = ''; r.custBy = ''; }
  r.log = ((old && old.log) || []).concat([{ at: now, by: who, act: act || (old ? 'edit' : 'new'), ch }]).slice(-30);
  PM.recs[r.id] = r; savePM(); queueShare(r.id);
}
function delRec(id) { delete PM.recs[id]; savePM(); queueShare(id, true); }

/* =====================================================================
 * 자동 성과 입력(1~100%) — 기록이 없는 날은 「표준 업무량 × 성과 수준」으로 자동 산출(저장하지 않는 가상 기록)
 *  · 직접 입력·저장한 날은 그 기록이 우선 · 항목 「해당」 체크를 끈 업무는 제외
 *  · 출력 전 수량 조정(PM.adj): 기간·항목별 배율·가산 → 자동 산출분에만 적용
 * ===================================================================== */
function autoDef() { const y = kstNow().getFullYear(); return Object.assign({ on: true, lvl: 90, from: y + '-01-01' }, PM.autoDef || {}); }
function autoCfg(siteKey) { const d = autoDef(), c = (PM.cfg[siteKey] || {}).auto || {}; return { on: c.on != null ? c.on : d.on, lvl: c.lvl != null ? +c.lvl : +d.lvl, from: d.from }; }
function siteHeads(s, job) {
  const c = PM.cfg[s.key] || {}; if (c.heads && c.heads[job] != null && c.heads[job] !== '') return +c.heads[job];
  const hc = s.hc || {};
  if ((job === 'sec' || job === 'cln') && hc[job]) return hc[job];
  const others = s.jobs.filter(j => !((j === 'sec' || j === 'cln') && hc[j]));
  const pool = hc.etc || Math.max(0, (s.total || 0) - (hc.sec || 0) - (hc.cln || 0));
  return Math.max(1, Math.round((pool || 1) / Math.max(1, others.length)));
}
function shiftInfo(shift) {
  const t = String(shift || '');
  if (/격일/.test(t)) return { f: .5, h24: true }; if (/5조/.test(t)) return { f: .4, h24: true }; if (/4조/.test(t)) return { f: .5, h24: true };
  if (/3조/.test(t)) return { f: .67, h24: true }; if (/야간/.test(t)) return { f: 1, h24: true }; return { f: 1, h24: false };
}
function hashSeed(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function sinceIso(s) { const m = /(\d{4})\D(\d{1,2})\D(\d{1,2})/.exec(s.since || ''); return m ? `${m[1]}-${pad(m[2])}-${pad(Math.min(28, +m[3]))}` : ''; }
function adjFor(siteKey, job, id, d) { let f = 1, a = 0; ((PM.adj || {})[siteKey] || []).forEach(x => { if (x.job === job && x.t === id && d >= x.from && d <= x.to) { f *= x.f; a += x.a || 0; } }); return [f, a]; }
function autoQ(s, job, d, lvlOverride) {
  const cf = autoCfg(s.key), lvl = Math.max(1, Math.min(100, lvlOverride != null ? lvlOverride : cf.lvl)) / 100;
  const dt = parseD(d), dow = dt.getDay(), wkend = dow === 0 || dow === 6, R = rng(hashSeed(s.key + '|' + job + '|' + d));
  const heads = siteHeads(s, job), sh = shiftInfo(s.shift), ind = s.ind || 'office';
  let onDuty = heads * sh.f; if (!sh.h24 && wkend) onDuty = heads * (AUTO_WEEKEND[ind] ?? .3);
  const q = {};
  tasksFor(job, ind, s.key).forEach(t => {
    if (AUTO_MANUAL.includes(t.id) || t.k === 'amt') return;
    let v = 0;
    if (t.k === 'score') { if (dow === AUTO_W[t.id]) v = t.u === '%' ? Math.min(100, Math.round(88 + 11 * lvl + (R() - .5) * 3)) : Math.round(60 + 38 * lvl + (R() - .5) * 6); }
    else if (AUTO_W[t.id] != null) { if (dow === AUTO_W[t.id] && R() < lvl) v = 1; }
    else if (AUTO_M[t.id] != null) { if (dt.getDate() === AUTO_M[t.id] && R() < lvl) v = 1; }
    else if (t.per === 'm') { const pm = planMonthOf(s.key, t.id); if (dt.getDate() === 15 && pm) v = Math.round(pm * lvl * 2) / 2; }
    else if (AUTO_F[t.id] === 'cctv') { if (heads) v = Math.round((sh.h24 ? 24 : wkend ? 0 : 10) * (.7 + .3 * lvl)); }
    else if (t.id === 'c_area' && s.area) { v = s.area * (wkend && !sh.h24 ? (AUTO_WEEKEND[ind] ?? .3) : 1) * lvl * (.95 + R() * .1); }
    else {
      const pl = planOf(s.key, t.id);
      if (pl) v = pl * lvl * (wkend && !sh.h24 && t.job !== 'sec' ? (AUTO_WEEKEND[ind] ?? .3) : 1) + (R() - .5) * .6;
      else if (AUTO_N[t.id]) v = AUTO_N[t.id] * onDuty * (AUTO_FLOW.includes(t.id) ? (AUTO_IND[ind] || 1) * (wkend ? .6 : 1) : 1) * lvl * (.88 + R() * .24);
    }
    const [f, a] = adjFor(s.key, job, t.id, d); v = v * f + a;
    if (v > 0 && v < 1 && t.k !== 'score') v = R() < v ? 1 : 0;
    v = Math.max(0, Math.round(v));
    if (v) q[t.id] = v;
  });
  return q;
}
function autoRec(s, job, d) {
  const key = s.key + '|' + job + '|' + d; let r = AUTO_CACHE.get(key);
  if (!r) { r = { id: key, d, site: s.key, job, q: autoQ(s, job, d), a: {}, ev: [], note: '', auto: true }; AUTO_CACHE.set(key, r); }
  return r;
}
/* 업무 영향 사유(예외) — 그 기간은 계획에서 빼고, 전면 중지 사유는 자동 산출도 하지 않음 */
function excOn(siteKey, job, d) { return ((PM.exc || {})[siteKey] || []).find(x => d >= x.from && d <= x.to && (!x.job || x.job === job)) || null; }
const excStop = x => !!(x && EXC_K[x.k] && EXC_K[x.k][1]);
function autoRecsIn(r, F) {
  const out = [], td = today(), def = autoDef();
  const list = F.site ? [SITE[F.site]].filter(Boolean) : SITE_LIST.filter(s => siteOk(s, F));
  list.forEach(s => {
    const cf = autoCfg(s.key); if (!cf.on || !siteOk(s, F)) return;
    let from = r.from > def.from ? r.from : def.from; const since = sinceIso(s); if (since && since > from) from = since;
    const to = r.to < td ? r.to : td; if (from > to) return;
    s.jobs.forEach(j => {
      if (F.job && j !== F.job) return;
      for (let d = parseD(from); isoD(d) <= to; d = addDays(d, 1)) { const ds = isoD(d); if (!PM.recs[recId(s.key, j, ds)] && !excStop(excOn(s.key, j, ds))) out.push(autoRec(s, j, ds)); }
    });
  });
  return out;
}

/* =====================================================================
 * 기간
 * ===================================================================== */
const PERIODS = { d: '일일', w: '주간', m: '월간', q: '분기', y: '연간' };
function periodRange(kind, ref) {
  const d = parseD(ref) || kstNow();
  if (kind === 'd') return { from: isoD(d), to: isoD(d), label: `${fmtD(d)} 일일성과` };
  if (kind === 'w') { const dow = (d.getDay() + 6) % 7, s = addDays(d, -dow), e = addDays(s, 6); return { from: isoD(s), to: isoD(e), label: `${fmtDs(s)} ~ ${fmtDs(e)} 주간성과 (${d.getMonth() + 1}월 ${weekOfMonth(s)}주차)` }; }
  if (kind === 'm') { const s = new Date(d.getFullYear(), d.getMonth(), 1), e = new Date(d.getFullYear(), d.getMonth() + 1, 0); return { from: isoD(s), to: isoD(e), label: `${d.getFullYear()}년 ${d.getMonth() + 1}월 월간성과` }; }
  if (kind === 'q') { const qn = Math.floor(d.getMonth() / 3), s = new Date(d.getFullYear(), qn * 3, 1), e = new Date(d.getFullYear(), qn * 3 + 3, 0); return { from: isoD(s), to: isoD(e), label: `${d.getFullYear()}년 ${qn + 1}분기 성과 (${qn * 3 + 1}~${qn * 3 + 3}월)` }; }
  const s = new Date(d.getFullYear(), 0, 1), e = new Date(d.getFullYear(), 11, 31); return { from: isoD(s), to: isoD(e), label: `${d.getFullYear()}년 연간성과` };
}
function weekOfMonth(d) { const f = new Date(d.getFullYear(), d.getMonth(), 1); return Math.floor(((f.getDay() + 6) % 7 + d.getDate() - 1) / 7) + 1; }
function prevRange(kind, ref) {
  const d = parseD(ref) || kstNow();
  if (kind === 'd') return periodRange('d', isoD(addDays(d, -1)));
  if (kind === 'w') return periodRange('w', isoD(addDays(d, -7)));
  if (kind === 'm') return periodRange('m', isoD(new Date(d.getFullYear(), d.getMonth() - 1, 1)));
  if (kind === 'q') return periodRange('q', isoD(new Date(d.getFullYear(), d.getMonth() - 3, 1)));
  return periodRange('y', isoD(new Date(d.getFullYear() - 1, 0, 1)));
}
function daysIn(r) { return Math.round((parseD(r.to) - parseD(r.from)) / 86400000) + 1; }

/* =====================================================================
 * 집계 엔진
 *  F = {org, br, ind, job, site} 필터
 *  결과: tasks[id] = {plan, act, amt, val, n(기록 수)} · cats · days(일자별) · sites(사업장별) · ev(사건·활동)
 * ===================================================================== */
function siteOk(s, F) {
  if (!s) return false;
  if (F.site && s.key !== F.site) return false;
  if (F.org && s.org !== F.org) return false;
  if (F.br && s.br !== F.br) return false;
  if (F.ind && s.ind !== F.ind) return false;
  const A = window.APP_ACCESS;
  if (A && A.scope) { if (!sitePermPM(s)) return false; return true; }   // v1.x 프로그램별 관리범위(서버 계산)
  const allow = A && A.branches && A.branches.length ? A.branches : null;
  if (allow && s.org === 'best' && !allow.includes(s.br)) return false;
  return true;
}
/* 프로그램별 관리범위 — 통합관리 콘솔 「🔐 프로그램별 권한」(없으면 공통 관리범위). 사업장 → 회사·조직 번호(통합 조직표) */
const PM_OU_MAP = { best: { '동부': 'O02', '서부': 'O06', '남부': 'O07', '중부': 'O08', '': 'O01' }, ace: 'G107', first: 'G118', safe: 'G125', am: 'G045', busan: 'G024' };
function siteOuPM(s) { const m = PM_OU_MAP[s.org]; return typeof m === 'object' ? (m[s.br || ''] || m['']) : (m || ''); }
function sitePermPM(s) {
  const A = window.APP_ACCESS || {}, sc = A.scope; if (!sc) return 'edit';
  if (sc.all) return sc.perm || 'edit';
  if (!A.perm_map) return 'edit';
  return A.perm_map[siteOuPM(s)] || null;
}
function recsIn(r, F) {
  const man = Object.values(PM.recs).filter(x => x.d >= r.from && x.d <= r.to && (!F.job || x.job === F.job) && siteOk(SITE[x.site], F));
  return man.concat(autoRecsIn(r, F));
}
const NEW12 = new Set(['s_weak', 'c_zone', 'p_facchk']);   // v1.2.0 새 계획 항목 — 이전에 저장한 기록은 계획에서 빼고 계산
function aggregate(r, F = {}) {
  const rs = recsIn(r, F);
  const A = { range: r, F, recs: rs, tasks: {}, cats: {}, days: {}, sites: {}, jobs: {}, ev: [], value: 0, amount: 0, act: 0, plan: 0, planAct: 0, recDays: new Set(), siteN: new Set(), score: [], excSet: new Set(), evi: [0, 0, 0, 0, 0, 0], okN: 0, custN: 0, timelyN: 0 };
  Object.keys(CATS).forEach(c => A.cats[c] = { act: 0, val: 0, n: 0 });
  rs.forEach(x => {
    const s = SITE[x.site]; A.siteN.add(x.site); A.recDays.add(x.d);
    const day = A.days[x.d] = A.days[x.d] || { act: 0, val: 0, prev: 0, n: 0 };
    const st = A.sites[x.site] = A.sites[x.site] || { key: x.site, act: 0, val: 0, plan: 0, planAct: 0, prev: 0, ev: 0, n: 0, days: new Set(), jobs: new Set(), score: [] };
    const jb = A.jobs[x.job] = A.jobs[x.job] || { act: 0, val: 0, n: 0 };
    st.days.add(x.d); st.jobs.add(x.job); st.n++; day.n++; jb.n++;
    const ex = excOn(x.site, x.job, x.d); if (ex) A.excSet.add(x.site + '|' + x.d);
    if (!x.auto) { A.evi[eviOf(x)]++; if (x.st) A.okN++; if (x.st === 'cust') A.custN++; if (x.first && x.first.slice(0, 10) <= isoD(addDays(parseD(x.d), 1))) A.timelyN++; }
    tasksFor(x.job, s && s.ind, x.site).forEach(t => {
      const q = +((x.q || {})[t.id] || 0), am = +((x.a || {})[t.id] || 0), pl = t.per === 'm' || ex || (NEW12.has(t.id) && !x.auto && !q && (x.at || '') < '2026-11-25') ? 0 : planOf(x.site, t.id);
      const T = A.tasks[t.id] = A.tasks[t.id] || { id: t.id, plan: 0, act: 0, amt: 0, val: 0, n: 0, sum: 0 };
      if (t.k === 'score' || t.k === 'avg') { if (q) { T.sum += q; T.n++; if (t.k === 'score') { A.score.push(q); st.score.push(q); } } return; }
      const v = t.k === 'amt' ? 0 : q * valOf(t.id) + am;
      T.act += q; T.amt += am + (t.k === 'amt' ? q : 0); T.val += v; T.plan += pl; if (q) T.n++;
      const cq = COUNT_U.includes(t.u) ? q : 0;
      if (t.c) { A.cats[t.c].act += cq; A.cats[t.c].val += v; if (q) A.cats[t.c].n++; if (t.c === 'prev') A.prevQ = (A.prevQ || 0) + q; }
      if (t.k !== 'amt') { A.act += cq; st.act += cq; day.act += cq; jb.act += cq; if (t.c === 'prev') { st.prev += q; day.prev += q; } }
      A.value += v; st.val += v; day.val += v; jb.val += v; A.amount += am;
      if (pl) { A.plan += pl; A.planAct += Math.min(q, pl); st.plan += pl; st.planAct += Math.min(q, pl); }
    });
    (x.ev || []).forEach(e => { A.ev.push(Object.assign({ d: x.d, site: x.site, job: x.job }, e)); st.ev++; });
  });
  // 월 단위 계획(교육시간 등): 기간 안의 월 수 × 월 계획
  const months = Math.max(1, Math.round(daysIn(r) / 30.4));
  Object.values(A.sites).forEach(st => st.jobs.forEach(j => tasksFor(j, SITE[st.key] && SITE[st.key].ind, st.key).filter(t => t.per === 'm').forEach(t => {
    const pm = planMonthOf(st.key, t.id); if (!pm) return; const T = A.tasks[t.id]; if (!T) return;
    const need = r.from === r.to || daysIn(r) < 28 ? 0 : pm * months; if (!need) return;
    T.plan += need; A.plan += need; A.planAct += Math.min(T.act, need); st.plan += need; st.planAct += Math.min(T.act, need);
  })));
  A.rate = A.plan ? A.planAct / A.plan * 100 : null;
  A.recDays = A.recDays.size; A.siteN = A.siteN.size;
  A.evBy = {}; Object.keys(EVT).forEach(k => A.evBy[k] = A.ev.filter(e => e.t === k));
  A.prevN = A.prevQ || 0; A.sampleN = rs.filter(x => x.sample).length; A.autoN = rs.filter(x => x.auto).length; A.manN = rs.length - A.autoN; A.incidents = A.evBy.inc.length;
  A.unresolved = A.evBy.inc.filter(e => !String(e.action || '').trim()).length;
  A.selfQ = A.score.length ? A.score.reduce((a, b) => a + b, 0) / A.score.length : null;
  A.qc = qcAvgIn(r, F);
  A.excN = A.excSet.size; delete A.excSet;
  issueStats(A, r, F); csatStats(A, r, F); chkStats(A, r, F); workerStats(A);
  A.spi = spiOf(A);
  return A;
}
/* 증빙 신뢰도(1~5단계) — 기획안 4.2 */
function eviOf(x) {
  if (x.auto) return 0; if (x.st === 'cust') return 5;
  if ((x.ph && x.ph.length) || (x.ev || []).some(e => e.ph1 || e.ph2)) return 4;
  if (chkCount(x.site, x.d)) return 3; if (x.st === 'ok') return 2; return 1;
}
/* 개선·조치·민원 — 기간 안에 접수된 건 + 기간 말 현재 미조치 건 */
function issList(F) { return Object.values(PM.iss || {}).filter(i => siteOk(SITE[i.site], F) && (!F.job || !i.job || i.job === F.job)); }
function issueStats(A, r, F) {
  const all = issList(F), inR = all.filter(i => i.d >= r.from && i.d <= r.to);
  A.iss = inR; A.issOpen = all.filter(i => i.d <= r.to && !(i.st === 'done' && i.doneD && i.doneD <= r.to) && i.st !== 'hold').sort((a, b) => (ISS_RISK[b.risk] || [0, 0, 0])[2] - (ISS_RISK[a.risk] || [0, 0, 0])[2] || a.d.localeCompare(b.d));
  const risks = inR.filter(i => i.kind === 'risk' || i.kind === 'fault'); let w = 0, wd = 0;
  risks.forEach(i => { const k = (ISS_RISK[i.risk] || ISS_RISK.M)[2]; w += k; if (i.st === 'done') wd += k; });
  A.riskN = risks.length; A.riskDone = risks.filter(i => i.st === 'done').length; A.riskRate = w ? wd / w * 100 : null;
  A.riskExt = risks.filter(i => i.cause === 'ext').length;
  const cmp = inR.filter(i => i.kind === 'cmp' || i.kind === 'req'), cd = cmp.filter(i => i.st === 'done');
  A.cmpN = cmp.length; A.cmpDone = cd.length; A.cmpRate = cmp.length ? cd.length / cmp.length * 100 : null;
  const days = cd.filter(i => i.doneD).map(i => Math.max(0, (parseD(i.doneD) - parseD(i.d)) / 86400000));
  A.cmpDays = days.length ? days.reduce((a, b) => a + b, 0) / days.length : null;
  A.impIss = inR.filter(i => i.kind === 'imp' && i.st === 'done').length;
}
function csatAvg(c) { const v = (c.sc || []).map(Number).filter(x => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }
function csatStats(A, r, F) {
  // 기간 안 평가 · 없으면 사업장별 최근 1년 안의 마지막 평가(정기 평가는 분기·반기 단위)
  const yAgo = isoD(addDays(parseD(r.to), -365)), all = Object.values(PM.csat || {}).filter(c => c.d <= r.to && c.d >= yAgo && siteOk(SITE[c.site], F));
  let pick = all.filter(c => c.d >= r.from); A.csatPrev = false;
  if (!pick.length && all.length) { const last = {}; all.forEach(c => { if (!last[c.site] || last[c.site].d < c.d) last[c.site] = c; }); pick = Object.values(last); A.csatPrev = true; }
  const L = pick.map(c => ({ c, v: csatAvg(c) })).filter(x => x.v != null);
  A.csatL = L.map(x => x.c); A.csat = L.length ? L.reduce((a, x) => a + x.v, 0) / L.length / 5 * 100 : null;
}
/* QR 점검 포인트 확인 기록 */
function chkCount(siteKey, d) { const c = (PM.chk || {})[siteKey]; return c && c.log ? c.log.filter(l => l.at.slice(0, 10) === d).length : 0; }
function chkStats(A, r, F) {
  let n = 0; const pts = new Set();
  Object.entries(PM.chk || {}).forEach(([k, c]) => { if (!siteOk(SITE[k], F)) return; (c.log || []).forEach(l => { const d = l.at.slice(0, 10); if (d >= r.from && d <= r.to) { n++; pts.add(k + '|' + l.pt); } }); });
  A.chkN = n; A.chkPts = pts.size;
}
/* 근무자 개인별 기여도 — 사건·우수사례·개선·조치 기록의 근무자 이름 */
function workerStats(A) {
  const W = {}, add = (nm, k) => String(nm || '').split(/[,·/]| 외 /).map(x => x.trim()).filter(x => x && x.length <= 12).forEach(x => { const o = W[x] = W[x] || { n: x, praise: 0, inc: 0, imp: 0, work: 0, edu: 0, iss: 0, sites: new Set() }; o[k]++; });
  A.ev.forEach(e => { if (['praise', 'inc', 'imp', 'work'].includes(e.t)) add(e.worker, e.t); });
  (A.iss || []).forEach(i => add(i.worker, 'iss'));
  A.workers = Object.values(W).map(o => Object.assign(o, { score: o.praise * 3 + o.inc * 2 + o.imp * 2 + o.iss * 2 + o.work })).sort((a, b) => b.score - a.score);
}
/* 품질점검(운영실태) 점수 — 기간 안 최근 점검 */
function qcAvgIn(r, F) {
  const from = r.from.slice(0, 4) + '-01-01';     // 품질점검은 연 1~2회 → 당해 연도 점검까지 반영
  const list = Object.values(PM.qc).filter(q => q.d >= from && q.d <= r.to && (!F.job || q.job === F.job) && siteOk(SITE[q.site] || q.siteObj, F)).map(q => qcScore(q).total).filter(x => x != null);
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
}
/* 통합 성과점수(SPI) — 기획안 5장: 수행률 25 · 품질 25 · 예방·개선 20 · 고객 만족 15 · 역량·교육 10 · 보고·관리 5
 * 측정 자료가 없는 영역은 빼고 나머지 영역의 비율로 100점 환산(어느 영역이 빠졌는지 보고서에 표시) */
function kpiW(F) { const c = F && F.site && PM.cfg[F.site] && PM.cfg[F.site].w; return Object.assign({}, SPI_W, PM.kpiW || {}, c || {}); }
function spiOf(A) {
  const parts = [], W = kpiW(A.F);
  if (A.rate != null) parts.push(['rate', Math.min(100, A.rate)]);
  const q = A.qc != null && A.selfQ != null ? (A.qc + A.selfQ) / 2 : (A.qc != null ? A.qc : A.selfQ);
  if (q != null) parts.push(['quality', q]);
  if (A.recs.length) {
    const months = Math.max(1, daysIn(A.range) / 30.4), siteN = Math.max(1, A.siteN);
    // 예방: 사건사고 조치 + 위험요소·시설이상 조치율(위험도 가중) · 개선: 개선 실적
    const incR = A.incidents ? 100 * (A.incidents - A.unresolved) / A.incidents : null;
    const act = [incR, A.riskRate].filter(x => x != null), actR = act.length ? act.reduce((a, b) => a + b, 0) / act.length : 100;
    const impN = A.cats.improve.act + A.evBy.imp.length + A.evBy.work.length + (A.impIss || 0);
    const impR = Math.min(100, impN / (2 * months * siteN) * 100);
    parts.push(['prev', actR * .6 + impR * .4]);
    let need = 0, got = 0;
    Object.values(A.tasks).forEach(T => { const t = TASK[T.id]; if (t && t.c === 'edu' && T.plan) { need += T.plan; got += Math.min(T.act, T.plan); } });
    parts.push(['edu', need ? got / need * 100 : (A.cats.edu.act || A.evBy.edu.length ? 100 : 60)]);
  }
  const cs = [A.csat, A.cmpRate].filter(x => x != null);
  if (cs.length) parts.push(['csat', A.csat != null && A.cmpRate != null ? A.csat * .7 + A.cmpRate * .3 : cs[0]]);
  if (A.manN) parts.push(['mgmt', (A.okN / A.manN * 100) * .6 + (A.timelyN / A.manN * 100) * .4]);
  if (!parts.length) return null;
  const used = parts.filter(([k]) => W[k] > 0); if (!used.length) return null;
  const w = used.reduce((a, [k]) => a + W[k], 0);
  return { total: used.reduce((a, [k, v]) => a + v * W[k], 0) / w, parts: Object.fromEntries(used), w: W, missing: Object.keys(SPI_W).filter(k => W[k] > 0 && !used.some(([u]) => u === k)) };
}
/* 품질점검 점수: 구역 평균 → 가중 환산 · 점검제외 부문은 0점(2024 보고서 방식) */
function qcScore(q) {
  const items = qcItems(q.job, q.ind), sec = {};
  ['gen', 'risk', 'env', 'site'].forEach(s => {
    if ((q.excl || []).includes(s)) { sec[s] = { avg: null, w: 0, excl: true }; return; }
    const v = items.filter(i => i.s === s).map(i => q.sc && q.sc[i.k] && q.sc[i.k].s).filter(x => x != null && x !== '').map(Number);
    const avg = q.fixed && q.fixed[s] != null ? q.fixed[s] : (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
    sec[s] = { avg, w: avg == null ? null : avg * QC_W[s] / 100 };
  });
  const has = Object.values(sec).some(x => x.avg != null);
  return { sec, total: has ? Object.values(sec).reduce((a, x) => a + (x.w || 0), 0) : null };
}

/* =====================================================================
 * 성과 문장 — 「보이지 않는 성과」를 고객사가 읽을 수 있는 문장으로
 * ===================================================================== */
function highlights(A, maxN = 6) {
  const out = [];
  const top = Object.values(A.tasks).filter(T => T.act > 0 && TASK[T.id] && TASK[T.id].k !== 'score' && TASK[T.id].k !== 'avg').sort((a, b) => b.act - a.act);
  if (A.act) out.push(`총 ${nf(A.act)}건(건·회·명·대 합계)의 업무를 수행 — ${top.slice(0, 3).map(T => `${TASK[T.id].n} ${nf(T.act)}${TASK[T.id].u}`).join(', ')}`);
  if (A.prevN) out.push(`예방·적발 활동 ${nf(A.prevN)}건 — 사고가 「일어나지 않게」 한 보이지 않는 성과${A.incidents ? '' : ', 기간 중 사건사고 0건 유지'}`);
  if (A.value) out.push(`환산가치 ${won(A.value)} — ${Object.values(A.tasks).filter(T => T.val > 0).sort((a, b) => b.val - a.val).slice(0, 3).map(T => `${TASK[T.id].n} ${won(T.val)}`).join(', ')}`);
  if (A.rate != null) out.push(`계획 대비 달성률 ${pct(A.rate)} (계획 ${nf(A.plan)} · 실적 ${nf(A.planAct)})`);
  if (A.incidents) out.push(`사건사고 예방·적발 ${A.incidents}건 대응${A.unresolved ? ` (조치 진행 ${A.unresolved}건)` : ' — 전건 조치 완료'}`);
  if (A.evBy.imp.length || A.evBy.work.length) out.push(`주요 작업 ${A.evBy.work.length}건 · 업무개선 ${A.evBy.imp.length}건 (작업 전·후 사진 기록)`);
  if (A.evBy.praise.length) out.push(`근무자 우수사례·칭찬 ${A.evBy.praise.length}건 — ${A.evBy.praise.slice(0, 2).map(e => `${e.worker || ''} ${e.title || ''}`.trim()).join(', ')}`);
  if (A.riskN) out.push(`위험요소·시설 이상 사전 발견 ${A.riskN}건 중 ${A.riskDone}건 조치 완료 (위험도 가중 조치율 ${pct(A.riskRate)})${A.riskExt ? ` — 이 중 ${A.riskExt}건은 노후·외부요인` : ''}`);
  if (A.cmpN) out.push(`민원·요청 ${A.cmpN}건 중 ${A.cmpDone}건 해결 (해결률 ${pct(A.cmpRate)}${A.cmpDays != null ? ` · 평균 ${nf(A.cmpDays, 1)}일` : ''})`);
  if (A.csat != null) out.push(`고객사 평가 ${nf(A.csat, 1)}점 (5점 척도 ${nf(A.csat / 20, 2)})`);
  if (A.chkN) out.push(`QR 점검 포인트 확인 ${nf(A.chkN)}회 — 지정 장소 방문 시각 자동 기록`);
  if (A.selfQ != null) out.push(`자체 품질평가 평균 ${nf(A.selfQ, 1)}점`);
  if (A.qc != null) out.push(`운영실태·품질점검 ${nf(A.qc, 1)}점 (${gradeOf(A.qc)[1]})`);
  return out.slice(0, maxN);
}

/* =====================================================================
 * 예시 자료 — 처음 쓰는 사람이 보고서 모양을 바로 볼 수 있게(지우기 가능)
 * ===================================================================== */
function rnd(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }
function sampleQ(t, R, ind, wd) {
  const base = {
    s_patrol: 6, s_ppl: 420, s_car: 160, s_cctv: 24, s_weigh: 38, s_light: 85, s_pc: 9, s_copier: 1, s_ac: 3, s_lock: 4, s_leak: .05, s_fire: .15, s_intrude: .02, s_export: .03, s_exerr: .12,
    s_infosec: .05, s_card: 3, s_phone: 18, s_parkviol: 2.4, s_loiter: .1, s_lost: .1, s_emerg: .03, s_facil: .3, s_violence: .05, s_visit: 22, s_tour: 2, s_req: 1.2, s_report: .1, s_imp: .07, s_edu: .1, s_drill: .02,
    c_area: 12000, c_toilet: 48, c_trash: 260, c_recycle: 90, c_ev: 8, c_stair: 12, c_outside: 2, c_mach: 180, c_wax: 25, c_carpet: 35, c_glass: 60, c_weed: 30, c_disinf: 3, c_medwaste: 6, c_slip: .4,
    c_spill: .3, c_snow: 0, c_req: 1.4, c_selfqc: 0, c_msds: .2, c_imp: .1, c_edu: .1,
    f_daily: 2, f_elec: 3, f_mech: 3, f_firechk: 1.5, f_ev: .2, f_water: 2, f_meter: 1, f_pm: .8, f_fault: .9, f_resp: 0, f_repair: .3, f_energy: 35, f_gen: .05, f_legal: .05, f_req: 1.5, f_drill: .02, f_edu: .1,
    p_in: 650, p_out: 640, p_guide: 120, p_patrol: 4, p_viol: 3, p_acc: .05, p_fee: 380000, p_season: 2, p_cs: 6, p_imp: .05, p_edu: .1,
    i_visit: 80, i_call: 45, i_meet: 6, i_vip: .3, i_parcel: 25, i_lost: .2, i_cs: .8, i_imp: .05, i_edu: .1,
    s_weak: 2, s_hazard: .15, s_first: 0, c_supply: 14, c_zone: 3, c_reclean: .08, f_anom: .3, f_recover: 0, f_repeat: .02, p_hazard: .1, p_facchk: 1, p_err: .3, i_reask: .1,
    o_doc: 30, o_data: 40, o_mail: 10, o_supply: 2, o_call: 20, o_req: 6, o_err: .1, o_imp: .05
  }[t.id] || 0;
  if (!base) return 0;
  const wkMul = wd ? 1 : (t.c === 'routine' && /ppl|car|visit|in|out|weigh|tour|meet|call/.test(t.id) ? .25 : t.id === 's_light' ? 1.6 : .7);
  const v = base * wkMul * (0.75 + R() * 0.5);
  if (base < 1) return R() < v ? 1 : 0;
  if (t.u === '원') return Math.round(v / 1000) * 1000;
  return Math.max(0, Math.round(v));
}
function seedSample() {
  const R = rnd(20261120), end = kstNow(), startY = new Date(end.getFullYear(), 0, 1);
  const picks = [SITE['b16'], SITE['b9'], SITE['b15'], SITE['g2'], SITE['g13']].filter(Boolean);   // 한국제지 온산(보안·미화) · 애경케미칼 · 울산과학대 · 성의교정 · 계명대동산병원
  if (SITE['b16']) { PM.cfg['b16'] = Object.assign({ jobs: ['sec', 'cln', 'fac'] }, PM.cfg['b16'] || {}); }
  buildSites();
  let n = 0;
  for (let d = new Date(startY); d <= end; d = addDays(d, 1)) {
    const ds = isoD(d), wd = d.getDay() > 0 && d.getDay() < 6;
    picks.forEach(s => s.jobs.forEach(j => {
      const id = recId(s.key, j, ds); if (PM.recs[id]) return;
      const q = {}, a = {};
      tasksFor(j, s.ind).forEach(t => { const v = sampleQ(t, R, s.ind, wd); if (v) q[t.id] = v; });
      if (j === 'cln' && d.getDate() % 7 === 0) q.c_selfqc = Math.round(84 + R() * 12);
      if (j === 'sec' && q.s_emerg) q.s_first = Math.round(2 + R() * 4);
      if (j === 'fac' && q.f_fault) { q.f_resp = Math.round(10 + R() * 20); q.f_recover = Math.round(40 + R() * 120); }
      if (j === 'fac' && d.getDay() === 5) q.f_uptime = Math.round(970 + R() * 30) / 10;
      if (j === 'sec' && q.s_exerr) a.s_exerr = Math.round(10 + R() * 90) * 1000;
      if (j === 'sec' && q.s_lost) a.s_lost = Math.round(R() * 50) * 1000;
      if (j === 'sec' && d.getDate() === 15) q.s_edu = 2;
      if (j === 'cln' && d.getDate() === 10) q.c_edu = 2;
      if (j === 'fac' && d.getDate() === 12) q.f_edu = 2;
      const ev = [];
      if (q.s_intrude || q.s_export) ev.push({ t: 'inc', title: q.s_intrude ? '외곽 펜스 무단침입 시도 적발' : '무단 반출 시도 적발', loc: q.s_intrude ? '후문 외곽' : '정문', worker: '근무자', desc: q.s_intrude ? '야간 순찰 중 외곽 펜스 넘어오려는 인원 발견, 신원 확인 후 퇴거 조치' : '반출증 미지참 자재 반출 시도 — 담당부서 확인 후 반려', action: '상황실 보고 · 담당부서 통보 · 순찰 강화', amt: q.s_export ? 350000 : 0 });
      if (q.s_emerg) ev.push({ t: 'inc', title: '응급환자 발생 — CPR·AED 초기 대응', loc: '본관 로비', worker: '보안 근무자', desc: '방문객 쓰러짐 확인, 즉시 CPR 실시 및 AED 사용, 119 신고', action: '119 인계 · 보호자 연락 · 사건사고 보고서 작성' });
      if (j === 'cln' && d.getDate() % 9 === 3) ev.push({ t: 'work', title: ['주차장 경사로 대청소', '비상계단 전층 대청소', '외곽 배수로 정비', '로비 바닥 왁스 작업'][d.getDate() % 4], loc: ['B1 주차장', '본관', '외곽', '1층 로비'][d.getDate() % 4], desc: '정기 작업 — 작업 전·후 사진 기록' });
      if (q.s_imp || q.c_imp || q.f_imp) ev.push({ t: 'imp', title: ['순찰 동선 QR 체크포인트 추가', '분리수거장 안내 표지 개선', '미끄럼 방지 매트 설치 건의·설치', '출입 대장 전산화'][d.getDate() % 4], loc: '현장', desc: '현장 자체 개선', before: '기존 방식 불편·누락 발생', after: '누락 0건 · 처리시간 단축' });
      if (d.getDate() === 20 && j === 'sec') ev.push({ t: 'praise', title: '고객사 감사 인사 — 신속한 응급 대응', worker: '김○○ 선임', desc: '고객사 총무팀에서 근무자 친절·신속 대응에 감사 메일 접수' });
      if (d.getDate() === 15) ev.push({ t: 'edu', title: JOBS[j].s + ' 직무·안전보건교육', worker: '전 근무자', desc: j === 'sec' ? '경비업법 직무교육 2시간 — 비상대응·CPR' : '산업안전보건교육 2시간 — 넘어짐 예방·MSDS' });
      const eom = addDays(d, 1).getDate() === 1;
      PM.recs[id] = { id, d: ds, site: s.key, job: j, by: '예시', q, a, ev, note: '', at: new Date().toISOString(), first: ds + 'T18:00:00.000Z', st: eom ? 'cust' : R() < .85 ? 'ok' : '', okBy: '현장 책임자(예시)', custBy: eom ? '고객사 총무팀(예시)' : '', sample: true };
      n++;
    }));
  }
  // 개선·조치·민원 · 고객사 평가 예시
  const IS = [['risk', '외곽 펜스 하단 훼손(침입 취약)', 'H', '후문 외곽', 'sec'], ['fault', '지하 배수펌프 이상 소음', 'M', '기계실', 'fac'], ['cmp', '2층 화장실 악취 민원', 'M', '본관 2층', 'cln'], ['req', '행사 대비 로비 집중 청소 요청', 'L', '1층 로비', 'cln'], ['imp', '야간 순찰 동선 재설계', 'L', '전 구역', 'sec'], ['risk', '비상계단 적치물(피난 장애)', 'H', '본관 비상계단', 'sec'], ['fault', '주차장 조명 일부 불량', 'L', 'B1 주차장', 'fac'], ['cmp', '정문 차량 대기 지연 민원', 'M', '정문', 'sec']];
  picks.forEach((s, si) => { for (let m = 0; m <= end.getMonth(); m++) { for (let k = 0; k < 3; k++) {
    const x = IS[(si * 3 + m + k) % IS.length]; if (!s.jobs.includes(x[4]) && x[4] !== 'sec') continue; const job = s.jobs.includes(x[4]) ? x[4] : s.jobs[0];
    const dd = new Date(end.getFullYear(), m, 3 + k * 9 + si); if (dd > end) continue; const id = `iss_s${si}_${m}_${k}`; if (PM.iss[id]) continue;
    const late = (end - dd) / 86400000 < 10, st = late ? (k === 0 ? 'open' : 'prog') : (R() < .97 ? 'done' : 'hold');
    PM.iss[id] = { id, site: s.key, job, d: isoD(dd), kind: x[0], title: x[1], risk: x[2], loc: x[3], owner: '현장 책임자', due: isoD(addDays(dd, 7)), st, doneD: st === 'done' ? isoD(addDays(dd, 1 + Math.floor(R() * 4))) : '', action: st === 'done' ? '현장 조치 완료 · 고객사 보고' : st === 'prog' ? '자재 발주 · 임시 조치 중' : '', cause: x[0] === 'fault' && k === 1 ? 'ext' : 'in', worker: ['김○○ 선임', '이○○ 반장', '박○○ 주임'][k], desc: '예시 자료', by: '예시', at: new Date().toISOString(), sample: true };
  } }
  [2, 5, 8, 11].forEach((m, qi) => { const dd = new Date(end.getFullYear(), m, 25); if (dd > end) return; const id = `cs_s${si}_${qi}`; if (PM.csat[id]) return; PM.csat[id] = { id, site: s.key, d: isoD(dd), sc: CSAT_Q.map(() => Math.min(5, Math.round((3.6 + R() * 1.4) * 2) / 2)), cmt: '전반적으로 성실하게 운영되고 있음(예시)', who: '고객사 총무팀(예시)', by: '예시', at: new Date().toISOString(), sample: true }; }); });
  // 운영실태·품질점검 예시: 가상 사업장 20곳(실제 고객사 점수 아님)
  const yr = String(end.getFullYear());
  QC_SAMPLE.forEach((r, i) => {
    const id = 'qcsample_' + i; if (PM.qc[id]) return;
    const md = pad(4 + Math.floor(i / 7)) + '-' + pad(8 + (i * 3) % 20);
    PM.qc[id] = { id, d: `${yr}-${md}`, site: 'x' + i, siteObj: { key: 'x' + i, name: r[1], org: r[0], ind: r[2], br: '' }, siteName: r[1], org: r[0], job: 'cln', ind: r[2], inspector: '미화지원팀(예시)',
      fixed: { gen: r[3], risk: r[4], env: r[5], site: r[6] }, excl: r[3] == null ? ['gen'] : [], note: r[7] || '', sc: {}, sample: true, ref: '가상 예시 자료' };
  });
  savePM(); return n;
}
function clearSample() { [PM.recs, PM.iss, PM.csat].forEach(B => Object.keys(B).forEach(k => { if (B[k].sample) delete B[k]; })); Object.keys(PM.qc).forEach(k => { if (PM.qc[k].sample || /^qc2024_/.test(k)) delete PM.qc[k]; }); savePM(); }

/* =====================================================================
 * 공유 서버(pm_records) — 로그인 시 현장 기록을 회사 서버에 올려 본사·지사가 함께 집계
 *  (server/supabase_stpm.sql 실행 후 동작 · 실행 전에는 이 기기 + 계정 동기화만)
 * ===================================================================== */
const SHARE = { q: new Set(), del: new Set(), t: null, ok: null, last: '' };
function sbClient() { const A = window.STPM_AUTH; return A && A.client ? A.client : null; }
function queueShare(id, del) { (del ? SHARE.del : SHARE.q).add(id); if (del) SHARE.q.delete(id); clearTimeout(SHARE.t); SHARE.t = setTimeout(flushShare, 2500); }
const shareKind = id => /^iss_/.test(id) ? 'iss' : /^cs_/.test(id) ? 'csat' : 'rec';
const shareObj = id => ({ rec: PM.recs, iss: PM.iss, csat: PM.csat })[shareKind(id)][id];
function rowOf(r) { const s = SITE[r.site] || {}; return { id: r.id, site_key: r.site, site_name: s.name || r.siteName || '', org: s.org || '', br: s.br || '', job: r.job || '', d: r.d, kind: shareKind(r.id), data: r }; }
async function flushShare() {
  const sb = sbClient(); if (!sb || SHARE.ok === false) return;
  const ids = [...SHARE.q].filter(i => shareObj(i) && !shareObj(i).sample), dels = [...SHARE.del]; SHARE.q.clear(); SHARE.del.clear();
  try {
    if (ids.length) { const { error } = await sb.rpc('pm_put', { p_rows: ids.map(i => rowOf(shareObj(i))) }); if (error) throw error; }
    if (dels.length) await sb.rpc('pm_delete', { p_ids: dels });
    SHARE.ok = true; SHARE.last = new Date().toISOString(); renderShareState();
  } catch (e) { if (/pm_put|function|schema/i.test(String(e.message || e))) SHARE.ok = false; renderShareState(); }
}
async function pullShare(r) {
  const sb = sbClient(); if (!sb) { toast('로그인하면 공유 서버의 현장 기록을 함께 집계합니다'); return 0; }
  busy(true, '공유 서버에서 현장 기록을 받는 중…');
  try {
    const { data, error } = await sb.rpc('pm_list', { p_from: r.from, p_to: r.to }); if (error) throw error;
    let n = 0; (data || []).forEach(row => { const d = row.data; if (!d || !d.id) return; const box = ({ rec: PM.recs, iss: PM.iss, csat: PM.csat })[row.kind || shareKind(d.id)] || PM.recs, cur = box[d.id]; if (!cur || (cur.at || '') < (d.at || '')) { box[d.id] = d; n++; } });
    savePM(); SHARE.ok = true; renderShareState(); return n;
  } catch (e) { SHARE.ok = false; renderShareState(); toast('공유 서버가 아직 준비되지 않았습니다 — server/supabase_stpm.sql 실행 필요', 4500); return 0; }
  finally { busy(false); }
}
async function pushAllShare() { [PM.recs, PM.iss, PM.csat].forEach(B => Object.keys(B).forEach(id => { if (!B[id].sample) SHARE.q.add(id); })); SHARE.ok = null; await flushShare(); }
/* 안정화: 로그인 뒤 하루 한 번, 이 기기에만 있던 기록을 공유 서버에 자동으로 올림 — 다른 기기 · 본사 집계 · 고객사 포털 리포트가 같은 기록을 봄 */
(function autoShareBackfill() { let n = 0; const t = setInterval(() => { n++; const A = window.STPM_AUTH, sb = A && A.client && A.profile ? A.client : null;
  if (sb) { clearInterval(t); try { const k = 'stpm_share_auto', last = +localStorage.getItem(k) || 0; if (Date.now() - last > 864e5) { localStorage.setItem(k, String(Date.now())); setTimeout(() => { pushAllShare().catch(() => { }); }, 8000); } } catch (e) { } }
  else if (n > 90) clearInterval(t); }, 4000); })();
function renderShareState() {
  const el = $('#shareState'); if (!el) return;
  const sb = sbClient();
  el.innerHTML = !sb ? '☁ 공유 서버: 로그인 전(이 기기에 저장)' : SHARE.ok === false ? '☁ 공유 서버: 준비 전(SQL 실행 필요) · 이 기기+계정 동기화' : SHARE.ok ? `☁ 공유 서버 연결됨${SHARE.last ? ' · ' + SHARE.last.slice(11, 16) + ' 저장' : ''}` : '☁ 공유 서버: 확인 중';
}
