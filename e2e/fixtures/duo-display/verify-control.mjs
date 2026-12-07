import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const dir=process.argv[2];
assert.ok(dir,'Provide the directory containing original evidence');
const file=n=>readFile(path.join(dir,n));
const read=async n=>JSON.parse(await file(n));
const obj=await read('result.json'), station=await read('station.json');
assert.match(station.udid,/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
assert.equal(station.xcode,'27.1');
assert.equal(obj.verified,true);
assert.equal(obj.released,true);
assert.equal(obj.applicationAcceptance,false);
for (const [key,id,dims] of [['cover',1,[1398,2034]],['Open',3,[2007,2853]],['Close',1,[1398,2034]]]) {
  const tag=key.toLowerCase(),before=await read(tag+'-before.json'),after=await read(tag+'-after.json');
  assert.deepEqual(before,after);
  const primary=before.filter(v=>v.primary);
  assert.equal(primary.length,1);
  assert.equal(primary[0].displayId,id);
  assert.equal(primary[0].active,true);
  assert.equal(primary[0].backlightState,'activeOn');
  assert.deepEqual(primary[0].nativeSize,dims);
  assert.equal(obj[key].display,id); assert.deepEqual(obj[key].size,dims);
  const png=await file(tag+'.png');
  assert.deepEqual(png.subarray(0,8),Buffer.from('89504e470d0a1a0a','hex'));
  assert.equal(png.toString('ascii',12,16),'IHDR');
  assert.equal(png.toString('ascii',png.length-8,png.length-4),'IEND');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],dims);
  assert.equal(createHash('sha256').update(png).digest('hex'),obj[key].imageSha256);
  if (key!=='cover') {
    const x=await read(tag+'-xctest.json');
    assert.deepEqual(['totalTestCount','passedTests','failedTests','skippedTests'].map(k=>x[k]),[1,1,0,0]);
  }
}
console.log('Original cover, inner and restored cover verified, along with both XCTest results.');
