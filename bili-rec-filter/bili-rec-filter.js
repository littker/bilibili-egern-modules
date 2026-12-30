// bili-rec-filter.js — Egern 首页推荐过滤（响应脚本）
// 处理两件事：
// 1. /x/v2/feed/index 首页推荐流按设置过滤
// 2. /x/v2/account/mine 在「我的 → 更多服务」插入「推荐过滤」入口
// 设置存在 ctx.storage，由 bili-rec-settings.js 的设置页读写。
// fail-open：任何异常原样放行。

const SETTINGS_KEY = "BiliRecFilter.Settings";
const CACHE_KEY = "BiliRecFilter.VideoCache";
const ENTRY_URI = "bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliRecFilter%2F";

const DEFAULTS = {
  enabled: true,
  minDuration: 30,        // 秒，0=不限
  pubRangeDays: 30,       // 发布时间近 N 天，0=不限（需开启补查）
  minPlay: 10000,         // 0=不限
  minLikeRate: 2,         // %，0=不限（需开启补查）
  keywords: "原神|明日方舟|崩坏|绝区零|崩铁|星穹铁道",
  partitionKeywords: "原神|明日方舟|崩坏|绝区零|崩铁|星穹铁道",
  hideVertical: true,
  exemptFollowed: false,  // 已关注 UP 豁免（发布时间除外）
  lookup: false,          // 补查发布时间与点赞率（逐条查接口，较慢）
  blockedUids: "",
};

function loadSettings(ctx) {
  const s = { ...DEFAULTS };
  try {
    const stored = ctx.storage.getJSON(SETTINGS_KEY);
    if (stored && typeof stored === "object") Object.assign(s, stored);
  } catch {}
  return s;
}

