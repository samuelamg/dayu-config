import {Spider, net, joinUrl, local} from "catvod";
import "./lib/js/crypto-js.js";

const CJ = globalThis.CryptoJS;

const DEFAULT_BASE = "http://c.smys.top/";
const DEFAULT_BASE_HOST = "smtv";
const AUTH = "Basic c2hlbm1hOnNoZW5tYQ==";
const SIGN = "cjJ1cjJjclZVVGN3ZlNXSg==";
const CONST_C = "e2he2peIHGpjsFJW";
const CONST_D = "9DAWg7IYUXIZw00245EXNwIDAQABsdEOe2he2peIHGpjsFJW";
const OS = "30";
const API_UA = "okhttp/3.10.0";
const PLAY_UA = "okhttp/3.10.0";
const CACHE_TTL = 5 * 60 * 1000;
const REQ_TIMEOUT = 12000;

const TYPE_LABEL = {
  LIVE: "直播",
  TVPLAY: "剧集",
  MOVIE: "电影",
  COMIC: "动漫",
  MOVIE_ZB: "少儿",
  TVSHOW: "综艺",
  JILUPIAN: "纪录片",
  "外据": "外剧",
  DUANJU: "短剧",
};

const WEB_LINE_TYPES = {
  jinpai: 1,
  qq: 1,
  qiyi: 1,
  bilibili: 1,
  mgtv: 1,
  youku: 1,
  letv: 1,
  sohu: 1,
  pptv: 1,
  wasu: 1,
  funshion: 1,
};

const FILTER_KEYS = ["sort", "area", "type", "year"];
const SORT_OPTIONS = [
  {n: "全部", v: ""},
  {n: "热度优先", v: "Hotdesc"},
  {n: "评分最高", v: "scoredesc"},
  {n: "最近更新", v: "updatedesc"},
];

function utf8Encode(str) {
  const s = String(str == null ? "" : str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const c2 = s.charCodeAt(++i);
      const cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(out);
}

function utf8Decode(bytes) {
  let out = "";
  let i = 0;
  const len = bytes.length;
  while (i < len) {
    let c = bytes[i++];
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if (c >= 0xc0 && c < 0xe0 && i < len) {
      const c2 = bytes[i++];
      out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
    } else if (c >= 0xe0 && c < 0xf0 && i + 1 < len) {
      const c2 = bytes[i++];
      const c3 = bytes[i++];
      out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
    } else if (c >= 0xf0 && i + 2 < len) {
      const c2 = bytes[i++];
      const c3 = bytes[i++];
      const c4 = bytes[i++];
      let cp = ((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f);
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    } else {
      out += "\ufffd";
    }
  }
  return out;
}

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const h = bytes[i].toString(16);
    out += h.length === 1 ? "0" + h : h;
  }
  return out;
}

function base64ToBytes(text) {
  let s = String(text == null ? "" : text).replace(/\s+/g, "");
  s = s.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  s = s.replace(/=+$/, "");
  while (s.length % 4 !== 0) s += "=";
  const wa = CJ.enc.Base64.parse(s);
  const len = wa.sigBytes;
  const out = new Uint8Array(len);
  const words = wa.words;
  for (let i = 0; i < len; i++) {
    out[i] = (words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff;
  }
  return out;
}

function rc4(keyBytes, dataBytes) {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;
  let j = 0;
  const klen = keyBytes.length || 1;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + keyBytes[i % klen]) & 255;
    const t = S[i];
    S[i] = S[j];
    S[j] = t;
  }
  const out = new Uint8Array(dataBytes.length);
  let i = 0;
  j = 0;
  for (let k = 0; k < dataBytes.length; k++) {
    i = (i + 1) & 255;
    j = (j + S[i]) & 255;
    const t = S[i];
    S[i] = S[j];
    S[j] = t;
    out[k] = dataBytes[k] ^ S[(S[i] + S[j]) & 255];
  }
  return out;
}

function md5Hex(str) {
  return CJ.MD5(CJ.enc.Utf8.parse(String(str))).toString(CJ.enc.Hex);
}

