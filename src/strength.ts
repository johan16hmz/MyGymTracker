import type { TrainingSession } from './types';

export const RPE_TABLE = [
  { rpe: 10, percentages: [100,95.5,92.2,89.2,86.3,83.7,81.1,78.6,76.2,73.9,70.7,68] },
  { rpe: 9.5, percentages: [97.8,93.9,90.7,87.8,85,82.4,79.9,77.4,75.1,72.3,69.4,66.7] },
  { rpe: 9, percentages: [95.5,92.2,89.2,86.3,83.7,81.1,78.6,76.2,73.9,70.7,68,65.3] },
  { rpe: 8.5, percentages: [93.9,90.7,87.8,85,82.4,79.9,77.4,75.1,72.3,69.4,66.7,64] },
  { rpe: 8, percentages: [92.2,89.2,86.3,83.7,81.1,78.6,76.2,73.9,70.7,68,65.3,62.6] },
  { rpe: 7.5, percentages: [90.7,87.8,85,82.4,79.9,77.4,75.1,72.3,69.4,66.7,64,61.3] },
  { rpe: 7, percentages: [89.2,86.3,83.7,81.1,78.6,76.2,73.9,70.7,68,65.3,62.6,59.9] },
  { rpe: 6.5, percentages: [87.8,85,82.4,79.9,77.4,75.1,72.3,69.4,66.7,64,61.3,58.6] },
  // RPE 6 follows the existing chart's one-repetition shift; 12 reps extrapolates the final step.
  { rpe: 6, percentages: [86.3,83.7,81.1,78.6,76.2,73.9,70.7,68,65.3,62.6,59.9,57.2] },
];

export const STRENGTH_EXERCISES = [
  { id: 'pullup', name: 'Tractions', target: 45, step: 1.25, weighted: true },
  { id: 'bench', name: 'Bench', target: 100, step: 2.5, weighted: false },
  { id: 'dips', name: 'Dips', target: 37.5, step: 1.25, weighted: true },
  { id: 'squat', name: 'Squat', target: 120, step: 2.5, weighted: false },
  { id: 'deadlift', name: 'Soulevé de terre', target: 140, step: 2.5, weighted: false },
  { id: 'muscleup', name: 'Muscle-up', target: 15, step: 1.25, weighted: true },
] as const;
export type StrengthExerciseId = typeof STRENGTH_EXERCISES[number]['id'];
export const DEFAULT_STRENGTH_EXERCISES: StrengthExerciseId[] = ['pullup', 'bench', 'dips', 'squat'];
export const MAX_BLOCK_WEEKS = 24;
export const WEEK_RPES = [7, 8, 8.5, 9];
export const DEFAULT_STRENGTH_SETS = 3;
export const MAX_STRENGTH_SETS = 10;
export const MAX_STRENGTH_SESSIONS = 8;
// Starting heuristics, not validated individual conversion ratios. Midpoints of
// the guide's indicative ranges (75–85 Larsen; 60–75 slow tempo), applied to the
// unrounded RPE bench load. Never treat these as measured variant 1RMs.
export const BENCH_VARIANTS = [
  { id: 'standard', name: 'Bench classique', percent: 100 },
  { id: 'larsen', name: 'Bench Larsen', percent: (75 + 85) / 2 },
  { id: 'tempo', name: 'Bench tempo · 3-1-1-0', percent: (60 + 75) / 2 },
] as const;
export type BenchVariant = typeof BENCH_VARIANTS[number]['id'];
export interface StrengthSessionConfig { variant: BenchVariant; reps: number; sets: number; variantPercent: number }

export function defaultStrengthSessions(): StrengthSessionConfig[] {
  return [5,3].map(reps=>({variant:'standard',reps,sets:3,variantPercent:100}));
}

export function resizeStrengthSessions(sessions: StrengthSessionConfig[], count: number): StrengthSessionConfig[] {
  if (!Number.isInteger(count) || count<1 || count>MAX_STRENGTH_SESSIONS) throw new Error('Choisis de 1 à 8 séances par exercice.');
  return Array.from({length:count},(_,index)=>sessions[index]?{...sessions[index]}:{variant:'standard',reps:index===0?5:index===1?3:6,sets:3,variantPercent:100});
}
export const DEFAULT_SET_REDUCTION_PERCENT = 1;
export type StrengthSetsByReps = Partial<Record<3 | 5, number>>;
export const formatNumber = (value: number) => value.toLocaleString('fr-FR');

