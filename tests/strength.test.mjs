import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { test } from 'node:test';
import ts from 'typescript';

globalThis.crypto ??= webcrypto;
const { outputText } = ts.transpileModule(readFileSync(new URL('../src/strength.ts', import.meta.url), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
});
const { calculateWeight, createStrengthBlock, getCurrentStrengthBlockIndex, nextCurrentStrengthRank, updateStrengthLoads, updateStrengthSets, planStrengthLoads, strengthVolumeFactor, getStrengthWeeks, RPE_TABLE, BENCH_VARIANTS, configureStrengthSession, removeStrengthSession, strengthSessionPlans, strengthSessionKey, strengthSessionExercises, strengthPrescriptionPercentage, resizeStrengthSessions, defaultStrengthSessions } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const {updateStrengthSessionCoefficient}=await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('editing only the tempo coefficient preserves per-week custom sets, reps, actual performances and other sessions',()=>{
  const block=createStrengthBlock({bench:100,squat:120},0,{exerciseIds:['bench','squat'],sessionsByExercise:{bench:[{variant:'standard',reps:5,sets:3,variantPercent:100},{variant:'tempo',reps:6,sets:3,variantPercent:67.5}]}});
  block.currentRank=3;
  const tempo=block.exercises[0].prescriptions.filter(row=>row.variant==='tempo');
  tempo.forEach((row,i)=>{row.sets=i+2;row.reps=i+4;row.performances=[{weight:40,reps:5,rpe:7.5,date:'2026-11-03',note:'Performed'}];});
  const original=structuredClone(block);
  const key=strengthSessionKey(tempo[0]);const result=updateStrengthSessionCoefficient(block,'bench',key,80);
  assert.deepEqual(block,original);assert.equal(result.currentRank,3);assert.equal(result.exercises[1],block.exercises[1]);
  for(let i=0;i<result.exercises[0].prescriptions.length;i++){
    const row=result.exercises[0].prescriptions[i],before=original.exercises[0].prescriptions[i];
    if(row.variant!=='tempo'){assert.deepEqual(row,before);continue;}
    assert.equal(row.variantPercent,80);assert.equal(row.weight,calculateWeight(80,row.reps,row.rpe,2.5,0,row.sets));
    assert.deepEqual({...row,weight:before.weight,variantPercent:before.variantPercent},before);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(result)),result);
});
test('coefficient updates reject missing sessions, invalid percentages and classic-bench sessions',()=>{
  const block=configureStrengthSession(createStrengthBlock({bench:100},0,{exerciseIds:['bench']}),'bench',undefined,{variant:'tempo',reps:6,sets:3,variantPercent:67.5});
  const plans=strengthSessionPlans(block.exercises[0]);
  for(const value of [NaN,Infinity,49,101])assert.throws(()=>updateStrengthSessionCoefficient(block,'bench',plans.at(-1).id,value));
  assert.throws(()=>updateStrengthSessionCoefficient(block,'bench',plans[0].id,80));
  assert.throws(()=>updateStrengthSessionCoefficient(block,'bench','missing',80));
  assert.throws(()=>updateStrengthSessionCoefficient(block,'missing',plans[0].id,80));
});

test('block generation uses each exercise’s chosen session count, reps, sets and bench variants, not fixed x3/x5',()=>{
  const bench=[{variant:'standard',reps:4,sets:5,variantPercent:100},{variant:'larsen',reps:6,sets:4,variantPercent:80},{variant:'tempo',reps:8,sets:3,variantPercent:67.5}];
  const squat=[{variant:'standard',reps:7,sets:4,variantPercent:100}];
  const options={exerciseIds:['bench','squat'],weekRpes:[7,8,9],sessionsByExercise:{bench,squat}};
  const original=structuredClone(options);
  const block=createStrengthBlock({bench:100,squat:120},0,options);
  assert.deepEqual(options,original);assert.equal(strengthSessionPlans(block.exercises[0]).length,3);assert.equal(strengthSessionPlans(block.exercises[1]).length,1);
  for(const week of [1,2,3]){
    const rows=block.exercises[0].prescriptions.filter(row=>row.week===week);
    assert.deepEqual(rows.map(row=>[row.variant,row.sets,row.reps]),[['standard',5,4],['larsen',4,6],['tempo',3,8]]);
    assert.equal(rows[1].weight,calculateWeight(80,6,rows[1].rpe,2.5,0,4));
    assert.equal(rows[2].weight,calculateWeight(67.5,8,rows[2].rpe,2.5,0,3));
    assert.ok(rows.every(row=>row.performances.length===0));
  }
  assert.equal(new Set(block.exercises[0].prescriptions.map(row=>row.id)).size,9);
  assert.equal(new Set(block.exercises[0].prescriptions.filter(row=>row.variant==='tempo').map(row=>row.sessionId)).size,1);
  assert.deepEqual(JSON.parse(JSON.stringify(block)),block);
});
test('session-count changes retain existing draft settings and never share mutable session objects',()=>{
  const draft=defaultStrengthSessions();draft[0].reps=7;
  const next=resizeStrengthSessions(draft,4);assert.equal(next.length,4);assert.equal(next[0].reps,7);
  next[0].sets=8;assert.equal(draft[0].sets,3);
  assert.equal(resizeStrengthSessions(next,1).length,1);
  for(const count of [0,9,2.5,NaN])assert.throws(()=>resizeStrengthSessions(draft,count));
});
test('custom session configurations reject invalid counts, prescriptions and non-bench variants',()=>{
  const good={variant:'standard',reps:6,sets:3,variantPercent:100};
  for(const sessions of [[],Array(9).fill(good),[{...good,reps:0}],[{...good,reps:13}],[{...good,sets:0}],[{...good,variant:'tempo',variantPercent:101}]])assert.throws(()=>createStrengthBlock({bench:100},0,{exerciseIds:['bench'],sessionsByExercise:{bench:sessions}}));
  assert.throws(()=>createStrengthBlock({squat:120},0,{exerciseIds:['squat'],sessionsByExercise:{squat:[{...good,variant:'larsen',variantPercent:80}]}}));
  const block=createStrengthBlock({bench:100},0,{exerciseIds:['bench'],sessionsByExercise:{bench:Array.from({length:8},()=>({...good}))}});
  assert.equal(strengthSessionPlans(block.exercises[0]).length,8);
});

