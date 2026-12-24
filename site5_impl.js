import {wrapM3u8Url, handleProxy} from "./adproxy.js";
// 本资源来源于互联网公开渠道，仅可用于个人学习爬虫技术。
// 严禁将其用于任何商业用途，下载后请于 24 小时内删除，搜索结果均来自源站，本人不承担任何责任。
let t="";
const EXCLUDE_TYPES=new Set(["泰剧","日剧","美剧","台剧"]);
const HEADERS={"User-Agent":"okhttp-okgo/jeasonlzy",Connection:"Keep-Alive","Accept-Language":"zh-CN,zh;q=0.8"};
const RB_TTL=300000,RB_CLASS_TTL=600000,RB_HOME_TTL=600000,RB_DETAIL_TTL=1800000;
// 首页推荐轻量化：只保留前 30 条，减少首屏海报请求（保持原有分类遍历顺序，分类/详情/搜索逻辑不变）
const RB_HOME_MAX=30;

function rbHash(s){let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(36)}
function rbKey(kind,id){return "rb_"+kind+"_"+rbHash(String(t))+"_"+(id||"")}
function rbGet(k,ttl){try{if(typeof local==="undefined")return null;const raw=local.get(k);if(!raw)return null;const v=typeof raw==="string"?JSON.parse(raw):raw;if(!v||typeof v.t!=="number"||!v.d)return null;const age=Date.now()-v.t;if(!(age>=0&&age<=ttl))return null;return v.d}catch(e){return null}}
// rbSet 增加可选 ttl（默认 RB_TTL），把 ttl 写入缓存值 {t, ttl, d}；rbGet 仍以调用方传入 ttl 判断，兼容旧格式（无 ttl 字段）
function rbSet(k,d,ttl){try{if(typeof local==="undefined")return;const ttlv=ttl===undefined?RB_TTL:ttl;local.set(k,JSON.stringify({t:Date.now(),ttl:ttlv,d:d}));rbPruneCache(k,ttlv)}catch(e){}}
// 缓存索引：记录每个缓存 key 的 {t, ttl}，清理过期条目并限制数量（默认上限 200），读写异常忽略
function rbCacheIdxKey(){return "rb_cache_idx_"+rbHash(String(t))}
function rbReadCacheIdx(){try{const raw=local.get(rbCacheIdxKey());if(!raw)return {};const o=typeof raw==="string"?JSON.parse(raw):raw;if(!o||typeof o!=="object"||Array.isArray(o))return {};const out={};for(const k in o){const e=o[k];if(e&&typeof e==="object"&&typeof e.t==="number"&&typeof e.ttl==="number"&&e.ttl>=0)out[k]={t:e.t,ttl:e.ttl}}return out}catch(e){return {}}}
function rbPruneCache(key,ttl){try{if(typeof local==="undefined")return;const now=Date.now();const idx=rbReadCacheIdx();if(key&&ttl!==undefined)idx[key]={t:now,ttl:ttl};const fresh={};for(const k in idx){const e=idx[k];if(!e)continue;const age=now-e.t;if(age>e.ttl){try{local.delete(k)}catch(e){} }else{fresh[k]=e}}const keys=Object.keys(fresh);const limit=200;if(keys.length>limit){keys.sort((a,b)=>fresh[a].t-fresh[b].t);keys.slice(0,keys.length-limit).forEach((k)=>{delete fresh[k];try{local.delete(k)}catch(e){}})}try{local.set(rbCacheIdxKey(),JSON.stringify(fresh))}catch(e){}}catch(e){}}
function rbSign(t={}){const e=Math.floor(Date.now()/1e3).toString();return{...t,sign:md5X("7gp0bnd2sr85ydii2j32pcypscoc4w6c7g5spl"+e),timestamp:e}}
function rbVodList(list){const out=[];for(const o of list)try{"首页轮播"!==o.vod_name&&out.push({vod_id:o.vod_id.toString(),vod_name:o.vod_name,vod_pic:o.vod_pic||o.vod_pic_thumb,vod_remarks:o.vod_remarks,type_name:o.type_name,vod_year:o.vod_year})}catch(e){}return out}
// 统一搜索标题规范化：去掉 HTML 标签/实体、空白与中英文标点后小写比较
function normSearchText(s){return String(s||"").replace(/<[^>]*>/g,"").replace(/&[a-z#0-9]+;/gi,"").replace(/[\s\u3000\-_:：·•！!？?（）()【】\[\]《》<>〈〉「」『』"'“”‘’，,。.、|｜~～\/\\—–…&#＃]/g,"").toLowerCase()}
function titleMatchesKeyword(title,keyword){const nt=normSearchText(title),nk=normSearchText(keyword);if(!nk)return true;if(!nt)return false;return nt.indexOf(nk)>=0||(nt.length>=2&&nk.indexOf(nt)>=0)}
function cleanSearchTitle(s){return String(s||"").replace(/<[^>]*>/g,"").replace(/&[a-z#0-9]+;/gi,"").trim()}

// 把 top_type 的数组转成筛选选项：全部 -> ""（请求时不传该参数）
function rbValues(arr){
  const out=[],seen={};
  for(const x of (Array.isArray(arr)?arr:[])){
    const raw=(x===undefined||x===null)?"":String(x);
    const v=(raw==="全部")?"":raw;
    if(seen[v])continue;
    seen[v]=1;
    out.push({n:raw||"全部",v});
  }
  return out;
}
function rbFiltersOf(item){
  const gs=[];
  if(Array.isArray(item.extend)){const values=rbValues(item.extend);if(values.length>1)gs.push({key:"class",name:"类型",value:values})}
  if(Array.isArray(item.area)){const values=rbValues(item.area);if(values.length>1)gs.push({key:"area",name:"地区",value:values})}
  if(Array.isArray(item.year)){const values=rbValues(item.year);if(values.length>1)gs.push({key:"year",name:"年份",value:values})}
  return gs;
}
function rbCatFilter(extend){
  const ext=(extend&&typeof extend==="object")?extend:{};
  const q={},parts=[];
  for(const k of ["class","area","year"]){
    let v=ext[k];
    if(v===undefined||v===null)continue;
    v=String(v);
    if(v===""||v==="全部")continue;
    q[k]=v;
    parts.push(k+"="+encodeURIComponent(v));
  }
  parts.sort();
  return {q,fk:parts.join("&")};
}

async function init(e){let o=e.ext;"string"==typeof o&&o.startsWith("http")&&(t=o)}

async function home(r){
  const _k=rbKey("class",""),_c=rbGet(_k,RB_CLASS_TTL);
  if(_c&&Array.isArray(_c.class)&&_c.class.length&&_c.filters&&typeof _c.filters==="object")return JSON.stringify({class:_c.class,filters:_c.filters});
  if(!t)return JSON.stringify({class:[],filters:{}});
  const stale=(_c&&Array.isArray(_c.class)&&_c.class.length)?_c:null;
  let j=null;
  try{
    const res=await req(`${t}/v3/type/top_type`,{method:"post",data:rbSign(),postType:"form",headers:HEADERS});
    j=JSON.parse(res.content);
  }catch(e){
    if(stale)return JSON.stringify({class:stale.class,filters:stale.filters||{}});
    throw e;
  }
  const classes=[],filters={};
  for(const item of ((j&&j.data&&j.data.list)||[])){
    if(EXCLUDE_TYPES.has(item.type_name))continue;
    const tid=String(item.type_id);
    classes.push({type_id:tid,type_name:item.type_name});
    const gs=rbFiltersOf(item);
    if(gs.length)filters[tid]=gs;
  }
  const _out={class:classes,filters};
  if(classes.length)rbSet(_k,_out,RB_CLASS_TTL);
  return JSON.stringify(_out);
}

async function homeVod(){
  const _k=rbKey("home",""),_c=rbGet(_k,RB_HOME_TTL);
  if(_c&&Array.isArray(_c.list)&&_c.list.length)return JSON.stringify({list:_c.list.slice(0,RB_HOME_MAX)});
  if(!t)return JSON.stringify({list:[]});
  const r=await req(`${t}/v3/type/tj_vod`,{method:"post",data:rbSign({"":""}),postType:"form",headers:HEADERS});
  const n=JSON.parse(r.content).data;
  const groups=[rbVodList(n.cai||[]),rbVodList(n.loop||[])];
  for(const row of n.type_vod||[])EXCLUDE_TYPES.has(row.type_name)||groups.push(rbVodList(row.vod||[]));
  const list=[],seen={};
  for(let i=0;list.length<RB_HOME_MAX;i++){
    let any=false;
    for(const g of groups){
      if(i>=g.length)continue;
      any=true;
      const v=g[i],id=v&&v.vod_id!=null?String(v.vod_id):"";
      if(id&&seen[id])continue;
      if(id)seen[id]=1;
      list.push(v);
      if(list.length>=RB_HOME_MAX)break;
    }
    if(!any)break;
  }
  const _out={list};
  if(_out.list.length)rbSet(_k,_out,RB_HOME_TTL);
  return JSON.stringify(_out);
}

async function category(e,r,n,a){
  const f=rbCatFilter(a);
  const pg=parseInt(r,10)||1;
  const _k=rbKey("cat",encodeURIComponent(String(e))+"_"+encodeURIComponent(String(r))+(f.fk?"_"+rbHash(f.fk):""));
  const _c=rbGet(_k,RB_TTL);
  if(_c&&Array.isArray(_c.list)&&_c.list.length)return JSON.stringify(_c);
  if(!t)return JSON.stringify({list:[],page:pg,pagecount:pg,limit:12});
  const data=rbSign({type_id:e.toString(),page:r.toString()});
  Object.assign(data,f.q);
  const res=await req(`${t}/v3/home/type_search`,{method:"post",data,postType:"form",headers:HEADERS});
  const j=JSON.parse(res.content);
  const rawList=(j&&j.data&&j.data.list)||[];
  const _out={list:rbVodList(rawList),page:pg,pagecount:rawList.length>=12?pg+1:pg,limit:12};
  if(_out.list.length)rbSet(_k,_out);
  return JSON.stringify(_out);
}

// 搜索支持真分页：/v3/home/search 传 page 参数（默认每页 12 条）；接口不返回 total/pagecount，
// pagecount 按原始页是否满页推导（满页则 +1 表示可能还有下一页；过滤后为空不提供下一页）
const RB_SEARCH_PAGE_SIZE=12;
// 搜索单请求超时 5500ms；超时/网络异常直接返回空结果，不阻塞全局搜索
const RB_SEARCH_TIMEOUT=5500;
async function search(keyword,quick,pg=1){
  const p=parseInt(pg,10)||1;
  const kw=String(keyword==null?"":keyword);
  if(!kw.trim())return JSON.stringify({list:[],page:p});
  const _k=rbKey("search",encodeURIComponent(kw)+"_"+p);
  const _c=rbGet(_k,RB_TTL);
  if(_c&&Array.isArray(_c.list)&&_c.list.length){
    // 兼容旧版未过滤缓存：命中后仍按标题过滤，全部无关时忽略缓存重新请求
    const fl=_c.list.filter((x)=>x&&titleMatchesKeyword(x.vod_name,kw)).map((x)=>Object.assign({},x,{vod_name:cleanSearchTitle(x.vod_name)}));
    if(fl.length){
      const hit=Object.assign({},_c,{list:fl});
      delete hit.total;
      return JSON.stringify(hit);
    }
  }
  if(!t)return JSON.stringify({list:[],page:p});
  const emptyOut=JSON.stringify({list:[],page:p,pagecount:p,limit:RB_SEARCH_PAGE_SIZE});
  let r,j;
  try{
    r=await req(`${t}/v3/home/search`,{method:"post",data:rbSign({keyword:kw,page:p.toString()}),postType:"form",headers:HEADERS,timeout:RB_SEARCH_TIMEOUT});
    if(!r||r.error||Number(r.code)<200||Number(r.code)>=300)return emptyOut;
    j=JSON.parse(r.content);
  }catch(e){
    return emptyOut;
  }
  const rawArr=(j&&j.data&&j.data.list)||[];
  const rawList=rbVodList(rawArr);
  const list=rawList.filter((x)=>x&&titleMatchesKeyword(x.vod_name,kw)).map((x)=>Object.assign({},x,{vod_name:cleanSearchTitle(x.vod_name)}));
  // 原始页是否满页按接口原始 list 长度判断（不按映射/过滤后长度）；过滤后为空不提供下一页；不返回 total
  const pagecount=!list.length?p:(rawArr.length>=RB_SEARCH_PAGE_SIZE?p+1:p);
  const _out={list,page:p,pagecount,limit:RB_SEARCH_PAGE_SIZE};
  if(list.length)rbSet(_k,_out);
  return JSON.stringify(_out);
}

// 线路实测（2026-12-22）：lz 12/12 可播约 341ms、bf 8/8 约 407ms、ff 4/12（频繁 8s 超时）、nby 为非直链 token 依赖解析器；
// 仅按实测重排，保留全部线路并保持 vod_play_from 与 vod_play_url 成对同步：lz -> bf -> nby -> 其他 -> ff
function rbLineRank(row){
  const s=((row&&(row.flag||""))+" "+(row&&(row.name||row.title||""))).toLowerCase();
  if(/(^|[^a-z])lz([^a-z]|$)/.test(s))return 0;
  if(/(^|[^a-z])bf([^a-z]|$)/.test(s))return 1;
  if(/nby/.test(s))return 2;
  if(/(^|[^a-z])ff([^a-z]|$)/.test(s))return 9;
  return 5;
}
function rbSortPlayRows(rows){
  const arr=Array.isArray(rows)?rows:[];
  return arr.map((row,idx)=>({row,idx,rank:rbLineRank(row)}))
    .sort((a,b)=>(a.rank-b.rank)||(a.idx-b.idx))
    .map((x)=>x.row);
}

async function detail(vodId){
  const _k=rbKey("detail",encodeURIComponent(String(vodId))),_c=rbGet(_k,RB_DETAIL_TTL);
  if(_c&&Array.isArray(_c.list)&&_c.list.length)return JSON.stringify(_c);
  if(!t)return JSON.stringify({list:[]});
  const r=await req(`${t}/v3/home/vod_details`,{method:"post",data:rbSign({vod_id:vodId.toString()}),postType:"form",headers:HEADERS});
  const n=JSON.parse(r.content).data;
  let froms=[],plays=[];
  for(const row of rbSortPlayRows(n.vod_play_list)){
    const parseUrls=row.parse_urls.join(",");
    let urls=[];
    for(const u of row.urls)urls.push(`${u.name}$${u.url}@${parseUrls}@${row.ua||""}@${row.referer||""}`);
    plays.push(urls.join("#"));
    let name=(row.title||row.name||"").replace(/[\(（](?:点击|换)[^)]*[\)）]|[Z▶❤【].*/g,"");
    name===row.flag?froms.push(name):froms.push(`${name}(${row.flag})`);
  }
  const vod={
    vod_id:n.vod_id.toString(),
    vod_name:n.vod_name,
    vod_pic:n.vod_pic||n.vod_pic_thumb,
    vod_remarks:n.vod_remarks,
    vod_year:n.vod_year,
    vod_area:n.vod_area,
    vod_actor:n.vod_actor,
    vod_director:n.vod_director,
    vod_content:n.vod_content,
    vod_play_from:froms.join("$$$"),
    vod_play_url:plays.join("$$$"),
    type_name:n.vod_class
  };
  const _out={list:[vod]};
  if(vod.vod_id&&vod.vod_play_url)rbSet(_k,_out,RB_DETAIL_TTL);
  return JSON.stringify(_out);
}

async function play(flag,id,vipFlags){
  const parts=String(id||"").split("@"),url=parts[0];
  const parsers=parts[1]?parts[1].split(","):[];
  const ua=parts[2]||"",referer=parts[3]||"";
  let headers={};
  if(ua)headers["User-Agent"]=ua;
  if(referer)headers.Referer=referer;
  let direct="",parse=0;
  const isDirectMedia=/^https?:\/\/.*\.(?:m3u8|mp4|flv|mkv|webm)(?:$|[?#])/i.test(url);
  if(!isDirectMedia){
    for(const p of parsers){
      if(!p.startsWith("http"))continue;
      try{
        const res=await req(p+url,{headers:HEADERS});
        const j=JSON.parse(res.content);
        if(j.url&&j.url.startsWith("http")){direct=j.url;break}
      }catch(e){}
    }
  }
  if(!direct&&url.startsWith("http")){
    direct=url;
    if(!isDirectMedia&&/(?:www\.iqiyi|v\.qq|v\.youku|www\.mgtv|www\.bilibili)\.com/.test(url))parse=1;
  }
  const outUrl=parse===0&&direct?wrapM3u8Url(globalThis.__adSiteSpider,direct,headers):direct;
  return JSON.stringify({parse,url:outUrl,header:headers});
}

export function __jsEvalReturn(){
  return {init,home,homeVod,category,search,detail,play,proxy:async (params)=>handleProxy(params,globalThis.__adSiteSpider)};
}