export function strengthVolumeFactor(sets = DEFAULT_STRENGTH_SETS, reductionPercent = DEFAULT_SET_REDUCTION_PERCENT) {
  if (!Number.isInteger(sets) || sets < 1 || sets > MAX_STRENGTH_SETS || !Number.isFinite(reductionPercent) || reductionPercent < 0 || reductionPercent > 5) {
    throw new Error('Choisis de 1 à 10 séries et une réduction de 0 à 5 %.');
  }
  // Configurable planning heuristic relative to the user's usual three sets.
  // Fewer sets do not automatically increase the load or change the target RPE.
  return 1 - Math.max(0, sets - DEFAULT_STRENGTH_SETS) * reductionPercent / 100;
}

export function calculateWeight(target: number, reps: number, rpe: number, step: number, bodyWeight = 0, sets = DEFAULT_STRENGTH_SETS, reductionPercent = DEFAULT_SET_REDUCTION_PERCENT) {
  const volumeFactor = strengthVolumeFactor(sets, reductionPercent);
  const percentage = RPE_TABLE.find(row => row.rpe === rpe)?.percentages[reps - 1];
  if (!Number.isFinite(target) || target < 0 || (target === 0 && bodyWeight === 0) || !Number.isInteger(reps) || !percentage || !Number.isFinite(step) || step <= 0 || !Number.isFinite(bodyWeight) || bodyWeight < 0) {
    throw new Error('Paramètres de calcul invalides.');
  }
  // For weighted bodyweight exercises, the percentage applies to the total load.
  // Only the external load is prescribed; it cannot be negative.
  return Math.max(0, Math.round(((target + bodyWeight) * percentage / 100 * volumeFactor - bodyWeight) / step) * step);
}

export interface StrengthPerformance {
  bodyWeightKg?: number;
  weight: number;
  reps: number;
  rpe: number;
  note: string;
  date: string;
}
export interface StrengthPrescription {
  sessionId?: string;
  variant?: BenchVariant;
  variantPercent?: number;
  sets?: number; // Legacy prescriptions use three working sets.
  id: string;
  week: number;
  reps: number;
  rpe: number;
  weight: number;
  performances: StrengthPerformance[];
}
export interface StrengthExercise {
  setReductionPercent?: number;
  id: string;
  name: string;
  target: number;
  step: number;
  weighted: boolean;
  prescriptions: StrengthPrescription[];
}
export interface StrengthBlock {
  workoutLinks?: { week: number; weeksByWorkout?: Record<string,number>; links: { workoutId: string; exerciseId: string; variantId?: string; name: string; movementId: string; slotId: string }[] };
  archivedExercises?: StrengthExercise[];
  version: 1;
  bodyWeight?: number;
  weekRpes?: number[];
  currentRank?: number;
  exercises: StrengthExercise[];
}

export function strengthSessionKey(row: StrengthPrescription): string {
  return row.sessionId ?? `legacy:${row.reps}`;
}

export function blockSessionSettings(exercise: StrengthExercise): StrengthSessionConfig[] {
  return strengthSessionPlans(exercise).map(({row}) => ({
    variant: row.variant ?? 'standard', variantPercent: strengthVariantPercent(exercise, row),
    reps: row.reps, sets: row.sets ?? DEFAULT_STRENGTH_SETS,
  }));
}

