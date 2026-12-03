import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { MAX_SCREENSHOT_BYTES, readScreenshotResponse } from '../lib/server/screenshot-response.ts';

const png = Uint8Array.from([137,80,78,71,13,10,26,10,0]);
test('accepts a correctly identified PNG', async () => {
  const result=await readScreenshotResponse(new Response(png,{headers:{'content-type':'image/png'}}));
  assert.equal(result.contentType,'image/png'); assert.deepEqual(result.bytes,png);
});
test('rejects unsupported types and mismatched image signatures', async () => {
  await assert.rejects(readScreenshotResponse(new Response('<html>',{headers:{'content-type':'text/html'}})));
  await assert.rejects(readScreenshotResponse(new Response('<html>',{headers:{'content-type':'image/png'}})));
});
test('rejects oversized declared and streamed responses', async () => {
  await assert.rejects(readScreenshotResponse(new Response(png,{headers:{'content-type':'image/png','content-length':String(MAX_SCREENSHOT_BYTES+1)}})));
  const body=new ReadableStream({start(controller){controller.enqueue(png);controller.enqueue(new Uint8Array(MAX_SCREENSHOT_BYTES));controller.close()}});
  await assert.rejects(readScreenshotResponse(new Response(body,{headers:{'content-type':'image/png'}})));
});
test('configured screenshot service redirects are not followed', async () => {
  const source=await readFile('lib/server/tool-services.ts','utf8');
  const ast=ts.createSourceFile('tool-services.ts',source,ts.ScriptTarget.Latest,true);
  const fn=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='fetchScreenshot');
  assert.ok(fn?.body);const requests=[];
  const visit=node=>{if(ts.isCallExpression(node)&&node.expression.getText(ast)==='fetchWithTimeout') requests.push(node);ts.forEachChild(node,visit)};visit(fn.body);
  assert.equal(requests.length,1);const init=requests[0].arguments[1];assert.ok(ts.isObjectLiteralExpression(init));
  assert.ok(init.properties.some(prop=>ts.isPropertyAssignment(prop)&&prop.name.getText(ast)==='redirect'&&prop.initializer.getText(ast)==='"manual"'));
});

test('stalled screenshot body is canceled after the read timeout', async (t) => {
  t.mock.timers.enable({apis:['setTimeout']});
  let canceled=false;
  const body=new ReadableStream({pull(){return new Promise(()=>{});},cancel(){canceled=true;}});
  const pending=readScreenshotResponse(new Response(body,{headers:{'content-type':'image/png'}}));
  t.mock.timers.tick(15_000);
  await assert.rejects(pending,/timed out/);
  assert.equal(canceled,true);
});
