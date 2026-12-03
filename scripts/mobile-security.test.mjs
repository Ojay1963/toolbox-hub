import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { buildMobileReport } from '../lib/server/mobile-report.ts';

const sample = (score) => ({ finalUrl:'https://example.com/', performanceScore:80, accessibilityScore:90, seoScore:90, notes:[], rawAudits: score === undefined ? {} : { viewport:{ score } } });
test('mobile report invokes only its report provider and preserves the requested URL', async () => {
  const calls=[]; const result=await buildMobileReport('https://example.com/', async url => { calls.push(url); return sample(1); });
  assert.deepEqual(calls,['https://example.com/']); assert.equal(result.viewportPassed,true);
});
test('missing viewport result stays unknown and does not create a failed check', async () => {
  const result=await buildMobileReport('https://example.com/', async()=>sample(undefined));
  assert.equal(result.viewportPassed,null); assert.equal(result.flags.some(flag=>flag.label.includes('viewport')),false);
});
test('failed viewport audit is reported as failed', async () => {
  const result=await buildMobileReport('https://example.com/', async()=>sample(0));
  assert.equal(result.viewportPassed,false); assert.equal(result.flags.find(flag=>flag.label.includes('viewport')).passed,false);
});
test('mobile checker does not directly fetch a user-controlled target', async () => {
  const source=await readFile('lib/server/tool-services.ts','utf8');
  const ast=ts.createSourceFile('tool-services.ts',source,ts.ScriptTarget.Latest,true);
  const fn=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='analyzeMobileFriendliness');
  assert.ok(fn?.body); const calls=[];
  const visit=node=>{if(ts.isCallExpression(node)) calls.push(node.expression.getText(ast)); ts.forEachChild(node,visit)};visit(fn.body);
  assert.ok(calls.includes('fetchPageSpeedReport')); assert.ok(calls.includes('buildMobileReport'));
  assert.equal(calls.includes('fetchWithTimeout'),false); assert.equal(calls.includes('fetch'),false);
});

test('PageSpeed provider fetches the fixed Google endpoint rather than the supplied URL', async () => {
  const source=await readFile('lib/server/tool-services.ts','utf8');
  const ast=ts.createSourceFile('tool-services.ts',source,ts.ScriptTarget.Latest,true);
  const fn=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='fetchPageSpeedReport');
  assert.ok(fn?.body); const requests=[];
  const visit=node=>{if(ts.isCallExpression(node)&&node.expression.getText(ast)==='fetchWithTimeout') requests.push(node.arguments[0]);ts.forEachChild(node,visit)}; visit(fn.body);
  assert.equal(requests.length,1);
  assert.ok(ts.isTemplateExpression(requests[0]));
  assert.equal(requests[0].head.text,'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?');
});
