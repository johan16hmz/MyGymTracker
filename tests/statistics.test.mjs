import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const compile=source=>`data:text/javascript;base64,${Buffer.from(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.ESNext}}).outputText).toString('base64')}`;
const nutritionUrl=compile(readFileSync(new URL('../src/nutrition.ts',import.meta.url),'utf8'));
const strengthUrl=compile(readFileSync(new URL('../src/strength.ts',import.meta.url),'utf8'));
const trainingUrl=compile(readFileSync(new URL('../src/trainingSessions.ts',import.meta.url),'utf8').replaceAll(/from '\.\/nutrition(?:\.js)?';/g,`from ${JSON.stringify(nutritionUrl)};`));
const testedUrl=compile(readFileSync(new URL('../src/testedMaxes.ts',import.meta.url),'utf8').replaceAll(/from '\.\/nutrition(?:\.js)?';/g,`from ${JSON.stringify(nutritionUrl)};`).replaceAll(/from '\.\/trainingSessions(?:\.js)?';/g,`from ${JSON.stringify(trainingUrl)};`));
const statisticsUrl=compile(readFileSync(new URL("../src/statistics.ts",import.meta.url),"utf8").replaceAll(/from '\.\/nutrition(?:\.js)?';/g,`from ${JSON.stringify(nutritionUrl)};`).replaceAll(/from '\.\/trainingSessions(?:\.js)?';/g,`from ${JSON.stringify(trainingUrl)};`).replaceAll(/from '\.\/testedMaxes(?:\.js)?';/g,`from ${JSON.stringify(testedUrl)};`).replaceAll("from './strength.js';",`from ${JSON.stringify(strengthUrl)};`));
const {buildStatistics,loadPoints,strengthLogs,weightPoints,profileWithWeightHistory,weekStart,validDate}=await import(statisticsUrl);
const fixtureUrl=compile(readFileSync(new URL("./statistics-fixture.ts",import.meta.url),"utf8").replaceAll("from '../src/statistics';",`from ${JSON.stringify(statisticsUrl)};`).replaceAll("from '../src/nutrition';",`from ${JSON.stringify(nutritionUrl)};`).replaceAll("from '../src/trainingSessions';",`from ${JSON.stringify(trainingUrl)};`));
const {statisticsFixture}=await import(fixtureUrl);
const today='2026-10-09';

test('legacy and snapshot variant logs keep bench records and estimated 1RMs separate',async()=>{
  const {createStrengthBlock,configureStrengthSession,strengthSessionExercises}=await import(strengthUrl);
  const {trainingSessionRecord}=await import(trainingUrl);
  let block=createStrengthBlock({bench:100},0,{exerciseIds:['bench']});
  block=configureStrengthSession(block,'bench',undefined,{variant:'larsen',variantPercent:80,reps:6,sets:3});
  block=configureStrengthSession(block,'bench',undefined,{variant:'tempo',variantPercent:67.5,reps:6,sets:3});
  const rows=block.exercises[0].prescriptions.filter(row=>row.week===1);
  const completed=Object.fromEntries(rows.map(row=>[row.id,[{weight:row.variant==='tempo'?40:row.variant==='larsen'?60:80,reps:row.reps,rpe:8}]]));
  const session={version:1,id:'variant-session',source:'strength',sourceId:'plan',name:'Bench',date:today,recordedAt:`${today}T12:00:00Z`,note:'',exercises:strengthSessionExercises(block,completed)};
  rows[3].performances.push({date:'2026-10-08',weight:45,reps:6,rpe:8,note:'Legacy tempo'});
  const workouts=[{id:'plan',name:'Bench block',date:today,exercises:[{id:'plan-data',name:'Force',sets:[],strengthBlock:block}]},trainingSessionRecord(session)];
  const stats=buildStatistics({workouts,days:[]},'all',today);
  assert.equal(stats.records.find(item=>item.id==='bench').best.weight,80);
  assert.equal(stats.records.find(item=>item.id==='bench-larsen').best.weight,60);
  assert.equal(stats.records.find(item=>item.id==='bench-tempo').best.weight,45);
  assert.equal(stats.logs.filter(log=>log.exerciseId==='bench').length,2);
  assert.equal(stats.logs.filter(log=>log.exerciseId==='bench-tempo').length,2);
  assert.equal(stats.volume,80*5+80*3+60*6+40*6+45*6);
  const afterRemoval=buildStatistics({workouts:[trainingSessionRecord(session)],days:[]},'all',today);
  assert.ok(afterRemoval.exercises.some(item=>item.id==='bench-tempo'));assert.equal(afterRemoval.logs.length,4);
});

