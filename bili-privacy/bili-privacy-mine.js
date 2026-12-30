// bili-privacy-mine.js — 插入「隐私」入口到更多服务（永远插入，不受开关影响）
const ENTRY_URI = "bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliPrivacy%2F";
export default async function (ctx) {
  try {
    let hideVip = true;
    let fakeVip = false;
    try {
      const st = ctx.storage.getJSON("BiliPrivacy.Settings");
      if (st && st.hideVipBanner === false) hideVip = false;
      if (st && st.fakeVipStatus === true) fakeVip = true;
    } catch {}
    const body = await ctx.response.json();
    let changed = false;
    if (hideVip && body?.data) {
      const VIP_KEYS = /^(modular_?vip_?section|vip_?section(_?v2|_?right)?)$/i;
      const walk = (obj) => {
        if (!obj || typeof obj !== "object") return;
        for (const k of Object.keys(obj)) {
          if (VIP_KEYS.test(k) && obj[k] !== null) { obj[k] = null; changed = true; }
          else if (/^use_?modular_?vip_?section$/i.test(k) && obj[k]) { obj[k] = 0; changed = true; }
          else walk(obj[k]);
        }
      };
      walk(body.data);
      if (Array.isArray(body.data.sections_v2)) {
        const before = body.data.sections_v2.length;
        body.data.sections_v2 = body.data.sections_v2.filter(sec =>
          !(sec && typeof sec.title === "string" && /大会员|开通会员/.test(sec.title)));
        if (body.data.sections_v2.length !== before) changed = true;
        for (const sec of body.data.sections_v2) {
          if (!sec || !Array.isArray(sec.items)) continue;
          const n = sec.items.length;
          sec.items = sec.items.filter(it => {
            const t = (it && (it.title || "")) + " " + (it && (it.uri || ""));
            return !/大会员|开通会员|vip/i.test(t);
          });
          if (sec.items.length !== n) changed = true;
        }
      }
    }
    if (fakeVip && body?.data) {
      const walkVip = (obj) => {
        if (!obj || typeof obj !== "object") return;
        for (const k of Object.keys(obj)) {
          const v = obj[k];
          if (/^vip(_info|_status)?$/i.test(k) && v && typeof v === "object") {
            if ("status" in v) v.status = 1;
            if ("type" in v) v.type = 2;
            if ("vip_type" in v) v.vip_type = 2;
            if ("vip_status" in v) v.vip_status = 1;
            if ("due_date" in v) v.due_date = 4102444800000;
            changed = true;
          } else walkVip(v);
        }
      };
      walkVip(body.data);
      if ("vip_type" in body.data) { body.data.vip_type = 2; changed = true; }
      if ("vip_status" in body.data) { body.data.vip_status = 1; changed = true; }
    }
    const sections = body?.data?.sections_v2;
    if (!Array.isArray(sections)) return;
    for (const section of sections) {
      if (!section || section.style !== 2 || !Array.isArray(section.items)) continue;
      if (section.items.some(it => it && it.uri === ENTRY_URI)) {
        if (changed) return { body: JSON.stringify(body) };
        return;
      }
      const entry = {
        id: 129515502, title: "隐私", uri: ENTRY_URI,
        icon: "https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/icon/setting.png",
        common_op_item: {},
      };
      const anchors = ["biliDmFilter", "biliDynReplyFilter", "biliRecFilter", "bilibiliEx"];
      let idx = -1;
      for (const a of anchors) {
        idx = section.items.findIndex(it => it && typeof it.uri === "string" && it.uri.includes(a));
        if (idx >= 0) break;
      }
      if (idx < 0) idx = section.items.findIndex(it => it && it.title === "设置");
      section.items.splice(idx + 1, 0, entry);
      return { body: JSON.stringify(body) };
    }
  } catch {}
}
