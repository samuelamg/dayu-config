import {Spider, net, local} from "catvod";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const CACHE_TTL = 5 * 60 * 1000; // 首页/分类/搜索 5 分钟
const DETAIL_CACHE_TTL = 30 * 60 * 1000; // 详情 30 分钟
const CACHE_MAX_KEYS = 200; // 每个 base 缓存索引上限

// 多 base 降级超时/重试策略：三 base 全挂时避免最坏 72s 卡顿
const BASE_TIMEOUT = 8000; // 单次请求超时 8s（默认）
const BASE_RETRY = 1; // 非超时失败最多重试 1 次（即每 base 至多 2 次，默认）
const TOTAL_BUDGET = 20000; // 单次 fetchJson 总耗时预算 20s（默认）
// 站点级 timeout / retry / budget 合法范围，非法值回退默认
const PARAM_LIMITS = {
  timeout: [1000, 20000],
  retry: [0, 2],
  budget: [5000, 30000],
};

// 解析整数参数：非数字/越界/非整数一律回退默认值
function intParam(v, def, min, max) {
  if (v === undefined || v === null || v === "" || typeof v === "boolean") return def;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return def;
  return Math.round(n);
}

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

function apiUrl(base, params) {
  const b = String(base || "").trim();
  if (!b) return "";
  const q = Object.keys(params || {})
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== "")
    .map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k])))
    .join("&");
  if (!q) return b;
  return b + (b.indexOf("?") >= 0 ? "&" : "?") + q;
}

// 判定请求是否超时：错误对象或其 message/code 命中超时关键字
function isTimeoutError(e) {
  if (!e) return false;
  const hay = String(
    (e && (e.message || e.msg || e.code || e.errno)) ||
    (e instanceof Error ? e.message : e) ||
    ""
  ).toLowerCase();
  return /timeout|timed\s*out|etimedout|aborted|abort|econnreset/.test(hay);
}

function mapVod(it) {
  if (!it) return null;
  return {
    vod_id: String(it.vod_id != null ? it.vod_id : ""),
    vod_name: String(it.vod_name || ""),
    vod_pic: String(it.vod_pic || ""),
    vod_remarks: String(it.vod_remarks || it.vod_time || ""),
    type_name: String(it.type_name || it.vod_class || ""),
    vod_year: String(it.vod_year || ""),
    vod_area: String(it.vod_area || ""),
    vod_actor: String(it.vod_actor || ""),
    vod_director: String(it.vod_director || ""),
    vod_content: String(it.vod_content || it.vod_blurb || ""),
    vod_play_from: it.vod_play_from != null ? String(it.vod_play_from) : "",
    vod_play_url: it.vod_play_url != null ? String(it.vod_play_url) : "",
  };
}

function mapList(j) {
  const arr = j && Array.isArray(j.list) ? j.list : [];
  return arr.map(mapVod).filter((x) => x && x.vod_id && x.vod_name);
}

function mapSearchVod(it) {
  if (!it) return null;
  return {
    vod_id: String(it.vod_id != null ? it.vod_id : ""),
    vod_name: String(it.vod_name || ""),
    vod_pic: String(it.vod_pic || ""),
    vod_remarks: String(it.vod_remarks || it.vod_time || ""),
    type_name: String(it.type_name || it.vod_class || ""),
  };
}

