const SETTINGS_KEY="BiliLiveClean.Settings";
const DEFAULTS={enabled:true,hideWidget:true,hideMoreLive:true,hideGuide:true,hideActivity:true,hideGiftBar:true};
function load(ctx){const s={...DEFAULTS};try{const st=ctx.storage.getJSON(SETTINGS_KEY);if(st)Object.assign(s,st);}catch{}return s;}
function page(s,diag){
const dbg=diag&&diag.list?diag.list.map(x=>`<div>${x}</div>`).join(""):"还没有记录（进一个直播间后再打开本页）";
const t=(k,l)=>`<div class="row"><label>${l}</label><input type="checkbox" class="switch" id="${k}" ${s[k]?"checked":""}></div>`;
return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>直播间净化</title><style>
*{box-sizing:border-box}body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
h1{font-size:22px;margin:4px 0 18px}.card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
.row{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:.5px solid rgba(128,128,128,.25)}.row:last-child{border-bottom:none}
label{flex:1}.hint{color:#8e8e93;font-size:13px;padding:10px 4px 0;line-height:1.5;word-break:break-all}
.switch{appearance:none;width:52px;height:32px;border-radius:16px;background:#39393d;position:relative;transition:.2s;flex:none}
.switch:checked{background:#0a84ff}.switch::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:.2s}
.switch:checked::after{left:22px}
.save{position:fixed;left:16px;right:16px;bottom:24px;padding:15px;border:none;border-radius:14px;background:#fb7299;color:#fff;font-size:17px;font-weight:600}
@media (prefers-color-scheme: light){body{background:#f2f2f7;color:#1c1c1e}.card{background:#fff}.switch{background:#e9e9ea}.switch:checked{background:#34c759}}
</style></head><body><h1>直播间净化</h1><div class="card">
${t("enabled","使用直播间净化")}${t("hideWidget","隐藏挂件（礼物星球等）")}${t("hideMoreLive","隐藏更多直播/推荐入口")}${t("hideGuide","隐藏关注引导弹窗")}${t("hideActivity","隐藏活动横幅/功能卡/购物")}${t("hideGiftBar","隐藏礼物/人气相关入口")}
</div><div class="hint">${dbg}</div>
<div class="hint">只清服务器下发的挂件与入口；弹幕区、勋章、底部按钮等界面布局改不了。某个开关关掉后对应元素恢复。</div>
<button class="save" onclick="save()">保存</button>
<script>async function save(){const body={};["enabled","hideWidget","hideMoreLive","hideGuide","hideActivity","hideGiftBar"].forEach(k=>body[k]=document.getElementById(k).checked);
await fetch('/biliLiveClean/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
document.querySelector('.save').textContent='已保存';}</script></body></html>`;}
export default async function(ctx){
  try{
    const url=ctx.request.url||"";
    if(url.includes("/biliLiveClean/save")){
      const body=await ctx.request.json();
      ctx.storage.setJSON(SETTINGS_KEY,{...load(ctx),...body});
      return ctx.respond({status:200,headers:{"Content-Type":"application/json"},body:JSON.stringify({ok:true})});
    }
    let diag=null;try{diag=ctx.storage.getJSON("BiliLiveClean.Diag");}catch{}
    return ctx.respond({status:200,headers:{"Content-Type":"text/html; charset=utf-8"},body:page(load(ctx),diag)});
  }catch{}}
