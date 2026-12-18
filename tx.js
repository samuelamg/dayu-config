import {Spider, net, joinUrl, local} from "catvod";
import "./lib/js/crypto-js.js";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
const UA_SEARCH = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/98.0.4758.139 Safari/537.36";
const PAGE_API = "https://pbaccess.video.qq.com/trpc.universal_backend_service.page_server_rpc.PageServer/GetPageData?video_appid=1000005&vplatform=2&vversion_name=8.9.10&new_mark_label_enabled=1";
const SEARCH_API = "https://pbaccess.video.qq.com/trpc.videosearch.mobile_search.MultiTerminalSearch/MbSearch?vplatform=2";
const CLASSES = [
  {
    "type_id": "100113",
    "type_name": "4K电视剧"
  },
  {
    "type_id": "100173",
    "type_name": "4K电影"
  },
  {
    "type_id": "100109",
    "type_name": "4K综艺"
  },
  {
    "type_id": "100105",
    "type_name": "4K纪录片"
  },
  {
    "type_id": "100119",
    "type_name": "4K动漫"
  },
  {
    "type_id": "100150",
    "type_name": "4K少儿"
  },
  {
    "type_id": "110755",
    "type_name": "4K短剧"
  }
];
const FILTERS = {
  "100113": [
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最热",
          "v": "75"
        },
        {
          "n": "最新",
          "v": "79"
        },
        {
          "n": "好评",
          "v": "16"
        }
      ]
    },
    {
      "key": "feature",
      "name": "类型",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "爱情",
          "v": "1"
        },
        {
          "n": "古装",
          "v": "2"
        },
        {
          "n": "悬疑",
          "v": "3"
        },
        {
          "n": "都市",
          "v": "4"
        },
        {
          "n": "家庭",
          "v": "5"
        },
        {
          "n": "喜剧",
          "v": "6"
        },
        {
          "n": "传奇",
          "v": "7"
        },
        {
          "n": "武侠",
          "v": "8"
        },
        {
          "n": "军旅",
          "v": "9"
        },
        {
          "n": "权谋",
          "v": "10"
        },
        {
          "n": "革命",
          "v": "11"
        },
        {
          "n": "现实",
          "v": "13"
        },
        {
          "n": "青春",
          "v": "14"
        },
        {
          "n": "猎奇",
          "v": "15"
        },
        {
          "n": "科幻",
          "v": "16"
        },
        {
          "n": "竞技",
          "v": "17"
        },
        {
          "n": "玄幻",
          "v": "18"
        }
      ]
    },
    {
      "key": "iyear",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "2026",
          "v": "2026"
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
        }
      ]
    }
  ],
  "100173": [
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最热",
          "v": "75"
        },
        {
          "n": "最新",
          "v": "83"
        },
        {
          "n": "好评",
          "v": "81"
        }
      ]
    },
    {
      "key": "type",
      "name": "类型",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "犯罪",
          "v": "4"
        },
        {
          "n": "励志",
          "v": "2"
        },
        {
          "n": "喜剧",
          "v": "100004"
        },
        {
          "n": "热血",
          "v": "100061"
        },
        {
          "n": "悬疑",
          "v": "100009"
        },
        {
          "n": "爱情",
          "v": "100005"
        },
        {
          "n": "科幻",
          "v": "100012"
        },
        {
          "n": "恐怖",
          "v": "100010"
        },
        {
          "n": "动画",
          "v": "100015"
        },
        {
          "n": "战争",
          "v": "100006"
        },
        {
          "n": "家庭",
          "v": "100017"
        },
        {
          "n": "剧情",
          "v": "100022"
        },
        {
          "n": "奇幻",
          "v": "100016"
        },
        {
          "n": "武侠",
          "v": "100011"
        },
        {
          "n": "历史",
          "v": "100021"
        },
        {
          "n": "老片",
          "v": "100013"
        },
        {
          "n": "西部",
          "v": "3"
        },
        {
          "n": "记录片",
          "v": "100020"
        }
      ]
    },
    {
      "key": "year",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "2026",
          "v": "2026"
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
        }
      ]
    }
  ],
  "100109": [
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最热",
          "v": "75"
        },
        {
          "n": "最新",
          "v": "23"
        }
      ]
    },
    {
      "key": "iyear",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "2026",
          "v": "2026"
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
        }
      ]
    }
  ],
  "100105": [
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最热",
          "v": "75"
        },
        {
          "n": "最新",
          "v": "74"
        }
      ]
    },
    {
      "key": "itrailer",
      "name": "出品方",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "BBC",
          "v": "1"
        },
        {
          "n": "国家地理",
          "v": "4"
        },
        {
          "n": "HBO",
          "v": "3175"
        },
        {
          "n": "NHK",
          "v": "2"
        },
        {
          "n": "历史频道",
          "v": "7"
        },
        {
          "n": "ITV",
          "v": "3530"
        },
        {
          "n": "探索频道",
          "v": "3174"
        },
        {
          "n": "ZDF",
          "v": "3176"
        },
        {
          "n": "腾讯自制",
          "v": "15"
        },
        {
          "n": "合作机构",
          "v": "6"
        },
        {
          "n": "其他",
          "v": "5"
        }
      ]
    },
    {
      "key": "type",
      "name": "类型",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "自然",
          "v": "4"
        },
        {
          "n": "美食",
          "v": "10"
        },
        {
          "n": "社会",
          "v": "3"
        },
        {
          "n": "人文",
          "v": "6"
        },
        {
          "n": "历史",
          "v": "1"
        },
        {
          "n": "军事",
          "v": "2"
        },
        {
          "n": "科技",
          "v": "8"
        },
        {
          "n": "财经",
          "v": "14"
        },
        {
          "n": "探险",
          "v": "15"
        },
        {
          "n": "罪案",
          "v": "7"
        },
        {
          "n": "竞技",
          "v": "12"
        },
        {
          "n": "旅游",
          "v": "11"
        }
      ]
    }
  ],
  "100119": [
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最热",
          "v": "75"
        },
        {
          "n": "最新",
          "v": "83"
        },
        {
          "n": "好评",
          "v": "81"
        }
      ]
    },
    {
      "key": "area",
      "name": "地区",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "内地",
          "v": "1"
        },
        {
          "n": "日本",
          "v": "2"
        },
        {
          "n": "欧美",
          "v": "3"
        },
        {
          "n": "其他",
          "v": "4"
        }
      ]
    },
    {
      "key": "type",
      "name": "类型",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "玄幻",
          "v": "9"
        },
        {
          "n": "科幻",
          "v": "4"
        },
        {
          "n": "武侠",
          "v": "13"
        },
        {
          "n": "冒险",
          "v": "3"
        },
        {
          "n": "战斗",
          "v": "5"
        },
        {
          "n": "搞笑",
          "v": "1"
        },
        {
          "n": "恋爱",
          "v": "7"
        },
        {
          "n": "魔幻",
          "v": "6"
        },
        {
          "n": "竞技",
          "v": "20"
        },
        {
          "n": "悬疑",
          "v": "17"
        },
        {
          "n": "日常",
          "v": "15"
        },
        {
          "n": "校园",
          "v": "16"
        },
        {
          "n": "真人",
          "v": "18"
        },
        {
          "n": "推理",
          "v": "14"
        },
        {
          "n": "历史",
          "v": "19"
        },
        {
          "n": "经典",
          "v": "3"
        },
        {
          "n": "其他",
          "v": "12"
        }
      ]
    },
    {
      "key": "iyear",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "2026",
          "v": "2026"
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
        }
      ]
    }
  ],
  "100150": [
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最热",
          "v": "75"
        },
        {
          "n": "最新",
          "v": "76"
        },
        {
          "n": "好评",
          "v": "20"
        }
      ]
    },
    {
      "key": "sex",
      "name": "性别",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "女孩",
          "v": "1"
        },
        {
          "n": "男孩",
          "v": "2"
        }
      ]
    },
    {
      "key": "area",
      "name": "地区",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "内地",
          "v": "3"
        },
        {
          "n": "日本",
          "v": "2"
        },
        {
          "n": "其他",
          "v": "1"
        }
      ]
    },
    {
      "key": "iyear",
      "name": "年龄段",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "0-3岁",
          "v": "1"
        },
        {
          "n": "4-6岁",
          "v": "2"
        },
        {
          "n": "7-9岁",
          "v": "3"
        },
        {
          "n": "10岁以上",
          "v": "4"
        },
        {
          "n": "全年龄段",
          "v": "7"
        }
      ]
    }
  ],
  "110755": [
    {
      "key": "sort",
      "name": "排序",
      "value": [
        {
          "n": "最热",
          "v": "75"
        },
        {
          "n": "最新",
          "v": "83"
        },
        {
          "n": "好评",
          "v": "81"
        }
      ]
    },
    {
      "key": "iyear",
      "name": "年代",
      "value": [
        {
          "n": "全部",
          "v": "-1"
        },
        {
          "n": "2026",
          "v": "2026"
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
        }
      ]
    }
  ]
};