let DATA_PARAM_CACHE = "";
function dataParam() {
  if (DATA_PARAM_CACHE) return DATA_PARAM_CACHE;
  const key = CJ.enc.Utf8.parse(md5Hex(CONST_C));
  const iv = CJ.enc.Utf8.parse(CONST_C);
  const msg = CJ.enc.Utf8.parse(md5Hex(CONST_D));
  const enc = CJ.AES.encrypt(msg, key, {iv: iv, mode: CJ.mode.CBC, padding: CJ.pad.Pkcs7});
  DATA_PARAM_CACHE = enc.ciphertext.toString(CJ.enc.Base64);
  return DATA_PARAM_CACHE;
}

let RESP_KEY_CACHE = null;
function respKey() {
  if (!RESP_KEY_CACHE) RESP_KEY_CACHE = utf8Encode(md5Hex(CONST_D));
  return RESP_KEY_CACHE;
}

function timeKeyParam(timeStr) {
  const b = utf8Encode(timeStr);
  return bytesToHex(rc4(b, b));
}

function decryptResponse(text) {
  if (text == null) return null;
  const s = String(text).replace(/^\uFEFF/, "").trim();
  if (!s) return null;
  if (s.charAt(0) === "{" || s.charAt(0) === "[") {
    try {
      return JSON.parse(s);
    } catch (e) {
      // 继续尝试解密
    }
  }
  try {
    const raw = base64ToBytes(s);
    const plain = utf8Decode(rc4(respKey(), raw)).trim();
    if (!plain) return null;
    return JSON.parse(plain);
  } catch (e) {
    return null;
  }
}

function strHash(s) {
  let h = 5381;
  const str = String(s || "");
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

function cacheGet(key) {
  try {
    if (typeof local === "undefined" || !local || typeof local.get !== "function") return null;
    const raw = local.get(key);
    if (raw == null) return null;
    const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!obj || typeof obj !== "object") return null;
    if (typeof obj.t !== "number" || !Object.prototype.hasOwnProperty.call(obj, "d")) return null;
    const age = Date.now() - obj.t;
    if (!(age >= 0 && age <= CACHE_TTL)) return null;
    return obj.d;
  } catch (e) {
    return null;
  }
}

function cacheSet(key, data) {
  try {
    if (typeof local === "undefined" || !local || typeof local.set !== "function") return;
    local.set(key, JSON.stringify({t: Date.now(), d: data}));
  } catch (e) {
    // 缓存异常忽略
  }
}

function mapVod(o) {
  if (!o || typeof o !== "object") return null;
  const rawId = o.vod_id != null ? o.vod_id : (o.id != null ? o.id : "");
  if (rawId === "" || rawId == null) return null;
  const name = o.title != null ? o.title : (o.vod_name != null ? o.vod_name : "");
  if (name === "" || name == null) return null;
  const typeKey = String(o.type || "").toUpperCase();
  const remarks = o.state != null && String(o.state).trim() !== "" ? String(o.state) : (o.score != null ? String(o.score) : (o.vod_remarks != null ? String(o.vod_remarks) : ""));
  return {
    vod_id: String(rawId),
    vod_name: String(name),
    vod_pic: String(o.pic != null ? o.pic : (o.vod_pic != null ? o.vod_pic : "")),
    vod_remarks: remarks,
    type_name: TYPE_LABEL[String(o.type || "")] || TYPE_LABEL[typeKey] || String(o.type || ""),
  };
}

function normalizeValues(values) {
  const out = [];
  const seen = {};
  const arr = Array.isArray(values) ? values : [];
  for (let i = 0; i < arr.length; i++) {
    const raw = arr[i];
    if (raw == null) continue;
    const s = String(raw).trim();
    if (!s || s === "全部") continue;
    if (seen[s]) continue;
    seen[s] = 1;
    out.push({n: s, v: s});
  }
  return out;
}

function buildFilterGroups(flitter) {
  const groups = [];
  const seenFields = {};
  const arr = Array.isArray(flitter) ? flitter : [];
  for (let i = 0; i < arr.length; i++) {
    const f = arr[i];
    if (!f || typeof f !== "object") continue;
    const key = String(f.field || "").trim();
    if (!key || seenFields[key]) continue;
    const vals = normalizeValues(f.values);
    if (!vals.length) continue;
    seenFields[key] = 1;
    groups.push({
      key: key,
      name: String(f.name || key),
      value: [{n: "全部", v: ""}].concat(vals),
    });
  }
  groups.push({key: "sort", name: "排序", value: SORT_OPTIONS.slice()});
  return groups;
}

