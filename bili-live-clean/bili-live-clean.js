const SETTINGS_KEY="BiliLiveClean.Settings";
const DIAG_KEY="BiliLiveClean.Diag";
const DEFAULTS={enabled:true,hideWidget:true,hideMoreLive:true,hideGuide:true,hideActivity:true,hideGiftBar:true};
const ENTRY_URI="bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliLiveClean%2F";
function load(ctx){const s={...DEFAULTS};try{const st=ctx.storage.getJSON(SETTINGS_KEY);if(st)Object.assign(s,st);}catch{}return s;}
const RULES=[
 ["hideWidget",/(widget|pendant|corner|float|tip_card|h5_widget|panel_info|xtemplate|module_control)/i],
 ["hideMoreLive",/(more_live|recommend|rec_list|related)/i],
 ["hideGuide",/(guide|follow_card|attention|new_user|novice|notice)/i],
 ["hideActivity",/(activity|banner|big_card|function_card|shopping|ecommerce|progress_for_widget|play_together|card|subscribe|reserve|appointment|share|mall|ad_livegame|internal_push|coupon|gaia|universal_interact|revenue|bussiness|program_info|skin_info)/i],
 ["hideGiftBar",/(gift|battery|popularity|rank|super_chat|poke)/i],
];
function clean(obj,s,depth){
  if(!obj||typeof obj!=="object"||depth>8)return false;
  let changed=false;
  if(Array.isArray(obj)){for(const v of obj)changed=clean(v,s,depth+1)||changed;return changed;}
  for(const key of Object.keys(obj)){
    if(key==="anchor_info")continue;
    let hit=false;
    for(const [toggle,re] of RULES){if(s[toggle]&&re.test(key)){hit=true;break;}}
    if(hit&&obj[key]!==null){obj[key]=null;changed=true;}
    else changed=clean(obj[key],s,depth+1)||changed;
  }
  return changed;
}
function insertEntry(body){
  const sections=body?.data?.sections_v2;
  if(!Array.isArray(sections))return false;
  for(const section of sections){
    if(!section||section.style!==2||!Array.isArray(section.items))continue;
    if(section.items.some(it=>it&&it.uri===ENTRY_URI))return false;
    const entry={id:129515504,title:"直播间净化",uri:ENTRY_URI,icon:"https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/icon/setting.png",common_op_item:{}};
    const anchors=["biliAirborne","biliPrivacy","biliDmFilter","biliDynReplyFilter","biliRecFilter"];
    let idx=-1;
    for(const a of anchors){idx=section.items.findIndex(it=>it&&typeof it.uri==="string"&&it.uri.includes(a));if(idx>=0)break;}
    if(idx<0)idx=section.items.findIndex(it=>it&&it.title==="bilibiliEx");
    if(idx<0)idx=section.items.findIndex(it=>it&&it.uri==="bilibili://user_center/setting");
    section.items.splice(idx+1,0,entry);
    return true;
  }
  return false;
}
export default async function(ctx){
  try{
    const url=ctx.request.url||"";
    const body=await ctx.response.json();
    if(!body||typeof body!=="object")return;
    if(url.includes("/x/v2/account/mine")){
      if(insertEntry(body))return {body:JSON.stringify(body)};
      return;
    }
    const s=load(ctx);
    if(body.data&&typeof body.data==="object"){
      try{const prev=ctx.storage.getJSON(DIAG_KEY)||{};const list=Array.isArray(prev.list)?prev.list:[];
        const path=url.split("?")[0].replace(/^https?:\/\/[^/]+/,"");
        const entry=path+" :: "+Object.keys(body.data).join(",");
        if(!list.includes(entry))list.push(entry);
        ctx.storage.setJSON(DIAG_KEY,{time:Date.now(),keys:Object.keys(body.data),list:list.slice(-12)});}catch{}
    }
    if(!s.enabled)return;
    let changed=clean(body.data,s,0);
    if(s.hideGiftBar&&body.data&&"show_animation" in body.data&&body.data.show_animation){body.data.show_animation=0;changed=true;}
    if(changed)return {body:JSON.stringify(body)};
  }catch{}}