async function getText(url, headers = {"User-Agent": UA}, timeout = 10000) {
  try {
    const r = await net.req(url, {headers, timeout});
    if (!r || r.error || r.code < 200 || r.code >= 300) return "";
    return r.content || "";
  } catch (e) {
    return "";
  }
}

async function postJson(url, body, headers = {}) {
  try {
    const h = Object.assign({"User-Agent": UA, "Content-Type": "application/json", "Origin": "https://v.qq.com", "Referer": "https://v.qq.com/"}, headers);
    const r = await net.req(url, {method: "post", body: JSON.stringify(body), headers: h, timeout: 10000});
    if (!r || r.error || r.code < 200 || r.code >= 300) return null;
    return JSON.parse(r.content || "");
  } catch (e) {
    return null;
  }
}

function parseQZ(text) {
  if (!text) return null;
  const i = text.indexOf("{");
  if (i < 0) return null;
  let s = text.slice(i).trim().replace(/;+$/, "");
  try { return JSON.parse(s); } catch (e) { return null; }
}

function videoItems(j) {
  const out = [];
  const list = (j && j.data && j.data.module_list_datas) || [];
  if (!list.length) return out;
  const mods = list[list.length - 1].module_datas || [];
  if (!mods.length) return out;
  const items = mods[mods.length - 1].item_data_lists && mods[mods.length - 1].item_data_lists.item_datas;
  if (!items) return out;
  items.forEach((it) => {
    const p = it && it.item_params;
    if (p && p.cid) {
      out.push({
        vod_id: String(p.cid),
        vod_name: p.title || p.series_name || "",
        vod_pic: p.new_pic_vt || p.new_pic_hz || "",
        vod_remarks: p.second_title || p.year || "",
      });
    }
  });
  return out;
}

