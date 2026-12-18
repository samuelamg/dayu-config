// 瓜子影视（新版 H5 API）catvod JS spider
// 逆向来源：gz360.tv Nuxt bundle；AES-128-CBC key/iv 同 Gz360；请求 hex 密文放 JSON {params}，响应 data 为 hex 密文
import "./lib/js/crypto-js.js";

const HOST = "https://haiwaiapi.1fc8ab0.com";
const KEY = CryptoJS.enc.Utf8.parse("181cc88340ae5b2b");
const IV = CryptoJS.enc.Utf8.parse("4423d1e2773476ce");
const UA = "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";

const CATS = [
  {type_id: "1", type_name: "热门推荐"},
  {type_id: "3", type_name: "电影"},
  {type_id: "4", type_name: "连续剧"},
  {type_id: "5", type_name: "动漫"},
  {type_id: "6", type_name: "综艺"},
];

function aesEnc(obj) {
  const text = JSON.stringify(obj);
  return CryptoJS.AES.encrypt(text, KEY, {iv: IV, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7})
    .ciphertext.toString(CryptoJS.enc.Hex);
}

function aesDec(hex) {
  const out = CryptoJS.AES.decrypt({ciphertext: CryptoJS.enc.Hex.parse(hex)}, KEY, {iv: IV, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7});
  return out.toString(CryptoJS.enc.Utf8);
}

async function post(path, obj) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await req(HOST + path, {
      method: "post",
      body: JSON.stringify({params: aesEnc(obj)}),
      headers: {"User-Agent": UA, "Content-Type": "application/json"},
      timeout: 15000,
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
const cacheMem = {};

function cacheGet(key) {
  try {
    if (typeof local !== "undefined") {
      const v = local.get(key);
      if (v && v.t && Date.now() - v.t < CACHE_TTL) return v.d;
    }
  } catch (e) {}
  const m = cacheMem[key];
  if (m && Date.now() - m.t < CACHE_TTL) return m.d;
  return null;
}

function cacheSet(key, d) {
  const v = {t: Date.now(), d};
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

export function __jsEvalReturn() {
  return {
    async init(ext) {},
    async home(filter) {
      return JSON.stringify({class: CATS});
    },
    async homeVod() {
      const cached = cacheGet("g_home");
      if (cached) return cached;
      const r = await post("/H5/Category/GetChoiceList", {pid: "1", pageSize: 24, page: 1});
      const list = (r && r.list || []).map(vod);
      const out = JSON.stringify({list});
      if (list.length) cacheSet("g_home", out);
      return out;
    },
    async category(tid, pg) {
      const page = parseInt(pg || "1") || 1;
      const ck = "g_cat_" + tid + "_" + page;
      const cached = cacheGet(ck);
      if (cached) return cached;
      const r = await post("/H5/Category/GetChoiceList", {pid: String(tid), pageSize: 24, page});
      const list = (r && r.list || []).map(vod);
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
      if (cached) return cached;
      // gz360.tv Nuxt 移动端搜索页实际调用；/H5/Search/GetList 已废弃（不存在的路由）
      const r = await post("/H5/Search/GetConditionList", {
        tid: 0, area: 0, year: 0, sort: "d_id",
        keywords: key, page, pageSize: SEARCH_PAGE_SIZE,
      });
      const list = (r && Array.isArray(r.list) ? r.list : []).map(searchVod);
      const total = r && r.total ? Number(r.total) : list.length;
      const out = JSON.stringify({
        page,
        pagecount: Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE)),
        limit: SEARCH_PAGE_SIZE,
        total,
        list,
      });
      if (list.length) cacheSet(ck, out);
      return out;
    },
    async detail(id) {
      const ck = "g_detail_" + id;
      const cached = cacheGet(ck);
      if (cached) return cached;
      const [info, pl] = await Promise.all([
        post("/H5/Resource/GetVodInfo", {vod_id: String(id)}),
        post("/H5/Resource/GetOnePlayList", {vod_id: String(id), pageSize: 10000, page: 1}),
      ]);
      const vi = (info && info.vodInfo) || {};
      const urls = (pl && pl.urls) || [];
      const playUrl = urls.map(u => (u.name || "正片") + "$" + u.url).join("#");
      const v = {
        vod_id: String(id),
        vod_name: vi.vod_name || "",
        vod_pic: vi.pic || "",
        vod_year: vi.vod_year || "",
        vod_area: vi.vod_area || "",
        vod_actor: vi.vod_actor || "",
        vod_director: vi.vod_director || "",
        vod_content: vi.vod_use_content || "",
        vod_play_from: "瓜子",
        vod_play_url: playUrl,
      };
      const out = JSON.stringify({list: [v]});
      if (v.vod_name || playUrl) cacheSet(ck, out);
      return out;
    },
    async play(flag, id, flags) {
      return JSON.stringify({parse: 0, url: id, header: {"User-Agent": UA, "Referer": "https://gz360.tv/"}});
    },
  };
}
