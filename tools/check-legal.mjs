import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const langs=['en','ko','ja','zh-TW'];
const suffix=lang=>lang==='en'?'':'.'+lang;
const html=read('index.html');
assert(html.includes("const legalSuffix = L('', '.ko', '.ja', '.zh-TW')"));
for (const page of ['privacy','terms']){
  assert(html.includes('https://snakeball-game.web.app/'+page+'${legalSuffix}.html'));
  for(const lang of langs){
    const doc=read('static/'+page+suffix(lang)+'.html');
    assert(doc.includes('<html lang="'+lang+'">'));
    assert.equal(doc.match(/<h2\b/g).length,page==='privacy'?11:12);
    assert(!/<script|onload=|javascript:/i.test(doc));
    assert(doc.includes('mailto:support@hodgepodge.studio'));
    assert(/iOS.*AdMob SDK.*Android/.test(doc), page+lang+' SDK disclosure');
    if(page==='privacy'){
      assert(doc.includes("id='delete'"));
      assert(doc.includes('mailto:support@hodgepodge.studio?subject=Balldozer%20Data%20Deletion%20Request'));
      assert(doc.includes('AdMob') && doc.includes('Firebase') && doc.includes('30'));
    }
    for(const other of langs)assert(doc.includes('href="'+page+suffix(other)+'.html"'));
    assert(doc.includes("href='"+(page==='privacy'?'terms':'privacy')+suffix(lang)+".html'"));
  }
}
console.log('Legal links OK: 8 localized pages, language switches, deletion anchors and mail addresses.');