// The builder edits recurring sessions by position. Keep the identity of each
// retained week and slot, including overrides that differ from week one.
export function reviseStrengthBlock(original: StrengthBlock, draft: StrengthBlock): StrengthBlock {
  const retained = new Set<string>();
  const exercises = draft.exercises.map(ex => {
    const old = original.exercises.find(item => item.id === ex.id);
    if (!old) return ex;
    const plans = strengthSessionPlans(old);
    const slots = strengthSessionPlans(ex);
    const unchanged = new Map<string, number>();
    const prescriptions = ex.prescriptions.map(row => {
      const slot = slots.findIndex(item => item.id === strengthSessionKey(row));
      const plan = plans[slot];
      if (!plan) return row;
      const prior = old.prescriptions.find(item => item.week === row.week && strengthSessionKey(item) === plan.id);
      const sessionId = plan.id;
      if (!prior) return {...row, sessionId};
      const sets = row.sets === (plan.row.sets ?? DEFAULT_STRENGTH_SETS) ? prior.sets : row.sets;
      const sameMovement = (prior.variant ?? 'standard') === row.variant;
      if (!sameMovement) return {...row, sets, sessionId};
      retained.add(prior.id);
      if (old.target === ex.target && (!ex.weighted || original.bodyWeight === draft.bodyWeight)
        && prior.rpe === row.rpe && prior.reps === row.reps && prior.sets === sets
        && strengthVariantPercent(old, prior) === row.variantPercent) unchanged.set(prior.id, prior.weight);
      return {...row, sets, sessionId, id: prior.id, performances: prior.performances};
    });
    const next = {...old, ...ex, setReductionPercent: old.setReductionPercent, prescriptions};
    return {...next, prescriptions: planStrengthLoads(next, draft.bodyWeight).map(row =>
      ({...row, weight: unchanged.get(row.id) ?? row.weight}))};
  });
  const archivedExercises = [...original.archivedExercises ?? []];
  for (const ex of original.exercises) {
    const prescriptions = ex.prescriptions.filter(row => !retained.has(row.id) && row.performances.length);
    if (prescriptions.length) archivedExercises.push({...ex, prescriptions});
  }
  const ids = new Set(exercises.flatMap(ex=>strengthSessionPlans(ex).map(plan=>plan.row.id)));
  const workoutLinks = original.workoutLinks && {
    ...original.workoutLinks,
    week: Math.min(original.workoutLinks.week,getStrengthWeeks(draft).length),
    links: original.workoutLinks.links.filter(link=>ids.has(link.slotId)),
  };
  return {...original, ...draft, exercises, archivedExercises, workoutLinks};
}

export function strengthVariantPercent(exercise: StrengthExercise, row: Pick<StrengthPrescription, 'variant' | 'variantPercent'>): number {
  const variant = row.variant ?? 'standard';
  const definition = BENCH_VARIANTS.find(item => item.id === variant);
  if (!definition || (variant !== 'standard' && exercise.id !== 'bench')) throw new Error('Les variantes Larsen et tempo sont réservées au bench.');
  const percent = variant === 'standard' ? 100 : row.variantPercent ?? definition.percent;
  if (!Number.isFinite(percent) || percent < 50 || percent > 100) throw new Error('Choisis un coefficient de charge entre 50 et 100 %.');
  return percent;
}

export function strengthMovement(exercise: StrengthExercise, row: Pick<StrengthPrescription, 'variant'>) {
  const variant = row.variant ?? 'standard';
  return variant === 'standard' ? { id: exercise.id, name: exercise.name, weighted: exercise.weighted } : {
    id: `${exercise.id}-${variant}`, name: BENCH_VARIANTS.find(item => item.id === variant)!.name, weighted: false,
  };
}

export function strengthSessionPlans(exercise: StrengthExercise) {
  const plans = new Map<string, StrengthPrescription>();
  for (const row of exercise.prescriptions) if (!plans.has(strengthSessionKey(row))) plans.set(strengthSessionKey(row), row);
  return [...plans.entries()].map(([id, row], index) => ({ id, index: index + 1, row, movement: strengthMovement(exercise, row), hasLegacyPerformances: exercise.prescriptions.some(item => strengthSessionKey(item) === id && item.performances.length > 0) }));
}

export function strengthPrescriptionPercentage(exercise: StrengthExercise, row: StrengthPrescription): number {
  const percentage = RPE_TABLE.find(item => item.rpe === row.rpe)?.percentages[row.reps - 1];
  if (!percentage) throw new Error('Paramètres de calcul invalides.');
  return percentage * strengthVolumeFactor(row.sets, exercise.setReductionPercent) * strengthVariantPercent(exercise, row) / 100;
}

