// Decode the text formats used by the HTML reporter without following URLs or
// attachment paths. All entries and external files share these limits.
const MAX_LAYERS = 4;
const jsonType = type => /^(?:application|text)\/(?:[\w.-]+\+)?json$/i.test(type);
const textType = type => /^text\/[\w.+-]+$/i.test(type);
const dataUrls = /\bdata:(?=[,;]|[\w.+-]+\/)[^\s"'<>]*/gi;

export function reportTextScanner(scan, invalid) {
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  let budget = 128 * 1024 * 1024, nodes = 1_000_000;
  function charge(text, depth) {
    budget -= Buffer.byteLength(text);
    if (depth > MAX_LAYERS || budget < 0) invalid();
  }

  // Bound the structure before JSON.parse allocates arrays or objects. Skip
  // punctuation inside quoted strings, which include stdout and stack traces.
  function parse(text, required) {
    let quoted = false, nesting = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted && c === '\\') { i++; continue; }
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === '[' || c === '{') {
        if (++nesting > 128) invalid();
      } else if (c === ']' || c === '}') nesting--;
      if ((c === '[' || c === '{' || c === ',') && --nodes < 0) invalid();
    }
    try { return JSON.parse(text); }
    catch { if (required) invalid(); } // A line of ordinary output can resemble JSON.
  }

  function inspectValue(value, depth) {
    if (typeof value === 'string') return inspect(value, false, depth);
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const entry of value) inspectValue(entry, depth);
      return;
    }
    const inline = Object.hasOwn(value, 'contentType') && Object.hasOwn(value, 'body');
    for (const key of Object.keys(value)) {
      inspect(key, false, depth);
      if (inline && key === 'body') {
        if (typeof value.contentType !== 'string') invalid();
        const type = value.contentType.split(';', 1)[0].trim();
        if (typeof value.body !== 'string' || !(textType(type) || jsonType(type))) invalid();
        inspect(value.body, jsonType(type) || /\.json$/i.test(value.name ?? ''), depth);
      } else inspectValue(value[key], depth);
    }
  }

  function inspectData(url, depth) {
    charge(url, depth + 1);
    const comma = url.indexOf(',');
    if (comma < 5 || comma > 165) invalid();
    const [type, ...options] = url.slice(5, comma).toLowerCase().split(';');
    if (type && !textType(type) && !jsonType(type)) invalid();
    const base64 = options.at(-1) === 'base64';
    if (base64) options.pop();
    if (options.length && (options.length !== 1 || !/^charset=(utf-8|us-ascii)$/.test(options[0]))) invalid();
    let body = decodeURIComponent(url.slice(comma + 1));
    if (base64) {
      const bytes = Buffer.from(body, 'base64');
      if (bytes.toString('base64') !== body) invalid();
      body = utf8.decode(bytes);
    }
    inspect(body, jsonType(type), depth + 1);
  }

  function inspectEscapes(text, depth) {
    if (/%[\da-f]{2}/i.test(text)) {
      charge(text, depth + 1);
      // Leave literal percent signs in human-readable output alone.
      const decoded = decodeURIComponent(text.replace(/%(?![\da-f]{2})/gi, '%25'));
      inspect(decoded, false, depth + 1);
    } else if (/\\(?:u[\da-f]{4}|\/)/i.test(text)) {
      charge(text, depth + 1);
      inspect(text.replace(/\\(?:u([\da-f]{4})|\/)/gi,
        (_, hex) => hex ? String.fromCharCode(parseInt(hex, 16)) : '/'), false, depth + 1);
    }
  }

  function inspect(text, required, depth) {
    scan(text);
    if (text.includes('\0') || text.startsWith('PK\x03\x04')) invalid();
    const trimmed = text.trim();
    if (required || (/^[\[{"]/.test(trimmed) && /[\]}"]$/.test(trimmed))) {
      charge(text, depth + 1);
      const parsed = parse(text, required);
      if (parsed !== undefined) {
        inspectValue(parsed, depth + 1);
        return;
      }
    }
    let start = 0;
    for (const match of text.matchAll(dataUrls)) {
      inspectEscapes(text.slice(start, match.index), depth);
      inspectData(match[0], depth);
      start = match.index + match[0].length;
    }
    inspectEscapes(text.slice(start), depth);
  }

  return (text, json) => {
    if (!json) return inspect(text, false, 0);
    scan(text);
    const parsed = parse(text, true);
    scan(JSON.stringify(parsed));
    inspectValue(parsed, 0);
    return parsed;
  };
}
