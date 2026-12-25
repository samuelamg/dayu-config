import {Spider, net, joinUrl, local, md5X} from "catvod";
import "./lib/js/crypto-js.js";
import {pdfh, pd} from "./lib/js/hipy.js";

function uuid4() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function makeTk2() {
  const raw = "did=" + uuid4() + "|pno=1030|ver=0.3.0301|clit=" + Math.floor(Date.now() / 1000);
  const b = CryptoJS.enc.Utf8.parse(raw).toString(CryptoJS.enc.Base64).replace(/\+/g, "-").replace(/\//g, "_");
  return b.split("").reverse().join("");
}

function pickStream(streams) {
  const valid = (streams || []).filter((s) => s && s.url);
  if (!valid.length) return null;
  const pref = [/1080/, /蓝光/, /720/, /超清/, /高清/, /576/, /标清/, /480/];
  for (const re of pref) {
    for (let i = valid.length - 1; i >= 0; i--) {
      const s = valid[i];
      if (re.test(s.name || s.standardName || s.barName || "")) return s;
    }
  }
  return valid[valid.length - 1];
}

const MGTV_OK_CODES = {"0": 1, "200": 1};
// 播放解析请求超时/总预算与成功结果短时缓存（TTL 10 分钟，失败结果不缓存）
const PARSE_TIMEOUT = 6500;
const PARSE_TOTAL_BUDGET = 8000;
const PARSE_CACHE_TTL = 600000;
const PLAY_CACHE_PREFIX = "mgtv_play_";

// 明确业务错误（如 40005 地区限制）：返回 true，调用方不重试直接回退热门源
function hasBizError(j) {
  if (!j || typeof j !== "object") return false;
  if (j.code === undefined || j.code === null || j.code === "") return false;
  return !MGTV_OK_CODES[String(j.code)];
}

// 返回 {ok, retryable, data}：网络异常/空响应/非2xx/解析失败可重试，业务错误不可重试
async function getJsonResp(url, headers, timeout = 10000) {
  let r = null;
  try {
    r = await net.req(url, {headers, timeout});
  } catch (e) {
    return {ok: false, retryable: true, data: null};
  }
  if (!r || r.error || r.code < 200 || r.code >= 300) return {ok: false, retryable: true, data: null};
  const text = r.content || "";
  if (!text) return {ok: false, retryable: true, data: null};
  let j = null;
  try { j = JSON.parse(text); } catch (e) { return {ok: false, retryable: true, data: null}; }
  if (!j || typeof j !== "object") return {ok: false, retryable: true, data: null};
  if (hasBizError(j)) return {ok: false, retryable: false, data: j};
  return {ok: true, retryable: false, data: j};
}

function isMediaUrl(u) {
  return /^https?:\/\//i.test(u || "") && /\.(m3u8|mp4|flv|ts|mpd|mov|mkv|m4v)(?=$|[?&#])/i.test(String(u));
}

function isM3u8Url(u) {
  return /^https?:\/\/[^?#]+\.m3u8(?:$|[?#])/i.test(String(u || ""));
}

function absM3u8Url(base, ref) {
  const s = String(ref || "").trim();
  if (/^https?:\/\//i.test(s)) return s;
  try { if (typeof URL === "function") return new URL(s, base).href; } catch (e) {}
  const m = /^(https?):\/\/([^/]+)(\/.*)?$/i.exec(String(base || ""));
  if (!m) return s;
  if (s.indexOf("//") === 0) return m[1] + ":" + s;
  const origin = m[1] + "://" + m[2];
  if (s.charAt(0) === "/") return origin + s;
  const path = String(m[3] || "/").split("?")[0];
  return origin + path.slice(0, path.lastIndexOf("/") + 1) + s;
}

function makeAdProxyUrl(spider, target, ua, ref) {
  const params = {url: String(target || "")};
  if (ua) params.ua = String(ua);
  if (ref) params.ref = String(ref);
  if (spider && typeof spider.proxyUrl === "function") return spider.proxyUrl(params, true);
  const qs = Object.keys(params).map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k]))).join("&");
  const key = spider && spider.siteKey ? "&siteKey=" + encodeURIComponent(String(spider.siteKey)) : "";
  return "http://127.0.0.1:9978/proxy?do=js" + key + "&" + qs;
}

function wrapAdProxy(spider, r) {
  if (!r || r.parse !== 0 || !isM3u8Url(r.url)) return r;
  if (String(r.url).indexOf("127.0.0.1") >= 0 && String(r.url).indexOf("/proxy?") >= 0) return r;
  const h = r.header || {};
  const url = makeAdProxyUrl(spider, r.url, h["User-Agent"], h["Referer"]);
  return Object.assign({}, r, {url});
}