// Snapshot performed sets under the movement actually used, not the base bench.
// Stable movement IDs keep Larsen/tempo charts and records separate, even after
// the programme is edited or removed. The prescription ID still links the set.
export function strengthSessionExercises(block: StrengthBlock, completed: Record<string, TrainingSession['exercises'][number]['sets']>): TrainingSession['exercises'] {
  const movements = new Map<string, TrainingSession['exercises'][number]>();
  for (const exercise of block.exercises) for (const row of exercise.prescriptions) {
    const sets = completed[row.id];
    if (!sets?.length) continue;
    const movement = strengthMovement(exercise, row);
    const snapshot = movements.get(movement.id) ?? { ...movement, sets: [] };
    snapshot.sets.push(...sets.map(set => ({ ...set, prescriptionId: row.id })));
    movements.set(movement.id, snapshot);
  }
  return [...movements.values()];
}

export function configureStrengthSession(block: StrengthBlock, exerciseId: string, sessionId: string | undefined, config: StrengthSessionConfig): StrengthBlock {
  const exercise = block.exercises.find(item => item.id === exerciseId);
  if (!exercise) throw new Error('Exercice introuvable dans ce bloc.');
  const plans = strengthSessionPlans(exercise);
  const existing = plans.find(plan => plan.id === sessionId);
  if (sessionId && !existing) throw new Error('Séance introuvable dans ce bloc.');
  if (!sessionId && plans.length >= MAX_STRENGTH_SESSIONS) throw new Error('Maximum 8 séances par exercice et par semaine.');
  if (!Number.isInteger(config.reps) || config.reps < 1 || config.reps > 12) throw new Error('Choisis de 1 à 12 répétitions.');
  strengthVolumeFactor(config.sets);
  strengthVariantPercent(exercise, { variant: config.variant, variantPercent: config.variantPercent });
  if (existing?.hasLegacyPerformances && ((existing.row.variant ?? 'standard') !== config.variant || existing.row.reps !== config.reps)) throw new Error('Conserve la variante et les répétitions de cette séance : elle contient des performances historiques.');
  const key = sessionId ?? crypto.randomUUID();
  const metadata = { sessionId: key, variant: config.variant, variantPercent: config.variant === 'standard' ? 100 : config.variantPercent, reps: config.reps, sets: config.sets };
  const weeks = getStrengthWeeks(block);
  if (!weeks.length) throw new Error('Le bloc doit contenir au moins une semaine.');
  const rows = existing ? exercise.prescriptions.map(row => strengthSessionKey(row) === key ? { ...row, ...metadata } : row) : [...exercise.prescriptions, ...weeks.map(week => ({
    ...metadata, id: crypto.randomUUID(), week, rpe: exercise.prescriptions.find(row => row.week === week)?.rpe ?? block.weekRpes?.[week - 1] ?? 8, weight: 0, performances: [],
  }))];
  const next = { ...exercise, prescriptions: rows };
  const planned = new Map(planStrengthLoads(next, block.bodyWeight ?? 0).map(row => [row.id, row]));
  return { ...block, exercises: block.exercises.map(item => item.id !== exerciseId ? item : { ...next, prescriptions: rows.map(row => strengthSessionKey(row) === key ? planned.get(row.id)! : row) }) };
}

export function removeStrengthSession(block: StrengthBlock, exerciseId: string, sessionId: string): StrengthBlock {
  const exercise = block.exercises.find(item => item.id === exerciseId);
  if (!exercise) throw new Error('Exercice introuvable dans ce bloc.');
  const plans = strengthSessionPlans(exercise);
  const plan = plans.find(item => item.id === sessionId);
  if (!plan) throw new Error('Séance introuvable dans ce bloc.');
  if (plans.length <= 1) throw new Error('Conserve au moins une séance pour cet exercice.');
  if (plan.hasLegacyPerformances) throw new Error('Cette séance contient des performances historiques et ne peut pas être supprimée.');
  return { ...block, exercises: block.exercises.map(item => item.id === exerciseId ? { ...item, prescriptions: item.prescriptions.filter(row => strengthSessionKey(row) !== sessionId) } : item) };
}