function isMediaUrl(u) {
  return /\.(m3u8|mp4|flv|ts|mkv|webm)(?:$|[?#])/i.test(String(u || ""));
}

// 规范化 base：去掉前后空白与末尾斜杠，保证同一站点/域名得到一致标识
function normBase(base) {
  return String(base || "").trim().replace(/\/+$/, "");
}

function strHash(s) {
  let h = 5381;
  const str = String(s || "");
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

function cacheGet(key, ttl) {
  try {
    if (typeof local === "undefined" || !local || typeof local.get !== "function") return null;
    const raw = local.get(key);
    if (raw == null) return null;
    const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!obj || typeof obj !== "object") return null;
    if (typeof obj.t !== "number" || !Object.prototype.hasOwnProperty.call(obj, "d")) return null;
    const maxAge = typeof ttl === "number" && ttl > 0 ? ttl : (typeof obj.ttl === "number" && obj.ttl > 0 ? obj.ttl : CACHE_TTL);
    const age = Date.now() - obj.t;
    if (!(age >= 0 && age <= maxAge)) return null;
    return obj.d;
  } catch (e) {
    return null;
  }
}

function cacheRemoveKey(key) {
  try {
    if (typeof key !== "string" || key.indexOf("mc_") !== 0) return;
    if (typeof local === "undefined" || !local) return;
    if (typeof local.delete === "function") {
      local.delete(key);
    } else if (typeof local.set === "function") {
      local.set(key, "");
    }
  } catch (e) {
    // 删除异常忽略
  }
}

function cacheCleanupIndex(idxKey, idx, now) {
  try {
    const keys = Object.keys(idx);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === idxKey || k.indexOf("mc_") !== 0) {
        delete idx[k];
        continue;
      }
      const meta = idx[k];
      const t = meta && Number(meta.t);
      const ttl = meta && Number(meta.ttl);
      if (!isFinite(t) || !isFinite(ttl) || ttl <= 0) {
        delete idx[k];
        cacheRemoveKey(k);
        continue;
      }
      if (now - t > ttl) {
        cacheRemoveKey(k);
        delete idx[k];
      }
    }
    const remain = Object.keys(idx);
    if (remain.length > CACHE_MAX_KEYS) {
      remain.sort((a, b) => {
        const ta = Number(idx[a] && idx[a].t) || 0;
        const tb = Number(idx[b] && idx[b].t) || 0;
        return (ta - tb) || (a < b ? -1 : (a > b ? 1 : 0));
      });
      const extra = remain.length - CACHE_MAX_KEYS;
      for (let i = 0; i < extra; i++) {
        const k = remain[i];
        delete idx[k];
        cacheRemoveKey(k);
      }
    }
  } catch (e) {
    // 清理异常忽略
  }
}

function cacheSet(key, data, ttl, idxKey) {
  try {
    if (typeof local === "undefined" || !local || typeof local.set !== "function") return;
    if (typeof key !== "string" || key.indexOf("mc_") !== 0) return;
    const now = Date.now();
    const life = typeof ttl === "number" && ttl > 0 ? ttl : CACHE_TTL;
    local.set(key, JSON.stringify({t: now, d: data, ttl: life}));
    if (typeof idxKey !== "string" || idxKey.indexOf("mc_") !== 0) return;
    let idx = null;
    try {
      const rawIdx = local.get(idxKey);
      if (rawIdx != null && rawIdx !== "") {
        const parsed = typeof rawIdx === "string" ? JSON.parse(rawIdx) : rawIdx;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) idx = parsed;
      }
    } catch (e) {
      idx = null;
    }
    if (!idx) idx = {};
    idx[key] = {t: now, ttl: life};
    cacheCleanupIndex(idxKey, idx, now);
    try {
      local.set(idxKey, JSON.stringify(idx));
    } catch (e) {
      // 索引写入异常忽略
    }
  } catch (e) {
    // 缓存异常忽略
  }
}

// 排序后的 extend 查询串，用于分类缓存 key 区分不同筛选
function sortedExtendKey(extend) {
  if (!extend || typeof extend !== "object") return "";
  const parts = [];
  ["area", "year", "class", "sort"].forEach((k) => {
    if (extend[k] !== undefined && extend[k] !== null && String(extend[k]).trim() !== "") {
      parts.push(k + "=" + String(extend[k]).trim());
    }
  });
  return parts.join("&");
}

export default class MaccmsSpider extends Spider {
  constructor() {
    super();
    this.base = "";
    this.baseList = [];
    this.baseKey = "";
    this.tag = "";
    this.activeBase = "";
    this.timeout = BASE_TIMEOUT;
    this.retry = BASE_RETRY;
    this.budget = TOTAL_BUDGET;
    this.searchTimeout = 0;
  }