test('7-day weight average uses available calendar days, not seven entries or missing-day zeroes',()=>{
  const source={workouts:[],profile:{weightKg:200,weightHistory:[{date:'2026-10-15',weightKg:99},{date:'2026-10-19',weightKg:81}]},days:[{date:'2026-10-14',weightKg:100},{date:'2026-10-15',weightKg:80},{date:'2026-10-21',weightKg:82},{date:'2026-10-22',weightKg:300},{date:'2026-10-20',weightKg:NaN}].map(day=>({...day,entries:[]}))};
  for(const period of ['28','84','all']){
    const stats=buildStatistics(source,period,'2026-10-21');
    assert.deepEqual(stats.weightAverage7Days,{start:'2026-10-15',end:'2026-10-21',count:3,meanKg:81});
  }
});
test('7-day average supports a single entry, no entries, year boundaries and daylight-saving dates',()=>{
  const build=(days,today)=>buildStatistics({workouts:[],profile:{weightKg:90},days:days.map(day=>({...day,entries:[]}))},'all',today).weightAverage7Days;
  assert.deepEqual(build([{date:'2026-10-20',weightKg:81.7}],'2026-10-21'),{start:'2026-10-15',end:'2026-10-21',count:1,meanKg:81.7});
  assert.equal(build([{date:'2026-10-14',weightKg:81.7}],'2026-10-21').meanKg,undefined);
  assert.equal(build([],'2026-10-21').count,0);
  const year=build([{date:'2025-12-29',weightKg:80},{date:'2026-01-04',weightKg:82}],'2026-01-04');
  assert.equal(year.start,'2025-12-29');assert.equal(year.meanKg,81);
  const dst=build([{date:'2026-10-24',weightKg:80},{date:'2026-10-25',weightKg:82}],'2026-10-27');
  assert.equal(dst.start,'2026-10-21');assert.equal(dst.meanKg,81);
});

