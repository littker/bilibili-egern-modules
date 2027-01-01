// bili-airborne.js — 空降助手伴随模块（验证版）
// 请求侧：DmSegMobile/ViewProgress 时查空降服务器片段并缓存
// 响应侧：DmSegMobile 注入空降提示弹幕；mine 插入设置入口。fail-open。
const SETTINGS_KEY="BiliAirborne.Settings", CACHE_KEY="BiliAirborne.Cache", DM_KEY="BiliAirborne.Dm";
const ENTRY_URI="bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliAirborne%2F";
const CATEGORIES={sponsor:"赞助",selfpromo:"推广",exclusive_access:"品牌合作",interaction:"三连提醒",poi_highlight:"精彩时刻",intro:"开场动画",outro:"片尾",preview:"预览",filler:"填充内容",music_offtopic:"离题",jumpscare:"惊吓"};
const DEFAULTS={enabled:true,danmaku:true,progress:true,server:"bsb.prts.cc",minDuration:0};
function loadSettings(ctx){const s={...DEFAULTS};try{const st=ctx.storage.getJSON(SETTINGS_KEY);if(st&&typeof st==="object")Object.assign(s,st);}catch{}return s;}
function parseFields(bytes){const f=[];let pos=0;const rv=()=>{let v=0n,sh=0n;for(;;){if(pos>=bytes.length)throw new Error("trunc");const b=bytes[pos++];v|=BigInt(b&0x7f)<<sh;if(!(b&0x80))return v;sh+=7n;if(sh>70n)throw new Error("long");}};
while(pos<bytes.length){const start=pos,tag=rv(),no=Number(tag>>3n),wt=Number(tag&7n);if(no<=0)throw new Error("bad");
if(wt===0){const v=rv();f.push({no,wt,value:v,raw:bytes.subarray(start,pos)});}
else if(wt===2){const len=Number(rv());if(pos+len>bytes.length)throw new Error("trunc");f.push({no,wt,value:bytes.subarray(pos,pos+len),raw:bytes.subarray(start,pos+len)});pos+=len;}
else if(wt===1){f.push({no,wt,value:bytes.subarray(pos,pos+8),raw:bytes.subarray(start,pos+8)});pos+=8;}
else if(wt===5){f.push({no,wt,value:bytes.subarray(pos,pos+4),raw:bytes.subarray(start,pos+4)});pos+=4;}
else throw new Error("wt"+wt);}return f;}
function varintBytes(v){let x=BigInt(v);const out=[];do{let b=Number(x&0x7fn);x>>=7n;if(x)b|=0x80;out.push(b);}while(x);return new Uint8Array(out);}
function fieldBytes(no,wt,value){const tag=varintBytes((BigInt(no)<<3n)|BigInt(wt));
if(wt===0){const v=varintBytes(value);const o=new Uint8Array(tag.length+v.length);o.set(tag);o.set(v,tag.length);return o;}
const len=varintBytes(value.length);const o=new Uint8Array(tag.length+len.length+value.length);o.set(tag);o.set(len,tag.length);o.set(value,tag.length+len.length);return o;}
function concat(parts,offset=0){let t=offset;for(const p of parts)t+=p.length;const o=new Uint8Array(t);let pos=offset;for(const p of parts){o.set(p,pos);pos+=p.length;}return o;}
const enc=new TextEncoder();
function toBvid(aid){const table="FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf";const bytes=["B","V","1","0","0","0","0","0","0","0","0","0"];let tmp=(1n<<51n)|BigInt(aid);tmp^=23442827791579n;let index=bytes.length-1;while(tmp>0n){bytes[index]=table[Number(tmp%58n)];tmp/=58n;index-=1;}[bytes[3],bytes[9]]=[bytes[9],bytes[3]];[bytes[4],bytes[7]]=[bytes[7],bytes[4]];return bytes.join("");}
async function fetchSegments(ctx,s,aid,cid){
  const configured=String(s.server||DEFAULTS.server).replace(/^https?:\/\//,"").replace(/\/.*$/,"");
  const hosts=[...new Set([configured,"bsb.prts.cc","bsb.mugendaimewtype.com","bsb.rhinelab.top"])];
  const cats=encodeURIComponent(JSON.stringify(Object.keys(CATEGORIES)));
  const attempt=async host=>{
    const resp=await ctx.http.get(`https://${host}/api/skipSegments?videoID=${toBvid(aid)}&cid=${cid}&categories=${cats}`,{timeout:2500,headers:{"x-ext-version":"1.0.0"}});
    if(resp.status!==200)throw new Error(host+" HTTP "+resp.status);
    const items=await resp.json();
    if(!Array.isArray(items))throw new Error(host+" 非数组");
    return {host,items};
  };
  let segments=[],duration=0,debug="";
  try{
    const {host,items}=await Promise.any(hosts.map(attempt));
    debug=host+" HTTP 200 条目"+items.length;
    duration=Math.round(items[0]?.videoDuration)||0;
    segments=items.filter(i=>i&&i.actionType==="skip"&&CATEGORIES[i.category]&&Array.isArray(i.segment))
      .map(i=>({from:Math.round(i.segment[0]),to:Math.round(i.segment[1]),label:CATEGORIES[i.category]}))
      .filter(i=>i.to>i.from&&(i.to-i.from)>=(Number(s.minDuration)||0));
  }catch(e){debug="全部服务器失败 "+(e&&e.message||e);}
  try{ctx.storage.setJSON(CACHE_KEY,{cid:String(cid),duration,segments,time:Date.now(),debug,aid:String(aid),bvid:toBvid(aid)});}catch{}
  return segments;}
async function handleRequest(ctx,s){
  const url=ctx.request.url||"";
  const body=new Uint8Array(await ctx.request.arrayBuffer());
  if(body.length<5)return;
  const payload=body[0]===1?await ctx.compress.gunzip(body.subarray(5)):body.subarray(5);
  const fields=parseFields(payload);
  const get=no=>{const f=fields.find(f=>f.no===no&&f.wt===0);return f?f.value:0n;};
  if(url.includes("DmSegMobile")){
    const pid=get(1),oid=get(2),segIdx=Number(get(4));
    try{ctx.storage.setJSON(DM_KEY,{pid:String(pid),oid:String(oid),segmentIndex:segIdx});}catch{}
    let matched=false;try{const c=ctx.storage.getJSON(CACHE_KEY);matched=c&&c.cid===String(oid);}catch{}
    if(!matched&&pid)await fetchSegments(ctx,s,pid,oid);
  }else if(url.includes("ViewProgress")){
    const aid=get(1),cid=get(2);
    if(aid)await fetchSegments(ctx,s,aid,cid);
  }}
async function handleDmResponse(ctx,s){
  if(!s.danmaku)return;
  let dm,cache;try{dm=ctx.storage.getJSON(DM_KEY);cache=ctx.storage.getJSON(CACHE_KEY);}catch{}
  if(!dm||!cache||cache.cid!==dm.oid||!Array.isArray(cache.segments)||!cache.segments.length)return;
  const raw=new Uint8Array(await ctx.response.arrayBuffer());
  if(raw.length<5)return;
  const payload=raw[0]===1?await ctx.compress.gunzip(raw.subarray(5)):raw.subarray(5);
  const fields=parseFields(payload);
  const segFrom=dm.segmentIndex>0?(dm.segmentIndex-1)*360:0;
  const segTo=dm.segmentIndex>0?dm.segmentIndex*360:Infinity;
  const parts=fields.map(f=>f.raw);let added=0;
  cache.segments.forEach((seg,i)=>{
   for(let at=seg.from; at<seg.to; at+=30){
    if(at<segFrom||at>=segTo)continue;
    const mm=String(Math.floor(seg.to/60)).padStart(2,"0"),ss=String(seg.to%60).padStart(2,"0");
    const text=`空降助手：${seg.label}片段，跳至 ${mm}:${ss}`;
    const elem=concat([
      fieldBytes(1,0,900000000+i),fieldBytes(2,0,at*1000),fieldBytes(3,0,5),
      fieldBytes(4,0,25),fieldBytes(5,0,16777215),fieldBytes(6,2,enc.encode("1948dd5d")),
      fieldBytes(7,2,enc.encode(text)),fieldBytes(8,0,Math.floor(Date.now()/1000)),
      fieldBytes(9,0,11),fieldBytes(10,2,enc.encode("airborne:"+seg.to*1000)),
      fieldBytes(12,2,enc.encode(String(900000000+i))),fieldBytes(13,0,1310724),
      fieldBytes(22,2,new Uint8Array()),fieldBytes(23,2,new Uint8Array()),fieldBytes(25,0,1),fieldBytes(26,0,212364987),fieldBytes(27,0,1)]);
    parts.push(fieldBytes(1,2,elem));added++;}
  });
  if(!added)return;
  const outPayload=concat(parts);
  const out=new Uint8Array(5+outPayload.length);
  out[0]=0;out[1]=(outPayload.length>>>24)&255;out[2]=(outPayload.length>>>16)&255;out[3]=(outPayload.length>>>8)&255;out[4]=outPayload.length&255;
  out.set(outPayload,5);
  const headers={...(ctx.response.headers||{})};
  delete headers["content-length"];delete headers["Content-Length"];delete headers["transfer-encoding"];delete headers["Transfer-Encoding"];
  return {headers,body:out};}

function getVarint(fields,no){const f=fields.find(f=>f.no===no&&f.wt===0);return f?Number(f.value):0;}
function getString(fields,no){const f=fields.find(f=>f.no===no&&f.wt===2);return f?new TextDecoder().decode(f.value):"";}
function readPoints(pointFields){return pointFields.filter(f=>f.wt===2).map(f=>{const sub=parseFields(f.value);return{from:getVarint(sub,2),to:getVarint(sub,3),label:getString(sub,4)||"正片"};}).filter(p=>p.to>p.from);}
function buildPoints(cache,official){
  if(!cache||!Array.isArray(cache.segments)||!cache.segments.length||!(cache.duration>0))return null;
  if(Date.now()-(cache.time||0)>1800000)return null;
  const duration=cache.duration;
  const marks=cache.segments.map(sg=>({from:Math.max(0,sg.from),to:Math.min(duration,sg.to),label:sg.label==="赞助"?"广告":sg.label})).filter(m=>m.to>m.from).sort((a,b)=>a.from-b.from);
  if(!marks.length)return null;
  const bounds=new Set([0,duration]);
  for(const m of marks){bounds.add(m.from);bounds.add(m.to);}
  for(const p of official){if(p.from>0&&p.from<duration)bounds.add(p.from);if(p.to>0&&p.to<duration)bounds.add(p.to);}
  const sorted=[...bounds].sort((a,b)=>a-b);const pieces=[];
  for(let i=0;i+1<sorted.length;i++){const from=sorted[i],to=sorted[i+1];
    const mark=marks.find(m=>m.from<=from&&m.to>=to);
    const off=official.find(p=>p.from<=from&&p.to>=to);
    const label=mark?mark.label:off?off.label:"正片";
    const last=pieces[pieces.length-1];
    if(last&&last.label===label&&last.to===from)last.to=to;else pieces.push({from,to,label});}
  return pieces.map(pc=>concat([fieldBytes(1,0,2),fieldBytes(2,0,pc.from),fieldBytes(3,0,pc.to),fieldBytes(4,2,enc.encode(pc.label)),fieldBytes(5,2,new Uint8Array())]));}
async function handleProgressResponse(ctx,s){
  if(!s.progress)return;
  let cache;try{cache=ctx.storage.getJSON(CACHE_KEY);}catch{}
  const raw=new Uint8Array(await ctx.response.arrayBuffer());
  if(raw.length<5)return;
  const payload=raw[0]===1?await ctx.compress.gunzip(raw.subarray(5)):raw.subarray(5);
  const fields=parseFields(payload);
  const url=ctx.request.url||"";
  let parts;
  if(url.includes("viewunite")){
    const guideField=fields.find(f=>f.no===1&&f.wt===2);
    const guide=guideField?parseFields(guideField.value):[];
    const vpField=guide.find(f=>f.no===2&&f.wt===2);
    const official=vpField?readPoints(parseFields(vpField.value).filter(f=>f.no===1)):[];
    const points=buildPoints(cache,official);
    if(!points)return;
    const viewPoint=concat([...points.map(pt=>fieldBytes(1,2,pt)),fieldBytes(3,0,1)]);
    const nextGuide=concat([...guide.filter(f=>f.no!==1&&f.no!==2).map(f=>f.raw),fieldBytes(2,2,viewPoint)]);
    parts=[...fields.filter(f=>f.no!==1).map(f=>f.raw),fieldBytes(1,2,nextGuide)];
  }else{
    const official=readPoints(fields.filter(f=>f.no===4));
    const points=buildPoints(cache,official);
    if(!points)return;
    parts=[...fields.filter(f=>f.no!==4&&f.no!==6).map(f=>f.raw),...points.map(pt=>fieldBytes(4,2,pt)),fieldBytes(6,0,1)];
  }
  const outPayload=concat(parts);
  const out=new Uint8Array(5+outPayload.length);
  out[0]=0;out[1]=(outPayload.length>>>24)&255;out[2]=(outPayload.length>>>16)&255;out[3]=(outPayload.length>>>8)&255;out[4]=outPayload.length&255;
  out.set(outPayload,5);
  const headers={...(ctx.response.headers||{})};
  delete headers["content-length"];delete headers["Content-Length"];delete headers["transfer-encoding"];delete headers["Transfer-Encoding"];
  return{headers,body:out};}
function insertEntry(body){
  const sections=body?.data?.sections_v2;if(!Array.isArray(sections))return false;
  for(const section of sections){
    if(!section||section.style!==2||!Array.isArray(section.items))continue;
    if(section.items.some(it=>it&&it.uri===ENTRY_URI))return false;
    const entry={id:129515503,title:"空降助手",uri:ENTRY_URI,icon:"https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/icon/setting.png",common_op_item:{}};
    const anchors=["biliPrivacy","biliDmFilter","biliDynReplyFilter","biliRecFilter","bilibiliEx"];
    let idx=-1;
    for(const a of anchors){idx=section.items.findIndex(it=>it&&typeof it.uri==="string"&&it.uri.includes(a));if(idx>=0)break;}
    if(idx<0)idx=section.items.findIndex(it=>it&&it.title==="设置");
    section.items.splice(idx+1,0,entry);return true;}
  return false;}
export default async function(ctx){
  try{
    const s=loadSettings(ctx);
    const url=(ctx.request&&ctx.request.url)||"";
    if(ctx.response){
      if(url.includes("/x/v2/account/mine")){const body=await ctx.response.json();if(insertEntry(body))return{body:JSON.stringify(body)};return;}
      if(!s.enabled)return;
      if(url.includes("DmSegMobile"))return await handleDmResponse(ctx,s);
      if(url.includes("ViewProgress"))return await handleProgressResponse(ctx,s);
      return;
    }
    if(!s.enabled)return;
    await handleRequest(ctx,s);
  }catch{}}
