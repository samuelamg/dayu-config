import {Spider, net, joinUrl, local} from "catvod";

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
const HOME_CACHE_TTL = 10 * 60 * 1000;
const DETAIL_CACHE_TTL = 30 * 60 * 1000;
const FILTER_CACHE_TTL = 24 * 60 * 60 * 1000;
const CACHE_MAX_KEYS = 200;
const REQ_TIMEOUT = 12000;
const SEARCH_TIMEOUT = 5500;
// 统一搜索标题规范化：去掉 HTML 标签/实体、空白与中英文标点后小写比较
function normSearchText(s) {
  return String(s || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&[a-z#0-9]+;/gi, "")
    .replace(/[\s\u3000\-_:：·•！!？?（）()【】\[\]《》<>〈〉「」『』"'“”‘’，,。.、|｜~～\/\\—…&#＃]/g, "")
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

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_MAP = (function () {
  const m = {};
  for (let i = 0; i < B64_CHARS.length; i++) m[B64_CHARS.charAt(i)] = i;
  return m;
})();

function bytesToBase64(bytes) {
  let out = "";
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;
    out += B64_CHARS.charAt(b0 >> 2) + B64_CHARS.charAt(((b0 & 3) << 4) | (b1 >> 4));
    out += i + 1 < len ? B64_CHARS.charAt(((b1 & 15) << 2) | (b2 >> 6)) : "=";
    out += i + 2 < len ? B64_CHARS.charAt(b2 & 63) : "=";
  }
  return out;
}

function base64ToBytes(text) {
  let s = String(text == null ? "" : text).replace(/\s+/g, "");
  s = s.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
  const out = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charAt(i);
    if (ch === "=") break;
    const v = B64_MAP[ch];
    if (v === undefined) continue;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
      acc &= (1 << bits) - 1;
    }
  }
  return new Uint8Array(out);
}

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const MD5_K = [
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
];

function md5Bytes(bytes) {
  const len = bytes.length;
  const withPad = (((len + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(withPad);
  buf.set(bytes);
  buf[len] = 0x80;
  const bitLenLo = (len << 3) >>> 0;
  const bitLenHi = Math.floor(len / 0x20000000) >>> 0;
  buf[withPad - 8] = bitLenLo & 255;
  buf[withPad - 7] = (bitLenLo >>> 8) & 255;
  buf[withPad - 6] = (bitLenLo >>> 16) & 255;
  buf[withPad - 5] = (bitLenLo >>> 24) & 255;
  buf[withPad - 4] = bitLenHi & 255;
  buf[withPad - 3] = (bitLenHi >>> 8) & 255;
  buf[withPad - 2] = (bitLenHi >>> 16) & 255;
  buf[withPad - 1] = (bitLenHi >>> 24) & 255;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Uint32Array(16);
  for (let off = 0; off < withPad; off += 64) {
    for (let i = 0; i < 16; i++) {
      const p = off + i * 4;
      M[i] = (buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16) | (buf[p + 3] << 24)) >>> 0;
    }
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const tmp = d;
      d = c;
      c = b;
      const x = (a + f + MD5_K[i] + M[g]) >>> 0;
      const sh = MD5_S[i];
      b = (b + ((x << sh) | (x >>> (32 - sh)))) >>> 0;
      a = tmp;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }
  const out = new Uint8Array(16);
  const vals = [a0, b0, c0, d0];
  for (let i = 0; i < 4; i++) {
    const v = vals[i];
    out[i * 4] = v & 255;
    out[i * 4 + 1] = (v >>> 8) & 255;
    out[i * 4 + 2] = (v >>> 16) & 255;
    out[i * 4 + 3] = (v >>> 24) & 255;
  }
  return out;
}

const AES_SBOX = (function () {
  const sbox = new Uint8Array(256);
  let p = 1, q = 1;
  do {
    p = p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0);
    q ^= q << 1;
    q ^= q << 2;
    q ^= q << 4;
    q &= 0xff;
    if (q & 0x80) q ^= 0x09;
    const x = q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4));
    sbox[p] = (x ^ 0x63) & 0xff;
  } while (p !== 1);
  sbox[0] = 0x63;
  return sbox;
})();

function aesXtime(a) {
  return ((a << 1) ^ (a & 0x80 ? 0x1b : 0)) & 0xff;
}

function aesExpandKey(key) {
  const Nk = 8;
  const Nr = 14;
  const w = new Uint8Array(16 * (Nr + 1));
  w.set(key);
  const Rcon = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54];
  for (let i = Nk; i < 4 * (Nr + 1); i++) {
    let t0 = w[(i - 1) * 4], t1 = w[(i - 1) * 4 + 1], t2 = w[(i - 1) * 4 + 2], t3 = w[(i - 1) * 4 + 3];
    if (i % Nk === 0) {
      const tmp = t0;
      t0 = AES_SBOX[t1] ^ Rcon[i / Nk];
      t1 = AES_SBOX[t2];
      t2 = AES_SBOX[t3];
      t3 = AES_SBOX[tmp];
    } else if (i % Nk === 4) {
      t0 = AES_SBOX[t0];
      t1 = AES_SBOX[t1];
      t2 = AES_SBOX[t2];
      t3 = AES_SBOX[t3];
    }
    w[i * 4] = w[(i - Nk) * 4] ^ t0;
    w[i * 4 + 1] = w[(i - Nk) * 4 + 1] ^ t1;
    w[i * 4 + 2] = w[(i - Nk) * 4 + 2] ^ t2;
    w[i * 4 + 3] = w[(i - Nk) * 4 + 3] ^ t3;
  }
  return w;
}