function parseCount(text) {
  if (typeof text === "number") return text;
  if (typeof text !== "string") return null;
  const m = text.trim().match(/^([\d.]+)\s*(万|亿)?$/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (m[2] === "万") n *= 1e4;
  if (m[2] === "亿") n *= 1e8;
  return Math.round(n);
}

function splitWords(str) {
  return String(str || "").split(/[|\n]/).map(s => s.trim()).filter(Boolean);
}

function isFollowed(item) {
  const reasons = [item.rcmd_reason, item.bottom_rcmd_reason, item.top_rcmd_reason];
  return reasons.some(r => r === "已关注" || r === "新关注");
}

// 返回 true=保留，false=过滤；deferred 表示需要补查数据才能判定
function basicKeep(item, s, nowSec) {
  const goto = item.goto || item.card_goto;
  if (goto !== "av" && goto !== "vertical_av") return { keep: true };
  const args = item.args || {};
  const title = item.title || "";
  const upName = args.up_name || "";
  const followed = isFollowed(item);
  const exempt = followed && s.exemptFollowed;

  const blocked = splitWords(s.blockedUids.replace(/,/g, "|"));
  if (blocked.includes(String(args.up_id))) return { keep: false };
  if (!exempt) {
    if (s.hideVertical && goto === "vertical_av") return { keep: false };
    const duration = item.player_args?.duration;
    if (s.minDuration > 0 && typeof duration === "number" && duration < s.minDuration) return { keep: false };
    const play = parseCount(item.cover_left_text_1);
    if (s.minPlay > 0 && play !== null && play < s.minPlay) return { keep: false };
    const hay = title + " " + upName;
    if (splitWords(s.keywords).some(k => hay.includes(k))) return { keep: false };
    const tname = args.tname || "";
    if (tname && splitWords(s.partitionKeywords).some(k => tname.includes(k))) return { keep: false };
  }
  const needLookup = s.lookup && (s.pubRangeDays > 0 || (!exempt && (s.minLikeRate > 0 || splitWords(s.keywords).length > 0)));
  return { keep: true, deferred: needLookup, exempt };
}

async function lookupVideos(ctx, aids) {
  let cache = {};
  try { cache = ctx.storage.getJSON(CACHE_KEY) || {}; } catch {}
  const missing = aids.filter(a => !cache[a] || cache[a].text === undefined);
  await Promise.all(missing.map(async aid => {
    try {
      const resp = await ctx.http.get(
        `https://api.bilibili.com/x/web-interface/view?aid=${aid}`,
        { timeout: 2500, headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 BiliApp/92400100", "Referer": "https://www.bilibili.com/" } }
      );
      const json = await resp.json();
      if (json?.code === 0 && json.data) {
        let tags = "";
        try {
          const tr = await ctx.http.get(
            `https://api.bilibili.com/x/tag/archive/tags?aid=${aid}`,
            { timeout: 2500, headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 BiliApp/92400100", "Referer": "https://www.bilibili.com/" } }
          );
          const tj = await tr.json();
          if (tj?.code === 0 && Array.isArray(tj.data)) tags = tj.data.map(t => t.tag_name || "").join(" ");
        } catch {}
        cache[aid] = {
          pubdate: json.data.pubdate || 0,
          like: json.data.stat?.like || 0,
          view: json.data.stat?.view || 0,
          text: [tags, json.data.tname || "", json.data.desc || ""].join(" "),
        };
      }
    } catch {}
  }));
  // 缓存封顶，避免无限增长
  const keys = Object.keys(cache);
  if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete cache[k];
  try { ctx.storage.setJSON(CACHE_KEY, cache); } catch {}
  return cache;
}

async function filterFeed(ctx, body, s) {
  const items = body?.data?.items;
  if (!Array.isArray(items)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  const verdicts = items.map(item => basicKeep(item, s, nowSec));

  const deferredIdx = verdicts.map((v, i) => (v.keep && v.deferred) ? i : -1).filter(i => i >= 0);
  if (deferredIdx.length) {
    const aids = deferredIdx.map(i => String(items[i].player_args?.aid || items[i].param || "")).filter(Boolean);
    const cache = await lookupVideos(ctx, aids);
    for (const i of deferredIdx) {
      const aid = String(items[i].player_args?.aid || items[i].param || "");
      const info = cache[aid];
      if (!info) continue; // 查不到就放行
      if (s.pubRangeDays > 0 && info.pubdate && nowSec - info.pubdate > s.pubRangeDays * 86400) {
        verdicts[i].keep = false;
      } else if (!verdicts[i].exempt && s.minLikeRate > 0 && info.view > 0 &&
                 (info.like / info.view) * 100 < s.minLikeRate) {
        verdicts[i].keep = false;
      } else if (!verdicts[i].exempt && info.text &&
                 splitWords(s.keywords).some(k => info.text.includes(k))) {
        verdicts[i].keep = false;
      }
    }
  }

  const kept = items.filter((_, i) => verdicts[i].keep);
  if (kept.length === items.length) return false;
  body.data.items = kept;
  return true;
}

function insertEntry(body) {
  const sections = body?.data?.sections_v2;
  if (!Array.isArray(sections)) return false;
  for (const section of sections) {
    if (!section || section.style !== 2 || !Array.isArray(section.items)) continue;
    if (section.items.some(it => it && it.uri === ENTRY_URI)) return false;
    const entry = {
      id: 129515499,
      title: "推荐过滤",
      uri: ENTRY_URI,
      icon: "https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/icon/setting.png",
      common_op_item: {},
    };
    // 插在 bilibiliEx 后面，没有就插在「设置」后面，再没有就放末尾
    let idx = section.items.findIndex(it => it && it.title === "bilibiliEx");
    if (idx < 0) idx = section.items.findIndex(it => it && it.uri === "bilibili://user_center/setting");
    section.items.splice(idx + 1, 0, entry);
    return true;
  }
  return false;
}

export default async function (ctx) {
  try {
    const url = new URL(ctx.request.url);
    const s = loadSettings(ctx);
    const body = await ctx.response.json();
    if (!body || typeof body !== "object") return;
    let changed = false;
    if (url.pathname === "/x/v2/account/mine" || url.pathname === "/x/v2/account/mine/ipad") {
      changed = insertEntry(body);
    } else if (url.pathname === "/x/v2/feed/index") {
      if (!s.enabled) return;
      changed = await filterFeed(ctx, body, s);
    }
    if (!changed) return;
    return { body: JSON.stringify(body) };
  } catch {
    return; // fail-open
  }
}
