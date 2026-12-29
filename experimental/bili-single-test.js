// bili-single-test.js — 验证：首页单列（改卡片类型 small_cover_v2 -> large_cover_single_v9）
// 临时测试模块，关掉即恢复。fail-open。
export default async function (ctx) {
  try {
    const body = await ctx.response.json();
    const items = body?.data?.items;
    if (!Array.isArray(items)) return;
    let changed = false;
    for (const it of items) {
      if (it && it.card_type === "small_cover_v2" && it.card_goto === "av") {
        it.card_type = "large_cover_single_v9";
        changed = true;
      }
    }
    if (changed) return { body: JSON.stringify(body) };
  } catch {}
}
