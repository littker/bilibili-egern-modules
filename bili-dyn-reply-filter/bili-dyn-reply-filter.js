// bili-dyn-reply-filter.js — Egern 动态与评论过滤（响应脚本）
// 1. Dynamic/DynAll|DynVideo：隐藏带货动态、按关键词正则屏蔽动态
// 2. Reply/MainList|DetailList|DialogList：评论过滤（带货/@/大肥鱼/等级/关键词/用户名）
// 3. /x/v2/account/mine：在「我的 → 更多服务」插入「动态与评论」入口
// 设置存 ctx.storage，由 bili-dyn-reply-settings.js 的设置页读写。fail-open。

const SETTINGS_KEY = "BiliDynReplyFilter.Settings";
const ENTRY_URI = "bilibili://web/general?url=https%3A%2F%2Fapp.bilibili.com%2FbiliDynReplyFilter%2F";
const COMMERCIAL_URL = /https?:\/\/(?:b23\.tv\/(?:cm|mall)|cm\.bilibili\.com\/ad-showcase-h5\/?#\/goods-select|gaoneng\.bilibili\.com\/tetris)/i;

const DEFAULTS = {
  enabled: true,
  hideGoodsDynamic: true,
  dynamicKeywords: "",
  blockGoodsReply: true,
  blockOnlyAt: true,
  blockFish: true,
  fishStrength: "standard", // standard=屏蔽所有@别人 strong=再加昵称含鱼/鲸
  blockByLevel: true,
  blockLevel: 3,
  replyKeywords: "爆率|0+1|1+1|2+1|3+1|双黄|出金|太高|一辈子|不歪|欧皇|毕业|满命|提前金|连金|双金|小保底|歪|非酋|黑|欧|氪金|氪佬",
  usernameKeywords: "",
  showGarb: true,
  mainSort: 3,
  subSort: 2,
};

function loadSettings(ctx) {
  const s = { ...DEFAULTS };
  try {
    const stored = ctx.storage.getJSON(SETTINGS_KEY);
    if (stored && typeof stored === "object") Object.assign(s, stored);
  } catch {}
  return s;
}

function compileRegex(src) {
  const t = String(src || "").trim();
  if (!t) return null;
  try { return new RegExp(t, "u"); } catch { return null; }
}

// ---------- protobuf 通用解析（保留原始字节） ----------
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
function getString(fields, no) {
  const f = fields.find(x => x.no === no && x.wt === 2);
  if (!f) return "";
  try { return decoder.decode(f.value); } catch { return ""; }
}
function subFields(fields, no) {
  const f = fields.find(x => x.no === no && x.wt === 2);
  return f ? parseFields(f.value) : null;
}

// 递归收集消息里所有可读字符串（动态关键词匹配用）
function collectStrings(fields, depth, out) {
  if (depth > 6) return out;
  for (const f of fields) {
    if (f.wt !== 2 || f.value.length === 0) continue;
    let text = "";
    try { text = decoder.decode(f.value); } catch { continue; }
    if (/^[\x20-\x7e\u4e00-\u9fff\u3000-\u30ff\uff00-\uffef\s]+$/u.test(text) && text.trim()) out.push(text);
    try { collectStrings(parseFields(f.value), depth + 1, out); } catch {}
  }
  return out;
}

// ---------- 动态 ----------
function dynamicIsGoods(item) {
  // modules=3, Module.module_additional=8, ModuleAdditional.type=1 (2=商品)
  for (const modField of item.filter(f => f.no === 3 && f.wt === 2)) {
    const mod = parseFields(modField.value);
    const additional = subFields(mod, 8);
    if (additional && getVarint(additional, 1) === 2) return true;
    // ModuleDesc=4 里 desc_type_goods: ModuleDesc.goods=9
    const desc = subFields(mod, 4);
    if (desc && desc.some(f => f.no === 9 && f.wt === 2)) return true;
  }
  return false;
}

function filterDynamics(fields, s) {
  const kw = compileRegex(s.dynamicKeywords);
  let changed = false;
  const out = fields.map(f => {
    if (f.no !== 1 || f.wt !== 2) return f;
    const list = parseFields(f.value);
    const kept = list.filter(entry => {
      if (entry.no !== 1 || entry.wt !== 2) return true;
      const item = parseFields(entry.value);
      if (s.hideGoodsDynamic && dynamicIsGoods(item)) { changed = true; return false; }
      if (kw && kw.test(collectStrings(item, 0, []).join(" "))) { changed = true; return false; }
      return true;
    });
    if (kept.length === list.length) return f;
    return { no: 1, wt: 2, value: serializeFields(kept) };
  });
  return changed ? out : null;
}

// ---------- 评论 ----------
function replyInfo(reply) {
  const content = subFields(reply, 12) || [];
  const member = subFields(reply, 13) || [];
  const memberV2 = subFields(reply, 15);
  const basic = memberV2 ? (subFields(memberV2, 1) || []) : [];
  const message = getString(content, 1);
  const name = getString(member, 2) || getString(basic, 2);
  const level = getVarint(member, 5) || getVarint(basic, 5);
  const mid = getVarint(reply, 5);
  // at_name_to_mid=7 map entries: key=1 value=2
  const atMids = content.filter(f => f.no === 7 && f.wt === 2)
    .map(f => getVarint(parseFields(f.value), 2));
  // url=5 map entries: key=1, Url{...} 里找商业链接字符串
  let goods = COMMERCIAL_URL.test(message);
  if (!goods) {
    for (const f of content.filter(x => x.no === 5 && x.wt === 2)) {
      if (collectStrings(parseFields(f.value), 0, []).some(t => COMMERCIAL_URL.test(t))) { goods = true; break; }
    }
  }
  return { message, name, level, mid, atMids, goods };
}

function replyBlocked(reply, s, kw, nameKw, upMid) {
  const info = replyInfo(reply);
  if (upMid && info.mid === upMid) return false; // UP 主除外
  if (s.blockGoodsReply && info.goods) return true;
  const atOthers = info.atMids.filter(m => m && m !== info.mid);
  if (s.blockOnlyAt && atOthers.length) {
    // 对齐 LiLite：去掉开头的「回复 xxx:」前缀后，正文只剩 @ 才算
    let text = info.message.trim();
    const colon = text.indexOf(":");
    if (colon >= 0 && colon < 40) text = text.slice(colon + 1).trim();
    const stripped = text.replace(/@\S+/g, "").trim();
    if (!stripped) return true;
  }
  if (s.blockFish) {
    // 大肥鱼判定（修正版）：楼中楼正常回复别人必然带 @，不能见 @ 就杀。
    // 标准：昵称含鱼/鲸且等级<=3，或一次 @ 3 人以上（群发式提及）
    // 强：昵称含鱼/鲸不限等级，或 @ 别人且等级<=3
    const fishName = /[鱼魚鲸鯨]/.test(info.name);
    if (s.fishStrength === "strong") {
      if (fishName) return true;
      if (atOthers.length && info.level > 0 && info.level <= 3) return true;
    } else {
      if (fishName && info.level > 0 && info.level <= 3) return true;
      if (atOthers.length >= 3) return true;
    }
  }
  if (s.blockByLevel && info.level > 0 && info.level <= s.blockLevel) return true;
  if (kw && kw.test(info.message)) return true;
  if (nameKw && nameKw.test(info.name)) return true;
  return false;
}

function stripGarb(reply) {
  // 新版 App 读 member_v2=15 的 garb=4 子消息（pendant/card/cardNumber），
  // 旧 member=13 的 garb_* 11-17 一并清掉；user_sailing=9 是头像挂件类数据，也清
  let changed = false;
  const out = reply.map(f => {
    if (f.wt !== 2) return f;
    if (f.no === 13) {
      const member = parseFields(f.value);
      const kept = member.filter(x => x.no < 11 || x.no > 17);
      if (kept.length === member.length) return f;
      changed = true;
      return { no: 13, wt: 2, value: serializeFields(kept) };
    }
    if (f.no === 15) {
      const mv2 = parseFields(f.value);
      const kept = mv2.filter(x => x.no !== 4 && x.no !== 9);
      if (kept.length === mv2.length) return f;
      changed = true;
      return { no: 15, wt: 2, value: serializeFields(kept) };
    }
    return f;
  });
  return changed ? out : reply;
}

// 处理一条评论及其楼中楼（replies=1），返回新字段数组或 null=整条删除
function processReply(reply, s, kw, nameKw, upMid, exempt) {
  if (!exempt && replyBlocked(reply, s, kw, nameKw, upMid)) return null;
  let changed = false;
  let fields = reply;
  const subs = fields.filter(f => f.no === 1 && f.wt === 2);
  if (subs.length) {
    const out = [];
    for (const f of fields) {
      if (f.no !== 1 || f.wt !== 2) { out.push(f); continue; }
      const processed = processReply(parseFields(f.value), s, kw, nameKw, upMid, false);
      if (processed === null) { changed = true; continue; }
      out.push({ no: 1, wt: 2, value: serializeFields(processed) });
      changed = true;
    }
    fields = out;
  }
  if (!s.showGarb) {
    const stripped = stripGarb(fields);
    if (stripped !== fields) { fields = stripped; changed = true; }
  }
  return fields;
}

function filterReplyList(fields, listNos, exemptNos, s, subjectNo = 3) {
  const kw = compileRegex(s.replyKeywords);
  const nameKw = compileRegex(s.usernameKeywords);
  const subject = subFields(fields, subjectNo) || [];
  const upMid = getVarint(subject, 1);
  let changed = false;
  const out = [];
  for (const f of fields) {
    if (f.wt === 2 && listNos.includes(f.no)) {
      const processed = processReply(parseFields(f.value), s, kw, nameKw, upMid, false);
      if (processed === null) { changed = true; continue; }
      out.push({ no: f.no, wt: 2, value: serializeFields(processed) });
      changed = true;
    } else if (f.wt === 2 && exemptNos.includes(f.no)) {
      // 置顶评论不受过滤，只处理其楼中楼
      const processed = processReply(parseFields(f.value), s, kw, nameKw, upMid, true);
      out.push({ no: f.no, wt: 2, value: serializeFields(processed) });
      changed = true;
    } else {
      out.push(f);
    }
  }
  return changed ? out : null;
}

// 楼中楼最热：请求改写在真机上没生效（DetailList 仍按时间），
// 改为响应侧按点赞数（ReplyInfo.like=9）降序重排本页楼中楼
function sortSubsByLike(fields, listNo) {
  const subs = fields.filter(f => f.no === listNo && f.wt === 2);
  if (subs.length < 2) return fields;
  const like = f => getVarint(parseFields(f.value), 9) || 0;
  const sorted = [...subs].sort((a, b) => like(b) - like(a));
  let i = 0;
  return fields.map(f => (f.no === listNo && f.wt === 2) ? sorted[i++] : f);
}
function sortDetailByLike(fields) {
  return fields.map(f => {
    if (f.no !== 3 || f.wt !== 2) return f;
    const root = sortSubsByLike(parseFields(f.value), 1);
    return { no: 3, wt: 2, value: serializeFields(root) };
  });
}

// ---------- gRPC 帧 ----------
async function handleGrpc(ctx, s) {
  const raw = new Uint8Array(await ctx.response.arrayBuffer());
  if (raw.length < 5) return;
  const compressed = raw[0] === 1;
  const len = (raw[1] << 24) | (raw[2] << 16) | (raw[3] << 8) | raw[4];
  let payload = raw.subarray(5, 5 + len);
  if (compressed) {
    payload = await ctx.compress.gunzip(payload);
    if (!payload) return;
  }
  const url = new URL(ctx.request.url);
  const method = url.pathname.split("/").pop();
  const fields = parseFields(payload);
  let result = null;
  if (method === "DynAll" || method === "DynVideo") {
    result = filterDynamics(fields, s);
  } else if (method === "MainList") {
    result = filterReplyList(fields, [2], [4, 5, 6, 14], s);
  } else if (method === "DetailList") {
    result = filterReplyList(fields, [], [3], s, 2) || fields;
    if (Number(s.subSort) === 3) result = sortDetailByLike(result);
  } else if (method === "DialogList") {
    result = filterReplyList(fields, [3], [], s, 2) || fields;
    if (Number(s.subSort) === 3) result = sortSubsByLike(result, 3);
  } else if (method === "FoldList") {
    // B 站折叠评论单独走 FoldList 接口（replies=1, subject_control=4）
    result = filterReplyList(fields, [1], [], s, 4);
  }
  if (!result) return;
  const body = serializeFields(result);
  const frame = new Uint8Array(5 + body.length);
  frame[0] = 0;
  frame[1] = (body.length >>> 24) & 0xff;
  frame[2] = (body.length >>> 16) & 0xff;
  frame[3] = (body.length >>> 8) & 0xff;
  frame[4] = body.length & 0xff;
  frame.set(body, 5);
  const headers = {};
  try {
    ctx.response.headers.forEach((v, k) => { headers[k] = v; });
  } catch {}
  delete headers["content-length"];
  delete headers["Content-Length"];
  delete headers["grpc-encoding"];
  delete headers["Grpc-Encoding"];
  return { body: frame, headers };
}

// ---------- 我的页入口 ----------
function insertEntry(body) {
  const sections = body?.data?.sections_v2;
  if (!Array.isArray(sections)) return false;
  for (const section of sections) {
    if (!section || section.style !== 2 || !Array.isArray(section.items)) continue;
    if (section.items.some(it => it && it.uri === ENTRY_URI)) return false;
    const entry = {
      id: 129515500,
      title: "动态与评论",
      uri: ENTRY_URI,
      icon: "https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/icon/setting.png",
      common_op_item: {},
    };
    let idx = section.items.findIndex(it => it && it.title === "推荐过滤");
    if (idx < 0) idx = section.items.findIndex(it => it && it.title === "bilibiliEx");
    if (idx < 0) idx = section.items.findIndex(it => it && it.uri === "bilibili://user_center/setting");
    section.items.splice(idx + 1, 0, entry);
    return true;
  }
  return false;
}

export default async function (ctx) {
  try {
    const s = loadSettings(ctx);
    const url = new URL(ctx.request.url);
    if (url.pathname === "/x/v2/account/mine" || url.pathname === "/x/v2/account/mine/ipad") {
      const body = await ctx.response.json();
      if (body && insertEntry(body)) return { body: JSON.stringify(body) };
      return;
    }
    if (!s.enabled) return;
    return await handleGrpc(ctx, s);
  } catch {
    return; // fail-open
  }
}
