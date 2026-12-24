// 瓜子影视（新版 H5 API）catvod JS spider
// 逆向来源：gz360.tv Nuxt bundle；AES-128-CBC key/iv 同 Gz360；请求 hex 密文放 JSON {params}，响应 data 为 hex 密文
import "./lib/js/crypto-js.js";

const HOST = "https://haiwaiapi.1fc8ab0.com";
const KEY = CryptoJS.enc.Utf8.parse("181cc88340ae5b2b");
const IV = CryptoJS.enc.Utf8.parse("4423d1e2773476ce");
const UA = "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
const PLAY_HEADERS = {"User-Agent": UA, "Referer": "https://gz360.tv/"};
// 探测：单次 3s，整轮（主地址+备用+重新取地址+重试）共享 8s 总预算，避免异常 CDN 累计卡 30s
const PROBE_TIMEOUT = 3000;
const PROBE_BUDGET = 8000;
const PROBE_MIN_REMAIN = 500;

const CATS = [
  {type_id: "1", type_name: "热门推荐"},
  {type_id: "3", type_name: "电影"},
  {type_id: "4", type_name: "连续剧"},
  {type_id: "5", type_name: "动漫"},
  {type_id: "6", type_name: "综艺"},
];

// CATS.type_id -> /H5/Search/GetConditionList 的 tid（1 电影 / 2 连续剧 / 3 综艺 / 4 动漫 / 0 全部）
const CAT_QUERY_TID = {"1": 0, "3": 1, "4": 2, "5": 4, "6": 3};

// /Pc/Search/GetCondition 失败时的最小兜底筛选（真实值来自线上接口）
const FALLBACK_COND = {
  area: [
    {name: "地区", value: "0"},
    {name: "大陆", value: "大陆"},
    {name: "香港", value: "香港"},
    {name: "台湾", value: "台湾"},
    {name: "欧美", value: "俄罗斯,加拿大,德国,意大利,法国,欧美,美国,英国,西班牙"},
    {name: "日本", value: "日本"},
    {name: "韩国", value: "韩国"},
    {name: "泰国", value: "泰国"},
    {name: "其他", value: "其他,印度,新加坡,马来西亚"},
  ],
  year: [
    {name: "年份", value: "0"},
    {name: "2026", value: "2026"},
    {name: "2025", value: "2025"},
    {name: "2024", value: "2024"},
    {name: "2023", value: "2023"},
    {name: "2022", value: "2022"},
    {name: "2021", value: "2021"},
    {name: "2020", value: "2020"},
    {name: "2019", value: "2019"},
    {name: "2018", value: "2018"},
    {name: "2017", value: "2017"},
    {name: "2016", value: "2016"},
    {name: "10-15年", value: "2015,2014,2013,2012,2011,2010"},
    {name: "00年代", value: "2000,2001,2002,2003,2004,2005,2006,2007,2008,2009"},
    {name: "90年代", value: "1990,1991,1992,1993,1994,1995,1996,1997,1998,1999"},
    {name: "80年代", value: "1980,1981,1982,1983,1984,1985,1986,1987,1988,1989"},
    {name: "更早", value: "更早"},
  ],
  sort: {"0": {name: "综合", value: "d_id"}, "1": {name: "最新", value: "d_addtime"}, "3": {name: "高分", value: "d_score"}},
};

function buildGuaziFilters(cond) {
  const out = {};
  const areas = (cond.area || [])
    .filter((o) => o && o.name !== "地区" && o.name !== "全部")
    .map((o) => ({n: String(o.name), v: String(o.value)}));
  const years = (cond.year || [])
    .filter((o) => o && o.name !== "年份" && o.name !== "全部")
    .map((o) => ({n: String(o.name), v: o.name === "更早" ? "更早" : String(o.value)}));
  const sortObj = cond.sort || {};
  const sorts = Object.keys(sortObj)
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => ({n: String(sortObj[k].name), v: String(sortObj[k].value)}));
  for (const cat of CATS) {
    const gs = [];
    const qt = CAT_QUERY_TID[cat.type_id];
    const col = (cond.column || []).find((c) => Number(c.value) === Number(qt));
    const cls = [];
    if (col && Array.isArray(col.class) && col.class.length > 1) {
      for (const c of col.class) {
        const v = String(c.value);
        cls.push({n: String(c.name), v: v === "0" ? "" : v});
      }
    }
    if (cls.length) gs.push({key: "class", name: "类型", value: cls});
    if (areas.length) gs.push({key: "area", name: "地区", value: [{n: "全部", v: ""}].concat(areas)});
    if (years.length) gs.push({key: "year", name: "年份", value: [{n: "全部", v: ""}].concat(years)});
    if (sorts.length) gs.push({key: "sort", name: "排序", value: sorts});
    if (gs.length) out[cat.type_id] = gs;
  }
  return out;
}