export function updateStrengthSessionCoefficient(block: StrengthBlock, exerciseId: string, sessionId: string, variantPercent: number): StrengthBlock {
  const exercise=block.exercises.find(item=>item.id===exerciseId);
  if (!exercise) throw new Error('Exercice introuvable dans ce bloc.');
  const rows=exercise.prescriptions.filter(row=>strengthSessionKey(row)===sessionId);
  if (!rows.length) throw new Error('Séance introuvable dans ce bloc.');
  if (rows.some(row=>(row.variant ?? 'standard')==='standard')) throw new Error('Le coefficient est réservé aux variantes du bench.');
  for (const row of rows) strengthVariantPercent(exercise,{...row,variantPercent});
  const next={...exercise,prescriptions:exercise.prescriptions.map(row=>strengthSessionKey(row)===sessionId?{...row,variantPercent}:row)};
  const planned=new Map(planStrengthLoads(next,block.bodyWeight ?? 0).map(row=>[row.id,row]));
  return {...block,exercises:block.exercises.map(item=>item.id!==exerciseId?item:{...next,prescriptions:next.prescriptions.map(row=>strengthSessionKey(row)===sessionId?planned.get(row.id)!:row)})};
}

function currentRank(block: StrengthBlock): number {
  return Number.isSafeInteger(block.currentRank) && (block.currentRank ?? 0) > 0 ? block.currentRank! : 0;
}

export function getCurrentStrengthBlockIndex(blocks: StrengthBlock[]): number {
  if (!blocks.length) return -1;
  return blocks.reduce((best, block, index) => currentRank(block) > currentRank(blocks[best]) ? index : best, 0);
}

export function nextCurrentStrengthRank(blocks: StrengthBlock[]): number {
  return Math.max(0, ...blocks.map(currentRank)) + 1;
}

// Use saved prescriptions for legacy blocks and for display, never a fixed four-week calendar.
export function getStrengthWeeks(block: StrengthBlock): number[] {
  return [...new Set(block.exercises.flatMap(exercise => exercise.prescriptions.map(row => row.week)))].sort((a, b) => a - b);
}

export function planStrengthLoads(exercise: StrengthExercise, bodyWeight = 0): StrengthPrescription[] {
  const planned = new Map<string, number>();
  const previousBySession = new Map<string, { week: number; rpe: number; weight: number; volumeFactor: number }>();
  for (const row of [...exercise.prescriptions].sort((a, b) => a.week - b.week)) {
    const sets = row.sets ?? DEFAULT_STRENGTH_SETS;
    const volumeFactor = strengthVolumeFactor(sets, exercise.setReductionPercent);
    const variantPercent = strengthVariantPercent(exercise, row);
    // The coefficient reduces the unrounded classical RPE load, exactly once.
    let weight = calculateWeight(exercise.target * variantPercent / 100, row.reps, row.rpe, exercise.step, exercise.weighted ? bodyWeight : 0, sets, exercise.setReductionPercent);
    const key = strengthSessionKey(row);
    const previous = previousBySession.get(key);
    if (variantPercent === 100 && volumeFactor === 1 && previous?.week === row.week - 1 && previous.volumeFactor === 1 && Math.abs(previous.weight - weight) < 1e-8) {
      // Prefer the RPE's direction when rounding produces a duplicate. At zero,
      // the only available alternative is one positive increment.
      // At 0% reduction preserve legacy rounding regardless of set counts.
      // Skip this increment only when a volume reduction is actually applied.
      const direction = row.rpe < previous.rpe && weight >= exercise.step ? -1 : 1;
      weight = Number((weight + direction * exercise.step).toFixed(8));
    }
    planned.set(row.id, weight);
    previousBySession.set(key, { week: row.week, rpe: row.rpe, weight, volumeFactor });
  }
  return exercise.prescriptions.map(row => ({ ...row, weight: planned.get(row.id)! }));
}