function aesEncryptBlock(w, block) {
  const s = new Uint8Array(block);
  for (let i = 0; i < 16; i++) s[i] ^= w[i];
  for (let round = 1; round <= 14; round++) {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
    let t;
    t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
    if (round !== 14) {
      for (let c = 0; c < 4; c++) {
        const i = c * 4;
        const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        const t0 = aesXtime(a0), t1 = aesXtime(a1), t2 = aesXtime(a2), t3 = aesXtime(a3);
        s[i] = t0 ^ t1 ^ a1 ^ a2 ^ a3;
        s[i + 1] = a0 ^ t1 ^ t2 ^ a2 ^ a3;
        s[i + 2] = a0 ^ a1 ^ t2 ^ t3 ^ a3;
        s[i + 3] = t0 ^ a0 ^ a1 ^ a2 ^ t3;
      }
    }
    const rk = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= w[rk + i];
  }
  return s;
}

function aesCbcEncryptBase64(keyBytes, ivBytes, plainBytes) {
  if (!keyBytes || keyBytes.length !== 32 || !ivBytes || ivBytes.length !== 16) return "";
  const w = aesExpandKey(keyBytes);
  const padLen = 16 - (plainBytes.length % 16);
  const total = plainBytes.length + padLen;
  const padded = new Uint8Array(total);
  padded.set(plainBytes);
  for (let i = plainBytes.length; i < total; i++) padded[i] = padLen;
  const out = new Uint8Array(total);
  let prev = new Uint8Array(ivBytes);
  for (let off = 0; off < total; off += 16) {
    const blk = new Uint8Array(16);
    for (let i = 0; i < 16; i++) blk[i] = padded[off + i] ^ prev[i];
    const enc = aesEncryptBlock(w, blk);
    out.set(enc, off);
    prev = enc;
  }
  return bytesToBase64(out);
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
  return bytesToHex(md5Bytes(utf8Encode(String(str))));
}

