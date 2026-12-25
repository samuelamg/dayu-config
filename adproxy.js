import {net} from "catvod";

export function isM3u8Url(u) {
  return /^https?:\/\/[^?#]+\.m3u8(?:$|[?#])/i.test(String(u || ""));
}

export function absM3u8Url(base, ref) {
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

function proxyUrlFor(spider, params) {
  if (spider && typeof spider.proxyUrl === "function") {
    try { const u = spider.proxyUrl(params, true); if (u) return u; } catch (e) {}
  }
  const qs = Object.keys(params).map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k]))).join("&");
  const key = spider && spider.siteKey ? "&siteKey=" + encodeURIComponent(String(spider.siteKey)) : "";
  return "http://127.0.0.1:9978/proxy?do=js" + key + "&" + qs;
}

export function wrapM3u8Url(spider, url, header) {
  const target = String(url || "").trim();
  if (!isM3u8Url(target)) return url;
  if (target.indexOf("127.0.0.1") >= 0 && target.indexOf("/proxy?") >= 0) return target;
  const h = header || {};
  const params = {url: target};
  if (h["User-Agent"]) params.ua = String(h["User-Agent"]);
  if (h["Referer"]) params.ref = String(h["Referer"]);
  return proxyUrlFor(spider, params);
}

export function filterM3u8Ads(text, baseUrl, spider, ua, ref) {
  const lines = String(text || "").split(/\r?\n/);
  const isMaster = lines.some((l) => /^#EXT-X-STREAM-INF:/i.test(l.trim()));
  if (isMaster) {
    return lines.map((l) => {
      const t = l.trim();
      if (!t || t.charAt(0) === "#") return l;
      const abs = absM3u8Url(baseUrl, t);
      const params = {url: abs};
      if (ua) params.ua = String(ua);
      if (ref) params.ref = String(ref);
      return proxyUrlFor(spider, params);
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

export async function handleProxy(params, spider) {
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
    const out = filterM3u8Ads(text, target, spider, p.ua || "", p.ref || "");
    return [200, "application/vnd.apple.mpegurl; charset=utf-8", out, {"Cache-Control": "no-cache"}];
  } catch (e) {
    return fallback();
  }
}
