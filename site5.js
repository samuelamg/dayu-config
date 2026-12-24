import {Spider, net, md5X, joinUrl, local} from "catvod";
globalThis.req = (url, opts) => net.req(url, opts);
globalThis.md5X = md5X;
globalThis.joinUrl = joinUrl;
globalThis.local = local;
import * as _m from "./site5_impl.js";
const impl = _m.__jsEvalReturn ? _m.__jsEvalReturn() : (typeof _m.default === "function" ? _m.default() : _m.default);
const parse = (r) => { if (typeof r === "string") { try { return JSON.parse(r); } catch (e) { return {}; } } return r || {}; };
export default class Adapter extends Spider {
  init(extend) { globalThis.__adSiteSpider = this; return impl.init ? impl.init({stype: 3, skey: this.siteKey, ext: extend}) : undefined; }
  async proxy(params) { return impl.proxy ? impl.proxy(params) : [404, "text/plain", ""]; }
  async homeContent(filter) { return parse(await impl.home(filter)); }
  async homeVideoContent() { return parse(await impl.homeVod()); }
  async categoryContent(tid, pg, filter, extend) { return parse(await impl.category(tid, pg, filter, extend)); }
  async detailContent(ids) { return parse(await impl.detail(ids[0])); }
  async searchContent(key, quick, pg) { return parse(await impl.search(key, quick, pg)); }
  async playerContent(flag, id, vipFlags) { return parse(await impl.play(flag, id, vipFlags)); }
}
