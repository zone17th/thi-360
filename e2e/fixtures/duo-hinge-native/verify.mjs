import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const dir=process.argv[2],read=f=>fs.readFileSync(path.join(dir,f)),json=f=>JSON.parse(read(f));
const result=json('result.json'),inputs=json('inputs.json'),release=json('released.json'),summary=json('summary.json');
assert(result.controlOnly && release.released && result.device===release.device && result.device===inputs.device);
assert.deepEqual(['totalTestCount','passedTests','failedTests','skippedTests'].map(k=>summary[k]),[1,1,0,0]);
assert.equal(summary.devicesAndConfigurations[0].device.deviceId.toLowerCase(),inputs.device.toLowerCase());
for(const [k,i,v] of [['cover',1,0],['inner',3,Math.PI],['restored',1,0]]){
 const angle=json(k+'-angle.json'),b=json(k+'-before.json'),a=json(k+'-after.json'),png=read(k+'.png'),dim=i===1?[1398,2034]:[2007,2853];
 assert.equal(angle.token,inputs.token);assert.equal(angle.stage,k);assert(Math.abs(angle.requested-v)<0.0001);assert(Math.abs(angle.observed-v)<0.025);
 assert.deepEqual(b,a);const p=a.filter(x=>x.primary);assert.equal(p.length,1);assert.deepEqual([p[0].displayId,p[0].active,p[0].backlightState],[i,true,'activeOn']);
 assert.deepEqual(p[0].nativeSize,dim);assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],dim);
 assert.equal(createHash('sha256').update(png).digest('hex'),result.frames[k].sha256);
}
console.log('One native XCTest verified cover, open and restored display on the same released Duo.');
