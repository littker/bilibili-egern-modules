const SETTINGS_KEY="BiliAirborne.Settings";
const DEFAULTS={enabled:true,danmaku:true,progress:true,server:"bsb.prts.cc",minDuration:0};
const SERVERS=[
 ["bsb.prts.cc","官方 · SG"],
 ["bsb.mugendaimewtype.com","官方 · Cloudflare"],
 ["120-25-171-215.sslip.io","镜像 · CN-GZ · RAINighty"],
 ["bsb.958008.xyz","镜像 · Cloudflare"],
 ["bsb.nekoha149.dpdns.org","镜像 · HK · Nekoha149"],
 ["bsb.9612306.xyz","镜像 · Cloudflare · lanyi233"],
 ["eo.bsb.9612306.xyz","镜像 · EdgeOne · lanyi233"],
 ["bili.vps-hz2-ali.wzjer.com","镜像 · CN · JCdomt"],
 ["bsb.0doo.dev","镜像 · HK · ekishion"],
 ["bsbvc.nekoha149.dpdns.org","镜像 · Vercel · Nekoha149"],
 ["bsb.konfan.cn","镜像 · CN · Summer-Tail"],
 ["bsb.zengjt.com","镜像 · CN · zengjt"],
 ["bsb.rhinelab.top","镜像 · Aliyun-ESA · hsin"],
 ["bsb.wufeng.site","镜像 · Cloudflare · wufeng5702"],
 ["bsb.cerha.cc.cd","镜像 · Cloudflare · magicdan3688"],
 ["mirror.yqu.moe","镜像 · JP · Pzunhegfe"],
];
function load(ctx){const s={...DEFAULTS};try{const st=ctx.storage.getJSON(SETTINGS_KEY);if(st)Object.assign(s,st);}catch{}return s;}
function page(s,cache){
const dbg=cache?`最近查询：${cache.bvid||""} cid=${cache.cid||""} 片段${(cache.segments||[]).length}个 ${cache.debug||""}`:"还没有查询记录（播放一个视频后再打开本页）";
const t=(k,l)=>`<div class="row"><label>${l}</label><input type="checkbox" class="switch" id="${k}" ${s[k]?"checked":""}></div>`;
const rows=SERVERS.map(([host,desc])=>`<div class="srv" data-host="${host}"><div class="srv-main"><div class="srv-host">${host}</div><div class="srv-desc">${desc}</div></div><span class="srv-ms" id="ms-${host}"></span><button class="srv-test" onclick="testOne('${host}',this)">测试</button><input type="radio" name="server" value="${host}" ${s.server===host?"checked":""}></div>`).join("");
const custom=SERVERS.some(([h])=>h===s.server)?"":s.server;
return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>空降助手</title><style>
*{box-sizing:border-box}body{margin:0;padding:20px 16px 110px;background:#0f0f10;color:#f2f2f2;font-family:-apple-system,"PingFang SC",sans-serif;font-size:16px}
h1{font-size:22px;margin:4px 0 18px}h2{font-size:15px;color:#8e8e93;margin:22px 4px 8px;font-weight:600}
.card{background:#1c1c1e;border-radius:16px;padding:4px 16px}
.row{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:.5px solid rgba(128,128,128,.25)}.row:last-child{border-bottom:none}
label{flex:1}.hint{color:#8e8e93;font-size:13px;padding:10px 4px 0;line-height:1.5}
input[type=text],input[type=number]{background:#2c2c2e;border:none;border-radius:8px;color:#fff;padding:8px 10px;font-size:15px;width:55%;text-align:right}
.switch{appearance:none;width:52px;height:32px;border-radius:16px;background:#39393d;position:relative;transition:.2s;flex:none}
.switch:checked{background:#0a84ff}.switch::after{content:"";position:absolute;top:2px;left:2px;width:28px;height:28px;border-radius:50%;background:#fff;transition:.2s}
.switch:checked::after{left:22px}
.srv{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:.5px solid rgba(128,128,128,.25)}.srv:last-child{border-bottom:none}
.srv-main{flex:1;min-width:0}.srv-host{font-size:15px;word-break:break-all}.srv-desc{font-size:12px;color:#8e8e93;margin-top:2px}
.srv-ms{font-size:13px;color:#0a84ff;min-width:64px;text-align:right}.srv-ms.bad{color:#ff453a}
.srv-test{border:none;background:#2c2c2e;color:#0a84ff;border-radius:8px;padding:6px 12px;font-size:14px}
input[type=radio]{width:22px;height:22px;accent-color:#fb7299;flex:none}
.testall{width:100%;padding:13px;border:none;border-radius:12px;background:#2c2c2e;color:#0a84ff;font-size:16px;margin-top:12px}
.save{position:fixed;left:16px;right:16px;bottom:24px;padding:15px;border:none;border-radius:14px;background:#fb7299;color:#fff;font-size:17px;font-weight:600}
@media (prefers-color-scheme: light){body{background:#f2f2f7;color:#1c1c1e}.card{background:#fff}input[type=text],input[type=number]{background:#f2f2f7;color:#1c1c1e}.switch{background:#e9e9ea}.switch:checked{background:#34c759}.srv-test,.testall{background:#f2f2f7}}
</style></head><body><h1>空降助手</h1><div class="card">
${t("enabled","使用空降助手")}${t("danmaku","空降提示弹幕")}${t("progress","进度条章节标记")}
<div class="row"><label>最短片段时长（秒）</label><input type="number" id="minDuration" value="${s.minDuration}"></div>
</div><div class="hint">${dbg}</div>
<h2>服务器（选中后保存；查询失败会自动换下一个）</h2>
<div class="card">${rows}
<div class="row"><label>自定义</label><input type="text" id="custom" placeholder="https:// 域名" value="${custom}"></div>
</div>
<button class="testall" onclick="testAll(this)">全部测试</button>
<div class="hint">按社区标注在片段开始处注入提示弹幕并标进度条章节，需手动拖进度条跳过。镜像由社区提供，数据与官方同步。</div>
<button class="save" onclick="save()">保存</button>
<script>
async function testOne(host,btn){const ms=document.getElementById('ms-'+host);ms.className='srv-ms';ms.textContent='测试中…';if(btn)btn.disabled=true;
 try{const r=await fetch('/biliAirborne/test?host='+encodeURIComponent(host));const d=await r.json();
  if(d.ok){ms.textContent=d.ms+' ms';}else{ms.className='srv-ms bad';ms.textContent='不可用';}
 }catch{ms.className='srv-ms bad';ms.textContent='不可用';}
 if(btn)btn.disabled=false;}
async function testAll(btn){btn.disabled=true;btn.textContent='测试中…';
 const hosts=[...document.querySelectorAll('.srv')].map(e=>e.dataset.host);
 await Promise.all(hosts.map(h=>testOne(h,null)));
 btn.disabled=false;btn.textContent='全部测试';}
async function save(){const custom=document.getElementById('custom').value.trim().replace(/^https?:\\/\\//,'').replace(/\\/$/,'');
 const picked=document.querySelector('input[name=server]:checked');
 const body={enabled:document.getElementById('enabled').checked,danmaku:document.getElementById('danmaku').checked,progress:document.getElementById('progress').checked,server:custom||(picked?picked.value:'bsb.prts.cc'),minDuration:Number(document.getElementById('minDuration').value)||0};
 await fetch('/biliAirborne/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 document.querySelector('.save').textContent='已保存';}
</script></body></html>`;}
export default async function(ctx){
  try{
    const url=ctx.request.url||"";
    if(url.includes("/biliAirborne/test")){
      const host=new URL(url).searchParams.get("host")||"";
      const start=Date.now();
      try{
        const resp=await ctx.http.get(`https://${host}/api/skipSegments?videoID=BV16BCpzoEMC&cid=44346508229`,{timeout:5000,headers:{"x-ext-version":"1.0.0"}});
        let ok=false;
        if(resp.status===200){const items=await resp.json();ok=Array.isArray(items);}
        return ctx.respond({status:200,headers:{"Content-Type":"application/json"},body:JSON.stringify({ok,ms:Date.now()-start})});
      }catch{
        return ctx.respond({status:200,headers:{"Content-Type":"application/json"},body:JSON.stringify({ok:false,ms:Date.now()-start})});
      }
    }
    if(url.includes("/biliAirborne/save")){
      const body=await ctx.request.json();
      const s={...load(ctx),...body};
      ctx.storage.setJSON(SETTINGS_KEY,s);
      return ctx.respond({status:200,headers:{"Content-Type":"application/json"},body:JSON.stringify({ok:true})});
    }
    let cache=null;try{cache=ctx.storage.getJSON("BiliAirborne.Cache");}catch{}
    return ctx.respond({status:200,headers:{"Content-Type":"text/html; charset=utf-8"},body:page(load(ctx),cache)});
  }catch{}}
