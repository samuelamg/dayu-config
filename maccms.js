import {Spider, net} from "catvod";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function normSearchText(s) {
  return String(s || "").replace(/[\s\-_:：·！!？?（）()【】\[\]《》"'“”‘’，,。.、]/g, "").toLowerCase();
}

function titleMatchesKeyword(title, keyword) {
  const nt = normSearchText(title);
  const nk = normSearchText(keyword);
  if (!nk) return true;
  if (!nt) return false;
  return nt.indexOf(nk) >= 0 || (nt.length >= 2 && nk.indexOf(nt) >= 0);
}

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

function isMediaUrl(u) {
  return /\.(m3u8|mp4|flv|ts|mkv|webm)(?:$|[?#])/i.test(String(u || ""));
}

export default class MaccmsSpider extends Spider {
  constructor() {
    super();
    this.base = "";
  }

  init(ext) {
    if (typeof ext === "string") this.base = ext.trim();
    else if (ext && typeof ext === "object") this.base = String(ext.base || ext.api || ext.ext || "").trim();
    if (this.base && !/^https?:\/\//i.test(this.base)) this.base = "https://" + this.base;
  }

  async fetchJson(params) {
    const url = apiUrl(this.base, params);
    if (!url) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await net.req(url, {headers: {"User-Agent": UA, "Accept": "application/json,*/*"}, timeout: 12000});
        if (r && !r.error && Number(r.code) >= 200 && Number(r.code) < 300) {
          const text = String(r.content || "").trim();
          if (text && (text[0] === "{" || text[0] === "[")) return JSON.parse(text);
        }
      } catch (e) {}
    }
    return null;
  }

  async homeContent(filter) {
    const j = await this.fetchJson({ac: "list"});
    const classes = [];
    const seen = {};
    ((j && j.class) || []).forEach((c) => {
      if (!c) return;
      const id = String(c.type_id != null ? c.type_id : "");
      if (!id || seen[id]) return;
      seen[id] = 1;
      classes.push({type_id: id, type_name: String(c.type_name || "")});
    });
    return {class: classes, filters: {}};
  }

  async homeVideoContent() {
    const j = await this.fetchJson({ac: "detail", pg: 1});
    let list = mapList(j);
    if (!list.length) {
      const j2 = await this.fetchJson({ac: "list"});
      list = mapList(j2);
    }
    return {list: list.slice(0, 60)};
  }

  async categoryContent(tid, pg, filter, extend) {
    const page = parseInt(pg || "1", 10) || 1;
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
    return {
      page: Number(j && j.page) || page,
      pagecount: Math.max(1, Number(j && j.pagecount) || Math.ceil(total / limit)),
      limit,
      total,
      list,
    };
  }

  async searchContent(key, quick, pg) {
    const keyword = String(key || "").trim();
    const page = parseInt(pg || "1", 10) || 1;
    if (!keyword) return {list: [], page};
    const j = await this.fetchJson({ac: "detail", wd: keyword, pg: page});
    const list = mapList(j).filter((x) => titleMatchesKeyword(x.vod_name, keyword));
    return {list, page, pagecount: 1, limit: list.length || 20, total: list.length};
  }

  async detailContent(ids) {
    const id = String((ids && ids[0]) || "").trim();
    if (!id) return {list: []};
    const j = await this.fetchJson({ac: "detail", ids: id});
    const list = mapList(j);
    if (!list.length) return {list: []};
    return {list: [list[0]]};
  }

  async playerContent(flag, id) {
    const url = String(id || "").trim();
    if (!url) return {parse: 1, url: "", header: {}};
    if (isMediaUrl(url)) return {parse: 0, url, header: {"User-Agent": UA}};
    return {parse: 1, url, header: {"User-Agent": UA}};
  }
}
