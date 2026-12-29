// A small, deterministic ZIP writer for local downloads.
// Only stored, UTF-8 files are supported. There is no archive reader or streaming mode.
(function (root) {
  'use strict';
  const table = Uint32Array.from({length: 256}, (_, value) => {
    for (let i = 0; i < 8; i++) {
      value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
    return value >>> 0;
  });

  function crc32(data) {
    let state = 0xffffffff;
    for (const b of data) state = table[(state ^ b) & 255] ^ (state >>> 8);
    return (state ^ 0xffffffff) >>> 0;
  }

  function store(files) {
    const utf8 = new TextEncoder();
    const used = new Set();
    let start = 0;
    let directorySize = 0;
    const entries = Object.entries(files).map(([name, bytes]) => {
      const path = utf8.encode(name);
      const key = name.normalize('NFC').toLowerCase();
      const valid = name.split('/').every(s => s && s !== '.' && s !== '..' &&
        !/[\x00-\x1f\\:*?"<>|]/.test(s) && !/[. ]$/.test(s));
      if (!valid || used.has(key) || path.length > 65535 ||
          new TextDecoder().decode(path) !== name) throw Error('Invalid ZIP path');
      used.add(key);
      if (!(bytes instanceof Uint8Array)) throw Error('Expected bytes');
      const at = start;
      start += 30 + path.length + bytes.length;
      directorySize += 46 + path.length;
      return {path, bytes, at};
    });
    const size = start + directorySize + 22;
    if (entries.length > 1024 || size > 96 * 1024 * 1024) throw Error('ZIP export too large');
    const output = new Uint8Array(size);
    const view = new DataView(output.buffer);
    let cursor = 0;
    const u16 = v => { view.setUint16(cursor, v, true); cursor += 2; };
    const u32 = v => { view.setUint32(cursor, v, true); cursor += 4; };
    const copy = b => { output.set(b, cursor); cursor += b.length; };

    function describe(file) {
      u16(20); u16(0x800); u16(0);              // ZIP 2.0, UTF-8, stored
      u16(0); u16(33);                           // Fixed date 1980-01-01
      u32(file.checksum);
      u32(file.bytes.length); u32(file.bytes.length);
      u16(file.path.length); u16(0);
    }

    for (const file of entries) {
      file.checksum = crc32(file.bytes);
      u32(0x04034b50);
      describe(file);
      copy(file.path); copy(file.bytes);
    }
    for (const file of entries) {
      u32(0x02014b50); u16(20);
      describe(file);
      u16(0); u16(0); u16(0); u32(0); u32(file.at);
      copy(file.path);
    }
    u32(0x06054b50); u16(0); u16(0);
    u16(entries.length); u16(entries.length);
    u32(directorySize); u32(start); u16(0);
    if (cursor !== output.length) throw Error('ZIP length mismatch');
    return output;
  }
  if (typeof module === 'object' && module.exports) module.exports = {store};
  else root.LocalZip = {store};
})(globalThis);
