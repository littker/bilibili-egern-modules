// bili-view-clean.js — Egern 视频详情页净化（响应脚本）
// viewunite View: tab=5 -> tab_module=1 -> introduction=2 -> modules=2 (Module.type=1)
// 按 ModuleType 删除模块。fail-open。
const SETTINGS_KEY = "BiliViewClean.Settings";
const ENTRY_URI = "bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliViewClean%2F";
const DEFAULTS = {
  enabled: true,
  hideRelated: false,      // 28 RELATED_RECOMMEND 相关推荐
  hideActivity: true,      // 18 ACTIVITY 活动
  hideActivityEntrance: true, // 26 ACTIVITY_ENTRANCE
  hideBanner: true,        // 30 BANNER
  hidePayBar: true,        // 29 PAY_BAR 付费条
  hideSponsor: true,       // 25 SPONSOR
  hideAggCard: true,       // 32 AGG_CARD 聚合卡
  hideLikeComment: true,   // 34 LIKE_COMMENT
  hideAttentionRecommend: true, // 35 ATTENTION_RECOMMEND
  hideKingPosition: false, // 5 KING_POSITION
  hideHonor: false,        // 8 HONOR
};
const TYPE_MAP = [
  [28, "hideRelated"], [18, "hideActivity"], [26, "hideActivityEntrance"],
  [30, "hideBanner"], [29, "hidePayBar"], [25, "hideSponsor"],
  [32, "hideAggCard"], [34, "hideLikeComment"], [35, "hideAttentionRecommend"],
  [5, "hideKingPosition"], [8, "hideHonor"],
];
function loadSettings(ctx) {
  const s = { ...DEFAULTS };
  try {
    const stored = ctx.storage.getJSON(SETTINGS_KEY);
    if (stored && typeof stored === "object") Object.assign(s, stored);
  } catch {}
  return s;
}
function parseFields(bytes) {
  const fields = [];
  let pos = 0;
  const readVarint = () => {
    let value = 0n, shift = 0n;
    for (;;) {
      if (pos >= bytes.length) throw new Error("truncated varint");
      const byte = bytes[pos++];
      value |= BigInt(byte & 0x7f) << shift;
      if (!(byte & 0x80)) return value;
      shift += 7n;
      if (shift > 70n) throw new Error("varint too long");
    }
  };
  while (pos < bytes.length) {
    const start = pos;
    const tag = readVarint();
    const no = Number(tag >> 3n), wt = Number(tag & 7n);
    if (no <= 0) throw new Error("bad field");
    if (wt === 0) {
      const value = readVarint();
      fields.push({ no, wt, value, raw: bytes.subarray(start, pos) });
    } else if (wt === 2) {
      const len = Number(readVarint());
      if (len < 0 || pos + len > bytes.length) throw new Error("truncated ld");
      fields.push({ no, wt, value: bytes.subarray(pos, pos + len), raw: bytes.subarray(start, pos + len) });
      pos += len;
    } else if (wt === 1 || wt === 5) {
      const n = wt === 1 ? 8 : 4;
      if (pos + n > bytes.length) throw new Error("truncated fixed");
      fields.push({ no, wt, value: bytes.subarray(pos, pos + n), raw: bytes.subarray(start, pos + n) });
      pos += n;
    } else throw new Error("bad wire type");
  }
  return fields;
}

function encodeVarint(v) {
  let value = BigInt(v);
  const out = [];
  do {
    let byte = Number(value & 0x7fn);
    value >>= 7n;
    if (value) byte |= 0x80;
    out.push(byte);
  } while (value);
  return new Uint8Array(out);
}

function concat(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}

function serializeFields(fields) {
  return concat(fields.map(f => {
    if (f.raw) return f.raw;
    const tag = encodeVarint((BigInt(f.no) << 3n) | BigInt(f.wt));
    if (f.wt === 0) return concat([tag, encodeVarint(f.value)]);
    if (f.wt === 2) return concat([tag, encodeVarint(f.value.length), f.value]);
    return concat([tag, f.value]);
  }));
}

const decoder = new TextDecoder();
function getVarint(fields, no) {
  const f = fields.find(x => x.no === no && x.wt === 0);
  return f ? Number(f.value) : 0;
}

function cleanModules(modules, hideTypes) {
  return modules.filter(f => {
    if (f.no !== 2 || f.wt !== 2) return true;
    const type = getVarint(parseFields(f.value), 1);
    return !hideTypes.has(type);
  });
}
function cleanView(fields, s) {
  const hideTypes = new Set(TYPE_MAP.filter(([, k]) => s[k]).map(([t]) => t));
  if (!hideTypes.size) return null;
  let changed = false;
  const out = fields.map(f => {
    if (f.no === 7) { changed = true; return null; } // cm 广告
    if (f.no !== 5 || f.wt !== 2) return f;
    const tab = parseFields(f.value).map(tm => {
      if (tm.no !== 1 || tm.wt !== 2) return tm;
      const sub = parseFields(tm.value).map(intro => {
        if (intro.no !== 2 || intro.wt !== 2) return intro;
        const mods = parseFields(intro.value);
        const kept = cleanModules(mods, hideTypes);
        if (kept.length === mods.length) return intro;
        changed = true;
        return { no: 2, wt: 2, value: serializeFields(kept) };
      });
      return { no: 1, wt: 2, value: serializeFields(sub) };
    });
    return { no: 5, wt: 2, value: serializeFields(tab) };
  }).filter(Boolean);
  return changed ? out : null;
}

function insertEntry(body) {
  const sections = body?.data?.sections_v2;
  if (!Array.isArray(sections)) return false;
  for (const section of sections) {
    if (!section || section.style !== 2 || !Array.isArray(section.items)) continue;
    if (section.items.some(it => it && it.uri === ENTRY_URI)) return false;
    const entry = {
      id: 129515502, title: "详情页净化", uri: ENTRY_URI,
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
    return true;
  }
  return false;
}

export default async function (ctx) {
  try {
    const s = loadSettings(ctx);
    const url = ctx.request.url;
    if (url.includes("/x/v2/account/mine")) {
      const body = await ctx.response.json();
      if (insertEntry(body)) return { body: JSON.stringify(body) };
      return;
    }
    if (!s.enabled) return;
    const raw = new Uint8Array(await ctx.response.arrayBuffer());
    if (raw.length < 5) return;
    const len = (raw[1] << 24) | (raw[2] << 16) | (raw[3] << 8) | raw[4];
    let payload = raw.subarray(5, 5 + len);
    if (raw[0] === 1) {
      payload = await ctx.compress.gunzip(payload);
      if (!payload) return;
    }
    const result = cleanView(parseFields(payload), s);
    if (!result) return;
    const body = serializeFields(result);
    const frame = new Uint8Array(5 + body.length);
    frame[1] = (body.length >>> 24) & 0xff;
    frame[2] = (body.length >>> 16) & 0xff;
    frame[3] = (body.length >>> 8) & 0xff;
    frame[4] = body.length & 0xff;
    frame.set(body, 5);
    const headers = {};
    try { ctx.response.headers.forEach((v, k) => { headers[k] = v; }); } catch {}
    delete headers["content-length"]; delete headers["Content-Length"];
    delete headers["grpc-encoding"]; delete headers["Grpc-Encoding"];
    return { body: frame, headers };
  } catch {}
}