// FongMi extend key -> 腾讯 filter_url 参数名，顺序与原 drpy 规则 filter_url 一致
const FILTER_PARAM_MAP = [
  ["sort", "sort"],
  ["iyear", "iyear"],
  ["year", "year"],
  ["type", "itype"],
  ["feature", "ifeature"],
  ["area", "iarea"],
  ["itrailer", "itrailer"],
  ["sex", "gender"],
];

function buildFilterParams(tid, extend) {
  const e = (extend && typeof extend === "object") ? extend : {};
  const allowed = (FILTERS[String(tid)] || []).map((g) => g.key);
  const vals = {sort: "75", iyear: "-1", year: "-1", itype: "-1", ifeature: "-1", iarea: "-1", itrailer: "-1", gender: "-1"};
  for (const pair of FILTER_PARAM_MAP) {
    const key = pair[0], param = pair[1];
    if (allowed.indexOf(key) < 0) continue;
    let v = e[key];
    if (v === undefined || v === null || v === "") v = param === "sort" ? "75" : "-1";
    vals[param] = String(v);
  }
  return FILTER_PARAM_MAP.map((pair) => pair[1] + "=" + encodeURIComponent(vals[pair[1]])).join("&");
}

function pageContextKey(tid, filterParams) {
  return "page_context_" + tid + "_" + filterParams;
}