// 去掉 m3u8 里插播的广告分段：lz 有 ad-injected 注释；ff/bf 通过成对 DISCONTINUITY 之间的短分段识别。
// 只改 m3u8 文本，不代理 TS 流量；广告段去掉后仍是原 CDN 直链。
function filterM3u8Ads(text, baseUrl, spider, ua, ref) {
  const lines = String(text || "").split(/\r?\n/);
  const isMaster = lines.some((l) => /^#EXT-X-STREAM-INF:/i.test(l.trim()));
  if (isMaster) {
    return lines.map((l) => {
      const t = l.trim();
      if (!t || t.charAt(0) === "#") return l;
      return makeAdProxyUrl(spider, absM3u8Url(baseUrl, t), ua, ref);
    }).join("\n");
  }
  const disc = [];
  for (let i = 0; i < lines.length; i++) if (/^#EXT-X-DISCONTINUITY\b/i.test(lines[i].trim())) disc.push(i);
  const remove = new Array(lines.length);
  const isAdMark = (l) => /ad[-_ ]?inject|ppvod-ad|广告/i.test(String(l || ""));
  for (let k = 0; k + 1 < disc.length; k++) {
    const a = disc[k], b = disc[k + 1];
    let dur = 0, hasSeg = false;
    let markIdx = a - 1;
    while (markIdx >= 0 && !lines[markIdx].trim()) markIdx--;
    const adMark = markIdx >= 0 && isAdMark(lines[markIdx]);
    for (let i = a + 1; i < b; i++) {
      const t = lines[i].trim();
      if (/^#EXTINF:/i.test(t)) {
        const m = /^#EXTINF:\s*([0-9.]+)/i.exec(t);
        if (m) dur += Number(m[1]) || 0;
      } else if (t && t.charAt(0) !== "#") hasSeg = true;
    }
    if (!hasSeg) continue;
    if (adMark || (dur > 0 && dur <= 60)) {
      if (adMark) remove[markIdx] = 1;
      for (let i = a; i <= b; i++) remove[i] = 1;
    }
  }
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (remove[i]) continue;
    const l = lines[i];
    const t = l.trim();
    if (!t || t.charAt(0) === "#") { out.push(l); continue; }
    out.push(absM3u8Url(baseUrl, t));
  }
  return out.join("\n");
}

// 校验解析器返回地址可播放，排除网页地址
function isPlayableUrl(u) {
  if (!u || typeof u !== "string") return false;
  const s = u.trim();
  if (!/^https?:\/\//i.test(s)) return false;
  const base = s.split("#")[0].split("?")[0];
  let host = "";
  try { host = base.replace(/^https?:\/\//i, "").split("/")[0].split(":")[0].toLowerCase(); } catch (e) {}
  if (/(^|\.)(v\.qq\.com|m\.qq\.com|mgtv\.com|mgtv\.com\.cn)$/.test(host)) return false;
  if (/\.(html?|shtml)$/i.test(base)) return false;
  return true;
}

// 缓存 key 用 pageUrl；只缓存成功且校验通过的直链，TTL 10 分钟
function playCacheKey(pageUrl) {
  return PLAY_CACHE_PREFIX + pageUrl;
}

function readPlayCache(pageUrl) {
  try {
    const raw = local.get(playCacheKey(pageUrl));
    if (!raw) return null;
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!o || typeof o.u !== "string" || !isPlayableUrl(o.u)) return null;
    const age = Date.now() - Number(o.t || 0);
    if (!(age >= 0 && age <= PARSE_CACHE_TTL)) return null;
    return {parse: 0, url: o.u, header: (o.h && typeof o.h === "object") ? o.h : {}};
  } catch (e) {
    return null;
  }
}

function writePlayCache(pageUrl, r) {
  try {
    if (!r || r.parse !== 0 || typeof r.url !== "string" || !isPlayableUrl(r.url)) return;
    local.set(playCacheKey(pageUrl), JSON.stringify({u: r.url, h: r.header || {}, t: Date.now()}));
  } catch (e) {}
}

async function resolveMgtvAttempt(vid, pageUrl, headers, deadline) {
  const reqJson = (url) => {
    const left = deadline - Date.now();
    if (left < 300) return Promise.resolve({ok: false, retryable: false, data: null});
    return getJsonResp(url, headers, Math.max(300, Math.min(PARSE_TIMEOUT, left)));
  };
  const tk2 = makeTk2();
  const a = await reqJson("https://pcweb.api.mgtv.com/player/video?tk2=" + encodeURIComponent(tk2) + "&video_id=" + vid + "&type=pch5");
  if (!a.ok) return {result: null, retryable: a.retryable};
  const pm2 = a.data.data && a.data.data.atc && a.data.data.atc.pm2;
  if (!pm2) return {result: null, retryable: true};
  const u = "https://tinker.glb.mgtv.com/player/getSource?_support=10000000&tk2=" + encodeURIComponent(tk2) + "&pm2=" + encodeURIComponent(pm2) + "&video_id=" + vid + "&type=pch5&auth_mode=1&cxid=&supportMse=1&src=intelmgtv&abroad=10&allowedRC=1";
  const b = await reqJson(u);
  if (!b.ok) return {result: null, retryable: b.retryable};
  const d = b.data.data;
  if (!d || !Array.isArray(d.stream) || !d.stream.length) return {result: null, retryable: false};
  const stream = pickStream(d.stream);
  if (!stream || !stream.url) return {result: null, retryable: false};
  let dom = d.stream_domain;
  if (Array.isArray(dom)) dom = dom.find((x) => typeof x === "string" && /^http/.test(x));
  if (!dom) dom = "https://pcweb.api.mgtv.com";
  const streamUrl = joinUrl(dom, stream.url);
  const c = await reqJson(streamUrl);
  if (!c.ok) return {result: null, retryable: c.retryable};
  const finalUrl = (c.data && (c.data.info || (c.data.data && c.data.data.info))) || "";
  if (finalUrl && /^https?:/i.test(finalUrl)) {
    return {result: {parse: 0, url: finalUrl, header: {"User-Agent": PC_UA, "Referer": pageUrl}}, retryable: false};
  }
  return {result: null, retryable: true};
}

async function resolveMgtv(pageUrl) {
  const m = /(\d+)\.html/.exec(pageUrl);
  if (!m) return null;
  const vid = m[1];
  const headers = {"User-Agent": PC_UA, "Referer": "https://www.mgtv.com/"};
  const deadline = Date.now() + PARSE_TOTAL_BUDGET;
  // 网络异常/空响应/非2xx 重试一次（重新生成 tk2），总等待不超过 8s；40005 等业务错误不重试，直接走热门回退
  for (let attempt = 0; attempt < 2; attempt++) {
    if (deadline - Date.now() < 300) break;
    try {
      const r = await resolveMgtvAttempt(vid, pageUrl, headers, deadline);
      if (r.result) return r.result;
      if (!r.retryable) return null;
    } catch (e) {}
  }
  return null;
}


const PC_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.54 Safari/537.36";
const MOBILE_UA = "Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.4430.91 Mobile Safari/537.36";
const CLASSES = [
  {
    "type_id": "2",
    "type_name": "电视剧"
  },
  {
    "type_id": "3",
    "type_name": "电影"
  },
  {
    "type_id": "1",
    "type_name": "综艺"
  },
  {
    "type_id": "50",
    "type_name": "动漫"
  },
  {
    "type_id": "51",
    "type_name": "纪录片"
  },
  {
    "type_id": "115",
    "type_name": "教育"
  },
  {
    "type_id": "10",
    "type_name": "少儿"
  }
];
const FILTERS = {
  "1": [
    {
      "key": "chargeInfo",
      "name": "付费类型",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "免费",
          "v": "b1"
        },
        {
          "n": "vip",
          "v": "b2"
        },
        {
          "n": "VIP用券",
          "v": "b3"
        },
        {
          "n": "付费点播",
          "v": "b4"
        }
      ]
    },
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最新",
          "v": "c1"
        },
        {
          "n": "最热",
          "v": "c2"
        },
        {
          "n": "知乎高分",
          "v": "c4"
        }
      ]
    },
    {
      "key": "year",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "2025",
          "v": "2025"
        },
        {
          "n": "2024",
          "v": "2024"
        },
        {
          "n": "2023",
          "v": "2023"
        },
        {
          "n": "2022",
          "v": "2022"
        },
        {
          "n": "2021",
          "v": "2021"
        },
        {
          "n": "2020",
          "v": "2020"
        },
        {
          "n": "2019",
          "v": "2019"
        },
        {
          "n": "2018",
          "v": "2018"
        },
        {
          "n": "2017",
          "v": "2017"
        },
        {
          "n": "2016",
          "v": "2016"
        },
        {
          "n": "2015",
          "v": "2015"
        },
        {
          "n": "2014",
          "v": "2014"
        },
        {
          "n": "2013",
          "v": "2013"
        },
        {
          "n": "2012",
          "v": "2012"
        },
        {
          "n": "2011",
          "v": "2011"
        },
        {
          "n": "2010",
          "v": "2010"
        },
        {
          "n": "2009",
          "v": "2009"
        },
        {
          "n": "2008",
          "v": "2008"
        },
        {
          "n": "2007",
          "v": "2007"
        },
        {
          "n": "2006",
          "v": "2006"
        },
        {
          "n": "2005",
          "v": "2005"
        },
        {
          "n": "2004",
          "v": "2004"
        }
      ]
    }
  ],
  "2": [
    {
      "key": "chargeInfo",
      "name": "付费类型",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "免费",
          "v": "b1"
        },
        {
          "n": "vip",
          "v": "b2"
        },
        {
          "n": "VIP用券",
          "v": "b3"
        },
        {
          "n": "付费点播",
          "v": "b4"
        }
      ]
    },
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最新",
          "v": "c1"
        },
        {
          "n": "最热",
          "v": "c2"
        },
        {
          "n": "知乎高分",
          "v": "c4"
        }
      ]
    },
    {
      "key": "year",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "2025",
          "v": "2025"
        },
        {
          "n": "2024",
          "v": "2024"
        },
        {
          "n": "2023",
          "v": "2023"
        },
        {
          "n": "2022",
          "v": "2022"
        },
        {
          "n": "2021",
          "v": "2021"
        },
        {
          "n": "2020",
          "v": "2020"
        },
        {
          "n": "2019",
          "v": "2019"
        },
        {
          "n": "2018",
          "v": "2018"
        },
        {
          "n": "2017",
          "v": "2017"
        },
        {
          "n": "2016",
          "v": "2016"
        },
        {
          "n": "2015",
          "v": "2015"
        },
        {
          "n": "2014",
          "v": "2014"
        },
        {
          "n": "2013",
          "v": "2013"
        },
        {
          "n": "2012",
          "v": "2012"
        },
        {
          "n": "2011",
          "v": "2011"
        },
        {
          "n": "2010",
          "v": "2010"
        },
        {
          "n": "2009",
          "v": "2009"
        },
        {
          "n": "2008",
          "v": "2008"
        },
        {
          "n": "2007",
          "v": "2007"
        },
        {
          "n": "2006",
          "v": "2006"
        },
        {
          "n": "2005",
          "v": "2005"
        },
        {
          "n": "2004",
          "v": "2004"
        }
      ]
    }
  ],
  "3": [
    {
      "key": "chargeInfo",
      "name": "付费类型",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "免费",
          "v": "b1"
        },
        {
          "n": "vip",
          "v": "b2"
        },
        {
          "n": "VIP用券",
          "v": "b3"
        },
        {
          "n": "付费点播",
          "v": "b4"
        }
      ]
    },
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最新",
          "v": "c1"
        },
        {
          "n": "最热",
          "v": "c2"
        },
        {
          "n": "知乎高分",
          "v": "c4"
        }
      ]
    },
    {
      "key": "year",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "2025",
          "v": "2025"
        },
        {
          "n": "2024",
          "v": "2024"
        },
        {
          "n": "2023",
          "v": "2023"
        },
        {
          "n": "2022",
          "v": "2022"
        },
        {
          "n": "2021",
          "v": "2021"
        },
        {
          "n": "2020",
          "v": "2020"
        },
        {
          "n": "2019",
          "v": "2019"
        },
        {
          "n": "2018",
          "v": "2018"
        },
        {
          "n": "2017",
          "v": "2017"
        },
        {
          "n": "2016",
          "v": "2016"
        },
        {
          "n": "2015",
          "v": "2015"
        },
        {
          "n": "2014",
          "v": "2014"
        },
        {
          "n": "2013",
          "v": "2013"
        },
        {
          "n": "2012",
          "v": "2012"
        },
        {
          "n": "2011",
          "v": "2011"
        },
        {
          "n": "2010",
          "v": "2010"
        },
        {
          "n": "2009",
          "v": "2009"
        },
        {
          "n": "2008",
          "v": "2008"
        },
        {
          "n": "2007",
          "v": "2007"
        },
        {
          "n": "2006",
          "v": "2006"
        },
        {
          "n": "2005",
          "v": "2005"
        },
        {
          "n": "2004",
          "v": "2004"
        }
      ]
    }
  ],
  "50": [
    {
      "key": "chargeInfo",
      "name": "付费类型",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "免费",
          "v": "b1"
        },
        {
          "n": "vip",
          "v": "b2"
        },
        {
          "n": "VIP用券",
          "v": "b3"
        },
        {
          "n": "付费点播",
          "v": "b4"
        }
      ]
    },
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最新",
          "v": "c1"
        },
        {
          "n": "最热",
          "v": "c2"
        },
        {
          "n": "知乎高分",
          "v": "c4"
        }
      ]
    },
    {
      "key": "year",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "2025",
          "v": "2025"
        },
        {
          "n": "2024",
          "v": "2024"
        },
        {
          "n": "2023",
          "v": "2023"
        },
        {
          "n": "2022",
          "v": "2022"
        },
        {
          "n": "2021",
          "v": "2021"
        },
        {
          "n": "2020",
          "v": "2020"
        },
        {
          "n": "2019",
          "v": "2019"
        },
        {
          "n": "2018",
          "v": "2018"
        },
        {
          "n": "2017",
          "v": "2017"
        },
        {
          "n": "2016",
          "v": "2016"
        },
        {
          "n": "2015",
          "v": "2015"
        },
        {
          "n": "2014",
          "v": "2014"
        },
        {
          "n": "2013",
          "v": "2013"
        },
        {
          "n": "2012",
          "v": "2012"
        },
        {
          "n": "2011",
          "v": "2011"
        },
        {
          "n": "2010",
          "v": "2010"
        },
        {
          "n": "2009",
          "v": "2009"
        },
        {
          "n": "2008",
          "v": "2008"
        },
        {
          "n": "2007",
          "v": "2007"
        },
        {
          "n": "2006",
          "v": "2006"
        },
        {
          "n": "2005",
          "v": "2005"
        },
        {
          "n": "2004",
          "v": "2004"
        }
      ]
    }
  ],
  "51": [
    {
      "key": "chargeInfo",
      "name": "付费类型",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "免费",
          "v": "b1"
        },
        {
          "n": "vip",
          "v": "b2"
        },
        {
          "n": "VIP用券",
          "v": "b3"
        },
        {
          "n": "付费点播",
          "v": "b4"
        }
      ]
    },
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最新",
          "v": "c1"
        },
        {
          "n": "最热",
          "v": "c2"
        },
        {
          "n": "知乎高分",
          "v": "c4"
        }
      ]
    },
    {
      "key": "year",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "2025",
          "v": "2025"
        },
        {
          "n": "2024",
          "v": "2024"
        },
        {
          "n": "2023",
          "v": "2023"
        },
        {
          "n": "2022",
          "v": "2022"
        },
        {
          "n": "2021",
          "v": "2021"
        },
        {
          "n": "2020",
          "v": "2020"
        },
        {
          "n": "2019",
          "v": "2019"
        },
        {
          "n": "2018",
          "v": "2018"
        },
        {
          "n": "2017",
          "v": "2017"
        },
        {
          "n": "2016",
          "v": "2016"
        },
        {
          "n": "2015",
          "v": "2015"
        },
        {
          "n": "2014",
          "v": "2014"
        },
        {
          "n": "2013",
          "v": "2013"
        },
        {
          "n": "2012",
          "v": "2012"
        },
        {
          "n": "2011",
          "v": "2011"
        },
        {
          "n": "2010",
          "v": "2010"
        },
        {
          "n": "2009",
          "v": "2009"
        },
        {
          "n": "2008",
          "v": "2008"
        },
        {
          "n": "2007",
          "v": "2007"
        },
        {
          "n": "2006",
          "v": "2006"
        },
        {
          "n": "2005",
          "v": "2005"
        },
        {
          "n": "2004",
          "v": "2004"
        }
      ]
    }
  ],
  "115": [
    {
      "key": "chargeInfo",
      "name": "付费类型",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "免费",
          "v": "b1"
        },
        {
          "n": "vip",
          "v": "b2"
        },
        {
          "n": "VIP用券",
          "v": "b3"
        },
        {
          "n": "付费点播",
          "v": "b4"
        }
      ]
    },
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最新",
          "v": "c1"
        },
        {
          "n": "最热",
          "v": "c2"
        },
        {
          "n": "知乎高分",
          "v": "c4"
        }
      ]
    },
    {
      "key": "year",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "all"
        },
        {
          "n": "2025",
          "v": "2025"
        },
        {
          "n": "2024",
          "v": "2024"
        },
        {
          "n": "2023",
          "v": "2023"
        },
        {
          "n": "2022",
          "v": "2022"
        },
        {
          "n": "2021",
          "v": "2021"
        },
        {
          "n": "2020",
          "v": "2020"
        },
        {
          "n": "2019",
          "v": "2019"
        },
        {
          "n": "2018",
          "v": "2018"
        },
        {
          "n": "2017",
          "v": "2017"
        },
        {
          "n": "2016",
          "v": "2016"
        },
        {
          "n": "2015",
          "v": "2015"
        },
        {
          "n": "2014",
          "v": "2014"
        },
        {
          "n": "2013",
          "v": "2013"
        },
        {
          "n": "2012",
          "v": "2012"
        },
        {
          "n": "2011",
          "v": "2011"
        },
        {
          "n": "2010",
          "v": "2010"
        },
        {
          "n": "2009",
          "v": "2009"
        },
        {
          "n": "2008",
          "v": "2008"
        },
        {
          "n": "2007",
          "v": "2007"
        },
        {
          "n": "2006",
          "v": "2006"
        },
        {
          "n": "2005",
          "v": "2005"
        },
        {
          "n": "2004",
          "v": "2004"
        }
      ]
    }
  ]
};
// 少儿(10) 筛选与其它分类同构（chargeInfo/sort/year），接口实测均生效
FILTERS["10"] = FILTERS["1"].map((g) => ({key: g.key, name: g.name, value: g.value.map((v) => ({n: v.n, v: v.v}))}));
// 年份列表补上当年（原静态列表只到 2025）
for (const groups of Object.values(FILTERS)) {
  for (const g of groups) {
    if (g.key === "year" && !g.value.some((v) => v.v === "2026")) {
      g.value.splice(1, 0, {n: "2026", v: "2026"});
    }
  }
}

