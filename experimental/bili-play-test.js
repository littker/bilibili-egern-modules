// bili-play-test.js — 验证：强制默认最高画质（PlayView/PlayViewUnite 响应侧）
// VodInfo: quality=1, stream_list=5; StreamInfo.stream_info=1, StreamInfoItem.quality=1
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

function streamQuality(streamFields) {
  const info = streamFields.find(f => f.no === 1 && f.wt === 2);
  return info ? getVarint(parseFields(info.value), 1) : 0;
}
function forceHighest(vod) {
  const streams = vod.filter(f => f.no === 5 && f.wt === 2);
  if (!streams.length) return vod;
  const parsed = streams.map(f => ({ f, q: streamQuality(parseFields(f.value)) }));
  const maxQ = Math.max(...parsed.map(p => p.q));
  if (!maxQ) return vod;
  const sorted = [...parsed].sort((a, b) => b.q - a.q).map(p => p.f);
  let i = 0, hasQuality = false;
  const out = vod.map(f => {
    if (f.no === 5 && f.wt === 2) return sorted[i++];
    if (f.no === 1 && f.wt === 0) { hasQuality = true; return { no: 1, wt: 0, value: BigInt(maxQ) }; }
    return f;
  });
  if (!hasQuality) out.unshift({ no: 1, wt: 0, value: BigInt(maxQ) });
  return out;
}

export default async function (ctx) {
  try {
    const raw = new Uint8Array(await ctx.response.arrayBuffer());
    if (raw.length < 5) return;
    const len = (raw[1] << 24) | (raw[2] << 16) | (raw[3] << 8) | raw[4];
    let payload = raw.subarray(5, 5 + len);
    if (raw[0] === 1) {
      payload = await ctx.compress.gunzip(payload);
      if (!payload) return;
    }
    const fields = parseFields(payload);
    const out = fields.map(f => {
      if (f.no !== 1 || f.wt !== 2) return f;
      return { no: 1, wt: 2, value: serializeFields(forceHighest(parseFields(f.value))) };
    });
    const body = serializeFields(out);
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