function buildFilterQuery(extend) {
  if (!extend || typeof extend !== "object") return "";
  const parts = [];
  for (let i = 0; i < FILTER_KEYS.length; i++) {
    const k = FILTER_KEYS[i];
    let v = extend[k];
    if (v === undefined || v === null) continue;
    v = String(v).trim();
    if (!v || v === "全部") continue;
    parts.push(k + "=" + encodeURIComponent(v));
  }
  return parts.join("&");
}

function isMediaUrl(url) {
  if (typeof url !== "string") return false;
  const s = url.trim();
  if (!/^https?:\/\//i.test(s)) return false;
  const clean = s.split("#")[0].split("?")[0];
  return /\.(m3u8|mp4|flv|m4v|mkv|mov|ts)$/i.test(clean);
}

function lineRank(type) {
  const t = String(type || "").toLowerCase();
  if (t.indexOf("xigua") !== -1) return 0;
  if (t === "lzm3u8" || t === "ffm3u8") return 2;
  if (t.indexOf("m3u8") !== -1) return 1;
  if (t.indexOf("mp4") !== -1) return 3;
  return 4;
}

function sanitizeEpName(name) {
  const s = String(name == null ? "" : name).replace(/[$#]/g, " ").trim();
  return s || "播放";
}

function pickDirectLines(videoList) {
  const groups = [];
  const arr = Array.isArray(videoList) ? videoList : [];
  for (let idx = 0; idx < arr.length; idx++) {
    const g = arr[idx];
    if (!g || typeof g !== "object") continue;
    const type = String(g.type || "").trim();
    const lower = type.toLowerCase();
    if (WEB_LINE_TYPES[lower]) continue;
    const items = Array.isArray(g.list) ? g.list : (Array.isArray(g.urls) ? g.urls : []);
    const eps = [];
    for (let i = 0; i < items.length; i++) {
      const ep = items[i];
      if (!ep) continue;
      const u = String(ep.url != null ? ep.url : (ep.link != null ? ep.link : "")).trim();
      if (!isMediaUrl(u)) continue;
      const nm = sanitizeEpName(ep.title != null ? ep.title : (ep.name != null ? ep.name : String(eps.length + 1)));
      eps.push(nm + "$" + u);
    }
    if (!eps.length) continue;
    groups.push({
      type: type || ("line" + idx),
      rank: lineRank(type),
      idx: idx,
      eps: eps,
    });
  }
  groups.sort((a, b) => (a.rank - b.rank) || (a.idx - b.idx));
  return groups;
}

export default class SmysSpider extends Spider {
  constructor() {
    super();
    this.base = DEFAULT_BASE;
    this.baseHost = DEFAULT_BASE_HOST;
    this.tag = strHash(this.base + "|" + this.baseHost);
  }

  init(ext) {
    let e = ext;
    if (e && typeof e === "object" && e.ext !== undefined && e.base === undefined && e.base_host === undefined && e.baseHost === undefined) {
      e = e.ext;
    }
    let base = DEFAULT_BASE;
    let host = DEFAULT_BASE_HOST;
    if (typeof e === "string") {
      const s = e.trim();
      if (/^https?:\/\//i.test(s)) base = s;
    } else if (e && typeof e === "object") {
      const b = e.base || e.api || e.url;
      if (typeof b === "string" && /^https?:\/\//i.test(b.trim())) base = b.trim();
      const h = e.base_host || e.baseHost || e.host_name || e.hostName;
      if (typeof h === "string" && h.trim()) host = h.trim().replace(/^\/+|\/+$/g, "");
    }
    base = base.trim().replace(/\/+$/, "") + "/";
    this.base = base;
    this.baseHost = host;
    this.tag = strHash(this.base + "|" + this.baseHost);
  }

  async _request(path, withData) {
    const t = String(Math.floor(Date.now() / 1000));
    const parts = [];
    if (withData !== false) {
      parts.push("data=" + encodeURIComponent(dataParam()));
      parts.push("sign=" + encodeURIComponent(SIGN));
    }
    parts.push("time=" + t);
    parts.push("key=" + timeKeyParam(t));
    parts.push("os=" + OS);
    const url = this.base + "api.php/" + this.baseHost + "/" + path;
    let res = null;
    try {
      res = await net.req(url, {
        method: "post",
        headers: {
          "Authorization": AUTH,
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": API_UA,
        },
        body: parts.join("&"),
        timeout: REQ_TIMEOUT,
      });
    } catch (e) {
      return null;
    }
    if (!res || res.content == null || res.content === "") return null;
    const code = res.code;
    if (code !== undefined && code !== null && code !== "" && Number(code) !== 200) {
      return null;
    }
    return decryptResponse(res.content);
  }

  async _fetchFlitter(cls) {
    const j = await this._request("vod/?&ac=flitter&class=" + encodeURIComponent(cls), true);
    if (!j || typeof j !== "object" || !Array.isArray(j.flitter)) return [];
    return j.flitter;
  }

  async _listPage(cls, page, queryStr) {
    const path = "vod/?ac=list&class=" + encodeURIComponent(cls) + "&page=" + page + (queryStr ? "&" + queryStr : "");
    const j = await this._request(path, true);
    if (!j || typeof j !== "object") return null;
    if (j.code != null && Number(j.code) !== 200) return null;
    const rawList = Array.isArray(j.data) ? j.data : (Array.isArray(j.list) ? j.list : []);
    const list = [];
    const fallbackType = TYPE_LABEL[String(cls || "").toUpperCase()] || TYPE_LABEL[String(cls || "")] || "";
    for (let i = 0; i < rawList.length; i++) {
      const v = mapVod(rawList[i]);
      if (!v) continue;
      if (!v.type_name && fallbackType) v.type_name = fallbackType;
      list.push(v);
    }
    const total = Number(j.videonum != null ? j.videonum : (j.total != null ? j.total : 0)) || 0;
    let pagecount = Number(j.totalpage != null ? j.totalpage : (j.pagecount != null ? j.pagecount : 0)) || 0;
    if (!pagecount && list.length) {
      pagecount = total > 0 ? Math.ceil(total / list.length) : page;
      if (pagecount < page) pagecount = page;
    }
    return {list: list, page: page, pagecount: pagecount, total: total, limit: list.length};
  }

  async homeContent(filter) {
    const key = "smys_home_" + this.tag;
    const cached = cacheGet(key);
    if (cached && Array.isArray(cached.class) && cached.class.length) return cached;

    const raw = await this._request("Category", false);
    const arr = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.data) ? raw.data : []);
    const classes = [];
    const seen = {};
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item || typeof item !== "object") continue;
      const en = String(item.type_en || "").trim();
      if (!en) continue;
      const up = en.toUpperCase();
      if (up === "LIVE" || up === "USER" || up === "EMPOWER") continue;
      if (item.type_status === 0 || item.type_status === "0") continue;
      const tid = en.toLowerCase();
      if (seen[tid]) continue;
      seen[tid] = 1;
      classes.push({type_id: tid, type_name: String(item.type_name || TYPE_LABEL[up] || en)});
    }
    if (!classes.length) return {class: [], filters: {}};

    const filters = {};
    try {
      const flitters = await Promise.all(classes.map((c) => this._fetchFlitter(c.type_id).catch(() => [])));
      for (let i = 0; i < classes.length; i++) {
        filters[classes[i].type_id] = buildFilterGroups(flitters[i]);
      }
    } catch (e) {
      for (let i = 0; i < classes.length; i++) filters[classes[i].type_id] = buildFilterGroups([]);
    }
    const out = {class: classes, filters: filters};
    cacheSet(key, out);
    return out;
  }

  async homeVideoContent() {
    const key = "smys_homevod_" + this.tag;
    const cached = cacheGet(key);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;

    const classes = ["movie", "tvplay", "duanju"];
    const results = await Promise.all(classes.map((c) => this.categoryContent(c, "1", false, {}).catch(() => null)));
    const seen = {};
    const list = [];
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (!r || !Array.isArray(r.list)) continue;
      for (let j = 0; j < r.list.length; j++) {
        const item = r.list[j];
        if (!item || !item.vod_id || seen[item.vod_id]) continue;
        seen[item.vod_id] = 1;
        list.push(item);
      }
    }
    const out = {list: list};
    if (list.length) cacheSet(key, out);
    return out;
  }

  async categoryContent(tid, pg, filter, extend) {
    const cls = String(tid == null ? "" : tid).trim().toLowerCase();
    const page = Math.max(1, parseInt(pg, 10) || 1);
    const query = buildFilterQuery(extend);
    const key = "smys_cat_" + this.tag + "_" + encodeURIComponent(cls) + "_" + page + "_" + (query || "all");
    const cached = cacheGet(key);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    if (!cls) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};

    const res = await this._listPage(cls, page, query).catch(() => null);
    if (!res) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};
    if (res.list.length) cacheSet(key, res);
    return res;
  }

  async searchContent(key, quick, pg) {
    const kw = key == null ? "" : String(key).trim();
    const page = Math.max(1, parseInt(pg, 10) || 1);
    if (!kw) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};

    const path = "vod/?ac=list&zm=" + encodeURIComponent(kw) + "&page=" + page;
    const j = await this._request(path, true).catch(() => null);
    if (!j || typeof j !== "object") return {list: [], page: page, pagecount: 0, total: 0, limit: 0};
    if (j.code != null && Number(j.code) !== 200) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};
    const rawList = Array.isArray(j.data) ? j.data : (Array.isArray(j.list) ? j.list : []);
    const list = [];
    for (let i = 0; i < rawList.length; i++) {
      const v = mapVod(rawList[i]);
      if (v) list.push(v);
    }
    return {
      list: list,
      page: page,
      pagecount: Number(j.totalpage != null ? j.totalpage : 0) || 0,
      total: Number(j.videonum != null ? j.videonum : 0) || 0,
      limit: list.length,
    };
  }

  async detailContent(ids) {
    let id = Array.isArray(ids) ? ids[0] : ids;
    id = id == null ? "" : String(id).trim();
    if (!id) return {list: []};
    const key = "smys_detail_" + this.tag + "_" + encodeURIComponent(id);
    const cached = cacheGet(key);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;

    const j = await this._request("vod/?ac=detail&ids=" + encodeURIComponent(id), true).catch(() => null);
    if (!j || typeof j !== "object") return {list: []};
    if (Array.isArray(j)) {
      if (!j.length) return {list: []};
      return this._detailFrom(j[0], id, key);
    }
    if (j.code != null && Number(j.code) !== 200) return {list: []};
    let d = j;
    if (d.title == null && d.vod_name == null && d.data && typeof d.data === "object") {
      d = Array.isArray(d.data) ? d.data[0] : d.data;
      if (!d) return {list: []};
    }
    return this._detailFrom(d, id, key);
  }

  _detailFrom(d, id, cacheKey) {
    if (!d || typeof d !== "object") return {list: []};
    const name = d.title != null ? d.title : (d.vod_name != null ? d.vod_name : "");
    if (name === "" || name == null) return {list: []};

    const groups = pickDirectLines(d.video_list);
    const froms = [];
    const plays = [];
    const seenFlags = {};
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      let flag = g.type;
      const n = (seenFlags[flag] || 0) + 1;
      seenFlags[flag] = n;
      if (n > 1) flag = flag + "_" + n;
      froms.push(flag);
      plays.push(g.eps.join("#"));
    }

    const area = Array.isArray(d.area) ? d.area.join("/") : (d.area != null ? String(d.area) : "");
    const actor = Array.isArray(d.actor) ? d.actor.join("/") : (d.actor != null ? String(d.actor) : "");
    const director = Array.isArray(d.director) ? d.director.join("/") : (d.director != null ? String(d.director) : "");
    const cat = d.category_access && typeof d.category_access === "object" ? d.category_access : {};
    const typeName = cat.type_name ? String(cat.type_name) : (TYPE_LABEL[String(d.rank_type || "").toUpperCase()] || TYPE_LABEL[String(d.type || "").toUpperCase()] || "");
    const vod = {
      vod_id: String(d.id != null ? d.id : id),
      vod_name: String(name),
      vod_pic: String(d.img_url != null ? d.img_url : (d.pic != null ? d.pic : "")),
      type_name: typeName,
      vod_year: String(d.pubtime != null ? d.pubtime : ""),
      vod_area: area,
      vod_actor: actor,
      vod_director: director,
      vod_remarks: String(d.trunk != null ? d.trunk : ""),
      vod_content: String(d.intro != null ? d.intro : ""),
      vod_play_from: froms.join("$$$"),
      vod_play_url: plays.join("$$$"),
    };
    const out = {list: [vod]};
    if (vod.vod_name) cacheSet(cacheKey, out);
    return out;
  }

  async playerContent(flag, id, vipFlags) {
    let url = id == null ? "" : String(id).trim();
    if (!url) return {parse: 1, url: "", header: {}};
    if (isMediaUrl(url)) {
      return {parse: 0, url: url, header: {"User-Agent": PLAY_UA}};
    }
    return {parse: 1, url: url, header: {}};
  }
}