async function getTextResp(url, headers = {}, timeout = 10000) {
  try {
    const r = await net.req(url, {headers, timeout});
    if (!r || r.error) return {ok: false, status: 0, text: "", netError: true};
    const status = Number(r.code) || 0;
    if (!status) return {ok: false, status: 0, text: "", netError: true};
    if (status < 200 || status >= 300) return {ok: false, status, text: "", netError: false};
    return {ok: true, status, text: r.content || "", netError: false};
  } catch (e) {
    return {ok: false, status: 0, text: "", netError: true};
  }
}

async function getText(url, headers = {}, timeout = 10000) {
  const r = await getTextResp(url, headers, timeout);
  return r.ok ? r.text : "";
}

function parseJson(s) {
  try { return JSON.parse(s); } catch (e) { return null; }
}

function stripHtml(s) {
  return String(s || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}

// 选集 id 里要携带播放行信息（parse_urls/ua/referer），用 url-safe base64 编码
function b64encode(s) {
  try {
    return CryptoJS.enc.Utf8.parse(String(s)).toString(CryptoJS.enc.Base64)
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch (e) { return ""; }
}

function b64decode(s) {
  try {
    let t = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) t += "=";
    return CryptoJS.enc.Base64.parse(t).toString(CryptoJS.enc.Utf8);
  } catch (e) { return ""; }
}

function hotPlayId(row, u) {
  const p = (Array.isArray(row.parse_urls) ? row.parse_urls : []).filter((x) => /^http/.test(x || ""));
  return "hotplay:" + b64encode(JSON.stringify({u: u.url || "", p: p, a: row.ua || "", r: row.referer || ""}));
}


const HOT = "http://v.rbotv.cn";
const HOT_HEADERS = {"User-Agent": "okhttp-okgo/jeasonlzy", "Connection": "Keep-Alive", "Accept-Language": "zh-CN,zh;q=0.8"};

async function hotPost(path, data, timeout = 10000) {
  try {
    const ts = Math.floor(Date.now() / 1000).toString();
    const body = Object.assign({}, data, {sign: md5X("7gp0bnd2sr85ydii2j32pcypscoc4w6c7g5spl" + ts), timestamp: ts});
    const r = await net.req(HOT + path, {method: "post", data: body, postType: "form", headers: HOT_HEADERS, timeout});
    if (!r || r.error || r.code < 200 || r.code >= 300) return null;
    return JSON.parse(r.content || "");
  } catch (e) {
    return null;
  }
}

// 单条线路（一个播放源）尝试：直连线优先直接返回媒体地址，解析线遍历全部 parse_urls 后再退直出
// 直链轻量探活：Range 取前 1KB，确认 2xx 且为 m3u8/mp4 才视为可播，避免把 VIP/CDN 403 死链缓存后直接交给播放器
async function isDirectPlayable(r) {
  if (!r || r.parse !== 0 || !/^https?:\/\//i.test(String(r.url || ""))) return false;
  try {
    const hdr = Object.assign({}, r.header || {}, {"Range": "bytes=0-1023"});
    const rr = await net.req(r.url, {headers: hdr, timeout: 2500});
    if (!rr || rr.error) return false;
    const code = Number(rr.code || 0);
    if (code !== 200 && code !== 206) return false;
    const ct = String((rr.headers && (rr.headers["Content-Type"] || rr.headers["content-type"])) || "");
    const body = String(rr.content || "").slice(0, 256);
    return /mpegurl|video\/|octet-stream/i.test(ct) || /#EXTM3U|ftyp/i.test(body);
  } catch (e) { return false; }
}

async function resolveHotRow(row) {
  const urls = (Array.isArray(row && row.urls) ? row.urls : []).filter((u) => u && u.url);
  if (!urls.length) return null;
  const hdr = {};
  if (row.ua) hdr["User-Agent"] = row.ua;
  if (row.referer) hdr["Referer"] = row.referer;
  const parses = (Array.isArray(row.parse_urls) ? row.parse_urls : []).filter((p) => /^http/.test(p || ""));
  const direct = urls.filter((u) => isMediaUrl(u.url));
  const rest = urls.filter((u) => !isMediaUrl(u.url));
  // 直连线：探首条首字节确认可播后再返回，避免把 404/403 死链（如已失效的 bf 线路）当直链直接播黑屏
  for (const d of direct.slice(0, 1)) {
    const u = String(d.url || "");
    if (!u) continue;
    try {
      const probeHdr = Object.assign({}, hdr, {"Range": "bytes=0-1023"});
      const r = await net.req(u, {headers: probeHdr, timeout: PARSE_TIMEOUT});
      const ct = String((r && r.headers && (r.headers["Content-Type"] || r.headers["content-type"])) || "");
      const body = String((r && r.content) || "").slice(0, 512);
      if (r && !r.error && (r.code === 200 || r.code === 206) && (/mpegurl|video\/|octet-stream/i.test(ct) || /#EXTM3U|ftyp/i.test(body))) {
        return {parse: 0, url: u, header: hdr};
      }
    } catch (e) {}
  }
  // 解析线：逐条尝试该线路的全部解析接口，再退直出 http 地址（限制条数避免太慢）
  for (const u of rest.slice(0, 3)) {
    const url = String(u.url || "");
    if (!url) continue;
    for (const p of parses) {
      try {
        const r = await net.req(p + url, {headers: HOT_HEADERS, timeout: PARSE_TIMEOUT});
        const j = parseJson((r && r.content) || "");
        if (j && j.url && isPlayableUrl(j.url)) return {parse: 0, url: String(j.url), header: hdr};
      } catch (e) {}
    }
    if (isMediaUrl(url)) return {parse: 0, url, header: hdr};
  }
  return null;
}

async function resolveHotItem(item) {
  const d = await hotPost("/v3/home/vod_details", {vod_id: String(item.vod_id)});
  const pl = (d && d.data && d.data.vod_play_list) || [];
  if (!Array.isArray(pl) || !pl.length) return null;
  // 先直连线后解析线
  const directRows = pl.filter((row) => (Array.isArray(row.urls) ? row.urls : []).some((u) => u && isMediaUrl(u.url)));
  const parseRows = pl.filter((row) => directRows.indexOf(row) < 0);
  for (const row of directRows.concat(parseRows)) {
    const r = await resolveHotRow(row);
    if (r) return r;
  }
  return null;
}

// 统一搜索标题规范化：去掉 HTML 标签/实体、空白与中英文标点后小写比较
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
function normTitle(t) {
  return normSearchText(t);
}

async function resolveHot(title) {
  if (!title) return null;
  try {
    const s = await hotPost("/v3/home/search", {keyword: title});
    const list = ((s && s.data && s.data.list) || []).filter((x) => x && x.vod_id);
    if (!list.length) return null;
    // 同名/标题相近优先，最多尝试前 3 条结果
    const nt = normTitle(title);
    const score = (it) => {
      const n = normTitle(it.vod_name);
      if (n === nt) return 0;
      if (nt && n && (n.indexOf(nt) >= 0 || nt.indexOf(n) >= 0)) return 1;
      return 2;
    };
    const ordered = list.slice().sort((a, b) => score(a) - score(b)).slice(0, 3);
    for (const item of ordered) {
      try {
        const r = await resolveHotItem(item);
        if (r) return r;
      } catch (e) {}
    }
  } catch (e) {}
  return null;
}

async function resolveHotPlay(id) {
  const o = parseJson(b64decode(String(id || "").slice(8)));
  if (!o || !o.u) return null;
  const header = {};
  if (o.a) header["User-Agent"] = o.a;
  if (o.r) header["Referer"] = o.r;
  const parses = (Array.isArray(o.p) ? o.p : []).filter((p) => /^http/.test(p || ""));
  // 该线路所有解析接口都可尝试
  for (const p of parses) {
    try {
      const r = await net.req(p + o.u, {headers: HOT_HEADERS, timeout: PARSE_TIMEOUT});
      const j = parseJson((r && r.content) || "");
      if (j && j.url && isPlayableUrl(j.url)) return {parse: 0, url: String(j.url), header: header};
    } catch (e) {}
  }
  if (isPlayableUrl(o.u)) return {parse: 0, url: o.u, header: header};
  return null;
}

// 首页 10 分钟、分类 5 分钟、详情 30 分钟、搜索 5 分钟缓存：只缓存成功且非空结果；读写异常忽略不影响原逻辑
const LIST_CACHE_TTL = 300000;
const HOME_CACHE_TTL = 600000;
const DETAIL_CACHE_TTL = 30 * 60 * 1000;
const SEARCH_CACHE_TTL = 300000;
const MGTV_HOME_CACHE_KEY = "mgtv_home_v1";

// mgtv_titles 剧集 URL→片名映射上限：超出按 Object.keys 顺序淘汰最旧条目（读取方逻辑不变）
const MGTV_TITLES_LIMIT = 3000;

function mgtvStrHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function mgtvCacheGet(key, ttl) {
  try {
    const raw = local.get(key);
    if (!raw) return null;
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!o || typeof o.t !== "number" || !o.d || typeof o.d !== "object") return null;
    const age = Date.now() - o.t;
    const maxAge = typeof ttl === "number" && ttl > 0 ? ttl : LIST_CACHE_TTL;
    if (!(age >= 0 && age <= maxAge)) return null;
    return o.d;
  } catch (e) {
    return null;
  }
}

function mgtvCacheSet(key, data) {
  try {
    local.set(key, JSON.stringify({t: Date.now(), d: data}));
  } catch (e) {}
}

// 详情缓存索引：限制详情 key 数量并清理过期条目（TTL 与详情缓存一致，30 分钟），读写异常忽略
const MGTV_DETAIL_IDX_KEY = "mgtv_detail_idx";
const MGTV_DETAIL_CACHE_INDEX_LIMIT = 200;

function mgtvReadDetailIdx() {
  try {
    const raw = local.get(MGTV_DETAIL_IDX_KEY);
    if (!raw) return {};
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const out = {};
    Object.keys(o).forEach((k) => {
      if (typeof o[k] === "number" && isFinite(o[k])) out[k] = o[k];
    });
    return out;
  } catch (e) {
    return {};
  }
}

function mgtvPruneDetailCache(key) {
  try {
    const now = Date.now();
    const idx = mgtvReadDetailIdx();
    if (key) idx[key] = now;
    const fresh = {};
    Object.keys(idx).forEach((k) => {
      if (now - idx[k] > DETAIL_CACHE_TTL) {
        try { local.delete(k); } catch (e) {}
      } else {
        fresh[k] = idx[k];
      }
    });
    const keys = Object.keys(fresh);
    if (keys.length > MGTV_DETAIL_CACHE_INDEX_LIMIT) {
      keys.sort((a, b) => fresh[a] - fresh[b]);
      keys.slice(0, keys.length - MGTV_DETAIL_CACHE_INDEX_LIMIT).forEach((k) => {
        delete fresh[k];
        try { local.delete(k); } catch (e) {}
      });
    }
    try { local.set(MGTV_DETAIL_IDX_KEY, JSON.stringify(fresh)); } catch (e) {}
  } catch (e) {}
}

// 分类缓存索引：限制分类 key 数量并清理过期条目（TTL 与列表缓存一致），读写异常忽略
const MGTV_CAT_IDX_KEY = "mgtv_cat_idx";
const MGTV_CAT_CACHE_INDEX_LIMIT = 200;

function mgtvReadCatIdx() {
  try {
    const raw = local.get(MGTV_CAT_IDX_KEY);
    if (!raw) return {};
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const out = {};
    Object.keys(o).forEach((k) => {
      if (typeof o[k] === "number" && isFinite(o[k])) out[k] = o[k];
    });
    return out;
  } catch (e) {
    return {};
  }
}

function mgtvPruneCatCache(key) {
  try {
    const now = Date.now();
    const idx = mgtvReadCatIdx();
    if (key) idx[key] = now;
    const fresh = {};
    Object.keys(idx).forEach((k) => {
      if (now - idx[k] > LIST_CACHE_TTL) {
        try { local.delete(k); } catch (e) {}
      } else {
        fresh[k] = idx[k];
      }
    });
    const keys = Object.keys(fresh);
    if (keys.length > MGTV_CAT_CACHE_INDEX_LIMIT) {
      keys.sort((a, b) => fresh[a] - fresh[b]);
      keys.slice(0, keys.length - MGTV_CAT_CACHE_INDEX_LIMIT).forEach((k) => {
        delete fresh[k];
        try { local.delete(k); } catch (e) {}
      });
    }
    try { local.set(MGTV_CAT_IDX_KEY, JSON.stringify(fresh)); } catch (e) {}
  } catch (e) {}
}

// 搜索缓存索引：独立前缀 mgtv_search_，限制条数并按 5 分钟 TTL 清理过期条目，避免 local 无限增长
const MGTV_SEARCH_IDX_KEY = "mgtv_search_idx";
const MGTV_SEARCH_CACHE_INDEX_LIMIT = 200;

function mgtvReadSearchIdx() {
  try {
    const raw = local.get(MGTV_SEARCH_IDX_KEY);
    if (!raw) return {};
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const out = {};
    Object.keys(o).forEach((k) => {
      if (typeof o[k] === "number" && isFinite(o[k])) out[k] = o[k];
    });
    return out;
  } catch (e) {
    return {};
  }
}

function mgtvPruneSearchCache(key) {
  try {
    const now = Date.now();
    const idx = mgtvReadSearchIdx();
    if (key) idx[key] = now;
    const fresh = {};
    Object.keys(idx).forEach((k) => {
      if (now - idx[k] > SEARCH_CACHE_TTL) {
        try { local.delete(k); } catch (e) {}
      } else {
        fresh[k] = idx[k];
      }
    });
    const keys = Object.keys(fresh);
    if (keys.length > MGTV_SEARCH_CACHE_INDEX_LIMIT) {
      keys.sort((a, b) => fresh[a] - fresh[b]);
      keys.slice(0, keys.length - MGTV_SEARCH_CACHE_INDEX_LIMIT).forEach((k) => {
        delete fresh[k];
        try { local.delete(k); } catch (e) {}
      });
    }
    try { local.set(MGTV_SEARCH_IDX_KEY, JSON.stringify(fresh)); } catch (e) {}
  } catch (e) {}
}

// 搜索缓存 key：规范化关键词 + 页码 + hash，独立前缀 mgtv_search_，避免特殊字符/超长 key 碰撞
function mgtvSearchCacheKey(keyword, pn) {
  const nk = normSearchText(String(keyword == null ? "" : keyword));
  const page = String(pn);
  const safe = nk.replace(/[^0-9A-Za-z_-]/g, "_").slice(0, 32) || "k";
  return "mgtv_search_" + safe + "_" + page + "_" + mgtvStrHash(nk + "|" + page);
}

function mgtvFilterKey(extend) {
  const e = (extend && typeof extend === "object") ? extend : {};
  return Object.keys(e).sort().map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(String(e[k] === undefined || e[k] === null ? "" : e[k]))).join("&");
}

function mgtvCatCacheKey(tid, pn, extend) {
  const safeTid = String(tid).replace(/[^0-9A-Za-z_-]/g, "_").slice(0, 32);
  const fk = mgtvFilterKey(extend);
  return "mgtv_cat_" + safeTid + "_" + pn + "_" + mgtvStrHash(String(tid) + "|" + pn + "|" + fk);
}

// 详情缓存 key（普通详情与 hot: 详情都走这里，TTL 30 分钟）
function mgtvDetailCacheKey(id) {
  const s = String(id == null ? "" : id);
  const safe = s.replace(/[^0-9A-Za-z_-]/g, "_").slice(0, 48);
  return "mgtv_detail_" + safe + "_" + mgtvStrHash(s);
}

// 移动搜索接口 403/超时/网络异常冷却：local 时间戳，过期后自动重试；读写异常均不影响搜索主流程
const MGTV_SEARCH_MOBILE_DOWN_KEY = "mgtv_search_mobile_down_until";
const MGTV_SEARCH_MOBILE_DOWN_MS = 10 * 60 * 1000;

function readMgtvMobileDownUntil() {
  try {
    const raw = local.get(MGTV_SEARCH_MOBILE_DOWN_KEY);
    if (raw === null || raw === undefined || raw === "") return 0;
    let v = raw;
    if (typeof raw === "string") {
      const s = raw.trim();
      if (!s) return 0;
      try { v = JSON.parse(s); } catch (e) { v = s; }
    }
    if (v && typeof v === "object" && v.until !== undefined) v = v.until;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (e) {
    return 0;
  }
}

function writeMgtvMobileDownUntil(until) {
  try {
    local.set(MGTV_SEARCH_MOBILE_DOWN_KEY, String(until));
  } catch (e) {}
}

function clearMgtvMobileDownUntil() {
  try {
    if (typeof local.delete === "function") local.delete(MGTV_SEARCH_MOBILE_DOWN_KEY);
    else local.set(MGTV_SEARCH_MOBILE_DOWN_KEY, "");
  } catch (e) {}
}

export default class MgtvSpider extends Spider {
  homeContent(filter) {
    return {class: CLASSES, filters: FILTERS};
  }

  async homeVideoContent() {
    const cached = mgtvCacheGet(MGTV_HOME_CACHE_KEY, HOME_CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    const html = await getText("https://pianku.api.mgtv.com/rider/list/pcweb/v3?platform=pcweb&channelId=2&pn=1&pc=20&hudong=1&_support=10000000&kind=a1&area=a1&year=all&sort=all&chargeInfo=all", {"User-Agent": PC_UA, "Referer": "https://www.mgtv.com/"});
    const j = parseJson(html);
    const list = ((j && j.data && j.data.hitDocs) || []).map((it) => ({
      vod_id: String(it.playPartId || it.clipId || ""),
      vod_name: it.title || "",
      vod_pic: it.img || "",
      vod_remarks: it.updateInfo || (it.rightCorner && it.rightCorner.text) || "",
      type_name: (it.kind || []).slice(0, 2).join(" "),
    }));
    const out = {list};
    if (list.length) mgtvCacheSet(MGTV_HOME_CACHE_KEY, out);
    return out;
  }

  async categoryContent(tid, pg, filter, extend) {
    const f = extend || {};
    const pn = parseInt(pg || "1", 10) || 1;
    const ck = mgtvCatCacheKey(tid, pn, f);
    const cached = mgtvCacheGet(ck);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    const q = [
      "platform=pcweb",
      "channelId=" + encodeURIComponent(String(tid)),
      "pn=" + pn,
      "pc=80",
      "hudong=1",
      "_support=10000000",
      "kind=a1",
      "area=a1",
      "year=" + encodeURIComponent(f.year || "all"),
      "sort=" + encodeURIComponent(f.sort || "all"),
      "chargeInfo=" + encodeURIComponent(f.chargeInfo || "all"),
    ].join("&");
    const html = await getText("https://pianku.api.mgtv.com/rider/list/pcweb/v3?" + q, {"User-Agent": PC_UA, "Referer": "https://www.mgtv.com/"});
    const j = parseJson(html);
    const list = ((j && j.data && j.data.hitDocs) || []).map((it) => ({
      vod_id: String(it.playPartId || it.clipId || ""),
      vod_name: it.title || "",
      vod_pic: it.img || "",
      vod_remarks: it.updateInfo || (it.rightCorner && it.rightCorner.text) || "",
      type_name: (it.kind || []).slice(0, 2).join(" "),
    }));
    const total = (j && j.data && j.data.totalHits) ? Number(j.data.totalHits) : list.length;
    const out = {page: pn, pagecount: Math.max(1, Math.ceil(total / 80)), limit: 80, total, list};
    if (list.length) { mgtvCacheSet(ck, out); mgtvPruneCatCache(ck); }
    return out;
  }

  async hotDetail(vodId) {
    const d = await hotPost("/v3/home/vod_details", {vod_id: String(vodId)});
    const data = (d && d.data) || {};
    const froms = [], plays = [];
    const rows = Array.isArray(data.vod_play_list) ? data.vod_play_list : [];
    // 直出 http 地址的线路优先；加密线路依赖第三方 parse 接口，排在后面
    const hasDirect = (row) => (Array.isArray(row.urls) ? row.urls : []).some((u) => /^https?:/.test((u && u.url) || ""));
    const ordered = rows.filter(hasDirect).concat(rows.filter((row) => !hasDirect(row)));
    ordered.forEach((row, idx) => {
      const urls = Array.isArray(row.urls) ? row.urls : [];
      if (!urls.length) return;
      froms.push(row.flag || row.name || ("线路" + (idx + 1)));
      plays.push(urls.map((u, i) => (u.name || String(i + 1)) + "$" + hotPlayId(row, u)).join("#"));
    });
    return {list: [{
      vod_id: "hot:" + String(vodId),
      vod_name: data.vod_name || "",
      type_name: data.vod_class || "",
      vod_area: data.vod_area || "",
      vod_year: data.vod_year || "",
      vod_actor: data.vod_actor || "",
      vod_director: data.vod_director || "",
      vod_content: stripHtml(data.vod_content || data.vod_blurb || ""),
      vod_remarks: data.vod_remarks || "",
      vod_pic: data.vod_pic || "",
      vod_play_from: froms.join("$$$"),
      vod_play_url: plays.join("$$$"),
    }]};
  }

  async detailContent(ids) {
    const id = String(ids[0] || "");
    const ck = mgtvDetailCacheKey(id);
    const cached = mgtvCacheGet(ck, DETAIL_CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    let out;
    if (id.indexOf("hot:") === 0) {
      out = await this.hotDetail(id.slice(4));
    } else {
      const headers = {"User-Agent": MOBILE_UA, "Referer": "https://www.mgtv.com"};
      let html = await getText("https://pcweb.api.mgtv.com/episode/list?page=1&size=50&video_id=" + encodeURIComponent(id), headers);
      let j = parseJson(html);
      if (!j || !j.data) return {list: []};
      const data = j.data;
      const first = (data.list && data.list[0]) || (data.series && data.series[0]) || {};

      // 多集页：首屏 episode list 到达后立即并发拉取第 2~total 页，与 video/info 等详情请求并行，缩短长剧详情等待
      const totalPage = parseInt(data.total_page || "1", 10) || 1;
      let pagesPromise = null;
      if (totalPage > 1) {
        const pageNums = [];
        for (let i = 2; i <= totalPage; i++) pageNums.push(i);
        pagesPromise = Promise.all(pageNums.map(async (i) => {
          try {
            const p = await getText("https://pcweb.api.mgtv.com/episode/list?page=" + i + "&size=50&video_id=" + encodeURIComponent(id), headers);
            return parseJson(p);
          } catch (e) {
            return null;
          }
        }));
      }

      // 优先用视频 info 接口：页面 HTML 的 pdfh 解析在 FongMi 上字段错位/为空
      let vod = null;
      const vid = first.video_id || first.videoId || first.clip_id || first.clipId;
      if (vid) {
        const ij = parseJson(await getText("https://pcweb.api.mgtv.com/video/info?vid=" + encodeURIComponent(vid), headers));
        const info = ij && ij.data && ij.data.info;
        if (info) {
          const kw = String(((ij.data.video || {}).keyWord) || "").trim().split(/\s+/).filter(Boolean);
          const det = info.detail || {};
          vod = {
            vod_id: id,
            vod_name: info.title || info.clipName || kw[0] || "",
            // detail.kind 最可靠；无 detail 时再按 keyWord 第3个词作类型启发式解析
            type_name: String(det.kind || kw[2] || info.fstlvlType || "").replace(/\s*\/\s*/g, ","),
            vod_area: det.area || "",
            vod_year: String(det.releaseTime || "").slice(0, 4),
            // keyWord 第2个通常为导演、其后为演员；detail 里 leader/director 更准，优先用
            vod_actor: String(det.leader || "").replace(/\s*\/\s*/g, ",") || kw.slice(3).join(","),
            vod_director: det.director || kw[1] || "",
            vod_content: stripHtml(det.story || info.desc || ""),
            vod_remarks: det.updateInfo || (data.total ? "全" + data.total + "集" : ""),
            vod_pic: info.clipImage2 || info.clipImage || info.videoImage || "",
            vod_play_from: "mgtv",
          };
        }
      }

      if (!vod) {
        // 旧逻辑：info 接口失败时保留 HTML 解析兜底
        let ourl = first.url || "";
        if (ourl && !/^http/.test(ourl)) ourl = "https://www.mgtv.com" + ourl;
        let page = "";
        if (ourl) {
          page = await getText(ourl, headers);
          if (page.includes("window.location =")) {
            const meta = pdfh(page, "meta[http-equiv=refresh]&&content");
            if (meta && meta.includes("url=")) {
              ourl = meta.split("url=")[1];
              page = await getText(ourl, headers);
            }
          }
        }
        vod = {vod_id: id, vod_play_from: "mgtv"};
        try {
          const details = pdfh(page, ".m-details&&Html").replace(/h1>/, "h6>").replace(/div/g, "br");
          let actor, director, time;
          if (/播出时间/.test(details)) {
            actor = pdfh(page, "p:eq(5)&&Text").substr(0, 25);
            director = pdfh(page, "p:eq(4)&&Text");
            time = pdfh(page, "p:eq(3)&&Text");
          } else {
            actor = pdfh(page, "p:eq(4)&&Text").substr(0, 25);
            director = pdfh(page, "p:eq(3)&&Text");
            time = "已完结";
          }
          const img = pd(page, ".video-img&&img&&src");
          const content = pdfh(page, ".desc&&Text").split("简介：")[1] || "";
          const name = pdfh(page, ".vt-txt&&Text");
          const typeName = pdfh(page, "p:eq(0)&&Text").substr(0, 6);
          vod.vod_name = name || typeName;
          vod.type_name = typeName;
          vod.vod_area = pdfh(page, "p:eq(1)&&Text");
          vod.vod_actor = actor;
          vod.vod_director = director;
          vod.vod_remarks = time;
          vod.vod_pic = img;
          vod.vod_content = content;
        } catch (e) {
          vod.vod_name = vod.vod_name || "";
        }
      }

      const eps = [];
      const addPage = (d) => {
        ((d && d.list) || []).forEach((it) => {
          if ((d.total === 1 && d.list.length === 1) || it.isIntact == "1") {
            const u = /^http/.test(it.url || "") ? it.url : "https://www.mgtv.com" + (it.url || "");
            if (u && u !== "https://www.mgtv.com") eps.push((it.t4 || it.t1 || "") + "$" + u);
          }
        });
      };
      addPage(data);
      if (pagesPromise) {
        const pageResults = await pagesPromise;
        pageResults.forEach((pj) => {
          if (pj && pj.data) addPage(pj.data);
        });
      }
      vod.vod_play_url = eps.join("#");
      try {
        const map = local.get("mgtv_titles") || {};
        eps.forEach((line) => {
          const i = line.indexOf("$");
          if (i > 0) {
            const u = line.slice(i + 1).split("?")[0];
            // 先 delete 再赋值：使最近访问的条目排到对象末尾，作为“最新”
            delete map[u];
            map[u] = vod.vod_name || "";
          }
        });
        // 超过上限时按 Object.keys 顺序从最旧开始删除，直到不超过上限
        const keys = Object.keys(map);
        if (keys.length > MGTV_TITLES_LIMIT) {
          keys.slice(0, keys.length - MGTV_TITLES_LIMIT).forEach((k) => { delete map[k]; });
        }
        local.set("mgtv_titles", map);
      } catch (e) {}
      out = {list: [vod]};
    }
    // 只缓存有播放地址的详情（含 hot: 详情）；空结果/接口失败/无播放地址不缓存
    const v0 = out && out.list && out.list[0];
    if (v0 && typeof v0.vod_play_url === "string" && v0.vod_play_url.trim()) {
      mgtvCacheSet(ck, out);
      mgtvPruneDetailCache(ck);
    }
    return out;
  }

  async searchContent(key, quick, pg) {
    const pn = Math.max(1, parseInt(pg || "1", 10) || 1);
    const sk = mgtvSearchCacheKey(key, pn);
    const cached = mgtvCacheGet(sk, SEARCH_CACHE_TTL);
    if (cached && Array.isArray(cached.list) && cached.list.length) {
      // 旧缓存命中后仍按标题过滤；全部无关时忽略缓存重新请求
      const fl = cached.list.filter((x) => x && titleMatchesKeyword(x.vod_name, key));
      if (fl.length) {
        const hit = Object.assign({}, cached, {list: fl});
        delete hit.total;
        if (typeof hit.page !== "number") hit.page = pn;
        if (typeof hit.pagecount !== "number") hit.pagecount = 1;
        return hit;
      }
    }
    // 移动搜索接口每页 10 条（pc=10）；热门源 /v3/home/search 实测每页 12 条且支持 page 翻页，均无总数
    const MGTV_SEARCH_PAGE_SIZE = 10;
    const HOT_SEARCH_PAGE_SIZE = 12;
    // 搜索总预算 6000ms、单请求上限 5500ms；兜底需剩余 ≥800ms 才发起，且超时不超过剩余预算
    const SEARCH_BUDGET = 6000;
    const SEARCH_REQ_TIMEOUT = 5500;
    const HOT_FALLBACK_MIN_REMAIN = 800;
    const searchStart = Date.now();
    const url = "https://mobileso.bz.mgtv.com/msite/search/v2?q=" + encodeURIComponent(key) + "&pn=" + pn + "&pc=" + MGTV_SEARCH_PAGE_SIZE;
    let html = "";
    const mobileDownUntil = readMgtvMobileDownUntil();
    if (Date.now() < mobileDownUntil) {
      // 移动搜索接口冷却中：跳过请求，直接沿用原有 6s 总预算走热门源兜底
    } else {
      const resp = await getTextResp(url, {"User-Agent": MOBILE_UA, "Referer": "https://www.mgtv.com"}, SEARCH_REQ_TIMEOUT);
      if (resp.status === 403 || resp.netError) {
        writeMgtvMobileDownUntil(Date.now() + MGTV_SEARCH_MOBILE_DOWN_MS);
      } else if (resp.status === 200) {
        clearMgtvMobileDownUntil();
      }
      html = resp.ok ? resp.text : "";
    }
    const j = parseJson(html);
    const list = [];
    const seen = new Set();
    let rawCount = 0;
    if (j && j.data && Array.isArray(j.data.contents)) {
      rawCount = j.data.contents.filter((c) => c && c.type === "media").length;
      j.data.contents.forEach((c) => {
        if (!c || c.type !== "media" || !Array.isArray(c.data) || !c.data[0]) return;
        const item = c.data[0];
        if (item.source !== "imgo") return;
        const m = (item.url || "").match(/.*\/(.*?)\.html/);
        const id = m ? m[1] : "";
        const title = String(item.title || "").replace(/<[^>]*>/g, "").replace(/&[a-z#0-9]+;/gi, "").trim();
        if (!id || seen.has(id) || !titleMatchesKeyword(title, key)) return;
        seen.add(id);
        list.push({
          vod_id: id,
          vod_name: title,
          vod_pic: item.img || "",
          vod_remarks: (item.desc || []).join(","),
        });
      });
    }
    let usedHot = false;
    // 芒果搜索接口 403/无结果时回退热门源；受搜索总预算约束，移动搜索超时后剩余不足则不再兜底
    if (!list.length) {
      const remain = SEARCH_BUDGET - (Date.now() - searchStart);
      if (remain >= HOT_FALLBACK_MIN_REMAIN) {
        usedHot = true;
        const hotTimeout = Math.min(SEARCH_REQ_TIMEOUT, remain);
        const s = await hotPost("/v3/home/search", {keyword: key, page: String(pn)}, hotTimeout);
        const arr = (s && s.data && s.data.list) || [];
        rawCount = arr.length;
        arr.forEach((it) => {
          if (!it || !it.vod_id) return;
          const name = String(it.vod_name || "").replace(/<[^>]*>/g, "").replace(/&[a-z#0-9]+;/gi, "").trim();
          if (!titleMatchesKeyword(name, key)) return;
          const vid = "hot:" + String(it.vod_id);
          if (seen.has(vid)) return;
          seen.add(vid);
          list.push({
            vod_id: vid,
            vod_name: name,
            vod_pic: it.vod_pic || "",
            vod_remarks: it.vod_remarks || it.vod_year || "",
            type_name: it.vod_class || it.vod_area || "",
            vod_actor: it.vod_actor || "",
          });
        });
      }
    }
    const pageSize = usedHot ? HOT_SEARCH_PAGE_SIZE : MGTV_SEARCH_PAGE_SIZE;
    // 按最终使用的来源判断原始页是否满页；过滤后为空不提供下一页，不再按上游原始 total 推导
    const pagecount = !list.length ? pn : (rawCount >= pageSize ? pn + 1 : pn);
    const result = {list, page: pn, pagecount};
    // 只缓存成功且过滤后非空的结果；空结果/异常不缓存
    if (list.length) {
      mgtvCacheSet(sk, result);
      mgtvPruneSearchCache(sk);
    }
    return result;
  }

  async proxy(params) {
    const p = params || {};
    const target = String(p.url || "").trim();
    if (!/^https?:\/\//i.test(target) || target.indexOf(".m3u8") < 0) return [400, "text/plain; charset=utf-8", "bad m3u8 url"];
    // 拉取/过滤失败时回退原始 m3u8（最差有广告但能播），让播放器跟随 302
    const fallback = () => [302, "text/plain; charset=utf-8", "", {"Location": target}];
    try {
      const headers = {"User-Agent": p.ua || "Mozilla/5.0"};
      if (p.ref) headers["Referer"] = p.ref;
      const r = await net.req(target, {headers, timeout: 8000});
      if (!r || r.error || Number(r.code) < 200 || Number(r.code) >= 300) return fallback();
      const text = String(r.content || "");
      const trimmed = text.replace(/^\uFEFF/, "").trimStart();
      if (!trimmed || !/^#EXTM3U/i.test(trimmed)) return fallback();
      const out = filterM3u8Ads(text, target, this, p.ua || "", p.ref || "");
      return [200, "application/vnd.apple.mpegurl; charset=utf-8", out, {"Cache-Control": "no-cache"}];
    } catch (e) {
      return fallback();
    }
  }

  async playerContent(flag, id, vipFlags) {
    const raw = String(id || "");
    if (raw.indexOf("hotplay:") === 0) {
      const resolved = await resolveHotPlay(raw);
      if (resolved) return wrapAdProxy(this, resolved);
      // 解析全部失败时不能返回 {parse:0, url:""}（空 URL 直链会被播放器当媒体地址导致 unsupported）；
      // 尽量从 payload 还原可嗅探的原始 http 地址交给 FongMi WebView/解析器（parse:1）
      let fbUrl = "";
      const fbHeader = {};
      try {
        const o = parseJson(b64decode(raw.slice(8)));
        if (o) {
          if (o.a) fbHeader["User-Agent"] = o.a;
          if (o.r) fbHeader["Referer"] = o.r;
          const u = String(o.u || "").trim();
          const r = String(o.r || "").trim();
          if (/^https?:\/\//i.test(u)) fbUrl = u;
          else if (/^https?:\/\//i.test(r)) fbUrl = r;
        }
      } catch (e) {}
      // 即使 payload 无效拿不到地址，也返回 parse:1 而非 parse:0 空 URL
      return {parse: 1, url: fbUrl, header: fbHeader};
    }
    const pageUrl = raw.split("?")[0];
    const cached = readPlayCache(pageUrl);
    if (cached && await isDirectPlayable(cached)) return wrapAdProxy(this, cached);
    let resolved = await resolveMgtv(pageUrl);
    if (resolved && !(await isDirectPlayable(resolved))) resolved = null;
    if (!resolved) {
      let title = "";
      try {
        const map = local.get("mgtv_titles") || {};
        title = map[pageUrl] || "";
      } catch (e) {}
      if (title) resolved = await resolveHot(title);
    }
    if (resolved) {
      writePlayCache(pageUrl, resolved);
      return wrapAdProxy(this, resolved);
    }
    // resolveMgtv 与热门源兜底均失败：pageUrl 为有效网页地址时交给 FongMi WebView/解析器嗅探（parse:1），
    // 不能把 HTML 网页当 parse:0 直链
    if (/^https?:\/\//i.test(pageUrl)) return {parse: 1, url: pageUrl, header: {}};
    return {parse: 1, url: "", header: {}};
  }
}