let DATA_PARAM_CACHE = "";
function dataParam() {
  if (DATA_PARAM_CACHE) return DATA_PARAM_CACHE;
  const key = utf8Encode(md5Hex(CONST_C));
  const iv = utf8Encode(CONST_C);
  const msg = utf8Encode(md5Hex(CONST_D));
  DATA_PARAM_CACHE = aesCbcEncryptBase64(key, iv, msg);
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
    if (typeof key !== "string" || key.indexOf("smys_") !== 0) return;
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
      if (k === idxKey || k.indexOf("smys_") !== 0) {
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
    if (typeof key !== "string" || key.indexOf("smys_") !== 0) return;
    const now = Date.now();
    const life = typeof ttl === "number" && ttl > 0 ? ttl : CACHE_TTL;
    local.set(key, JSON.stringify({t: now, d: data, ttl: life}));
    if (typeof idxKey !== "string" || idxKey.indexOf("smys_") !== 0) return;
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
  // 实测起播（m3u8 + 首分片 TTFB）：xigua 最快，其次 lz，再次 ff；其它 m3u8/mp4 后置，避免新慢线插队
  if (t.indexOf("xigua") !== -1) return 0;
  if (t === "lzm3u8" || t.indexOf("lz") === 0) return 1;
  if (t === "ffm3u8") return 2;
  if (t.indexOf("m3u8") !== -1) return 3;
  if (t.indexOf("mp4") !== -1) return 4;
  return 5;
}

function sanitizeEpName(name) {
  const s = String(name == null ? "" : name).replace(/[$#]/g, " ").trim();
  return s || "播放";
}

function pickDirectLines(videoList) {
  const groups = [];
  const seen = {};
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
    const gtype = type || ("line" + idx);
    const dk = gtype.toLowerCase() + "|" + eps.join("#");
    if (seen[dk]) continue;
    seen[dk] = 1;
    groups.push({
      type: gtype,
      rank: lineRank(type),
      idx: idx,
      eps: eps,
    });
  }
  groups.sort((a, b) => (a.rank - b.rank) || (a.idx - b.idx));
  return groups;
}

// 无直链时的网页线路回退：把 jinpai/qq/qiyi 等网页线路组映射为播放线路，
// 每集地址为可被 playerContent 识别为 parse:1 的页面 URL（忽略非 http 的占位值如 co_xxx）
function pickWebLines(videoList) {
  const groups = [];
  const seen = {};
  const arr = Array.isArray(videoList) ? videoList : [];
  for (let idx = 0; idx < arr.length; idx++) {
    const g = arr[idx];
    if (!g || typeof g !== "object") continue;
    const type = String(g.type || "").trim();
    const lower = type.toLowerCase();
    if (!WEB_LINE_TYPES[lower]) continue;
    const items = Array.isArray(g.list) ? g.list : (Array.isArray(g.urls) ? g.urls : []);
    const eps = [];
    for (let i = 0; i < items.length; i++) {
      const ep = items[i];
      if (!ep) continue;
      const u = String(ep.url != null ? ep.url : (ep.link != null ? ep.link : "")).trim();
      if (!/^https?:\/\//i.test(u)) continue;
      const nm = sanitizeEpName(ep.title != null ? ep.title : (ep.name != null ? ep.name : String(eps.length + 1)));
      eps.push(nm + "$" + u);
    }
    if (!eps.length) continue;
    const gtype = type || ("web" + idx);
    const dk = gtype.toLowerCase() + "|" + eps.join("#");
    if (seen[dk]) continue;
    seen[dk] = 1;
    groups.push({
      type: gtype,
      idx: idx,
      eps: eps,
    });
  }
  return groups;
}

// 保留全部线路（含网页线路与 APP 私有 token 线路），供扩展源按原样交给自定义解析器
function pickAllLines(videoList) {
  const groups = [];
  const seen = {};
  const arr = Array.isArray(videoList) ? videoList : [];
  for (let idx = 0; idx < arr.length; idx++) {
    const g = arr[idx];
    if (!g || typeof g !== "object") continue;
    const type = String(g.type || "").trim();
    const items = Array.isArray(g.list) ? g.list : (Array.isArray(g.urls) ? g.urls : []);
    const eps = [];
    for (let i = 0; i < items.length; i++) {
      const ep = items[i];
      if (!ep) continue;
      const u = String(ep.url != null ? ep.url : (ep.link != null ? ep.link : "")).trim();
      if (!u) continue;
      const nm = sanitizeEpName(ep.title != null ? ep.title : (ep.name != null ? ep.name : String(eps.length + 1)));
      eps.push(nm + "$" + u);
    }
    if (!eps.length) continue;
    const gtype = type || ("line" + idx);
    const dk = gtype.toLowerCase() + "|" + eps.join("#");
    if (seen[dk]) continue;
    seen[dk] = 1;
    groups.push({type: gtype, idx: idx, eps: eps});
  }
  return groups;
}

export default class SmysSpider extends Spider {
  constructor() {
    super();
    this.base = DEFAULT_BASE;
    this.baseHost = DEFAULT_BASE_HOST;
    this.auth = AUTH;
    this.os = OS;
    this.apiUa = API_UA;
    this.keepAllLines = false;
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
      if (typeof e.auth === "string" && e.auth.trim()) this.auth = e.auth.trim();
      if (e.os !== undefined && e.os !== null && String(e.os).trim() !== "") this.os = String(e.os).trim();
      if (typeof e.api_ua === "string" && e.api_ua.trim()) this.apiUa = e.api_ua.trim();
      this.keepAllLines = e.keep_all_lines === true || e.keep_all_lines === 1 || e.keep_all_lines === "1";
    }
    base = base.trim().replace(/\/+$/, "") + "/";
    this.base = base;
    this.baseHost = host;
    this.tag = strHash(this.base + "|" + this.baseHost);
  }

  async _request(path, withData, timeoutOverride) {
    const t = String(Math.floor(Date.now() / 1000));
    const parts = [];
    if (withData !== false) {
      parts.push("data=" + encodeURIComponent(dataParam()));
      parts.push("sign=" + encodeURIComponent(SIGN));
    }
    parts.push("time=" + t);
    parts.push("key=" + timeKeyParam(t));
    parts.push("os=" + (this.os || OS));
    const url = this.base + "api.php/" + this.baseHost + "/" + path;
    let res = null;
    try {
      res = await net.req(url, {
        method: "post",
        headers: {
          "Authorization": this.auth || AUTH,
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": this.apiUa || API_UA,
        },
        body: parts.join("&"),
        timeout: Number.isFinite(timeoutOverride) ? timeoutOverride : REQ_TIMEOUT,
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

  _cacheIndexKey() {
    return "smys_cache_idx_" + this.tag;
  }

  async _fetchFlitter(cls) {
    const j = await this._request("vod/?&ac=flitter&class=" + encodeURIComponent(cls), true).catch(() => null);
    if (!j || typeof j !== "object" || !Array.isArray(j.flitter)) return null;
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
    const key = "smys_filters_" + this.tag;
    const cached = cacheGet(key, FILTER_CACHE_TTL);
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
    let flitterOk = 0;
    try {
      const flitters = await Promise.all(classes.map((c) => this._fetchFlitter(c.type_id).catch(() => null)));
      for (let i = 0; i < classes.length; i++) {
        const arr = flitters[i];
        if (arr) flitterOk++;
        filters[classes[i].type_id] = buildFilterGroups(arr || []);
      }
    } catch (e) {
      for (let i = 0; i < classes.length; i++) filters[classes[i].type_id] = buildFilterGroups([]);
    }
    const out = {class: classes, filters: filters};
    if (flitterOk > 0) cacheSet(key, out, FILTER_CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async homeVideoContent() {
    const key = "smys_homevod_" + this.tag;
    const cached = cacheGet(key, HOME_CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;

    const classes = ["movie", "tvplay", "duanju"];
    const HOME_PER_CLASS = 10;
    const results = await Promise.all(classes.map((c) => this.categoryContent(c, "1", false, {}).catch(() => null)));
    const seen = {};
    const list = [];
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (!r || !Array.isArray(r.list)) continue;
      let added = 0;
      for (let j = 0; j < r.list.length && added < HOME_PER_CLASS; j++) {
        const item = r.list[j];
        if (!item || !item.vod_id || seen[item.vod_id]) continue;
        seen[item.vod_id] = 1;
        list.push(item);
        added++;
      }
    }
    const out = {list: list};
    if (list.length) cacheSet(key, out, HOME_CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async categoryContent(tid, pg, filter, extend) {
    const cls = String(tid == null ? "" : tid).trim().toLowerCase();
    const page = Math.max(1, parseInt(pg, 10) || 1);
    const query = buildFilterQuery(extend);
    const key = "smys_cat_" + this.tag + "_" + encodeURIComponent(cls) + "_" + page + "_" + (query || "all");
    const cached = cacheGet(key, CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    if (!cls) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};

    const res = await this._listPage(cls, page, query).catch(() => null);
    if (!res) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};
    if (res.list.length) cacheSet(key, res, CACHE_TTL, this._cacheIndexKey());
    return res;
  }

  async searchContent(key, quick, pg) {
    const kw = key == null ? "" : String(key).trim();
    const page = Math.max(1, parseInt(pg, 10) || 1);
    if (!kw) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};

    const cacheKey = "smys_search_" + this.tag + "_" + encodeURIComponent(kw) + "_" + page;
    const cached = cacheGet(cacheKey, CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) {
      // 兼容旧版未过滤缓存：命中后仍按标题过滤，全部无关时忽略缓存重新请求
      const fl = cached.list.filter((x) => x && titleMatchesKeyword(x.vod_name, kw)).map((x) => Object.assign({}, x, {vod_name: cleanSearchTitle(x.vod_name)}));
      if (fl.length) return Object.assign({}, cached, {list: fl});
    }

    const path = "vod/?ac=list&zm=" + encodeURIComponent(kw) + "&page=" + page;
    const j = await this._request(path, true, SEARCH_TIMEOUT).catch(() => null);
    if (!j || typeof j !== "object") return {list: [], page: page, pagecount: 0, total: 0, limit: 0};
    if (j.code != null && Number(j.code) !== 200) return {list: [], page: page, pagecount: 0, total: 0, limit: 0};
    const rawList = Array.isArray(j.data) ? j.data : (Array.isArray(j.list) ? j.list : []);
    const list = [];
    for (let i = 0; i < rawList.length; i++) {
      const v = mapVod(rawList[i]);
      if (v && titleMatchesKeyword(v.vod_name, kw)) { v.vod_name = cleanSearchTitle(v.vod_name); list.push(v); }
    }
    const out = {
      list: list,
      page: page,
      pagecount: Number(j.totalpage != null ? j.totalpage : 0) || 0,
      total: Number(j.videonum != null ? j.videonum : 0) || 0,
      limit: list.length,
    };
    if (list.length) cacheSet(cacheKey, out, CACHE_TTL, this._cacheIndexKey());
    return out;
  }

  async detailContent(ids) {
    let id = Array.isArray(ids) ? ids[0] : ids;
    id = id == null ? "" : String(id).trim();
    if (!id) return {list: []};
    const key = "smys_detail_" + this.tag + "_" + encodeURIComponent(id);
    const cached = cacheGet(key, DETAIL_CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;

    const j = await this._request("vod/?ac=detail&ids=" + encodeURIComponent(id), true).catch(() => null);
    if (!j || typeof j !== "object") return {list: []};
    if (Array.isArray(j)) {
      if (!j.length) return {list: []};
      return this._detailFrom(j[0], id, key, this._cacheIndexKey());
    }
    if (j.code != null && Number(j.code) !== 200) return {list: []};
    let d = j;
    if (d.title == null && d.vod_name == null && d.data && typeof d.data === "object") {
      d = Array.isArray(d.data) ? d.data[0] : d.data;
      if (!d) return {list: []};
    }
    return this._detailFrom(d, id, key, this._cacheIndexKey());
  }

  _detailFrom(d, id, cacheKey, idxKey) {
    if (!d || typeof d !== "object") return {list: []};
    const name = d.title != null ? d.title : (d.vod_name != null ? d.vod_name : "");
    if (name === "" || name == null) return {list: []};

    let groups;
    if (this.keepAllLines) {
      groups = pickAllLines(d.video_list);
    } else {
      // 正常只输出直链媒体线路；仅当直链为空时回退网页线路（parse:1 页面地址）
      groups = pickDirectLines(d.video_list);
      if (!groups.length) groups = pickWebLines(d.video_list);
    }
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
    if (vod.vod_name) cacheSet(cacheKey, out, DETAIL_CACHE_TTL, idxKey);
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

export const __smysInternals = {
  CACHE_TTL,
  HOME_CACHE_TTL,
  DETAIL_CACHE_TTL,
  FILTER_CACHE_TTL,
  CACHE_MAX_KEYS,
  utf8Encode,
  utf8Decode,
  bytesToHex,
  bytesToBase64,
  base64ToBytes,
  md5Bytes,
  md5Hex,
  aesCbcEncryptBase64,
  rc4,
  dataParam,
  respKey,
  timeKeyParam,
  decryptResponse,
  cacheGet,
  cacheSet,
};