export function createStrengthBlock(targets: Record<string, number>, bodyWeight: number, options: {
  weekRpes?: number[];
  exerciseIds?: StrengthExerciseId[];
  setsByExercise?: Record<string, number | StrengthSetsByReps>;
  setReductionPercent?: number;
  sessionsByExercise?: Record<string, StrengthSessionConfig[]>;
} = {}): StrengthBlock {
  const weekRpes = options.weekRpes ?? WEEK_RPES;
  const exerciseIds = options.exerciseIds ?? DEFAULT_STRENGTH_EXERCISES;
  if (!weekRpes.length || weekRpes.length > MAX_BLOCK_WEEKS || weekRpes.some(rpe => !RPE_TABLE.some(row => row.rpe === rpe))) throw new Error('Choisis de 1 à 24 semaines et un RPE valide pour chaque semaine.');
  if (!exerciseIds.length || new Set(exerciseIds).size !== exerciseIds.length || exerciseIds.some(id => !STRENGTH_EXERCISES.some(ex => ex.id === id))) throw new Error('Choisis au moins un exercice valide.');
  const exercises = exerciseIds.map(id => STRENGTH_EXERCISES.find(ex => ex.id === id)!);
  const needsBodyWeight = exercises.some(ex => ex.weighted);
  if (needsBodyWeight && (!Number.isFinite(bodyWeight) || bodyWeight <= 0)) throw new Error('Poids du corps invalide.');
  return {
    version: 1,
    ...(needsBodyWeight ? { bodyWeight } : {}),
    weekRpes: [...weekRpes],
    exercises: exercises.map(exercise => {
      const configuredSets = options.setsByExercise?.[exercise.id];
      const configuredSessions = options.sessionsByExercise?.[exercise.id];
      if (configuredSessions !== undefined && (!Array.isArray(configuredSessions) || !configuredSessions.length || configuredSessions.length>MAX_STRENGTH_SESSIONS)) throw new Error('Choisis de 1 à 8 séances par exercice.');
      const sessions = configuredSessions?.map(config=>{
        if (!Number.isInteger(config.reps) || config.reps<1 || config.reps>12) throw new Error('Choisis de 1 à 12 répétitions.');
        strengthVolumeFactor(config.sets);
        const variantPercent=strengthVariantPercent({...exercise,prescriptions:[]},config);
        return {...config,variantPercent,sessionId:crypto.randomUUID()};
      });
      const next: StrengthExercise = {
        ...exercise,
        setReductionPercent: options.setReductionPercent ?? DEFAULT_SET_REDUCTION_PERCENT,
        target: targets[exercise.id],
        prescriptions: weekRpes.flatMap<StrengthPrescription>((rpe, index) => sessions ? sessions.map(session=>({
          ...session,id:crypto.randomUUID(),week:index+1,rpe,weight:0,performances:[],
        })) : ([5, 3] as const).map(reps => ({
          id: crypto.randomUUID(), week: index + 1, reps, rpe, sets: typeof configuredSets === 'number' ? configuredSets : configuredSets?.[reps] ?? DEFAULT_STRENGTH_SETS, weight: 0, performances: [],
        }))),
      };
      return { ...next, prescriptions: planStrengthLoads(next, bodyWeight) };
    }),
  };
}

export function updateStrengthLoads(block: StrengthBlock, exerciseId: string, target: number, bodyWeight: number | undefined, setReductionPercent?: number): StrengthBlock {
  if (bodyWeight !== undefined && (!Number.isFinite(bodyWeight) || bodyWeight <= 0)) throw new Error('Poids du corps invalide.');
  const bodyWeightChanged = bodyWeight !== undefined && bodyWeight !== block.bodyWeight;
  return {
    ...block,
    bodyWeight: bodyWeight ?? block.bodyWeight,
    exercises: block.exercises.map(exercise => {
      if (exercise.id !== exerciseId && !(bodyWeightChanged && exercise.weighted)) return exercise;
      const nextTarget = exercise.id === exerciseId ? target : exercise.target;
      const next = { ...exercise, target: nextTarget, ...(exercise.id === exerciseId && setReductionPercent !== undefined ? { setReductionPercent } : {}) };
      const planned = planStrengthLoads(next, bodyWeight ?? block.bodyWeight ?? 0);
      return {
        ...next,
        // A recalculation changes only weights, keeping each prescription's
        // chosen set count and recorded performances from the current block.
        prescriptions: exercise.prescriptions.map((row, index) => ({ ...row, weight: planned[index].weight })),
      };
    }),
  };
}

export function updateStrengthSets(block: StrengthBlock, exerciseId: string, prescriptionId: string, sets: number): StrengthBlock {
  strengthVolumeFactor(sets);
  return {
    ...block,
    exercises: block.exercises.map(exercise => {
      if (exercise.id !== exerciseId) return exercise;
      const next = { ...exercise, prescriptions: exercise.prescriptions.map(row => row.id === prescriptionId ? { ...row, sets } : row) };
      const planned = planStrengthLoads(next, block.bodyWeight ?? 0);
      return { ...next, prescriptions: next.prescriptions.map(row => row.id === prescriptionId ? planned.find(item => item.id === row.id)! : row) };
    }),
  };
}
