// pdfh / pdfa / pdfl / pd（hipy 规则选择器，基于内置 cheerio.min.js）
import cheerio from "./cheerio.min.js";
import {joinUrl} from "catvod";

const PS = /:eq|:lt|:gt|:first|:last|^body$|^#/;
const URL_ATTR = /(url|src|href|-original|-src|-play|-url|style)$/i;
const SCHEME = /^(ftp|magnet|thunder|ws):/i;

let lastHtml = null;
let last$ = null;
function parse(html) {
  html = String(html ?? '');
  if (html !== lastHtml) {
    lastHtml = html;
    last$ = cheerio.load(html);
  }
  return last$;
}

function clean(s) {
  return String(s ?? '')
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeRule(rule, z) {
  if (!rule.includes('&&')) {
    const toks = rule.split(' ');
    if (!PS.test(toks[toks.length - 1]) && z) return `${rule}:eq(0)`;
    return rule;
  }
  const parts = rule.split('&&').map((p) => {
    const toks = p.split(' ');
    const last = toks[toks.length - 1];
    if (PS.test(last) || !z) return p;
    return `${p}:eq(0)`;
  });
  return parts.join(' ');
}

function applyToken(nodes, token, root) {
  let eq = null;
  let base = token;
  const m = /:eq\((-?\d+)\)/.exec(base);
  if (m) {
    eq = parseInt(m[1], 10);
    base = base.replace(m[0], '');
  }
  let lt = null;
  let gt = null;
  const mlt = /:lt\((\d+)\)/.exec(base);
  if (mlt) {
    lt = parseInt(mlt[1], 10);
    base = base.replace(mlt[0], '');
  }
  const mgt = /:gt\((\d+)\)/.exec(base);
  if (mgt) {
    gt = parseInt(mgt[1], 10);
    base = base.replace(mgt[0], '');
  }
  if (/:first\b/.test(base)) {
    eq = 0;
    base = base.replace(/:first\b/g, '');
  }
  if (/:last\b/.test(base)) {
    eq = -1;
    base = base.replace(/:last\b/g, '');
  }
  let out;
  const sel = base.trim() || '*';
  if (!nodes) {
    const $ = root;
    try {
      out = $(sel).toArray();
    } catch (e) {
      out = [];
    }
  } else {
    const seen = new Set();
    out = [];
    for (const n of nodes) {
      let found;
      try {
        found = root(n).find(sel).toArray();
      } catch (e) {
        found = [];
      }
      for (const f of found) if (!seen.has(f)) (seen.add(f), out.push(f));
    }
  }
  if (lt != null) out = out.slice(0, lt);
  if (gt != null) out = out.slice(gt + 1);
  if (eq != null) out = eq < 0 ? out.slice(out.length + eq, out.length + eq + 1) : out.slice(eq, eq + 1);
  return out;
}

function selectChain($, rule, z) {
  const chain = normalizeRule(rule, z).split(' ');
  let nodes = null;
  for (const raw of chain) {
    const token = raw.includes('--') ? raw.split('--')[0] : raw;
    if (!token) continue;
    nodes = applyToken(nodes, token, $);
    if (!nodes.length) break;
  }
  return nodes || [];
}

function extractAttr($, node, attr, baseUrl) {
  const el = $(node);
  let val = el.attr(attr);
  if (val == null) return null;
  if (attr.toLowerCase().includes('style') && val.includes('url(')) {
    const m = /url\((.*?)\)/.exec(val);
    if (m) val = m[1];
    val = val.replace(/^['|"](.*)['|"]$/, '$1');
  }
  if (!val || !baseUrl || !URL_ATTR.test(attr) || SCHEME.test(val)) return val;
  if (val.includes('http')) return val.slice(val.indexOf('http'));
  return joinUrl(baseUrl, val);
}

export function pdfh(html, rule, baseUrl = '') {
  rule = String(rule ?? '');
  if (!html) return '';
  if (rule === 'body&&Text' || rule === 'Text') return clean(parse(html).text());
  if (rule === 'body&&Html' || rule === 'Html') return parse(html).html();
  const $ = parse(html);
  let sel = rule;
  let ext = '';
  if (rule.includes('&&')) {
    const parts = rule.split('&&');
    ext = parts.pop();
    sel = parts.join('&&');
  }
  if (!sel) return '';
  const nodes = selectChain($, sel, true);
  if (!nodes.length) return '';
  if (!ext) return nodes.map((n) => $.html(n)).join('\n').trim();
  if (ext === 'Text') return clean(nodes.map((n) => $(n).text()).join(' '));
  if (ext === 'Html') return nodes.map((n) => $.html(n)).join('\n').trim();
  for (const n of nodes) {
    const v = extractAttr($, n, ext, baseUrl);
    if (v != null && v !== '') return v;
  }
  return '';
}

export function pd(html, rule, baseUrl = '') {
  return pdfh(html, rule, baseUrl || '');
}

export function pdfa(html, rule) {
  rule = String(rule ?? '');
  if (!html) return [];
  const $ = parse(html);
  const nodes = selectChain($, rule, false);
  return nodes.map((n) => $.html(n));
}

export function pdfl(html, rule, sel, attrRule, def = '') {
  if (!html) return [];
  const $ = parse(html);
  const nodes = selectChain($, rule, false);
  const out = [];
  for (const n of nodes) {
    const outer = $.html(n);
    out.push(pdfh(outer, sel, '').trim() + '\x1f' + pdfh(outer, attrRule, def));
  }
  return out;
}
