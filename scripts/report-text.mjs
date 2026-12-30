// Decode the text formats used by the HTML reporter without following URLs or
// attachment paths. All entries and external files share these limits.
const MAX_LAYERS = 4;
const jsonType = type => /^(?:application|text)\/(?:[\w.-]+\+)?json$/i.test(type);
const textType = type => /^text\/[\w.+-]+$/i.test(type);

// encodeURIComponent leaves parentheses in JSON strings. Only an unmatched
// closing parenthesis in a Markdown link ends the URL.
function dataEnd(text, start) {
  const link = text.slice(start - 2, start) === '](';
  let open = 0, end = start + 'data:'.length;
  for (; end < text.length; end++) {
    const c = text[end];
    if (/[\s"<>]/.test(c) || (c === "'" && text[start - 1] === "'")) break;
    if (!link) continue;
    if (c === '(') open++;
    if (c === ')') {
      if (!open) break;
      open--;
    }
  }
  return end;
}

export function reportTextScanner(scan, invalid) {
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  let budget = 128 * 1024 * 1024, nodes = 1_000_000;
  function charge(text, depth) {
    budget -= Buffer.byteLength(text);
    if (depth > MAX_LAYERS || budget < 0) invalid();
  }

  // Bound the structure before JSON.parse allocates arrays or objects. Skip
  // punctuation inside quoted strings, which include stdout and stack traces.
  function parse(text, required, depth) {
    let quoted = false, nesting = 0, members = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted && c === '\\') { i++; continue; }
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === ':') members++;
      if (c === '[' || c === '{') {
        if (++nesting > 128) invalid();
      } else if (c === ']' || c === '}') nesting--;
      if ((c === '[' || c === '{' || c === ',') && --nodes < 0) invalid();
    }
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { if (required) invalid(); return; } // Ordinary output can resemble JSON.
    // Valid JSON has one unquoted colon per member. If parsing discarded a
    // duplicate key (even an escaped spelling), the tree has fewer members.
    if (inspectValue(parsed, depth) !== members) invalid();
    return parsed;
  }

  function inspectValue(value, depth) {
    if (typeof value === 'string') inspect(value, false, depth);
    if (!value || typeof value !== 'object') return 0;
    let members = 0;
    if (Array.isArray(value)) {
      for (const entry of value) members += inspectValue(entry, depth);
      return members;
    }
    const inline = Object.hasOwn(value, 'contentType') && Object.hasOwn(value, 'body');
    for (const key of Object.keys(value)) {
      members++;
      inspect(key, false, depth);
      if (inline && key === 'body') {
        if (typeof value.contentType !== 'string') invalid();
        const type = value.contentType.split(';', 1)[0].trim();
        if (typeof value.body !== 'string' || !(textType(type) || jsonType(type))) invalid();
        inspect(value.body, jsonType(type) || /\.json$/i.test(value.name ?? ''), depth);
      } else members += inspectValue(value[key], depth);
    }
    return members;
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
      if (parse(text, required, depth + 1) !== undefined) return;
    }
    const data = /\bdata:(?=[,;]|[\w.+-]+\/)/gi;
    let start = 0;
    for (let match; (match = data.exec(text));) {
      inspectEscapes(text.slice(start, match.index), depth);
      const end = dataEnd(text, match.index);
      inspectData(text.slice(match.index, end), depth);
      data.lastIndex = end;
      start = end;
    }
    inspectEscapes(text.slice(start), depth);
  }

  return (text, json) => {
    if (!json) return inspect(text, false, 0);
    scan(text);
    const parsed = parse(text, true, 0);
    scan(JSON.stringify(parsed));
    return parsed;
  };
}