test('strength statistics use actual sets, never planned loads or future performances',()=>{
  const source=statisticsFixture(today);const row=source.workouts[0].exercises[0].strengthBlock.exercises[0].prescriptions[0];
  row.weight=999;row.performances.push({weight:777,reps:3,date:'2026-11-09'},{weight:666,reps:0,date:today},{weight:NaN,reps:3,date:today},{weight:666,reps:3,date:'2026-02-30'},{weight:666,reps:3,date:null});
  const logs=strengthLogs(source.workouts,today);
  assert.equal(logs.length,240);assert.equal(Math.max(...logs.filter(log=>log.exerciseId==='bench').map(log=>log.weight)),95);
});
test('daily maxima and reps filters compare like for like across blocks',()=>{
  const logs=strengthLogs(statisticsFixture(today).workouts,today);
  const triples=loadPoints(logs,'bench',3);const fives=loadPoints(logs,'bench',5);
  assert.equal(triples.length,10);assert.equal(triples[0].weight,72.5);assert.equal(triples.at(-1).weight,95);
  assert.equal(fives.at(-1).weight,92.5);
});
test('calendar period is inclusive, weeks begin on Monday, days are not double counted',()=>{
  const source=statisticsFixture(today);const stats=buildStatistics(source,'28',today);
  assert.equal(stats.start,'2026-09-12');assert.equal(weekStart(today),'2026-10-05');
  assert.equal(stats.logs.length,96);assert.equal(stats.weeks.reduce((sum,week)=>sum+week.days,0),stats.trainingDates.length);
  assert.equal(stats.weeks.reduce((sum,week)=>sum+week.sets,0),stats.logs.length);
  assert.ok(stats.trainingDates.every(date=>date>=stats.start && date<=today));
  const count=stats.trainingDates.length;source.workouts.push({...source.workouts.at(-1),id:'duplicate-day'});
  assert.equal(buildStatistics(source,'28',today).trainingDates.length,count);
});
test('weight history has one point per date, diary overrides profile, no fictional legacy points',()=>{
  assert.deepEqual(weightPoints({weightKg:80},[],today),[]);
  const points=weightPoints({weightHistory:[{date:'2026-10-01',weightKg:80}]},[{date:'2026-10-01',weightKg:79},{date:'2026-10-02',weightKg:0},{date:'2026-11-01',weightKg:81},{date:'2026-02-30',weightKg:81}],today);
  assert.deepEqual(points,[{date:'2026-10-01',weightKg:79}]);
});
test('profile updates preserve history and replace same-day measurements',()=>{
  const previous={weightHistory:[{date:'2026-10-01',weightKg:80},{date:today,weightKg:81}]};
  assert.deepEqual(profileWithWeightHistory({weightKg:82},previous,today).weightHistory,[{date:'2026-10-01',weightKg:80},{date:today,weightKg:82}]);
});
test('empty data and zero added weight remain valid without fabricating trends',()=>{
  assert.equal(validDate('2026-02-30'),false);
  const stats=buildStatistics({workouts:[],days:[]},'all',today);
  assert.equal(stats.start,today);assert.equal(stats.latestWeight,undefined);assert.equal(stats.logs.length,0);assert.equal(stats.weeks.length,1);
  const source=statisticsFixture(today);source.workouts[0].exercises[0].strengthBlock.exercises[1].prescriptions[0].performances[0].weight=0;
  assert.ok(strengthLogs(source.workouts,today).some(log=>log.exerciseId==='pullup' && log.weight===0));
});
test('volume is only actual external force load times repetitions, never body weight',()=>{
  const source=statisticsFixture(today);const stats=buildStatistics(source,'84',today);
  assert.equal(stats.volume,51975);assert.equal(stats.latestWeight,80.2);assert.equal(stats.logs.length,240);
  assert.equal(stats.weeks.reduce((sum,week)=>sum+week.volume,0),stats.volume);
  source.workouts[0].exercises[0].strengthBlock.bodyWeight=200;
  assert.equal(buildStatistics(source,'84',today).volume,stats.volume);
});

let queries=[];let includeSavedMeal=false;
globalThis.statsTestClient={from(table){const current={table};queries.push(current);const q={select(){return q;},eq(key,value){current[key]=value;return q;},order(key){current.order=key;return q;},range(start,end){current.range=[start,end];return q;},async abortSignal(){return {data:current.range[0]===0?Array.from({length:500},(_,i)=>({id:String(i),name:includeSavedMeal && i===0?'__nutrition_meal__':'test',date:today,exercises:[]})):[],error:null};}};return q;}};
const service=readFileSync(new URL('../src/statisticsService.ts',import.meta.url),'utf8').replace("import { supabase } from './supabaseClient';",'const supabase=globalThis.statsTestClient;').replaceAll(/from '\.\/nutrition(?:\.js)?';/g,`from ${JSON.stringify(nutritionUrl)};`);
const {loadStatistics}=await import(compile(service));
test('statistics load paginates and applies the owner filter on every page',async()=>{
  queries=[];const loaded=await loadStatistics('owner-a');assert.equal(loaded.workouts.length,500);
  assert.equal(queries.length,2);assert.ok(queries.every(q=>q.user_id==='owner-a' && q.order==='id'));
  assert.deepEqual(queries.map(q=>q.range),[[0,499],[500,999]]);
});
test('saved meal templates never appear as sports workout data',async()=>{
  includeSavedMeal=true;
  try{const loaded=await loadStatistics('owner-a');assert.equal(loaded.workouts.length,499);assert.ok(loaded.workouts.every(row=>row.name!=='__nutrition_meal__'));assert.equal(loaded.days.length,0);}
  finally{includeSavedMeal=false;}
});