const sessionConfig=(variant='standard',extra={})=>({variant,reps:6,sets:3,variantPercent:BENCH_VARIANTS.find(item=>item.id===variant)?.percent ?? 80,...extra});
test('default variant coefficients are documented midpoint heuristics, not user 1RM measurements',()=>{
  assert.deepEqual(BENCH_VARIANTS.map(item=>[item.id,item.percent]),[['standard',100],['larsen',80],['tempo',67.5]]);
});
test('a block supports a third and fourth weekly bench session without changing original weights or performance IDs',()=>{
  const original=createStrengthBlock({bench:100,squat:120},0,{exerciseIds:['bench','squat'],weekRpes:[7,8,8.5,9,6]});
  original.exercises[0].prescriptions[0].weight=71.25;
  original.exercises[0].prescriptions[0].performances.push({weight:70,reps:5,rpe:8,note:'Keep',date:'2026-10-01'});
  const snapshot=structuredClone(original);
  const larsen=configureStrengthSession(original,'bench',undefined,sessionConfig('larsen'));
  const next=configureStrengthSession(larsen,'bench',undefined,sessionConfig('tempo'));
  assert.deepEqual(original,snapshot);assert.deepEqual(next.exercises[0].prescriptions.slice(0,10),original.exercises[0].prescriptions);
  assert.equal(next.exercises[1],original.exercises[1]);assert.equal(strengthSessionPlans(next.exercises[0]).length,4);
  assert.equal(next.exercises[0].prescriptions.length,20);assert.equal(new Set(next.exercises[0].prescriptions.map(row=>row.id)).size,20);
  for(const week of [1,2,3,4,5])assert.equal(next.exercises[0].prescriptions.filter(row=>row.week===week).length,4);
});
test('variant coefficients reduce unrounded RPE loads exactly once and round to the exercise increment',()=>{
  let block=createStrengthBlock({bench:100},0,{exerciseIds:['bench'],weekRpes:[8,8,9]});
  for(const variant of ['larsen','tempo'])block=configureStrengthSession(block,'bench',undefined,sessionConfig(variant,{sets:5}));
  const ex=block.exercises[0];
  for(const variant of ['larsen','tempo']){
    const percent=BENCH_VARIANTS.find(item=>item.id===variant).percent;
    for(const row of ex.prescriptions.filter(row=>row.variant===variant)){
      assert.equal(row.weight,calculateWeight(100*percent/100,6,row.rpe,2.5,0,5));
      assert.ok(Math.abs(row.weight/ex.step-Math.round(row.weight/ex.step))<1e-8);
      assert.ok(Math.abs(strengthPrescriptionPercentage(ex,row)-RPE_TABLE.find(item=>item.rpe===row.rpe).percentages[5]*.98*percent/100)<1e-8);
    }
    const first=ex.prescriptions.filter(row=>row.variant===variant);
    assert.equal(first[0].weight,first[1].weight,'variants must not get an artificial progression increment after rounding');
  }
});
test('same-rep weekly sessions progress independently rather than overwriting each other',()=>{
  const block=createStrengthBlock({bench:40},0,{exerciseIds:['bench'],weekRpes:[8,8.5]});
  const next=configureStrengthSession(block,'bench',undefined,sessionConfig('standard',{reps:5}));
  const plans=strengthSessionPlans(next.exercises[0]);assert.equal(plans.length,3);
  const added=next.exercises[0].prescriptions.filter(row=>strengthSessionKey(row)===plans[2].id);
  const original=next.exercises[0].prescriptions.filter(row=>strengthSessionKey(row)===plans[0].id);
  assert.deepEqual(added.map(row=>row.weight),original.map(row=>row.weight));
});
test('additional standard sessions work for other lifts but Larsen and tempo remain bench-only',()=>{
  const block=createStrengthBlock({squat:120},0,{exerciseIds:['squat']});
  assert.equal(strengthSessionPlans(configureStrengthSession(block,'squat',undefined,sessionConfig()).exercises[0]).length,3);
  for(const variant of ['larsen','tempo'])assert.throws(()=>configureStrengthSession(block,'squat',undefined,sessionConfig(variant)),/réservées au bench/);
});
test('session configuration validates reps, sets, coefficient, variant, missing targets and the weekly session limit',()=>{
  let block=createStrengthBlock({bench:100},0,{exerciseIds:['bench']});
  for(const config of [sessionConfig('unknown'),sessionConfig('larsen',{reps:0}),sessionConfig('tempo',{reps:13}),sessionConfig('tempo',{reps:1.5}),sessionConfig('larsen',{sets:0}),sessionConfig('larsen',{variantPercent:NaN}),sessionConfig('tempo',{variantPercent:101}),sessionConfig('tempo',{variantPercent:49})])assert.throws(()=>configureStrengthSession(block,'bench',undefined,config));
  assert.throws(()=>configureStrengthSession(block,'missing',undefined,sessionConfig()));
  assert.throws(()=>configureStrengthSession(block,'bench','missing',sessionConfig()));
  for(let i=0;i<6;i++)block=configureStrengthSession(block,'bench',undefined,sessionConfig());
  assert.equal(strengthSessionPlans(block.exercises[0]).length,8);
  assert.throws(()=>configureStrengthSession(block,'bench',undefined,sessionConfig()),/Maximum 8/);
});
test('editing a session applies its coefficient to all weeks and retains IDs and other sessions',()=>{
  const block=configureStrengthSession(createStrengthBlock({bench:100},0,{exerciseIds:['bench']}),'bench',undefined,sessionConfig('larsen'));
  const plan=strengthSessionPlans(block.exercises[0]).at(-1);
  const before=block.exercises[0].prescriptions.filter(row=>strengthSessionKey(row)===plan.id);
  const next=configureStrengthSession(block,'bench',plan.id,sessionConfig('larsen',{variantPercent:85,reps:8,sets:4}));
  const rows=next.exercises[0].prescriptions.filter(row=>strengthSessionKey(row)===plan.id);
  assert.deepEqual(rows.map(row=>row.id),before.map(row=>row.id));assert.ok(rows.every(row=>row.variantPercent===85 && row.reps===8 && row.sets===4));
  assert.deepEqual(next.exercises[0].prescriptions.slice(0,8),block.exercises[0].prescriptions.slice(0,8));
  assert.deepEqual(JSON.parse(JSON.stringify(next)),next);
});
test('changing bench target, volume or body weight retains the variant coefficient and all actual performances',()=>{
  const block=configureStrengthSession(createStrengthBlock({bench:100,pullup:45},80,{exerciseIds:['bench','pullup']}),'bench',undefined,sessionConfig('tempo'));
  const row=block.exercises[0].prescriptions.at(-1);row.performances.push({weight:40,reps:6,rpe:7,note:'Tempo',date:'2026-10-01'});
  const next=updateStrengthLoads(block,'bench',110,undefined);
  assert.equal(next.exercises[0].prescriptions.at(-1).variantPercent,67.5);
  assert.deepEqual(next.exercises[0].prescriptions.at(-1).performances,row.performances);
  assert.ok(next.exercises[0].prescriptions.at(-1).weight>row.weight);
  const volume=updateStrengthSets(next,'bench',row.id,6);
  assert.equal(volume.exercises[0].prescriptions.at(-1).variantPercent,67.5);
  const body=updateStrengthLoads(block,'pullup',45,85);assert.equal(body.exercises[0],block.exercises[0]);
});
test('removing a planned session cannot erase legacy actual performances or the last remaining session',()=>{
  const block=configureStrengthSession(createStrengthBlock({bench:100},0,{exerciseIds:['bench']}),'bench',undefined,sessionConfig('tempo'));
  const plans=strengthSessionPlans(block.exercises[0]);
  const removed=removeStrengthSession(block,'bench',plans[2].id);
  assert.deepEqual(removed.exercises[0].prescriptions,block.exercises[0].prescriptions.slice(0,8));
  block.exercises[0].prescriptions.at(-1).performances.push({weight:40,reps:6,rpe:7,note:'Keep',date:'2026-10-01'});
  assert.throws(()=>removeStrengthSession(block,'bench',plans[2].id),/historiques/);
  assert.throws(()=>configureStrengthSession(block,'bench',plans[2].id,sessionConfig('larsen')),/historiques/);
  assert.throws(()=>configureStrengthSession(block,'bench',plans[2].id,sessionConfig('tempo',{reps:8})),/historiques/);
  const one=removeStrengthSession(removed,'bench',plans[0].id);
  assert.throws(()=>removeStrengthSession(one,'bench',plans[1].id),/au moins une/);
});
test('actual session snapshots group classic, Larsen and tempo separately and survive later plan edits',()=>{
  let block=createStrengthBlock({bench:100},0,{exerciseIds:['bench']});
  block=configureStrengthSession(block,'bench',undefined,sessionConfig('larsen'));
  block=configureStrengthSession(block,'bench',undefined,sessionConfig('tempo'));
  const rows=block.exercises[0].prescriptions.filter(row=>row.week===1);
  const completed=Object.fromEntries(rows.map(row=>[row.id,[{weight:row.weight,reps:row.reps,rpe:8}]]));
  const snapshot=strengthSessionExercises(block,completed);
  assert.deepEqual(snapshot.map(ex=>ex.id),['bench','bench-larsen','bench-tempo']);
  assert.equal(snapshot[0].sets.length,2);assert.equal(snapshot[1].sets.length,1);assert.equal(snapshot[2].sets.length,1);
  assert.ok(snapshot[2].name.includes('3-1-1-0'));assert.equal(snapshot[2].sets[0].prescriptionId,rows[3].id);
  completed[rows[3].id][0].weight=999;block.exercises[0].prescriptions.at(-1).weight=999;
  assert.notEqual(snapshot[2].sets[0].weight,999);
});

