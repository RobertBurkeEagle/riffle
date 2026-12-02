import fs from 'node:fs';

let src = fs.readFileSync('src/app.js', 'utf8');

// Convert onclick="fn(...)" inside template strings to dataAction(...)
// Handles both single and double-quoted attribute styles used in app.js.
src = src.replace(/\sonclick="([^"]*)"/g, (full, code) => {
  return convert(code, full);
});
src = src.replace(/\sonclick='([^']*)'/g, (full, code) => {
  return convert(code, full, true);
});

function convert(code, full) {
  let body = code.trim();
  let stop = false;
  if (/^event\.stopPropagation\(\);\s*/.test(body)) {
    stop = true;
    body = body.replace(/^event\.stopPropagation\(\);\s*/, '');
  }

  // Already using ${...} interpolation with function calls — rebuild via dataAction
  // Patterns like: selectRoadmapLine('${rm.id}')
  // appendPracticeChord('${escapeJsString(symbol)}')
  // openLesson('${phase.id}','${lesson.id}')
  // removePracticeChordAt(${index})
  // setFinderVariation(${i})
  // removeLibraryReviewChord(${index})
  // removeSheetCameraPage(${index})
  // setLibraryFolderColor('${escapeJsString(folderId)}', null)

  const m = body.match(/^([A-Za-z_$][\w$]*)\((.*)\)$/);
  if (!m) {
    console.error('unparsed', body);
    return full;
  }
  const name = m[1];
  const argsSrc = m[2].trim();
  if (!argsSrc) {
    const stopAttr = stop ? ' data-stop' : '';
    return ` \${dataAction('${name}')}${stopAttr}`;
  }

  // Split args carefully enough for our known call sites
  const parts = splitArgs(argsSrc);
  const jsArgs = parts
    .map((p) => {
      const t = p.trim();
      // '${escapeJsString(x)}' or "${escapeJsString(x)}" → just x (dataAction JSON-encodes)
      let em = t.match(/^'\$\{escapeJsString\(([^}]+)\)\}'$/);
      if (em) return em[1];
      em = t.match(/^'\$\{([^}]+)\}'$/);
      if (em) return em[1];
      // bare ${index}
      em = t.match(/^\$\{([^}]+)\}$/);
      if (em) return em[1];
      // literals null/true/false/number/string
      if (/^(null|true|false|-?\d+(\.\d+)?)$/.test(t)) return t;
      if (/^'.*'$/.test(t) || /^".*"$/.test(t)) return t;
      console.error('arg?', t, 'in', body);
      return t;
    })
    .join(', ');

  const stopAttr = stop ? ' data-stop' : '';
  return ` \${dataAction('${name}', ${jsArgs})}${stopAttr}`;
}

function splitArgs(s) {
  const out = [];
  let cur = '';
  let depth = 0;
  let quote = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      cur += ch;
      if (ch === quote && s[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '(' || ch === '{' || ch === '[') {
      depth++;
      cur += ch;
      continue;
    }
    if (ch === ')' || ch === '}' || ch === ']') {
      depth--;
      cur += ch;
      continue;
    }
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

fs.writeFileSync('src/app.js', src);
const left = src.match(/\sonclick=/g) || [];
console.log('remaining onclick in app.js', left.length);
for (const line of src.split('\n')) {
  if (line.includes('onclick=')) console.log(line.trim().slice(0, 160));
}