function pageBody(tid, pg, filterParams) {
  const fp = filterParams || "sort=75";
  const body = {
    page_params: {
      channel_id: String(tid),
      filter_params: fp,
      page_type: "channel_operation",
      page_id: "channel_list_second_page",
    },
  };
  if (pg > 1) {
    try {
      const ctx = local.get(pageContextKey(tid, fp));
      if (ctx) body.page_context = typeof ctx === "string" ? ctx : JSON.stringify(ctx);
    } catch (e) {}
  }
  return body;
}


// 校验解析结果是否为可播放地址：排除原页面 / 腾讯网页等非媒体地址
function isPlayableUrl(u, pageUrl) {
  if (!u || typeof u !== "string") return false;
  const s = u.trim();
  if (!/^https?:\/\//i.test(s)) return false;
  const base = s.split("#")[0].split("?")[0];
  if (pageUrl && base === String(pageUrl).split("?")[0].split("#")[0]) return false;
  let host = "";
  try { host = base.replace(/^https?:\/\//i, "").split("/")[0].split(":")[0].toLowerCase(); } catch (e) {}
  if (/(^|\.)(v\.qq\.com|m\.qq\.com|film\.qq\.com|mgtv\.com|mgtv\.com\.cn)$/.test(host)) return false;
  if (/\.(html?|shtml)$/i.test(base)) return false;
  if (/\.(m3u8|mp4|ts|flv|mpd|mov|mkv|m4v|webm)(?=$|[?&#])/i.test(s)) return true;
  if (/(m3u8|playurl|play_url|\/play\/|\.ts\b)/i.test(s)) return true;
  // 解析接口返回的其它直链（如带签名的 CDN 播放地址）
  return true;
}

// 解析 j.url：raw http / base64(http) / base64(ldmax.cooom 加密串)
function decodeParseUrl(raw, pageUrl) {
  let u = String(raw || "").trim();
  if (!u) return "";
  if (!/^https?:\/\//i.test(u)) {
    let dec = "";
    try { dec = CryptoJS.enc.Base64.parse(u).toString(CryptoJS.enc.Utf8); } catch (e) {}
    if (dec && dec.includes("ldmax.cooom")) {
      const rest = dec.replace(/^https?:\/\/ldmax\.cooom\//, "");
      if (rest.length < 16) return "";
      const key = rest.substring(0, 16).split("").reverse().join("");
      let plain = "";
      try {
        const out = CryptoJS.AES.decrypt({ciphertext: CryptoJS.enc.Base64.parse(rest.substring(16))}, CryptoJS.enc.Utf8.parse(key), {iv: CryptoJS.enc.Utf8.parse(key), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7});
        plain = out.toString(CryptoJS.enc.Utf8);
      } catch (e) { return ""; }
      if (!plain) return "";
      u = plain;
    } else if (dec && /^https?:\/\//i.test(dec)) {
      u = dec;
    } else {
      return "";
    }
  }
  u = u.trim();
  return isPlayableUrl(u, pageUrl) ? u : "";
}

// 解析结果短时缓存：只缓存解析成功且校验通过的直链，TTL 3 分钟（m3u8 链接可能过期，保守取值）
const PARSE_CACHE_TTL = 180000;
const PARSE_CACHE_PREFIX = "tx_parse_";
const PARSE_TIMEOUT = 4500;
const PARSE_TOTAL_BUDGET = 8000;
const PARSE_ATTEMPTS = 2;
// 预留给腾讯官方 getinfo 免费直出兜底（仅免费内容返回完整时长；VIP/试看严格拒绝）
const OFFICIAL_RESERVE = 1800;
const OFFICIAL_TIMEOUT = 2500;
const TENCENT_GETINFO = "https://vv.video.qq.com/getinfo?platform=101001&charge=0&otype=json&defn=shd&defnpayver=1&vids=";

function readParseCache(pageUrl) {
  try {
    const raw = local.get(PARSE_CACHE_PREFIX + pageUrl);
    if (!raw) return null;
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!o || typeof o.u !== "string" || !isPlayableUrl(o.u, pageUrl)) return null;
    const age = Date.now() - Number(o.t || 0);
    if (!(age >= 0 && age <= PARSE_CACHE_TTL)) return null;
    return {url: o.u, header: (o.h && typeof o.h === "object") ? o.h : {}};
  } catch (e) {
    return null;
  }
}

function writeParseCache(pageUrl, r) {
  try {
    if (!r || typeof r.url !== "string" || !isPlayableUrl(r.url, pageUrl)) return;
    local.set(PARSE_CACHE_PREFIX + pageUrl, JSON.stringify({u: r.url, h: r.header || {}, t: Date.now()}));
  } catch (e) {}
}

async function fetchParseOnce(base, pageUrl, timeout) {
  let html = "";
  try {
    html = await getText(base + encodeURIComponent(pageUrl), {"User-Agent": UA}, timeout);
  } catch (e) { html = ""; }
  if (!html) return null;
  let j = null;
  try { j = JSON.parse(html); } catch (e) { return null; }
  if (!j || String(j.code) !== "200" || !j.url) return null;
  const u = decodeParseUrl(j.url, pageUrl);
  if (!u) return null;
  return {url: u, header: j.UA ? {"User-Agent": String(j.UA)} : {}};
}

// 从腾讯播放页 URL 提取 vid（如 /x/cover/<cid>/<vid>.html）
function extractTencentVid(pageUrl) {
  const s = String(pageUrl || "");
  let m = s.match(/\/([a-zA-Z0-9]{6,24})\.html(?:$|[?#])/);
  if (m) return m[1];
  m = s.match(/[?&](?:vid|video_id|vids)=([a-zA-Z0-9]{6,24})/);
  return m ? m[1] : "";
}

// 腾讯官方 getinfo 免费内容直出：仅接受完整正片（code=0.0 / exem=0 且 preview 不小于总时长 90%），
// 实测 VIP 内容虽也返回 fvkey，但实际仅 205s 试看片段（code=0.2 / exem=2），此处直接拒绝
async function resolveTencentFree(pageUrl, deadline) {
  const vid = extractTencentVid(pageUrl);
  if (!vid) return null;
  const left1 = deadline - Date.now();
  if (left1 < 300) return null;
  let text = "";
  try {
    text = await getText(TENCENT_GETINFO + encodeURIComponent(vid), {"User-Agent": UA, "Referer": "https://v.qq.com/"}, Math.max(300, Math.min(OFFICIAL_TIMEOUT, left1)));
  } catch (e) { text = ""; }
  if (!text) return null;
  const j = parseQZ(text);
  if (!j || String(j.code) !== "0.0" || Number(j.exem) !== 0) return null;
  const vi = j.vl && j.vl.vi && j.vl.vi[0];
  if (!vi || !vi.fn || !vi.fvkey || !vi.ul || !Array.isArray(vi.ul.ui)) return null;
  const td = Number(vi.td || 0);
  const pv = Number(j.preview || 0);
  if (td > 0 && pv > 0 && pv < td * 0.9) return null;
  const ui = vi.ul.ui.find((x) => x && typeof x.url === "string" && /^https?:\/\//i.test(x.url));
  if (!ui) return null;
  const base = ui.url.endsWith("/") ? ui.url : ui.url + "/";
  const u = base + vi.fn + "?vkey=" + vi.fvkey;
  if (!isPlayableUrl(u, pageUrl)) return null;
  // 轻量探测可播放（Range 取文件头），超时/非 200/206 不采用
  const left2 = deadline - Date.now();
  if (left2 < 300) return null;
  try {
    const pr = await net.req(u, {headers: {"User-Agent": UA, "Referer": "https://v.qq.com/", "Range": "bytes=0-15"}, timeout: Math.max(300, Math.min(OFFICIAL_TIMEOUT, left2))});
    if (!pr || pr.error || (Number(pr.code) !== 200 && Number(pr.code) !== 206) || !pr.content) return null;
  } catch (e) { return null; }
  return {url: u, header: {"User-Agent": UA, "Referer": "https://v.qq.com/"}};
}

async function resolveParse(pageUrl) {
  const cached = readParseCache(pageUrl);
  if (cached) return cached;
  // 实测 parsesId=4 仍为主解析源（腾讯页约 0.4~3.5s，但偶发 6s+ 后返回“解析失败”）；
  // parsesId=3 为配置内备用（多数快速失败）；均失败/超时后走腾讯官方 getinfo 免费直出兜底
  // （仅 4K短剧等免费内容有效，VIP 内容只返回试看会被拒绝），总预算 8s
  const apis = [
    "http://103.236.55.163:6565/api/index?parsesId=4&appid=10000&videoUrl=",
    "http://103.236.55.163:6565/api/index?parsesId=3&appid=10000&videoUrl=",
  ];
  const deadline = Date.now() + PARSE_TOTAL_BUDGET;
  const parseDeadline = deadline - OFFICIAL_RESERVE;
  for (const base of apis) {
    for (let attempt = 0; attempt < PARSE_ATTEMPTS; attempt++) {
      const remain = parseDeadline - Date.now();
      if (remain < 300) break;
      const started = Date.now();
      const timeout = Math.max(300, Math.min(PARSE_TIMEOUT, remain));
      const r = await fetchParseOnce(base, pageUrl, timeout);
      if (r) {
        writeParseCache(pageUrl, r);
        return r;
      }
      // 本次已耗时较长：不再重试同一接口，留时间给备用接口/官方兜底
      if (Date.now() - started > 2000) break;
    }
    if (parseDeadline - Date.now() < 300) break;
  }
  if (deadline - Date.now() >= 300) {
    const r = await resolveTencentFree(pageUrl, deadline);
    if (r) {
      writeParseCache(pageUrl, r);
      return r;
    }
  }
  return null;
}

// 首页/分类短时缓存（TTL 5 分钟）：只缓存成功且非空结果；读写异常忽略不影响原逻辑
const LIST_CACHE_TTL = 300000;
const TX_HOME_CACHE_KEY = "tx_home_v1";

function txStrHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function txCacheGet(key) {
  try {
    const raw = local.get(key);
    if (!raw) return null;
    const o = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!o || typeof o.t !== "number" || !o.d || typeof o.d !== "object") return null;
    const age = Date.now() - o.t;
    if (!(age >= 0 && age <= LIST_CACHE_TTL)) return null;
    return o.d;
  } catch (e) {
    return null;
  }
}

function txCacheSet(key, data) {
  try {
    local.set(key, JSON.stringify({t: Date.now(), d: data}));
  } catch (e) {}
}

function txCatCacheKey(tid, pg, filterParams) {
  const safeTid = String(tid).replace(/[^0-9A-Za-z_-]/g, "_").slice(0, 32);
  return "tx_cat_" + safeTid + "_" + pg + "_" + txStrHash(String(tid) + "|" + pg + "|" + String(filterParams));
}

export default class TxSpider extends Spider {
  homeContent(filter) {
    return {class: CLASSES, filters: FILTERS};
  }

  async homeVideoContent() {
    const cached = txCacheGet(TX_HOME_CACHE_KEY);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    const all = [];
    const cats = ["100173", "100113", "100119"];
    for (const cid of cats) {
      const j = await postJson(PAGE_API, pageBody(cid, 1));
      videoItems(j).forEach((v) => all.push(v));
    }
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = all[i]; all[i] = all[j]; all[j] = t;
    }
    const out = {list: all.slice(0, 20)};
    if (out.list.length) txCacheSet(TX_HOME_CACHE_KEY, out);
    return out;
  }

  async categoryContent(tid, pg, filter, extend) {
    const p = parseInt(pg || "1", 10) || 1;
    const fp = buildFilterParams(tid, extend);
    const ck = txCatCacheKey(tid, p, fp);
    const cached = txCacheGet(ck);
    if (cached && Array.isArray(cached.list) && cached.list.length) return cached;
    let j = await postJson(PAGE_API, pageBody(tid, p, fp));
    if (!j || !j.data) {
      // fallback: try first page context-less
      j = await postJson(PAGE_API, {page_params: {channel_id: String(tid), filter_params: fp, page_type: "channel_operation", page_id: "channel_list_second_page"}});
    }
    const list = videoItems(j);
    if (j && j.data && j.data.has_next_page && j.data.next_page_context) {
      try { local.set(pageContextKey(tid, fp), JSON.stringify(j.data.next_page_context)); } catch (e) {}
    }
    const out = {page: p, pagecount: list.length ? p + 1 : p, limit: 20, total: list.length, list};
    if (list.length) txCacheSet(ck, out);
    return out;
  }

  async detailContent(ids) {
    const cid = String(ids[0] || "");
    const input = "https://node.video.qq.com/x/api/float_vinfo2?cid=" + encodeURIComponent(cid);
    const html = await getText(input);
    let json = null;
    try { json = JSON.parse(html); } catch (e) {}
    if (!json || !json.c) return {list: []};
    const vod = {
      vod_id: cid,
      vod_name: json.c.title || "",
      type_name: Array.isArray(json.typ) ? json.typ.join(",") : String(json.typ || ""),
      vod_actor: Array.isArray(json.nam) ? json.nam.join(",") : String(json.nam || ""),
      vod_year: json.c.year || "",
      vod_content: json.c.description || "",
      vod_remarks: json.rec || "",
      vod_pic: joinUrl(input, json.c.pic || ""),
    };
    const vids = json.c.video_ids || [];
    const items = [];
    if (vids.length === 1) {
      const vid = vids[0];
      const o = parseQZ(await getText("https://union.video.qq.com/fcgi-bin/data?otype=json&tid=1804&appid=20001238&appkey=6c03bbe9658448a4&union_platform=1&idlist=" + encodeURIComponent(vid)));
      const f = o && o.results && o.results[0] && o.results[0].fields;
      items.push({
        title: (f && f.title) || "正片播放",
        url: "https://v.qq.com/x/cover/" + cid + "/" + vid + ".html",
      });
    } else if (vids.length > 1) {
      for (let i = 0; i < vids.length; i += 30) {
        const chunk = vids.slice(i, i + 30);
        const o = parseQZ(await getText("https://union.video.qq.com/fcgi-bin/data?otype=json&tid=1804&appid=20001238&appkey=6c03bbe9658448a4&union_platform=1&idlist=" + encodeURIComponent(chunk.join(","))));
        const results = (o && o.results) || [];
        results.forEach((r) => {
          const f = r.fields || {};
          items.push({
            title: f.title || "",
            pic_url: (f.pic160x90 || "").replace("/160", ""),
            desc: f.video_checkup_time || "",
            url: "https://v.qq.com/x/cover/" + cid + "/" + f.vid + ".html",
            type: f.category_map && f.category_map.length > 1 ? f.category_map[1] : "",
          });
        });
      }
    }
    const playFrom = [];
    const playUrl = [];
    const ygKeywords = ["预告", "花絮", "片花", "特辑", "幕后", "采访", "制作", "MV", "主题曲"];
    const isYg = (it) => it.type && ygKeywords.some((k) => it.type.includes(k));
    const yg = items.filter(isYg);
    const zp = items.filter((it) => !isYg(it));
    if (zp.length > 0) {
      playFrom.push("qq");
      playUrl.push(zp.map((it) => it.title + "$" + it.url).join("#"));
    }
    if (yg.length > 0) {
      const yg1 = yg.filter((it) => it.type && it.type.includes("预告"));
      const yg2 = yg.filter((it) => it.type && (it.type.includes("花絮") || it.type.includes("片花")));
      const yg3 = yg.filter((it) => it.type && (it.type.includes("特辑") || it.type.includes("幕后")));
      if (yg1.length) { playFrom.push("预告"); playUrl.push(yg1.map((it) => it.title + "$" + it.url).join("#")); }
      if (yg2.length) { playFrom.push("花絮片花"); playUrl.push(yg2.map((it) => it.title + "$" + it.url).join("#")); }
      if (yg3.length) { playFrom.push("特辑"); playUrl.push(yg3.map((it) => it.title + "$" + it.url).join("#")); }
    }
    vod.vod_play_from = playFrom.join("$$$");
    vod.vod_play_url = playUrl.join("$$$");
    return {list: [vod]};
  }

  async searchContent(key, quick, pg) {
    const body = {
      version: "25042201",
      clientType: 1,
      filterValue: "",
      uuid: "B1E50847-D25F-4C4B-BBA0-36F0093487F6",
      retry: 0,
      query: key,
      pagenum: 0,
      isPrefetch: true,
      pagesize: 30,
      queryFrom: 0,
      searchDatakey: "",
      transInfo: "",
      isneedQc: true,
      preQid: "",
      adClientInfo: "",
      extraInfo: {
        isNewMarkLabel: "1",
        multi_terminal_pc: "1",
        themeType: "1",
        sugRelatedIds: "{}",
        appVersion: "",
      },
    };
    const j = await postJson(SEARCH_API, body, {"User-Agent": UA_SEARCH});
    const d = (j && j.data) || {};
    const nonMain = ["：", "#", "特辑", "“", "剪辑", "片花", "独家", "专访", "纯享", "制作", "幕后", "宣传", "MV", "主题曲", "插曲", "彩蛋", "精彩", "集锦", "盘点", "回顾", "解说", "评测", "反应", "reaction"];
    const isMain = (t) => t && !t.includes("<em>") && !t.includes("</em>") && !nonMain.some((k) => t.includes(k));
    const isQQ = (sites) => !sites || !Array.isArray(sites) || sites.some((s) => s.enName && s.enName.toLowerCase() === "qq");
    const out = [];
    const seen = new Set();
    const handle = (arr) => {
      (arr || []).forEach((it) => {
        const vi = it && it.videoInfo;
        const id = it && it.doc && it.doc.id;
        if (!id || !vi || !isMain(vi.title) || !isQQ(vi.playSites)) return;
        if (seen.has(id)) return;
        seen.add(id);
        out.push({vod_id: String(id), vod_name: vi.title, vod_pic: vi.imgUrl || "", vod_remarks: vi.secondLine || ""});
      });
    };
    if (d.normalList) handle(d.normalList.itemList);
    (d.areaBoxList || []).forEach((box) => handle(box.itemList));
    return {list: out, page: 1};
  }

  async playerContent(flag, id, vipFlags) {
    const pageUrl = String(id || "").split("?")[0];
    const resolved = await resolveParse(pageUrl);
    if (resolved) return {parse: 0, url: resolved.url, header: resolved.header};
    // 解析全部失败：pageUrl 是腾讯 HTML 网页地址，不能当 parse:0 直链（会报容器 unsupported），
    // 交回 FongMi 用 WebView/解析器嗅探兜底
    return {parse: 1, url: pageUrl, header: {}};
  }
}