function normFilterValue(v, dflt) {
  if (v === undefined || v === null) return dflt;
  const s = String(v).trim();
  if (!s || s === "全部") return dflt;
  return s;
}

function aesEnc(obj) {
  const text = JSON.stringify(obj);
  return CryptoJS.AES.encrypt(text, KEY, {iv: IV, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7})
    .ciphertext.toString(CryptoJS.enc.Hex);
}

function aesDec(hex) {
  const out = CryptoJS.AES.decrypt({ciphertext: CryptoJS.enc.Hex.parse(hex)}, KEY, {iv: IV, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7});
  return out.toString(CryptoJS.enc.Utf8);
}

const POST_TIMEOUT = 10000;
const POST_BUDGET = 19000;
const POST_MIN_ATTEMPT = 500;
const SEARCH_TIMEOUT = 5500;
const SEARCH_BUDGET = 6000;

async function post(path, obj, opts) {
  const reqTimeout = opts && opts.timeout > 0 ? opts.timeout : POST_TIMEOUT;
  const budget = opts && opts.budget > 0 ? opts.budget : POST_BUDGET;
  const maxAttempts = opts && opts.attempts > 0 ? opts.attempts : 2;
  const deadline = Date.now() + budget;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remain = deadline - Date.now();
    if (remain < POST_MIN_ATTEMPT) break;
    const res = await req(HOST + path, {
      method: "post",
      body: JSON.stringify({params: aesEnc(obj)}),
      headers: {"User-Agent": UA, "Content-Type": "application/json"},
      timeout: Math.min(reqTimeout, remain),
    });
    if (!res || !res.content) continue;
    let j;
    try { j = JSON.parse(res.content); } catch (e) { continue; }
    if (j && typeof j.data === "string" && j.data.length > 20) {
      try { return JSON.parse(aesDec(j.data)); } catch (e) { continue; }
    }
    return j;
  }
  return null;
}

const CACHE_TTL = 5 * 60 * 1000;
const HOME_CACHE_TTL = 10 * 60 * 1000;
const DETAIL_CACHE_TTL = 30 * 60 * 1000;
const cacheMem = {};

// 缓存读写支持按 key 指定 TTL：未传时默认 5 分钟；兼容旧版 {t, d} 缓存（无 ttl 字段）
function cacheGet(key, ttl) {
  const maxAge = (typeof ttl === "number" && ttl > 0) ? ttl : CACHE_TTL;
  try {
    if (typeof local !== "undefined") {
      const v = local.get(key);
      if (v && v.t && Date.now() - v.t < maxAge) return v.d;
    }
  } catch (e) {}
  const m = cacheMem[key];
  if (m && Date.now() - m.t < maxAge) return m.d;
  return null;
}

function cacheSet(key, d, ttl) {
  const v = {t: Date.now(), d};
  if (typeof ttl === "number" && ttl > 0) v.ttl = ttl;
  cacheMem[key] = v;
  try {
    if (typeof local !== "undefined") local.set(key, v);
  } catch (e) {}
}

function strHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function vod(it) {
  return {
    vod_id: String(it.vod_id),
    vod_name: it.c_name || it.vod_name || "",
    vod_pic: it.c_pic || it.pic || "",
    vod_remarks: it.cf_name || it.vod_continu || "",
    type_name: (it.tags || []).slice(0, 2).join(" "),
  };
}

// /H5/Search/GetConditionList 返回字段名与分类接口不同，单独映射
function searchVod(it) {
  const remarks = it.new_continue || it.vod_title ||
    (Number(it.vod_continu) > 0 ? it.vod_continu + "集" : "");
  return {
    vod_id: String(it.vod_id),
    vod_name: it.vod_name || "",
    vod_pic: it.vod_pic || "",
    vod_remarks: remarks || "",
    type_name: (it.tags || []).slice(0, 2).join(" "),
  };
}

const SEARCH_PAGE_SIZE = 24;

