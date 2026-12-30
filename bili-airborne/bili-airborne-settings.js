const SETTINGS_KEY="BiliAirborne.Settings";
const DEFAULTS={enabled:true,danmaku:true,progress:true,server:"bsb.prts.cc",minDuration:0};
function load(ctx){const s={...DEFAULTS};try{const st=ctx.storage.getJSON(SETTINGS_KEY);if(st)Object.assign(s,st);}catch{}return s;}
function page(s,cache){const dbg=cache?`最近查询：${cache.bvid||""} cid=${cache.cid||""} 片段${(cache.segments||[]).length}个 ${cache.debug||""}`:"还没有查询记录（播放一个视频后再打开本页）";const t=(k,l)=>`<div class="row"><label>${l}</label><input type="checkbox" class="switch" id="${k}" ${s[k]?"checked":""}></div>`;
return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>空降助手</title><style>
*{box-sizing:border-box}body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
h1{font-size:22px;margin:4px 0 18px}.card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
.row{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:.5px solid rgba(128,128,128,.25)}.row:last-child{border-bottom:none}
label{flex:1}.hint{color:#8e8e93;font-size:13px;padding:0 0 12px}
input[type=text],input[type=number]{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:8px 10px;font-size:15px;width:55%;text-align:right}
.switch{appearance:none;width:52px;height:32px;border-radius:16px;background:#39393d;position:relative;transition:.2s;flex:none}
.switch:checked{background:#0a84ff}.switch::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:.2s}
.switch:checked::after{left:22px}
.save{position:fixed;left:16px;right:16px;bottom:24px;padding:15px;border:none;border-radius:14px;background:#fb7299;color:#fff;font-size:17px;font-weight:600}
@media (prefers-color-scheme: light){body{background:#f2f2f7;color:#1c1c1e}.card{background:#fff}input[type=text],input[type=number]{background:#f2f2f7;color:#1c1c1e}.switch{background:#e9e9ea}.switch:checked{background:#34c759}}
</style></head><body><h1>空降助手</h1><div class="card">
${t("enabled","使用空降助手")}${t("danmaku","空降提示弹幕")}${t("progress","进度条章节标记")}
<div class="row"><label>服务器</label><input type="text" id="server" value="${s.server}"></div>
<div class="row"><label>最短片段时长（秒）</label><input type="number" id="minDuration" value="${s.minDuration}"></div>
</div><div class="hint">${dbg}</div><div class="hint">按社区标注在片段开始处注入提示弹幕，告诉你跳到几分几秒，需手动拖进度条。服务器兼容 BilibiliSponsorBlock。</div>
<button class="save" onclick="save()">保存</button>
<script>async function save(){const body={enabled:document.getElementById('enabled').checked,danmaku:document.getElementById('danmaku').checked,progress:document.getElementById('progress').checked,server:document.getElementById('server').value.trim(),minDuration:Number(document.getElementById('minDuration').value)||0};
await fetch('/biliAirborne/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});document.querySelector('.save').textContent='已保存';}</script>
</body></html>`;}
export default async function(ctx){
  try{
    const url=ctx.request.url||"";
    if(url.includes("/biliAirborne/save")){
      const body=await ctx.request.json();
      const s={...load(ctx),...body};
      ctx.storage.setJSON(SETTINGS_KEY,s);
      return ctx.respond({status:200,headers:{"Content-Type":"application/json"},body:JSON.stringify({ok:true})});
    }
    return ctx.respond({status:200,headers:{"Content-Type":"text/html; charset=utf-8"},body:page(load(ctx),(()=>{try{return ctx.storage.getJSON("BiliAirborne.Cache");}catch{return null;}})())});
  }catch{}}