test('le bloc actuel enregistré est préféré au premier bloc et peut être changé', () => {
  const blocks = [{ version: 1, exercises: [] }, { version: 1, currentRank: 1, exercises: [] }, { version: 1, exercises: [] }];
  assert.equal(getCurrentStrengthBlockIndex([]), -1);
  assert.equal(getCurrentStrengthBlockIndex(blocks), 1);
  assert.equal(nextCurrentStrengthRank(blocks), 2);
  blocks[2] = { ...blocks[2], currentRank: nextCurrentStrengthRank(blocks) };
  assert.equal(getCurrentStrengthBlockIndex(blocks), 2);
  assert.equal(nextCurrentStrengthRank(blocks), 3);
});

test('les anciens blocs sans choix explicite restent accessibles', () => {
  const blocks = [{ version: 1, exercises: [] }, { version: 1, exercises: [] }];
  assert.equal(getCurrentStrengthBlockIndex(blocks), 0);
  assert.equal(nextCurrentStrengthRank(blocks), 1);
  assert.equal(getCurrentStrengthBlockIndex([{ version: 1, currentRank: Number.NaN, exercises: [] }, blocks[1]]), 0);
});

test('tableau de RPE 6 à 10 avec 12 colonnes de répétitions', () => {
  assert.equal(RPE_TABLE.length, 9);
  assert.ok(RPE_TABLE.every(row => row.percentages.length === 12));
  assert.equal(RPE_TABLE.find(row => row.rpe === 7).percentages[4], 78.6);
  assert.equal(RPE_TABLE.find(row => row.rpe === 9).percentages[2], 89.2);
  assert.deepEqual(RPE_TABLE.find(row => row.rpe === 6).percentages.slice(0, 11), RPE_TABLE.find(row => row.rpe === 7).percentages.slice(1));
  assert.equal(RPE_TABLE.find(row => row.rpe === 6).percentages[11], 57.2);
});
test('charges calculées depuis le tableau et arrondies au pas de chaque exercice', () => {
  assert.equal(calculateWeight(100, 5, 7, 2.5), 77.5);
  assert.equal(calculateWeight(100, 3, 9, 2.5), 90);
  assert.equal(calculateWeight(120, 5, 7, 2.5), 95);
  assert.equal(calculateWeight(45, 5, 7, 1.25), 35);
  assert.equal(calculateWeight(37.5, 3, 9, 1.25), 33.75);
  assert.equal(calculateWeight(101.25, 1, 10, 2.5), 102.5);
  assert.equal(calculateWeight(45, 5, 7, 1.25, 80), 18.75);
  assert.equal(calculateWeight(10, 5, 7, 1.25, 80), 0);
  assert.equal(calculateWeight(100, 5, 6, 2.5), 75);
});
test('bloc de 4 semaines : 32 objectifs indépendants, sans fausses performances', () => {
  const targets = { pullup: 45, bench: 100, dips: 37.5, squat: 120 };
  const block = createStrengthBlock(targets, 80);
  assert.equal(block.bodyWeight, 80);
  const rows = block.exercises.flatMap(ex => ex.prescriptions);
  assert.equal(rows.length, 32);
  assert.equal(new Set(rows.map(row => row.id)).size, 32);
  for (const ex of block.exercises) {
    assert.deepEqual(ex.prescriptions.map(row => row.rpe), [7,7,8,8,8.5,8.5,9,9]);
    assert.deepEqual(ex.prescriptions.map(row => row.reps), [5,3,5,3,5,3,5,3]);
    assert.ok(ex.prescriptions.every(row => row.weight % ex.step === 0 && row.performances.length === 0));
  }
  const next = createStrengthBlock({ ...targets, bench: 110 }, 80);
  assert.equal(block.exercises[1].target, 100);
  assert.ok(next.exercises[1].prescriptions[0].weight > block.exercises[1].prescriptions[0].weight);
});
test('modifier un 1RM recalcule uniquement cet exercice et conserve les performances', () => {
  const block = createStrengthBlock({ pullup: 45, bench: 100, dips: 37.5, squat: 120 }, 80);
  const performance = { weight: 20, reps: 5, rpe: 8, note: '', date: '2026-09-23' };
  block.exercises[0].prescriptions[0].performances.push(performance);
  const updated = updateStrengthLoads(block, 'pullup', 50, undefined);
  assert.equal(updated.exercises[0].target, 50);
  assert.ok(updated.exercises[0].prescriptions[0].weight > block.exercises[0].prescriptions[0].weight);
  assert.deepEqual(updated.exercises[0].prescriptions[0].performances, [performance]);
  assert.equal(updated.exercises[1], block.exercises[1]);
  assert.equal(updated.exercises[2], block.exercises[2]);
});
test('modifier le poids du corps recalcule dips et tractions', () => {
  const block = createStrengthBlock({ pullup: 45, bench: 100, dips: 37.5, squat: 120 }, 80);
  const updated = updateStrengthLoads(block, 'pullup', 45, 85);
  assert.equal(updated.bodyWeight, 85);
  assert.ok(updated.exercises[0].prescriptions[0].weight < block.exercises[0].prescriptions[0].weight);
  assert.ok(updated.exercises[2].prescriptions[0].weight < block.exercises[2].prescriptions[0].weight);
  assert.equal(updated.exercises[1], block.exercises[1]);
});
test('refus des objectifs et paramètres invalides', () => {
  for (const target of [0, -1, NaN, Infinity]) assert.throws(() => calculateWeight(target, 5, 7, 2.5));
  assert.throws(() => calculateWeight(100, 13, 7, 2.5));
  assert.throws(() => calculateWeight(100, 5, 4, 2.5));
  assert.throws(() => createStrengthBlock({ pullup: 45, bench: 100, dips: 37.5, squat: 120 }, 0));
});

