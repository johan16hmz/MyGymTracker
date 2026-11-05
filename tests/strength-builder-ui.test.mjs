// Render actual creation components; no browser automation, account or writes.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const encode=code=>`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const i18n=encode("export const t=x=>x;export const locale=()=> 'fr-FR';export const useLanguage=()=> 'fr';export const useWeightUnit=()=> 'kg';");
const empty=name=>encode(`export const ${name}=()=>null;`);
const cache=new Map();
function compile(file){
  if(cache.has(file))return cache.get(file);
  let code=ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText.replace(/import ['"][^'"]+\.css['"];?/g,'');
  const replacements={
    '../i18n':i18n,
    '../strengthService':encode('export const getStrengthBlock=w=>w.exercises.find(e=>e.strengthBlock)?.strengthBlock;export const saveStrengthBlock=()=>{throw Error("No writes in render tests")};'),
    '../trainingSessions':encode('export const trainingSessions=()=>[];'),
    '../statistics':encode('export const strengthLogs=()=>[];'),
    './StrengthTestedMaxes':empty('StrengthTestedMaxes'),'./TrainingHistory':empty('TrainingHistory'),
    './PageHeading':empty('PageHeading'),'./Icon':empty('Icon'),'./DecimalInput':empty('DecimalInput'),
    './NutritionModal':empty('NutritionModal'),'./StrengthWeightInput':empty('StrengthWeightInput'),
  };
  code=code.replace(/from ['"]([^'"]+)['"]/g,(_whole,specifier)=>{
    let url=replacements[specifier];
    if(!url){
      if(!specifier.startsWith('.'))url=pathToFileURL(require.resolve(specifier)).href;
      else if(specifier==='../strength')url=compile('../src/strength.ts');
      else if(specifier==='../weightUnits')url=compile('../src/weightUnits.ts');
      else if(specifier==='./StrengthSessions')url=compile('../src/components/StrengthSessions.tsx');
      else if(specifier==='./StrengthBlockSessionPicker')url=compile('../src/components/StrengthBlockSessionPicker.tsx');
      else throw Error(`Unhandled import ${specifier} in ${file}`);
    }
    return `from ${JSON.stringify(url)}`;
  });
  const url=encode(code);cache.set(file,url);return url;
}
const {Strength}=await import(compile('../src/components/Strength.tsx'));
const {StrengthBlockSessionPicker}=await import(compile('../src/components/StrengthBlockSessionPicker.tsx'));
const {StrengthSessions}=await import(compile('../src/components/StrengthSessions.tsx'));
const {createStrengthBlock}=await import(compile('../src/strength.ts'));
test('a saved tempo block visibly exposes coefficient editing and Apply to block even with legacy performances',()=>{
  const block=createStrengthBlock({bench:100},0,{exerciseIds:['bench'],sessionsByExercise:{bench:[{variant:'tempo',reps:6,sets:3,variantPercent:67.5}]}});
  block.exercises[0].prescriptions[0].performances.push({weight:40,reps:6,rpe:8,date:'2026-11-03',note:''});
  const html=renderToStaticMarkup(createElement(StrengthSessions,{block,exercise:block.exercises[0],disabled:false,onSave:async()=>true}));
  assert.match(html,/Coefficient de charge \(%\)/);assert.match(html,/Appliquer au bloc/);assert.match(html,/>Modifier<|>Modifier<\/button>/);
  assert.match(html,/force-coefficient-editor/);assert.doesNotMatch(html,/<fieldset disabled/);
  assert.match(html,/<details class="force-session-manager"/);
  assert.match(html,/<summary class="force-session-summary">/);
  assert.doesNotMatch(html,/<details[^>]*class="force-session-manager"[^>]*\sopen(?:[\s=>])/);
});
test('actual block creation renders per-exercise frequency, sets, reps and bench variant selectors instead of fixed x3/x5 fields',()=>{
  const html=renderToStaticMarkup(createElement(Strength,{userId:'render-only',workouts:[],onSaved(){},onPendingChange(){}}));
  assert.match(html,/Séances par semaine/);assert.match(html,/Répétitions par série/);
  assert.match(html,/Bench classique/);assert.match(html,/Bench Larsen/);assert.match(html,/Bench tempo · 3-1-1-0/);
  assert.doesNotMatch(html,/Séries en ×3|Séries en ×5/);
});
test('three configured bench sessions render separate cards and non-bench exercises never offer bench variants',()=>{
  const sessions=[{variant:'standard',reps:5,sets:3,variantPercent:100},{variant:'larsen',reps:6,sets:4,variantPercent:80},{variant:'tempo',reps:8,sets:3,variantPercent:67.5}];
  const html=renderToStaticMarkup(createElement(StrengthBlockSessionPicker,{exerciseId:'bench',name:'Bench',sessions,onChange(){}}));
  assert.equal((html.match(/class="force-block-session-card"/g)??[]).length,3);
  assert.match(html,/67,5/);assert.match(html,/Séance.*3/);
  const squat=renderToStaticMarkup(createElement(StrengthBlockSessionPicker,{exerciseId:'squat',name:'Squat',sessions:[sessions[0]],onChange(){}}));
  assert.doesNotMatch(squat,/Variante du bench|Larsen|tempo/);
});
