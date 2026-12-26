// Exercise the shipping bootstrap with and without storage. No WebView or backend needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parse } from 'acorn';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/^<script(.*?)>([\s\S]*?)<\/script>/gm)];
const bootstrap = scripts.find(([, , s]) => s.includes('function L(en,'))[2];
let calls = 0;
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'CallExpression' && node.callee.name === 'L') {
    assert.equal(node.arguments.length, 4, 'Missing language in ' + node.start);
    calls++;
  }
  for (const value of Object.values(node)) visit(value);
}
for (const [, attrs, source] of scripts) {
  visit(parse(source, { ecmaVersion: 'latest', sourceType: attrs.includes('module') ? 'module' : 'script' }));
}
assert(calls > 0);

function boot(language, stored = '', blocked = false) {
  let change;
  const storage = new Map([['sb_language', stored], ['sb_name', 'SHOP']]);
  const select = { value: '', options: [{}], addEventListener: (_, fn) => { change = fn; } };
  const keys = ['TAP TO PLAY', 'PLAY AGAIN', 'Delete My Data', 'Recovery Code'];
  const nodes = keys.map(data => ({data}));
  const document = {
    documentElement: {}, querySelectorAll: () => [],
    getElementById: id => id === 'language-choice' ? select : { setAttribute() {} },
    createTreeWalker() {
      let i = 0;
      return { nextNode() { return (this.currentNode = nodes[i++]); } };
    },
  };
  function available() {
    if (blocked) throw Error('storage denied');
    return storage;
  }
  const localStorage = { getItem: k => available().get(k), setItem: (k, v) => available().set(k, v), removeItem: k => available().delete(k) };
  const context = { document, navigator: {language}, localStorage, NodeFilter: {SHOW_TEXT:4} };
  runInNewContext(bootstrap, context);
  const lang = document.documentElement.lang;
  assert.equal(context.L('en', 'ko', 'ja', 'zh-TW'), lang);
  for (const [i,node] of nodes.entries()) assert.equal(node.data === keys[i], lang === 'en');
  for (const opt of ['ja', 'zh-TW', 'en', 'ko', '']) {
    select.value = opt;
    change();
    assert.equal(document.documentElement.lang, lang);
    if (!blocked) assert.equal(storage.get('sb_language') || '', opt);
    assert.equal(storage.get('sb_name'), 'SHOP');
  }
  return lang;
}
for (const [tag, expected] of Object.entries({
  'en-US':'en', 'ko-KR':'ko', 'ja-JP':'ja', 'zh-TW':'zh-TW', 'zh-Hant':'zh-TW',
  'zh-Hant-TW':'zh-TW', 'zh-Hans-CN':'en', 'es':'en',
})) assert.equal(boot(tag), expected);
assert.equal(boot('en', 'ja'), 'ja');
assert.equal(boot('ja', 'unsupported'), 'ja');
assert.equal(boot('ko', 'ja', true), 'ko');
console.log('check:languages OK', calls, 'four-language calls');