function assertDistinctWeeks(block) {
  for (const exercise of block.exercises) for (const reps of [3, 5]) {
    const rows = exercise.prescriptions.filter(row => row.reps === reps).sort((a, b) => a.week - b.week);
    rows.forEach((row, index) => {
      assert.ok(row.weight >= 0);
      assert.ok(Math.abs(row.weight / exercise.step - Math.round(row.weight / exercise.step)) < 1e-8);
      if (index) assert.notEqual(row.weight, rows[index - 1].weight, `${exercise.id} ×${reps}, semaine ${row.week}`);
    });
  }
}

test('durée, exercices et RPE personnalisés, y compris un cycle de décharge', () => {
  const weekRpes = [7, 8, 9, 6, 8, 9.5];
  const block = createStrengthBlock({ deadlift: 140, muscleup: 25 }, 75, { exerciseIds: ['deadlift', 'muscleup'], weekRpes });
  assert.deepEqual(block.exercises.map(ex => ex.id), ['deadlift', 'muscleup']);
  assert.deepEqual(getStrengthWeeks(block), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(block.weekRpes, weekRpes);
  assert.ok(block.exercises.every(ex => ex.prescriptions.length === 12));
  assert.equal(block.exercises[0].prescriptions[0].weight, 110);
  assert.equal(block.exercises[1].prescriptions[0].weight, 3.75);
  assertDistinctWeeks(block);
  const legacy = { ...block }; delete legacy.weekRpes;
  assert.deepEqual(getStrengthWeeks(legacy), [1, 2, 3, 4, 5, 6]);
});

test('les doublons sont corrigés dans les deux sens sans changer les autres séries', () => {
  const rising = createStrengthBlock({ bench: 40 }, 0, { exerciseIds: ['bench'], weekRpes: [8, 8.5] });
  assert.deepEqual(rising.exercises[0].prescriptions.filter(row => row.reps === 3).map(row => row.weight), [35, 37.5]);
  const falling = createStrengthBlock({ bench: 40 }, 0, { exerciseIds: ['bench'], weekRpes: [8.5, 8] });
  assert.deepEqual(falling.exercises[0].prescriptions.filter(row => row.reps === 3).map(row => row.weight), [35, 32.5]);
  assertDistinctWeeks(rising); assertDistinctWeeks(falling);
  assert.equal(rising.bodyWeight, undefined);
});

test('RPE identiques et lest nul : pas de doublon consécutif ni de charge négative', () => {
  for (const weekRpes of [Array(24).fill(8), [10, 9, 8, 7, 6.5], [7]]) {
    const block = createStrengthBlock({ muscleup: 0 }, 80, { exerciseIds: ['muscleup'], weekRpes });
    assertDistinctWeeks(block);
    assert.equal(block.exercises[0].prescriptions.length, weekRpes.length * 2);
  }
});

test('recalcul du muscle-up et des anciens blocs : calendrier, identifiants et performances conservés', () => {
  const block = createStrengthBlock({ muscleup: 30, deadlift: 100 }, 80, { exerciseIds: ['muscleup', 'deadlift'], weekRpes: [8, 8, 8, 8, 8] });
  delete block.weekRpes;
  const performance = { weight: 5, reps: 3, rpe: 8, note: 'Test', date: '2026-09-25' };
  block.exercises[0].prescriptions[0].performances.push(performance);
  const original = structuredClone(block);
  const next = updateStrengthLoads(block, 'muscleup', 32.5, 85);
  assertDistinctWeeks(next);
  assert.deepEqual(block, original);
  assert.deepEqual(next.exercises[0].prescriptions.map(row => row.id), block.exercises[0].prescriptions.map(row => row.id));
  assert.deepEqual(next.exercises[0].prescriptions[0].performances, [performance]);
  assert.equal(next.exercises[1], block.exercises[1]);
  assert.deepEqual(getStrengthWeeks(next), [1, 2, 3, 4, 5]);
});

test('validation du calendrier, de la sélection et du poids du corps', () => {
  for (const options of [{ weekRpes: [] }, { weekRpes: Array(25).fill(8) }, { weekRpes: [7.2] }, { exerciseIds: [] }, { exerciseIds: ['bench', 'bench'] }, { exerciseIds: ['unknown'] }]) {
    assert.throws(() => createStrengthBlock({ bench: 100 }, 80, options));
  }
  assert.throws(() => createStrengthBlock({}, 80, { exerciseIds: ['deadlift'] }));
  assert.throws(() => createStrengthBlock({ muscleup: 10 }, 0, { exerciseIds: ['muscleup'] }));
  assert.throws(() => createStrengthBlock({ deadlift: 0 }, 0, { exerciseIds: ['deadlift'] }));
});

test('trois séries par défaut, cinq séries au bench abaissent la charge sans modifier le RPE', () => {
  const block = createStrengthBlock({ bench: 110, squat: 120 }, 0, { exerciseIds: ['bench', 'squat'], setsByExercise: { bench: 5 } });
  assert.equal(block.exercises[0].prescriptions[0].sets, 5);
  assert.equal(block.exercises[0].prescriptions[0].weight, 85);
  assert.equal(block.exercises[0].prescriptions[0].rpe, 7);
  assert.equal(block.exercises[1].prescriptions[0].sets, 3);
  assert.equal(block.exercises[1].prescriptions[0].weight, 95);
  assert.equal(calculateWeight(100, 5, 7, 2.5, 0, 1), 77.5);
  assert.equal(calculateWeight(100, 5, 7, 2.5, 0, 2), 77.5);
  assert.equal(calculateWeight(100, 5, 7, 2.5, 0, 5, 0), 77.5);
});

test('modifier les séries recalcule la prescription et conserve les autres charges et performances', () => {
  const block = createStrengthBlock({ bench: 100, dips: 45 }, 80, { exerciseIds: ['bench', 'dips'] });
  const performance = { weight: 77.5, reps: 5, rpe: 8, note: 'Test', date: '2026-10-05' };
  block.exercises[0].prescriptions[0].performances.push(performance);
  block.exercises[0].prescriptions[1].weight = 82.5;
  const original = structuredClone(block);
  const next = updateStrengthSets(block, 'bench', block.exercises[0].prescriptions[0].id, 5);
  assert.equal(next.exercises[0].prescriptions[0].weight, 77.5);
  assert.deepEqual(next.exercises[0].prescriptions[0].performances, [performance]);
  assert.deepEqual(next.exercises[0].prescriptions.slice(1), block.exercises[0].prescriptions.slice(1));
  assert.equal(next.exercises[1], block.exercises[1]);
  assert.deepEqual(block, original);
  const restored = updateStrengthSets(next, 'bench', next.exercises[0].prescriptions[0].id, 3);
  assert.equal(restored.exercises[0].prescriptions[0].weight, 77.5);
  // Loaded JSON keeps the new volume metadata across save/reload.
  assert.deepEqual(JSON.parse(JSON.stringify(next)), next);
});

test('la réduction du volume porte sur le poids total des mouvements lestés', () => {
  assert.equal(calculateWeight(45, 5, 7, 1.25, 80, 5), 16.25);
  assert.equal(calculateWeight(0, 5, 7, 1.25, 80, 10), 0);
  const block = createStrengthBlock({ dips: 45 }, 80, { exerciseIds: ['dips'], setsByExercise: { dips: 5 } });
  const updated = updateStrengthLoads(block, 'dips', 45, undefined, 0.5);
  assert.equal(updated.exercises[0].setReductionPercent, 0.5);
  assert.ok(updated.exercises[0].prescriptions[0].weight > block.exercises[0].prescriptions[0].weight);
});

test('les anciens blocs gardent leurs charges et utilisent trois séries', () => {
  const block = createStrengthBlock({ bench: 100 }, 0, { exerciseIds: ['bench'] });
  delete block.exercises[0].setReductionPercent;
  block.exercises[0].prescriptions.forEach(row => delete row.sets);
  const recalculated = updateStrengthLoads(block, 'bench', 100, undefined);
  assert.deepEqual(recalculated.exercises[0].prescriptions.map(row => row.weight), block.exercises[0].prescriptions.map(row => row.weight));
  const updated = updateStrengthSets(block, 'bench', block.exercises[0].prescriptions[0].id, 5);
  assert.equal(updated.exercises[0].prescriptions[0].weight, 77.5);
});

test('validation des séries et de la réduction', () => {
  for (const sets of [0, -1, 1.5, 11, NaN, Infinity]) {
    assert.throws(() => createStrengthBlock({ bench: 100 }, 0, { exerciseIds: ['bench'], setsByExercise: { bench: sets } }));
  }
  for (const percent of [-1, 5.1, NaN, Infinity]) assert.throws(() => calculateWeight(100, 5, 7, 2.5, 0, 5, percent));
});

test('avec plus de trois séries, les arrondis ne réaugmentent pas la charge pour différencier les semaines', () => {
  const block = createStrengthBlock({ bench: 40 }, 0, { exerciseIds: ['bench'], weekRpes: [8, 8], setsByExercise: { bench: 5 } });
  assert.equal(block.exercises[0].prescriptions[0].weight, block.exercises[0].prescriptions[2].weight);
  const row = block.exercises[0].prescriptions[2];
  let previous = Infinity;
  for (let sets = 3; sets <= 10; sets++) {
    const next = updateStrengthSets(block, 'bench', row.id, sets);
    const weight = next.exercises[0].prescriptions[2].weight;
    assert.ok(weight <= previous, `Increasing to ${sets} sets must not increase the weight`);
    previous = weight;
  }
});

test('recalculer les charges conserve les nombres de séries personnalisés de toutes les semaines', () => {
  let block = createStrengthBlock({ bench: 100, pullup: 45, dips: 40 }, 80, { exerciseIds: ['bench', 'pullup', 'dips'] });
  for (const exercise of block.exercises) {
    exercise.prescriptions.forEach((row, index) => { row.sets = [5, 2, 7, 4][index % 4]; });
    exercise.prescriptions[0].performances.push({ weight: 20, reps: 5, rpe: 8, note: 'Conserver', date: '2026-10-05' });
  }
  const original = structuredClone(block);
  for (const [exerciseId, target, bodyWeight, reduction] of [
    ['bench', 110, undefined, 2.5],
    ['pullup', 50, 85, 1],
    ['dips', 40, undefined, 3],
  ]) {
    block = updateStrengthLoads(block, exerciseId, target, bodyWeight, reduction);
    for (const [exerciseIndex, exercise] of block.exercises.entries()) {
      assert.deepEqual(exercise.prescriptions.map(({ weight, ...row }) => row), original.exercises[exerciseIndex].prescriptions.map(({ weight, ...row }) => row));
    }
  }
  assert.notEqual(block.exercises[0].prescriptions[0].weight, original.exercises[0].prescriptions[0].weight);
});

test('la création initialise séparément les séries en ×3 et ×5 pour chaque exercice et semaine', () => {
  const block = createStrengthBlock({ bench: 100, dips: 45 }, 80, {
    exerciseIds: ['bench', 'dips'], weekRpes: [7, 8, 9],
    setsByExercise: { bench: { 3: 7, 5: 5 }, dips: { 3: 2, 5: 4 } },
  });
  for (const exercise of block.exercises) for (const row of exercise.prescriptions) {
    const expected = exercise.id === 'bench' ? (row.reps === 3 ? 7 : 5) : (row.reps === 3 ? 2 : 4);
    assert.equal(row.sets, expected);
    assert.equal(row.weight, calculateWeight(exercise.target, row.reps, row.rpe, exercise.step, exercise.weighted ? 80 : 0, expected));
  }
  const bench = block.exercises[0];
  const edited = updateStrengthSets(block, 'bench', bench.prescriptions[0].id, 6);
  assert.equal(edited.exercises[0].prescriptions[0].sets, 6);
  assert.deepEqual(edited.exercises[0].prescriptions.slice(1), bench.prescriptions.slice(1));
  const recalculated = updateStrengthLoads(edited, 'bench', 110, undefined);
  assert.deepEqual(recalculated.exercises[0].prescriptions.map(row => row.sets), [6, 7, 5, 7, 5, 7]);
  assert.deepEqual(JSON.parse(JSON.stringify(recalculated)), recalculated);
});

test('la configuration partielle garde trois séries pour le format manquant et valide chaque format', () => {
  const block = createStrengthBlock({ bench: 100 }, 0, { exerciseIds: ['bench'], setsByExercise: { bench: { 3: 7 } } });
  assert.deepEqual(block.exercises[0].prescriptions.map(row => row.sets), [3, 7, 3, 7, 3, 7, 3, 7]);
  for (const reps of [3, 5]) for (const invalid of [0, 11, 1.5, NaN, Infinity]) {
    assert.throws(() => createStrengthBlock({ bench: 100 }, 0, { exerciseIds: ['bench'], setsByExercise: { bench: { [reps]: invalid } } }));
  }
});

test('réduction à zéro : mêmes charges que le calcul historique, quel que soit le nombre de séries', () => {
  const targets = { bench: 95, squat: 120, pullup: 45, dips: 37.5, deadlift: 140, muscleup: 15 };
  const exerciseIds = Object.keys(targets);
  for (const weekRpes of [[8, 7, 8, 8.5, 9], [9, 8.5, 8, 7], Array(24).fill(8)]) {
    const baseline = createStrengthBlock(targets, 80, { exerciseIds, weekRpes });
    for (let sets = 1; sets <= 10; sets++) {
      const next = createStrengthBlock(targets, 80, { exerciseIds, weekRpes, setReductionPercent: 0, setsByExercise: Object.fromEntries(exerciseIds.map(id => [id, { 3: sets, 5: 11 - sets }])) });
      assert.deepEqual(next.exercises.map(ex => ex.prescriptions.map(row => row.weight)), baseline.exercises.map(ex => ex.prescriptions.map(row => row.weight)), `0% reduction, ${sets} sets of 3 reps`);
    }
    // Changing set counts between weeks must also leave the old rounding intact.
    for (const exercise of baseline.exercises) {
      const mixed = { ...exercise, setReductionPercent: 0, prescriptions: exercise.prescriptions.map((row, index) => ({ ...row, sets: index % 10 + 1 })) };
      assert.deepEqual(planStrengthLoads(mixed, 80).map(row => row.weight), exercise.prescriptions.map(row => row.weight));
    }
  }
});

test('réduction à zéro au bench : les arrondis retrouvent 82,5 kg en ×5 et 87,5 kg en ×3', () => {
  const block = createStrengthBlock({ bench: 95 }, 0, { exerciseIds: ['bench'], weekRpes: [8, 7, 8, 8.5, 9], setsByExercise: { bench: 4 } });
  const next = updateStrengthLoads(block, 'bench', 95, undefined, 0);
  assert.deepEqual(next.exercises[0].prescriptions.filter(row => row.week === 5).map(row => row.weight), [82.5, 87.5]);
  assert.ok(next.exercises[0].prescriptions.every(row => row.sets === 4));
});

test('la réduction par défaut est de 1 % par série supplémentaire et les réglages explicites sont conservés', () => {
  assert.equal(strengthVolumeFactor(3), 1);
  assert.equal(strengthVolumeFactor(4), 0.99);
  assert.equal(strengthVolumeFactor(5), 0.98);
  const options = { exerciseIds: ['bench'], setsByExercise: { bench: 5 } };
  const block = createStrengthBlock({ bench: 110 }, 0, options);
  assert.equal(block.exercises[0].setReductionPercent, 1);
  for (const percent of [0, 2.5]) {
    const custom = createStrengthBlock({ bench: 110 }, 0, { ...options, setReductionPercent: percent });
    assert.equal(updateStrengthLoads(custom, 'bench', 120, undefined).exercises[0].setReductionPercent, percent);
  }
});

test('modifier un bloc conserve les réglages, les charges libres et les anciennes performances', async () => {
  const { reviseStrengthBlock, blockSessionSettings } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
  const original = createStrengthBlock({bench:100,squat:120},0,{exerciseIds:['bench','squat'],setReductionPercent:0});
  original.currentRank = 7;
  const bench = original.exercises[0];
  bench.prescriptions[2].sets = 6;
  bench.prescriptions[2].weight = 71;
  const perf = {weight:70,reps:5,date:'2026-10-05',note:'',rpe:8};
  bench.prescriptions[2].performances.push(perf);
  bench.prescriptions.at(-1).performances.push(perf);
  original.exercises[1].prescriptions[0].performances.push(perf);
  const draft = createStrengthBlock({bench:100,dips:30},80,{exerciseIds:['bench','dips'],weekRpes:[7,8,6],sessionsByExercise:{bench:blockSessionSettings(bench)}});
  const result = reviseStrengthBlock(original,draft);
  assert.equal(result.currentRank,7);
  assert.equal(result.exercises[0].setReductionPercent,0);
  const row = result.exercises[0].prescriptions[2];
  assert.equal(row.id,bench.prescriptions[2].id);
  assert.equal(row.sets,6);
  assert.equal(row.weight,71);
  assert.deepEqual(row.performances,[perf]);
  assert.equal(result.archivedExercises.length,2);
  assert.equal(reviseStrengthBlock(result,draft).archivedExercises.length,2);
  assert.equal(original.exercises[0].prescriptions.length,8);
});
