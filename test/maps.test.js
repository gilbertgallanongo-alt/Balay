import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request, distance } from '../src/maps.js';

test('location provider responses are cached', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return { ok: true, json: async () => ({ location: 1 }) }; };
  assert.deepEqual(await request('mock:cache', {}, fetcher), { location: 1 });
  await request('mock:cache', {}, fetcher);
  assert.equal(calls, 1);
});

test('offline, non-success and malformed providers return a service error', async () => {
  for (const [key, fetcher] of [
    ['offline', async () => { throw Error('offline'); }],
    ['status', async () => ({ ok: false })],
    ['json', async () => ({ ok: true, json: async () => { throw Error('bad JSON'); } })],
  ]) {
    await assert.rejects(request('mock:' + key, {}, fetcher), { status: 503 });
  }
});

test('distance rejects missing listing coordinates before calling a provider', async () => {
  await assert.rejects(distance(null, null), { status: 400 });
});

test('distance rejects unsupported travel profiles', async () => {
  await assert.rejects(distance(16, 120, 'boat'), { status: 400 });
});

test('each travel mode uses a distinct routing service and returns provider duration', async () => {
 process.env.CAMPUS_LAT='16'; process.env.CAMPUS_LON='120';
 const cases=[['driving','routed-car',2100,360],['walking','routed-foot',1300,1020],['cycling','routed-bike',1500,420]];
 for(const [profile,endpoint,meters,seconds] of cases){
  const result=await distance(16.01,120.01,profile,async url=>{
   assert.ok(url.includes('/'+endpoint+'/'));
   return {ok:true,json:async()=>({code:'Ok',routes:[{distance:meters,duration:seconds}]})};
  });
  assert.deepEqual(result,{km:meters/1000,durationSeconds:seconds,profile});
 }
});
test('missing provider duration fails rather than inventing an ETA',async()=>{
 await assert.rejects(distance(16.02,120.02,'walking',async()=>({ok:true,json:async()=>({code:'Ok',routes:[{distance:1000}]})})),{status:503});
});
