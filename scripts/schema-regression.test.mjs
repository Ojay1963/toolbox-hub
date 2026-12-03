import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

delete process.env.NEXT_PUBLIC_CONTACT_EMAIL;
const seo = await import('../lib/seo.ts');

test('organization schema omits unverified contact and founding date', () => {
  const schema=seo.buildOrganizationJsonLd();
  assert.equal('contactPoint' in schema,false); assert.equal('foundingDate' in schema,false);
});
test('article schema uses only supplied publication dates and no invented author', () => {
  const undated=seo.buildArticleJsonLd({headline:'Title',description:'Description',pathname:'/blog/example'});
  assert.equal('author' in undated,false); assert.equal('datePublished' in undated,false); assert.equal('dateModified' in undated,false);
  const dated=seo.buildArticleJsonLd({headline:'Title',description:'Description',pathname:'/blog/example',publishedAt:'2024-01-02'});
  assert.equal(dated.datePublished,'2024-01-02'); assert.equal('dateModified' in dated,false);
});
test('website schema omits unsupported search action',()=>assert.equal('potentialAction' in seo.buildWebsiteJsonLd(),false));
test('inline JSON-LD escapes less-than characters to prevent script termination', async () => {
  async function walk(dir) { const out=[]; for(const e of await readdir(dir,{withFileTypes:true})) { const p=join(dir,e.name); if(e.isDirectory()) out.push(...await walk(p)); else if(/\.(tsx?)$/.test(e.name)) out.push(p); } return out; }
  for(const path of [...await walk('app'),...await walk('components/seo')]) {
    const source=await readFile(path,'utf8');
    for(const match of source.matchAll(/__html:\s*JSON\.stringify\([^)]*\)([^\n}]*)/g)) assert.match(match[1],/\.replace\(\/<\/g,\s*["']\\\\u003c["']\)/,`Unescaped JSON-LD in ${path}`);
  }
});
