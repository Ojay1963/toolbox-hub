import test from 'node:test';
import assert from 'node:assert/strict';

const base=process.env.SEO_AUDIT_BASE_URL || 'http://localhost:3199';
const removed=['gif-to-mp4-converter','keyword-difficulty-checker','word-to-images','word-to-rtf','word-to-epub'];
test('placeholder tools return 404',async()=>{
 for(const slug of removed) { const response=await fetch(`${base}/tools/${slug}`); assert.equal(response.status,404,slug); }
});
test('placeholder tools are absent from the sitemap and directory links',async()=>{
 const [sitemap,directory]=await Promise.all([fetch(`${base}/sitemap.xml`).then(r=>r.text()),fetch(`${base}/tools`).then(r=>r.text())]);
 for(const slug of removed) { assert.ok(!sitemap.includes(`/tools/${slug}<`),slug); assert.ok(!directory.includes(`href="/tools/${slug}"`),slug); }
});
test('a working tool remains available',async()=>{const response=await fetch(`${base}/tools/date-difference-calculator`);assert.equal(response.status,200)});
