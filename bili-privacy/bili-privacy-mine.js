// bili-privacy-mine.js — 插入「隐私」入口到更多服务（永远插入，不受开关影响）
const ENTRY_URI = "bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliPrivacy%2F";
export default async function (ctx) {
  try {
    const body = await ctx.response.json();
    let changed = false;
    if (body?.data) {
      for (const k of Object.keys(body.data)) {
        if (/vip_section/i.test(k) && body.data[k] !== null) { body.data[k] = null; changed = true; }
      }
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
