import type { Workout } from './types';
import type { NutritionDay, NutritionProfile } from './nutrition';
import { localDate, datedWeights, sevenDayWeightAverage } from './nutrition.js';
import { trainingSessions, validTrainingDate } from './trainingSessions.js';
import { testedMaxes } from './testedMaxes.js';
import { strengthMovement } from './strength.js';

export type StatsPeriod = '28' | '84' | '180' | 'all';
export interface StrengthLog {
  date: string; exerciseId: string; exercise: string; block: string;
  weight: number; reps: number; rpe: number; weighted: boolean; note: string;
  bodyWeightKg?: number;
}
export interface WeightPoint { date: string; weightKg: number }
export interface StatsSource { workouts: Workout[]; profile?: NutritionProfile; days: NutritionDay[] }

export function validDate(value: string): boolean {
  return validTrainingDate(value);
}
export function shiftDate(date: string, offset: number): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + offset);
  return next.toISOString().slice(0, 10);
}
export function weekStart(date: string): string {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return shiftDate(date, -((day + 6) % 7));
}
export function strengthLogs(workouts: Workout[], today = localDate()): StrengthLog[] {
  const logs: StrengthLog[] = [];
  for (const workout of workouts) {
    const block = workout.exercises.find(exercise => exercise.strengthBlock)?.strengthBlock;
    for (const exercise of [...block?.exercises ?? [], ...block?.archivedExercises ?? []]) for (const row of exercise.prescriptions) {
      // A prescription is a plan, not a completed set. Only performances count.
      for (const performance of row.performances ?? []) {
        if (typeof performance.date !== 'string' || !validDate(performance.date.slice(0, 10)) || !Number.isFinite(Date.parse(performance.date))) continue;
        const date = localDate(new Date(performance.date.length === 10 ? `${performance.date}T12:00:00` : performance.date));
        if (date > today || !Number.isFinite(performance.weight) || performance.weight < 0 || !Number.isInteger(performance.reps) || performance.reps < 1) continue;
        const movement = strengthMovement(exercise,row);
        logs.push({ date, exerciseId: movement.id, exercise: movement.name, block: workout.name, weight: performance.weight, reps: performance.reps, rpe: performance.rpe, weighted: movement.weighted, note: performance.note, bodyWeightKg:performance.bodyWeightKg });
      }
    }
  }
  for (const session of trainingSessions(workouts,today).filter(session=>session.source==='strength')) {
    for (const exercise of session.exercises) for (const set of exercise.sets) logs.push({date:session.date,exerciseId:exercise.id,exercise:exercise.name,block:session.name,weight:set.weight,reps:set.reps,rpe:set.rpe ?? NaN,weighted:exercise.weighted,note:session.note,bodyWeightKg:session.bodyWeightKg});
  }
  return logs.sort((a, b) => a.date.localeCompare(b.date));
}
export function weightPoints(profile: NutritionProfile | undefined, days: NutritionDay[], today = localDate()): WeightPoint[] {
  return datedWeights(profile, days, today);
}
export function loadPoints(logs: StrengthLog[], exerciseId: string, reps: number | 'all') {
  const byDay = new Map<string, StrengthLog>();
  for (const log of logs.filter(log => log.exerciseId === exerciseId && (reps === 'all' || log.reps === reps))) {
    const previous = byDay.get(log.date);
    if (!previous || log.weight > previous.weight || (log.weight === previous.weight && log.reps > previous.reps)) byDay.set(log.date, log);
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Epley is a repetition-based estimate, not a tested maximum or a target.
// Singles retain the lifted load; high-repetition sets are intentionally omitted.
export function estimatedOneRM(log: StrengthLog): number | undefined {
  if (!Number.isInteger(log.reps) || log.reps<1 || log.reps>10 || !Number.isFinite(log.weight) || log.weight<0) return undefined;
  const body=log.weighted?log.bodyWeightKg:0;
  if(body===undefined || !Number.isFinite(body) || (log.weighted && (body<25 || body>400)))return undefined;
  return log.reps===1?log.weight:(log.weight+body)*(1+log.reps/30)-body;
}

export function estimatedMaxPoints(logs: StrengthLog[], exerciseId: string) {
  const days=new Map<string,StrengthLog & {oneRM:number}>();
  for(const log of logs.filter(log=>log.exerciseId===exerciseId)) {
    const oneRM=estimatedOneRM(log);if(oneRM===undefined)continue;
    const previous=days.get(log.date);if(!previous || oneRM>previous.oneRM)days.set(log.date,{...log,oneRM});
  }
  return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function buildStatistics(source: StatsSource, period: StatsPeriod, today = localDate()) {
  const allWeights = weightPoints(source.profile, source.days, today);
  const weightAverage7Days = sevenDayWeightAverage(allWeights, today);
  const datedWeights=new Map(allWeights.map(point=>[point.date,point.weightKg]));
  const allLogs = strengthLogs(source.workouts, today).map(log=>({...log,bodyWeightKg:log.bodyWeightKg ?? datedWeights.get(log.date)}));
  const allSessions = trainingSessions(source.workouts,today);
  const allTestedMaxes = testedMaxes(source.workouts, today);
  const dates = [...allLogs.map(log => log.date), ...allWeights.map(point => point.date), ...allSessions.map(session => session.date), ...allTestedMaxes.map(item => item.date)].sort();
  const start = period === 'all' ? dates[0] ?? today : shiftDate(today, 1 - Number(period));
  const logs = allLogs.filter(log => log.date >= start);
  const weights = allWeights.filter(point => point.date >= start);
  const sessions = allSessions.filter(session => session.date >= start);
  const maxTests = allTestedMaxes.filter(item => item.date >= start);
  const trainingDates = [...new Set([...logs.map(log => log.date), ...sessions.map(session => session.date), ...maxTests.map(item => item.date)])].sort();
  const weeks: { date: string; days: number; sets: number; volume: number }[] = [];
  const groupedLogs = new Map<string, StrengthLog[]>();
  for (const log of logs) { const key = weekStart(log.date); groupedLogs.set(key, [...(groupedLogs.get(key) ?? []), log]); }
  const groupedDays = new Map<string, number>();
  for (const date of trainingDates) { const key = weekStart(date); groupedDays.set(key, (groupedDays.get(key) ?? 0) + 1); }
  for (let date = weekStart(start); date <= today; date = shiftDate(date, 7)) {
    const weekLogs = groupedLogs.get(date) ?? [];
    weeks.push({ date, days: groupedDays.get(date) ?? 0, sets: weekLogs.length, volume: weekLogs.reduce((sum, log) => sum + log.weight * log.reps, 0) });
  }
  const exercises = [...new Map(allLogs.map(log => [log.exerciseId, { id: log.exerciseId, name: log.exercise, weighted: log.weighted }])).values()];
  for (const item of allTestedMaxes) if (!exercises.some(exercise => exercise.id === item.exerciseId)) exercises.push({ id: item.exerciseId, name: item.exercise, weighted: item.weighted });
  for (const workout of source.workouts) for (const exercise of workout.exercises.find(ex => ex.strengthBlock)?.strengthBlock?.exercises ?? []) {
    if (!exercises.some(item => item.id === exercise.id)) exercises.push({ id: exercise.id, name: exercise.name, weighted: exercise.weighted });
    for (const row of exercise.prescriptions) {
      const movement = strengthMovement(exercise,row);
      if (!exercises.some(item => item.id === movement.id)) exercises.push(movement);
    }
  }
  const records = exercises.map(exercise => {
    const exerciseLogs = logs.filter(log => log.exerciseId === exercise.id);
    const testedBest = maxTests.filter(item => item.exerciseId === exercise.id).sort((a, b) => b.weight - a.weight || b.date.localeCompare(a.date))[0];
    const candidates: (StrengthLog & { tested?: boolean })[] = [...exerciseLogs, ...(testedBest ? [{ ...testedBest, block: '1RM testé', reps: 1, rpe: NaN, tested: true }] : [])];
    const best = candidates.sort((a, b) => b.weight - a.weight || b.reps - a.reps || Number(Boolean(b.tested)) - Number(Boolean(a.tested)) || b.date.localeCompare(a.date))[0];
    return { ...exercise, best, testedBest, sets: exerciseLogs.length, volume: exerciseLogs.reduce((sum, log) => sum + log.weight * log.reps, 0) };
  });
  return { start, today, logs, maxTests, weights, weightAverage7Days, sessions, trainingDates, weeks, exercises, records, activeWeeks: weeks.filter(week => week.days > 0).length, latestWeight: allWeights.at(-1)?.weightKg ?? source.profile?.weightKg, volume: logs.reduce((sum, log) => sum + log.weight * log.reps, 0) };
}

export function profileWithWeightHistory(profile: NutritionProfile, previous?: NutritionProfile, date = localDate()): NutritionProfile {
  // A legacy profile has no measurement date: never backdate its weight.
  const history = weightPoints(previous, [], date).filter(point => point.date !== date);
  return { ...profile, weightHistory: [...history, { date, weightKg: profile.weightKg }] };
}
