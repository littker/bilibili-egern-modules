// bili-play-test2.js — 验证2：请求侧改画质参数 qn=127 fourk=1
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

function setVarint(fields, no, value) {
  let done = false;
  const out = fields.map(f => {
    if (f.no === no && f.wt === 0) { done = true; return { no, wt: 0, value: BigInt(value) }; }
    return f;
  });
  if (!done) out.push({ no, wt: 0, value: BigInt(value) });
  return out;
}
function patchReq(fields) {
  // PlayViewReq: cid=1 qn=2 fnval=3 fnver=4 force_host=5 fourk=6
  return setVarint(setVarint(fields, 2, 127), 6, 1);
}

export default async function (ctx) {
  try {
    const raw = new Uint8Array(await ctx.request.arrayBuffer());
    if (raw.length < 5 || raw[0] === 1) return;
    const len = (raw[1] << 24) | (raw[2] << 16) | (raw[3] << 8) | raw[4];
    const payload = raw.subarray(5, 5 + len);
    const fields = parseFields(payload);
    let out;
    if (ctx.request.url.includes("PlayViewUnite")) {
      out = fields.map(f => f.no === 1 && f.wt === 2
        ? { no: 1, wt: 2, value: serializeFields(patchReq(parseFields(f.value))) } : f);
    } else {
      out = patchReq(fields);
    }
    const body = serializeFields(out);
    const frame = new Uint8Array(5 + body.length);
    frame[1] = (body.length >>> 24) & 0xff;
    frame[2] = (body.length >>> 16) & 0xff;
    frame[3] = (body.length >>> 8) & 0xff;
    frame[4] = body.length & 0xff;
    frame.set(body, 5);
    return { body: frame };
  } catch {}
}
