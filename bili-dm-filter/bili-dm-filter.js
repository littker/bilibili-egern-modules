// bili-dm-filter.js — Egern 弹幕过滤伴随脚本（与 bilibiliEx 共存）
// 1. DmSegMobile 响应：过滤普通弹幕，不碰 DmView（交互式弹幕由 bilibiliEx 处理）
// 2. /x/v2/account/mine：在「我的 → 更多服务」插入「弹幕过滤」入口
// 设置存 ctx.storage（BiliDmFilter.Settings），由 bili-dm-settings.js 的设置页读写；
// 没保存过时用默认值（与姚先生当前开关一致：除彩色外全开）。fail-open。

const BUILTIN = {
  // 纯符号 / 同字刷屏
  spam: [
    /^[\s.。,，!！?？~～…·\-_=+*＊]+$/u,
    /(.)\1{9,}/u,
  ],
  // 空降 / 日期打卡 / 播放量里程碑
  airdrop: [
    /(空降|进度条君).{0,6}(成功|失败|警告)|完美空降/u,
    /^\s*(20\d{2}[-./年])?\d{1,2}[-./月]\d{1,2}[日号]?\s*(打卡|签到|留念|到此一游)?\s*$/u,
    /(打卡|到此一游|留个纪念)/u,
    /^(第[一二三四五六七八九十0-9]+[名个]?|前[一二三四五六七八九十0-9]+)$/u,
  ],
  // 引流广告
  ads: [
    /(加|私信|关注|联系).{0,6}(微信|vx|VX|qq|QQ|公众号|威信)/u,
    /https?:\/\//iu,
  ],
  // 弹幕护体 / 建筑美（默认关）
  shield: [
    /弹[幕屏]护体|护[体眼]/u,
    /^[3３三]\s*[dDＤ]/u,
    /^《.+》$/u,
  ],
};

function truthy(v, dflt) {
  if (v === undefined || v === null || v === "") return dflt;
  return v === true || v === "true" || v === "1" || v === 1;
}

function parseFields(bytes) {
  const fields = [];
  let pos = 0;
  const readVarint = () => {
    let value = 0n;
    let shift = 0n;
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
    const no = Number(tag >> 3n);
    const wt = Number(tag & 7n);
    if (no <= 0) throw new Error("bad field number");
    if (wt === 0) {
      const value = readVarint();
      fields.push({ no, wt, value, raw: bytes.subarray(start, pos) });
    } else if (wt === 2) {
      const len = Number(readVarint());
      if (len < 0 || pos + len > bytes.length) throw new Error("truncated length-delimited");
      fields.push({ no, wt, value: bytes.subarray(pos, pos + len), raw: bytes.subarray(start, pos + len) });
      pos += len;
    } else if (wt === 1) {
      if (pos + 8 > bytes.length) throw new Error("truncated 64-bit");
      fields.push({ no, wt, value: bytes.subarray(pos, pos + 8), raw: bytes.subarray(start, pos + 8) });
      pos += 8;
    } else if (wt === 5) {
      if (pos + 4 > bytes.length) throw new Error("truncated 32-bit");
      fields.push({ no, wt, value: bytes.subarray(pos, pos + 4), raw: bytes.subarray(start, pos + 4) });
      pos += 4;
    } else {
      throw new Error("unsupported wire type " + wt);
    }
  }
  return fields;
}

