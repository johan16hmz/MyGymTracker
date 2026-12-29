import type { Workout, Exercise } from './types';
import type { StrengthBlock } from './strength';
import { getCurrentStrengthBlockIndex, strengthSessionPlans, strengthSessionKey, getStrengthWeeks } from './strength';

export const normalizeLift = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases: Record<string,string[]> = {
  deadlift: ['deadlift','dead lift','souleve de terre','sdt','souleve de terre classique','conventional deadlift','souleve de terre barre'],
  squat: ['squat','back squat','squat barre','squat arriere','barbell squat'],
  bench: ['bench','bench classique','bench press','developpe couche','developpe couche barre','dc','barbell bench press'],
  'bench-larsen': ['bench larsen','larsen','larsen press','larsen bench press','developpe couche larsen'],
  'bench-tempo': ['bench tempo','bench tempo 3 1 1 0','developpe couche tempo','tempo bench press'],
  pullup: ['traction','tractions','tractions lestees','traction lestee','pull ups','pull up','pullups','pullup','weighted pull ups','weighted pull up'],
  dips: ['dips','dip','dips lestes','weighted dips'],
  muscleup: ['muscle up','muscle ups','muscleup','muscle ups lestes','muscle up leste'],
};
export function liftId(name:string) {
  const key = normalizeLift(name).replace(/ (?:lest ajoute )?force s ?\d+(?: a ajuster selon le bloc)?$/, '');
  return Object.keys(aliases).find(id => aliases[id].includes(key));
}

export function currentPlan(workouts:Workout[]) {
  const records = workouts.flatMap(workout => {
    const block = workout.exercises.find(ex=>ex.strengthBlock)?.strengthBlock;
    return block ? [{workout,block}] : [];
  });
  return records[getCurrentStrengthBlockIndex(records.map(record=>record.block))] as typeof records[number] | undefined;
}

export function choices(block: StrengthBlock, week:number) {
  return block.exercises.flatMap(ex => strengthSessionPlans(ex).flatMap(plan => {
    const row = ex.prescriptions.find(item=>item.week===week && strengthSessionKey(item)===plan.id);
    return row ? [{slotId:plan.row.id, movement:plan.movement, index:plan.index, row}] : [];
  }));
}

export function matchLink(block:StrengthBlock, workout:Workout, exercise:Exercise) {
  return block.workoutLinks?.links.find(link=>link.workoutId===workout.id && link.exerciseId===exercise.id &&
    link.variantId===(exercise.activeVariantId ?? exercise.id) && (link.name===normalizeLift(exercise.name) ||
    (liftId(link.name) && liftId(link.name)===liftId(exercise.name))));
}

export function workoutWeek(block:StrengthBlock, id:string) {
  const links = block.workoutLinks;
  return Math.min(links?.weeksByWorkout?.[id] ?? links?.week ?? 1,getStrengthWeeks(block).length);
}

export function linkedWorkout(model:Workout, block?:StrengthBlock): Workout {
  if (!block?.workoutLinks?.links.some(link=>link.workoutId===model.id)) return model;
  const slots = choices(block, workoutWeek(block,model.id));
  const exercises = model.exercises.map(ex=>{
    const link = matchLink(block,model,ex);
    const slot = link && slots.find(slot=>slot.slotId===link.slotId && slot.movement.id===link.movementId);
    const row = slot?.row;
    if (!row) return ex;
    return {...ex, name:slot.movement.id==='bench-tempo' ? slot.movement.name : ex.name, sets:Array.from({length:row.sets ?? 3},(_,i)=>({
      id:ex.id+'-'+row.id+'-'+i, weight:row.weight, reps:row.reps,
    }))};
  });
  return exercises.some((ex,i)=>ex!==model.exercises[i]) ? {...model,exercises} : model;
}
