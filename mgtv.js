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

async function resolveMgtv(pageUrl) {
  const m = /(\d+)\.html/.exec(pageUrl);
  if (!m) return null;
  const vid = m[1];
  const headers = {"User-Agent": PC_UA, "Referer": "https://www.mgtv.com/"};
  try {
    const tk2 = makeTk2();
    const a = parseJson(await getText("https://pcweb.api.mgtv.com/player/video?tk2=" + encodeURIComponent(tk2) + "&video_id=" + vid + "&type=pch5", headers));
    const pm2 = a && a.data && a.data.atc && a.data.atc.pm2;
    if (!pm2) return null;
    const u = "https://tinker.glb.mgtv.com/player/getSource?_support=10000000&tk2=" + encodeURIComponent(tk2) + "&pm2=" + encodeURIComponent(pm2) + "&video_id=" + vid + "&type=pch5&auth_mode=1&cxid=&supportMse=1&src=intelmgtv&abroad=10&allowedRC=1";
    const b = parseJson(await getText(u, headers));
    const d = b && b.data;
    if (!d || !Array.isArray(d.stream) || !d.stream.length) return null;
    const stream = pickStream(d.stream);
    if (!stream || !stream.url) return null;
    let dom = d.stream_domain;
    if (Array.isArray(dom)) dom = dom.find((x) => typeof x === "string" && /^http/.test(x));
    if (!dom) dom = "https://pcweb.api.mgtv.com";
    const streamUrl = joinUrl(dom, stream.url);
    const c = parseJson(await getText(streamUrl, headers));
    const finalUrl = c && (c.info || (c.data && c.data.info)) || "";
    if (finalUrl && /^https?:/.test(finalUrl)) {
      return {parse: 0, url: finalUrl, header: {"User-Agent": PC_UA, "Referer": pageUrl}};
    }
  } catch (e) {}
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

async function getText(url, headers = {}) {
  try {
    const r = await net.req(url, {headers, timeout: 10000});
    if (!r || r.error || r.code < 200 || r.code >= 300) return "";
    return r.content || "";
  } catch (e) {
    return "";
  }
}

function parseJson(s) {
  try { return JSON.parse(s); } catch (e) { return null; }
}


const HOT = "http://v.rbotv.cn";
const HOT_HEADERS = {"User-Agent": "okhttp-okgo/jeasonlzy", "Connection": "Keep-Alive", "Accept-Language": "zh-CN,zh;q=0.8"};

async function hotPost(path, data) {
  try {
    const ts = Math.floor(Date.now() / 1000).toString();
    const body = Object.assign({}, data, {sign: md5X("7gp0bnd2sr85ydii2j32pcypscoc4w6c7g5spl" + ts), timestamp: ts});
    const r = await net.req(HOT + path, {method: "post", data: body, postType: "form", headers: HOT_HEADERS, timeout: 10000});
    if (!r || r.error || r.code < 200 || r.code >= 300) return null;
    return JSON.parse(r.content || "");
  } catch (e) {
    return null;
  }
}

async function resolveHot(title) {
  if (!title) return null;
  try {
    const s = await hotPost("/v3/home/search", {keyword: title});
    const list = (s && s.data && s.data.list) || [];
    if (!list.length) return null;
    const item = list.find((x) => x.vod_name === title) || list[0];
    const d = await hotPost("/v3/home/vod_details", {vod_id: String(item.vod_id)});
    const pl = (d && d.data && d.data.vod_play_list) || [];
    for (const row of pl) {
      const urls = row.urls || [];
      const parses = Array.isArray(row.parse_urls) ? row.parse_urls : [];
      for (const u of urls) {
        const url = u.url || "";
        if (!url) continue;
        const hdr = {};
        if (row.ua) hdr["User-Agent"] = row.ua;
        if (row.referer) hdr["Referer"] = row.referer;
        for (const p of parses) {
          if (!/^http/.test(p)) continue;
          try {
            const r = await net.req(p + url, {headers: HOT_HEADERS, timeout: 10000});
            const j = JSON.parse((r && r.content) || "");
            if (j && j.url && /^https?:/.test(j.url)) return {parse: 0, url: j.url, header: hdr};
          } catch (e) {}
        }
        if (/^https?:/.test(url) && /\.(m3u8|mp4|flv)(\?|$)/i.test(url)) return {parse: 0, url, header: hdr};
      }
    }
  } catch (e) {}
  return null;
}

export default class MgtvSpider extends Spider {
  homeContent(filter) {
    return {class: CLASSES, filters: FILTERS};
  }

  async homeVideoContent() {
    const html = await getText("https://pianku.api.mgtv.com/rider/list/pcweb/v3?platform=pcweb&channelId=2&pn=1&pc=20&hudong=1&_support=10000000&kind=a1&area=a1&year=all&sort=all&chargeInfo=all", {"User-Agent": PC_UA, "Referer": "https://www.mgtv.com/"});
    const j = parseJson(html);
    const list = ((j && j.data && j.data.hitDocs) || []).map((it) => ({
      vod_id: String(it.playPartId || it.clipId || ""),
      vod_name: it.title || "",
      vod_pic: it.img || "",
      vod_remarks: it.updateInfo || (it.rightCorner && it.rightCorner.text) || "",
      type_name: (it.kind || []).slice(0, 2).join(" "),
    }));
    return {list};
  }

  async categoryContent(tid, pg, filter, extend) {
    const f = extend || {};
    const pn = parseInt(pg || "1", 10) || 1;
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
    return {page: pn, pagecount: Math.max(1, Math.ceil(total / 80)), limit: 80, total, list};
  }

  async detailContent(ids) {
    const id = String(ids[0] || "");
    const headers = {"User-Agent": MOBILE_UA, "Referer": "https://www.mgtv.com"};
    let html = await getText("https://pcweb.api.mgtv.com/episode/list?page=1&size=50&video_id=" + encodeURIComponent(id), headers);
    let j = parseJson(html);
    if (!j || !j.data) return {list: []};
    const data = j.data;
    let ourl = (data.list && data.list.length > 0 ? data.list[0].url : (data.series && data.series[0] ? data.series[0].url : "")) || "";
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
    const vod = {vod_id: id, vod_play_from: "mgtv"};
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
    const totalPage = parseInt(data.total_page || "1", 10) || 1;
    for (let i = 2; i <= totalPage; i++) {
      const p = await getText("https://pcweb.api.mgtv.com/episode/list?page=" + i + "&size=50&video_id=" + encodeURIComponent(id), headers);
      const pj = parseJson(p);
      if (pj && pj.data) addPage(pj.data);
    }
    vod.vod_play_url = eps.join("#");
    try {
      const map = local.get("mgtv_titles") || {};
      eps.forEach((line) => {
        const i = line.indexOf("$");
        if (i > 0) {
          const u = line.slice(i + 1).split("?")[0];
          map[u] = vod.vod_name || "";
        }
      });
      local.set("mgtv_titles", map);
    } catch (e) {}
    return {list: [vod]};
  }

  async searchContent(key, quick, pg) {
    const pn = parseInt(pg || "1", 10) || 1;
    const url = "https://mobileso.bz.mgtv.com/msite/search/v2?q=" + encodeURIComponent(key) + "&pn=" + pn + "&pc=10";
    const html = await getText(url, {"User-Agent": MOBILE_UA, "Referer": "https://www.mgtv.com"});
    const j = parseJson(html);
    const list = [];
    const seen = new Set();
    if (j && j.data && Array.isArray(j.data.contents)) {
      j.data.contents.forEach((c) => {
        if (!c || c.type !== "media" || !Array.isArray(c.data) || !c.data[0]) return;
        const item = c.data[0];
        if (item.source !== "imgo") return;
        const m = (item.url || "").match(/.*\/(.*?)\.html/);
        const id = m ? m[1] : "";
        if (!id || seen.has(id)) return;
        seen.add(id);
        list.push({
          vod_id: id,
          vod_name: (item.title || "").replace(/<B>|<\/B>/g, ""),
          vod_pic: item.img || "",
          vod_remarks: (item.desc || []).join(","),
        });
      });
    }
    return {list, page: pn};
  }

  async playerContent(flag, id, vipFlags) {
    const pageUrl = String(id || "").split("?")[0];
    let resolved = await resolveMgtv(pageUrl);
    if (!resolved) {
      let title = "";
      try {
        const map = local.get("mgtv_titles") || {};
        title = map[pageUrl] || "";
      } catch (e) {}
      if (title) resolved = await resolveHot(title);
    }
    if (resolved) return resolved;
    return {parse: 0, url: pageUrl, header: {}};
  }
}