function concat(parts, offset = 0) {
  let total = offset;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let pos = offset;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

const SETTINGS_KEY = "BiliDmFilter.Settings";
const ENTRY_URI = "bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliDmFilter%2F";
const DEFAULTS = {
  enabled: true,
  spam: true, airdrop: true, ads: true, shield: true, dedup: true,
  blockTop: true, blockBottom: true, blockColorful: false,
  maxLen: 55, minWeight: 0,
  keywords: "", regex: "", senders: "",
};
function loadSettings(ctx) {
  const s = { ...DEFAULTS };
  try {
    const stored = ctx.storage.getJSON(SETTINGS_KEY);
    if (stored && typeof stored === "object") Object.assign(s, stored);
  } catch {}
  return s;
}
function insertEntry(body) {
  const sections = body?.data?.sections_v2;
  if (!Array.isArray(sections)) return false;
  for (const section of sections) {
    if (!section || section.style !== 2 || !Array.isArray(section.items)) continue;
    if (section.items.some(it => it && it.uri === ENTRY_URI)) return false;
    const entry = {
      id: 129515501,
      title: "弹幕过滤",
      uri: ENTRY_URI,
      icon: "https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/icon/setting.png",
      common_op_item: {},
    };
    let idx = section.items.findIndex(it => it && it.title === "动态与评论");
    if (idx < 0) idx = section.items.findIndex(it => it && it.title === "推荐过滤");
    if (idx < 0) idx = section.items.findIndex(it => it && it.title === "bilibiliEx");
    if (idx < 0) idx = section.items.findIndex(it => it && it.uri === "bilibili://user_center/setting");
    section.items.splice(idx + 1, 0, entry);
    return true;
  }
  return false;
}

export default async function (ctx) {
  try {
    const url = new URL(ctx.request.url);
    if (url.pathname === "/x/v2/account/mine" || url.pathname === "/x/v2/account/mine/ipad") {
      const body = await ctx.response.json();
      if (body && insertEntry(body)) return { body: JSON.stringify(body) };
      return;
    }
    const cfg = loadSettings(ctx);
    if (!cfg.enabled) return;
    cfg.maxLen = parseInt(cfg.maxLen, 10) || 0;
    cfg.minWeight = parseInt(cfg.minWeight, 10) || 0;
    const keywords = String(cfg.keywords || "")
      .split(/[|\n]/).map(s => s.trim()).filter(Boolean);
    const senders = new Set(String(cfg.senders || "")
      .split(/[|\n,]/).map(s => s.trim()).filter(Boolean));
    const customRegex = [];
    for (const line of String(cfg.regex || "").split("\n")) {
      const src = line.trim();
      if (!src) continue;
      try { customRegex.push(new RegExp(src, "u")); } catch { /* 无效正则跳过 */ }
    }

    const raw = new Uint8Array(await ctx.response.arrayBuffer());
    if (raw.length < 5) return;
    // gRPC 帧：1 字节压缩标志 + 4 字节大端长度 + protobuf
    const framedLen = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(1, false);
    if (framedLen !== raw.length - 5) return; // 不是单帧 gRPC，放行
    let body = raw.subarray(5);
    if (raw[0] === 1) {
      body = await ctx.compress.gunzip(body);
      if (!body) return;
    } else if (raw[0] !== 0) {
      return;
    }

    const top = parseFields(body);
    const decoder = new TextDecoder();
    const patterns = [
      ...(cfg.spam ? BUILTIN.spam : []),
      ...(cfg.airdrop ? BUILTIN.airdrop : []),
      ...(cfg.ads ? BUILTIN.ads : []),
      ...(cfg.shield ? BUILTIN.shield : []),
      ...customRegex,
    ];

    const seen = new Map(); // content -> last kept progress(ms)
    let removed = 0;
    const kept = [];

    for (const field of top) {
      if (field.no !== 1 || field.wt !== 2) { kept.push(field.raw); continue; }
      // DanmakuElem: 2=progress 3=mode 5=color 6=midHash 7=content 9=weight 13=attr
      let elem;
      try { elem = parseFields(field.value); } catch { kept.push(field.raw); continue; }
      const getNum = no => {
        const f = elem.find(x => x.no === no && x.wt === 0);
        return f ? Number(f.value) : undefined;
      };
      const getStr = no => {
        const f = elem.find(x => x.no === no && x.wt === 2);
        return f ? decoder.decode(f.value) : "";
      };
      const attr = getNum(13) || 0;
      if (attr & 1) { kept.push(field.raw); continue; } // 保护弹幕（字幕等）永不屏蔽

      const content = getStr(7);
      const mode = getNum(3);
      const color = getNum(5);
      const weight = getNum(9);
      const progress = getNum(2) || 0;

      let drop = false;
      if (cfg.blockTop && mode === 5) drop = true;
      else if (cfg.blockBottom && mode === 4) drop = true;
      else if (cfg.blockColorful && color !== undefined && color !== 0 && color !== 16777215) drop = true;
      else if (cfg.minWeight > 0 && weight !== undefined && weight > 0 && weight < cfg.minWeight) drop = true;
      else if (cfg.maxLen > 0 && [...content].length > cfg.maxLen) drop = true;
      else if (senders.size && senders.has(getStr(6))) drop = true;
      else if (keywords.some(k => content.includes(k))) drop = true;
      else if (patterns.some(re => re.test(content))) drop = true;
      else if (cfg.dedup) {
        const key = content.trim();
        const last = seen.get(key);
        if (last !== undefined && Math.abs(progress - last) <= 3000) drop = true;
        else seen.set(key, progress);
      }

      if (drop) removed++;
      else kept.push(field.raw);
    }

    if (!removed) return; // 没变化，原样放行
    const outBody = concat(kept);
    const framed = concat([outBody], 5); // 前 5 字节留作帧头，压缩标志 0
    new DataView(framed.buffer).setUint32(1, outBody.length, false);

    const headers = ctx.response.headers;
    headers.delete("Content-Length");
    headers.delete("Transfer-Encoding");
    if (headers.get("Content-Encoding")) headers.set("Content-Encoding", "identity");
    if (!headers.get("grpc-status")) headers.set("grpc-status", "0");
    return { body: framed, headers };
  } catch {
    return; // fail-open
  }
}