  init(ext) {
    let raw = "";
    let pTimeout;
    let pRetry;
    let pBudget;
    let pSearchTimeout;
    const takeObj = (o) => {
      raw = String(o.base || o.api || o.ext || "");
      pTimeout = o.timeout;
      pRetry = o.retry;
      pBudget = o.budget;
      pSearchTimeout = o.search_timeout;
    };
    if (typeof ext === "string") {
      let s = ext.trim();
      // JSON 字符串：{"base":"url1|url2","timeout":12000,"retry":0,"budget":20000}
      if (s.charAt(0) === "{") {
        let o = null;
        try { o = JSON.parse(s); } catch (e) { o = null; }
        if (o && typeof o === "object" && !Array.isArray(o)) takeObj(o);
        else raw = s;
      } else {
        raw = s;
      }
    } else if (ext && typeof ext === "object" && !Array.isArray(ext)) {
      takeObj(ext);
    }
    const list = [];
    const seen = {};
    String(raw || "").split("|").forEach((part) => {
      let seg = String(part || "").trim();
      if (!seg) return;
      if (!/^https?:\/\//i.test(seg)) {
        // 非 http 段：形如 key=value（key 仅字母数字）视为参数，未知 key 忽略；其余按裸域名补 https
        const eq = seg.indexOf("=");
        if (eq > 0) {
          const k = seg.slice(0, eq).trim().toLowerCase();
          if (/^[a-z][a-z0-9_-]*$/.test(k)) {
            const v = seg.slice(eq + 1).trim();
            if (k === "timeout") pTimeout = v;
            else if (k === "retry") pRetry = v;
            else if (k === "budget") pBudget = v;
            else if (k === "search_timeout") pSearchTimeout = v;
            return;
          }
        }
        seg = "https://" + seg;
      }
      let b = normBase(seg);
      // 过滤非法/空段：必须带协议、合法域名（可带数字端口）与可选路径
      if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?(\/|$)/i.test(b) || seen[b]) return;
      seen[b] = 1;
      list.push(b);
    });
    this.baseList = list;
    this.base = list.length ? list[0] : "";
    this.baseKey = normBase(this.base);
    this.activeBase = this.base;
    // 站点级请求参数（不影响缓存 tag：同一 baseList 调大 timeout 仍复用缓存）
    this.timeout = intParam(pTimeout, BASE_TIMEOUT, PARAM_LIMITS.timeout[0], PARAM_LIMITS.timeout[1]);
    this.retry = intParam(pRetry, BASE_RETRY, PARAM_LIMITS.retry[0], PARAM_LIMITS.retry[1]);
    this.budget = intParam(pBudget, TOTAL_BUDGET, PARAM_LIMITS.budget[0], PARAM_LIMITS.budget[1]);
    this.searchTimeout = pSearchTimeout !== undefined ? intParam(pSearchTimeout, this.timeout, PARAM_LIMITS.timeout[0], PARAM_LIMITS.timeout[1]) : 0;
    // 单 base 保持原有 tag；多 base 用整条 baseList 生成独立 tag
    this.tag = list.length <= 1 ? strHash(this.baseKey) : strHash(list.join("|"));
  }

  _cacheKey(kind) {
    return "mc_" + this.tag + "_" + kind;
  }

  _cacheIndexKey() {
    return "mc_idx_" + this.tag;
  }

  async fetchJson(params, timeoutOverride) {
    const list = this.baseList && this.baseList.length ? this.baseList : (this.base ? [this.base] : []);
    if (!list.length) return null;
    // 实例级配置（init 未设置时回退全局默认）
    const reqTimeout = Number.isFinite(timeoutOverride) ? timeoutOverride : (Number.isFinite(this.timeout) ? this.timeout : BASE_TIMEOUT);
    const reqRetry = Number.isFinite(this.retry) ? this.retry : BASE_RETRY;
    const budget = Number.isFinite(this.budget) ? this.budget : TOTAL_BUDGET;
    // 从上次成功的 base 开始，失败时依次降级到后面的地址
    const start = Math.max(0, list.indexOf(this.activeBase));
    const wantClass = !!(params && params.ac === "list");
    const t0 = Date.now();
    for (let i = 0; i < list.length; i++) {
      // 总预算耗尽：直接放弃后续 base
      if (Date.now() - t0 >= budget) return null;
      const base = list[(start + i) % list.length];
      const url = apiUrl(base, params);
      if (!url) continue;
      const maxAttempts = 1 + reqRetry; // 非超时失败最多重试 reqRetry 次
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        let emptyData = false;
        let timedOut = false;
        // 剩余预算不足一个请求时不再发起
        const remain = budget - (Date.now() - t0);
        if (remain <= 0) return null;
        const timeout = Math.min(reqTimeout, remain);
        try {
          const r = await net.req(url, {headers: {"User-Agent": UA, "Accept": "application/json,*/*"}, timeout});
          // net.req 内部吞掉异常并返回 {error}：据此判定超时（不重试本 base）
          if (r && r.error && isTimeoutError(r.error)) { timedOut = true; break; }
          if (r && !r.error && Number(r.code) >= 200 && Number(r.code) < 300) {
            const text = String(r.content || "").trim();
            if (text && (text[0] === "{" || text[0] === "[")) {
              let j = null;
              try { j = JSON.parse(text); } catch (e) { j = null; }
              if (j && typeof j === "object") {
                // 解析成功但目标数据为空也视为失败，切下一个 base
                const arr = wantClass ? j.class : j.list;
                if (Array.isArray(arr) && arr.length > 0) {
                  this.activeBase = base;
                  return j;
                }
                emptyData = true;
              }
            }
          }
        } catch (e) {
          if (isTimeoutError(e)) timedOut = true;
        }
        // 超时：不重试本 base，立即切下一个
        if (timedOut) break;
        if (emptyData) break; // JSON 有效但为空：不再重试本 base，直接降级
      }
    }
    return null;
  }

  async homeContent(filter) {
    const key = this._cacheKey("home");
    const cached = cacheGet(key, CACHE_TTL);
    if (cached && Array.isArray(cached.class) && cached.class.length) return cached;
    const j = await this.fetchJson({ac: "list"});
    const rawClass = (j && j.class) || [];
    const classes = [];
    const seen = {};
    rawClass.forEach((c) => {
      if (!c) return;
      const id = String(c.type_id != null ? c.type_id : "");
      if (!id || seen[id]) return;
      seen[id] = 1;
      classes.push({type_id: id, type_name: String(c.type_name || ""), type_pid: c.type_pid != null ? c.type_pid : null});
    });
    // 扁平分类（无 type_pid）源：过滤掉空的顶层大类名称，避免点进去返回空列表
    const hasPid = classes.some((c) => c.type_pid != null && String(c.type_pid) !== "");
    let outClasses = classes;
    if (!hasPid) {
      const EMPTY_PARENT_NAMES = new Set(["电影", "电视剧", "连续剧", "综艺", "动漫"]);
      const filtered = classes.filter((c) => !EMPTY_PARENT_NAMES.has(String(c.type_name || "").trim()));
      // 边界：过滤后为空则回退保留原列表
      if (filtered.length) outClasses = filtered;
    }
    const outClass = outClasses.map((c) => ({type_id: c.type_id, type_name: c.type_name}));
    const out = {class: outClass, filters: {}};
    if (outClass.length) cacheSet(key, out, CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async homeVideoContent() {
    const key = this._cacheKey("homevid");
    const cached = cacheGet(key, CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    const j = await this.fetchJson({ac: "detail", pg: 1});
    let list = mapList(j);
    if (!list.length) {
      const j2 = await this.fetchJson({ac: "list"});
      list = mapList(j2);
    }
    const out = {list: list.slice(0, 60)};
    if (out.list.length) cacheSet(key, out, CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async categoryContent(tid, pg, filter, extend) {
    const page = parseInt(pg || "1", 10) || 1;
    const ek = sortedExtendKey(extend);
    const key = this._cacheKey("cat_" + String(tid || "") + "_" + page + "_" + (ek || "all"));
    const cached = cacheGet(key, CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    const params = {ac: "detail", t: String(tid || ""), pg: page};
    if (extend && typeof extend === "object") {
      ["area", "year", "class", "sort"].forEach((k) => {
        if (extend[k] !== undefined && extend[k] !== null && String(extend[k]).trim() !== "") params[k] = String(extend[k]).trim();
      });
    }
    const j = await this.fetchJson(params);
    const list = mapList(j);
    const total = Number(j && j.total) || list.length;
    const limit = Number(j && j.limit) || list.length || 20;
    const out = {
      page: Number(j && j.page) || page,
      pagecount: Math.max(1, Number(j && j.pagecount) || Math.ceil(total / limit)),
      limit,
      total,
      list,
    };
    if (list.length) cacheSet(key, out, CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async searchContent(key, quick, pg) {
    const keyword = String(key || "").trim();
    const page = parseInt(pg || "1", 10) || 1;
    if (!keyword) return {list: [], page};
    const ck = this._cacheKey("search_" + keyword + "_" + page);
    const cached = cacheGet(ck, CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) {
      // 兼容旧版未过滤缓存：命中后仍按标题过滤，全部无关时忽略缓存重新请求
      const fl = cached.list.filter((x) => x && titleMatchesKeyword(x.vod_name, keyword)).map((x) => Object.assign({}, x, {vod_name: cleanSearchTitle(x.vod_name)}));
      if (fl.length) {
        const hit = Object.assign({}, cached, {list: fl});
        delete hit.total;
        return hit;
      }
    }
    const j = await this.fetchJson({ac: "detail", wd: keyword, pg: page}, this.searchTimeout > 0 ? this.searchTimeout : undefined);
    const rawList = j && Array.isArray(j.list) ? j.list : [];
    const rawLimit = Number(j && j.limit) || rawList.length || 20;
    const list = rawList.map(mapSearchVod).filter((x) => x && x.vod_id && x.vod_name && titleMatchesKeyword(x.vod_name, keyword)).map((x) => Object.assign({}, x, {vod_name: cleanSearchTitle(x.vod_name)}));
    const pagecount = !list.length ? page : (rawList.length >= rawLimit ? page + 1 : page);
    const out = {list, page, pagecount, limit: rawLimit};
    if (list.length) cacheSet(ck, out, CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async detailContent(ids) {
    const id = String((ids && ids[0]) || "").trim();
    if (!id) return {list: []};
    const key = this._cacheKey("detail_" + id);
    const cached = cacheGet(key, DETAIL_CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    const j = await this.fetchJson({ac: "detail", ids: id});
    const list = mapList(j);
    if (!list.length) return {list: []};
    const out = {list: [list[0]]};
    cacheSet(key, out, DETAIL_CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async playerContent(flag, id) {
    const url = String(id || "").trim();
    if (!url) return {parse: 1, url: "", header: {}};
    if (isMediaUrl(url)) return {parse: 0, url, header: {"User-Agent": UA}};
    return {parse: 1, url, header: {"User-Agent": UA}};
  }
}

export const __maccmsInternals = {
  CACHE_TTL,
  DETAIL_CACHE_TTL,
  CACHE_MAX_KEYS,
  BASE_TIMEOUT,
  BASE_RETRY,
  TOTAL_BUDGET,
  PARAM_LIMITS,
  intParam,
  isTimeoutError,
  normBase,
  strHash,
  sortedExtendKey,
  cacheGet,
  cacheSet,
  cacheRemoveKey,
  cacheCleanupIndex,
};