// 瓜子搜索接口是模糊匹配（会返回同字/近义片名），客户端再按标题关键词过滤
function normSearchText(s) {
  return String(s || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&[a-z#0-9]+;/gi, "")
    .replace(/[\s\u3000\-_:：·•！!？?（）()【】\[\]《》<>〈〉「」『』"'“”‘’，,。.、|｜~～\/\\—–…&#＃]/g, "")
    .toLowerCase();
}
function titleMatchesKeyword(title, keyword) {
  const nt = normSearchText(title);
  const nk = normSearchText(keyword);
  if (!nk) return true;
  if (!nt) return false;
  return nt.indexOf(nk) >= 0 || (nt.length >= 2 && nk.indexOf(nt) >= 0);
}
function cleanSearchTitle(s){return String(s||"").replace(/<[^>]*>/g,"").replace(/&[a-z#0-9]+;/gi,"").trim()}

// 播放 id 编码：携带 vod_id/vurl_id/集名/主地址/同集备用地址，旧版原始 URL id 仍兼容
function b64urlEncode(s) {
  try {
    return CryptoJS.enc.Utf8.parse(String(s)).toString(CryptoJS.enc.Base64)
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch (e) { return ""; }
}

function b64urlDecode(s) {
  try {
    let t = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) t += "=";
    return CryptoJS.enc.Base64.parse(t).toString(CryptoJS.enc.Utf8);
  } catch (e) { return ""; }
}

function encodePlayId(meta) {
  try { return "gz2:" + b64urlEncode(JSON.stringify(meta)); } catch (e) { return meta.u || ""; }
}

function decodePlayId(raw) {
  const s = String(raw || "");
  if (s.indexOf("gz2:") !== 0) return null;
  try {
    const o = JSON.parse(b64urlDecode(s.slice(4)));
    return o && typeof o === "object" ? o : null;
  } catch (e) { return null; }
}

// 轻量探测直链：GET + Range 1 字节（CDN 返回 206，不拉整段视频），超时受单次上限与剩余预算共同约束
async function probeOnce(url, timeout) {
  const t = (Number(timeout) > 0) ? Math.min(PROBE_TIMEOUT, Number(timeout)) : PROBE_TIMEOUT;
  try {
    const res = await req(url, {
      headers: Object.assign({}, PLAY_HEADERS, {"Range": "bytes=0-0"}),
      timeout: Math.max(1, Math.round(t)),
    });
    if (!res || res.error) return {ok: false, status: 0, reason: "error"};
    const code = Number(res.code || 0);
    if (code >= 200 && code < 300) return {ok: true, status: code};
    return {ok: false, status: code, reason: "status"};
  } catch (e) {
    return {ok: false, status: 0, reason: "timeout"};
  }
}

// 403/404/超时/网络异常/5xx 重试一次；重试前同样检查剩余预算
async function probeWithRetry(url, deadline) {
  const remain = () => (typeof deadline === "number" ? deadline - Date.now() : Infinity);
  let r = await probeOnce(url, remain());
  if (r.ok) return r;
  const retry = !r.status || r.status === 403 || r.status === 404 || r.status === 408 || r.status === 429 || r.status >= 500;
  if (!retry || remain() < PROBE_MIN_REMAIN) return r;
  return await probeOnce(url, remain());
}

async function findPlayable(primary, backups, meta) {
  const deadline = Date.now() + PROBE_BUDGET;
  const remain = () => deadline - Date.now();
  const tried = new Set();
  const result = {url: primary, verified: false};
  const add = (u, list) => {
    if (typeof u !== "string") return;
    u = u.trim();
    if (!/^https?:\/\//i.test(u) || tried.has(u)) return;
    tried.add(u);
    list.push(u);
  };
  const list = [];
  add(primary, list);
  (Array.isArray(backups) ? backups : []).forEach((u) => add(u, list));

  // 1) 先探测详情主地址 + 同集备用地址（共享总预算；剩余不足直接放弃探测）
  for (const u of list) {
    if (remain() < PROBE_MIN_REMAIN) break;
    const pr = await probeWithRetry(u, deadline);
    if (pr.ok) return {url: u, verified: true};
  }

  // 2) 详情候选都不通时，play 时重新请求 GetOnePlayList 取新地址（同样受总预算约束）
  const vodId = meta && (meta.v || meta.vod_id);
  if (vodId && remain() >= PROBE_MIN_REMAIN) {
    let fresh = null;
    try {
      const left = remain();
      fresh = await post("/H5/Resource/GetOnePlayList", {vod_id: String(vodId), pageSize: 10000, page: 1}, {
        timeout: Math.min(POST_TIMEOUT, left),
        budget: left,
        attempts: 1,
      });
    } catch (e) {}
    const urls = (fresh && Array.isArray(fresh.urls)) ? fresh.urls : [];
    const freshList = [];
    if (meta.i != null) {
      urls.filter((x) => String(x.vurl_id) === String(meta.i)).forEach((x) => add(x && x.url, freshList));
    }
    if (meta.n) {
      urls.filter((x) => (x.name || "正片") === meta.n).forEach((x) => add(x && x.url, freshList));
    }
    if (freshList.length) result.url = freshList[0];
    // 新地址最多取前 3 个候选继续探测，避免候选过多时无限遍历
    for (const u of freshList.slice(0, 3)) {
      if (remain() < PROBE_MIN_REMAIN) break;
      const pr = await probeWithRetry(u, deadline);
      if (pr.ok) return {url: u, verified: true};
    }
  }
  // 全部探测失败/预算耗尽（如 CDN 节点临时异常/探测超时）：保守返回最新可用候选，仍保持 parse:0 直链
  return result;
}

export function __jsEvalReturn() {
  return {
    async init(ext) {},
    async home(filter) {
      let cond = cacheGet("g_cond");
      if (!cond || !Array.isArray(cond.area) || !Array.isArray(cond.year)) {
        const fetched = await post("/Pc/Search/GetCondition", {});
        if (fetched && Array.isArray(fetched.area) && Array.isArray(fetched.year)) {
          cond = fetched;
          cacheSet("g_cond", cond);
        } else {
          cond = FALLBACK_COND;
        }
      }
      return JSON.stringify({class: CATS, filters: buildGuaziFilters(cond)});
    },
    async homeVod() {
      const cached = cacheGet("g_home", HOME_CACHE_TTL);
      if (cached) return cached;
      const r = await post("/H5/Category/GetChoiceList", {pid: "1", pageSize: 24, page: 1});
      const list = (r && r.list || []).map(vod);
      const out = JSON.stringify({list});
      if (list.length) cacheSet("g_home", out, HOME_CACHE_TTL);
      return out;
    },
    async category(tid, pg, filter, extend) {
      const page = parseInt(pg || "1") || 1;
      const ext = (extend && typeof extend === "object") ? extend : {};
      const queryTid = (String(tid) in CAT_QUERY_TID) ? CAT_QUERY_TID[String(tid)] : 0;
      const area = normFilterValue(ext.area, "0");
      const year = normFilterValue(ext.year, "0");
      const sort = normFilterValue(ext.sort, "d_id");
      const cls = normFilterValue(ext.class, "");
      const sig = [String(tid), page, area, year, sort, cls].join("|");
      const ck = "g_cat_" + tid + "_" + page + "_" + strHash(sig);
      const cached = cacheGet(ck);
      if (cached) return cached;
      const body = {tid: queryTid, area, year, sort, page, pageSize: 24};
      if (cls && cls !== "0") body.class = cls;
      const r = await post("/H5/Search/GetConditionList", body);
      const list = (r && Array.isArray(r.list) ? r.list : []).map(searchVod);
      const total = r && r.total ? Number(r.total) : list.length;
      const pagecount = Math.max(1, Math.ceil(total / 24));
      const out = JSON.stringify({page, pagecount, limit: 24, total, list});
      if (list.length) cacheSet(ck, out);
      return out;
    },
    async search(wd, quick, pg) {
      const key = String(wd || "").trim();
      const page = parseInt(pg || "1", 10) || 1;
      if (!key) return JSON.stringify({list: [], page});
      const ck = "g_search_" + strHash(key) + "_" + page;
      const cached = cacheGet(ck);
      if (cached) {
        // 兼容旧版未过滤缓存：命中后仍按标题过滤，全部无关时忽略缓存重新请求
        let obj = cached;
        if (typeof obj === "string") { try { obj = JSON.parse(obj); } catch (e) { obj = null; } }
        if (obj && Array.isArray(obj.list)) {
          const fl = obj.list.filter((x) => x && titleMatchesKeyword(x.vod_name, key)).map((x) => Object.assign({}, x, {vod_name: cleanSearchTitle(x.vod_name)}));
          if (fl.length) {
            const hit = Object.assign({}, obj, {list: fl});
            // 旧版缓存含未过滤 total：始终去掉误导字段；带旧 total 时按过滤后结果保守重算翻页
            if (Object.prototype.hasOwnProperty.call(obj, "total")) {
              hit.page = page;
              hit.pagecount = fl.length >= SEARCH_PAGE_SIZE ? page + 1 : page;
            }
            delete hit.total;
            return JSON.stringify(hit);
          }
        }
      }
      // gz360.tv Nuxt 移动端搜索页实际调用；/H5/Search/GetList 已废弃（不存在的路由）
      const r = await post("/H5/Search/GetConditionList", {
        tid: 0, area: 0, year: 0, sort: "d_id",
        keywords: key, page, pageSize: SEARCH_PAGE_SIZE,
      }, {timeout: SEARCH_TIMEOUT, budget: SEARCH_BUDGET, attempts: 1});
      const rawList = (r && Array.isArray(r.list)) ? r.list : [];
      const list = rawList
        .map(searchVod)
        .filter((x) => x && titleMatchesKeyword(x.vod_name, key))
        .map((x) => Object.assign({}, x, {vod_name: cleanSearchTitle(x.vod_name)}));
      // pagecount 按当前页原始结果（过滤前）是否满页推导；过滤后为空不提供下一页；不返回未过滤 total
      const pagecount = !list.length ? page : (rawList.length >= SEARCH_PAGE_SIZE ? page + 1 : page);
      const out = JSON.stringify({
        page,
        pagecount,
        limit: SEARCH_PAGE_SIZE,
        list,
      });
      if (list.length) cacheSet(ck, out);
      return out;
    },
    async detail(id) {
      const ck = "g_detail_" + id;
      const cached = cacheGet(ck, DETAIL_CACHE_TTL);
      if (cached) return cached;
      const [info, pl] = await Promise.all([
        post("/H5/Resource/GetVodInfo", {vod_id: String(id)}),
        post("/H5/Resource/GetOnePlayList", {vod_id: String(id), pageSize: 10000, page: 1}),
      ]);
      const vi = (info && info.vodInfo) || {};
      const urls = ((pl && pl.urls) || []).filter((u) => u && u.url);
      const nameOf = (u) => u.name || "正片";
      // 同名条目视为同一集的可替换地址（接口无显式多线路字段）
      const byName = {};
      urls.forEach((u) => {
        const n = nameOf(u);
        (byName[n] = byName[n] || []).push(u.url);
      });
      const playUrl = urls.map((u) => {
        const n = nameOf(u);
        const backups = (byName[n] || []).filter((x) => x !== u.url).slice(0, 3);
        return n + "$" + encodePlayId({v: String(id), i: u.vurl_id, n, u: u.url, b: backups});
      }).join("#");
      // 年份规范化：接口 vod_year 可能为完整日期或 1970-01-01 占位，取 4 位年份；占位/缺失时回退 vod_addtime
      let year = "";
      const ym = /^(19|20)\d{2}/.exec(String(vi.vod_year || ""));
      if (ym) year = ym[0];
      if (!year || (year === "1970" && /^1970-01-01/.test(String(vi.vod_year || "")))) {
        const am = /^(19|20)\d{2}/.exec(String(vi.vod_addtime || ""));
        year = am ? am[0] : "";
      }
      const v = {
        vod_id: String(id),
        vod_name: vi.vod_name || "",
        vod_pic: vi.pic || "",
        vod_year: year,
        type_name: (Array.isArray(vi.videoTag) ? vi.videoTag : []).slice(0, 2).join(" "),
        vod_remarks: vi.vod_continu || "",
        vod_area: vi.vod_area || "",
        vod_actor: vi.vod_actor || "",
        vod_director: vi.vod_director || "",
        vod_content: vi.vod_use_content || "",
        vod_play_from: "瓜子",
        vod_play_url: playUrl,
      };
      const out = JSON.stringify({list: [v]});
      if (v.vod_name || playUrl) cacheSet(ck, out, DETAIL_CACHE_TTL);
      return out;
    },
    async play(flag, id, flags) {
      const raw = String(id || "");
      // 兼容旧版原始 URL id；新版 id 为 gz2: 前缀 base64 JSON（含详情元数据）
      const meta = decodePlayId(raw);
      const directUrl = meta ? String(meta.u || "") : raw;
      if (!/^https?:\/\//i.test(directUrl)) {
        return JSON.stringify({parse: 0, url: raw, header: PLAY_HEADERS});
      }
      const picked = await findPlayable(directUrl, meta && meta.b, meta);
      return JSON.stringify({parse: 0, url: picked.url || directUrl, header: PLAY_HEADERS});
    },
  };
}
