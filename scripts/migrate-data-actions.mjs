import fs from 'node:fs';

function convertOnclick(html) {
  return html.replace(/\sonclick="([^"]*)"/g, (full, code) => {
    let src = code.trim();
    let stop = false;
    if (/^event\.stopPropagation\(\);\s*/.test(src)) {
      stop = true;
      src = src.replace(/^event\.stopPropagation\(\);\s*/, '');
    }
    let m = src.match(/^([A-Za-z_$][\w$]*)\s*\(\s*event\s*(?:,\s*(.*))?\)\s*;?\s*$/);
    if (m) {
      const name = m[1];
      const attrs = [`data-action="${name}"`, 'data-on="click"'];
      if (stop) attrs.push('data-stop');
      return ' ' + attrs.join(' ');
    }
    m = src.match(/^([A-Za-z_$][\w$]*)\s*\(\s*\)\s*;?\s*$/);
    if (m) {
      const attrs = [`data-action="${m[1]}"`];
      if (stop) attrs.push('data-stop');
      return ' ' + attrs.join(' ');
    }
    m = src.match(/^([A-Za-z_$][\w$]*)\s*\((.*)\)\s*;?\s*$/);
    if (m) {
      const name = m[1];
      const argsCode = m[2].trim();
      let args;
      try {
        args = Function(`"use strict"; return [${argsCode}];`)();
      } catch (e) {
        console.error('Failed to parse', src, e.message);
        return full;
      }
      const json = JSON.stringify(args).replace(/'/g, '&#39;');
      const attrs = [`data-action="${name}"`, `data-args='${json}'`];
      if (stop) attrs.push('data-stop');
      return ' ' + attrs.join(' ');
    }
    console.error('Unparsed onclick:', src);
    return full;
  });
}

function convertHandler(attr, eventName, html) {
  const re = new RegExp(`\\s${attr}="([^"]*)"`, 'g');
  return html.replace(re, (full, code) => {
    const src = code.trim();
    let m = src.match(
      /^([A-Za-z_$][\w$]*)\s*\(\s*event\s*\)\s*;?\s*(?:return\s+false\s*;?)?$/
    );
    if (m) {
      return ` data-action="${m[1]}" data-on="${eventName}" data-prevent`;
    }
    m = src.match(/^([A-Za-z_$][\w$]*)\s*\(\s*\)\s*;?\s*$/);
    if (m) {
      return ` data-action="${m[1]}" data-on="${eventName}"`;
    }
    m = src.match(/^([A-Za-z_$][\w$]*)\s*\(\s*this\.value\s*\)\s*;?\s*$/);
    if (m) {
      return ` data-action="${m[1]}" data-on="${eventName}" data-args-from="value"`;
    }
    console.error('Unparsed', attr, src);
    return full;
  });
}

let html = fs.readFileSync('riffle_web_app.html', 'utf8');
html = convertOnclick(html);
html = convertHandler('onsubmit', 'submit', html);
html = convertHandler('onchange', 'change', html);
html = convertHandler('oninput', 'input', html);
fs.writeFileSync('riffle_web_app.html', html);
const left = html.match(/\s(onclick|onsubmit|onchange|oninput)="/g) || [];
console.log('remaining inline handlers', left.length);
if (left.length) {
  for (const match of html.match(/\s(on(?:click|submit|change|input))="[^"]*"/g) || []) {
    console.log(match.trim());
  }
}
