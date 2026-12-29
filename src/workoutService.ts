import { supabase } from './supabaseClient';
import type { Workout } from './types';
import { isNutritionRecord } from './nutritionService';
import { sortWorkoutsByLastModified, stampWorkoutExercises } from './workoutOrder';
import { isTestedMaxRecord } from './testedMaxes';

function checkClient() {
  if (!supabase) {
    return { success: false as const, error: 'Supabase non configuré' };
  }
  return { success: true as const, client: supabase };
}

export async function addWorkout(userId: string, workout: Workout) {
  const check = checkClient();
  if (!check.success) return check;

  try {
    const { data, error } = await check.client.from('workouts').upsert({
      id: workout.id,
      user_id: userId,
      name: workout.name,
      date: workout.date,
      exercises: stampWorkoutExercises(workout.exercises),
      created_at: new Date().toISOString(),
    }, { onConflict: 'id' }).select('*').abortSignal(AbortSignal.timeout(15000)).single();

    if (error) throw error;
    return { success: true, data: data as Workout };
  } catch (error) {
    console.error('Erreur ajout séance:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erreur inconnue' };
  }
}

export async function getUserWorkouts(userId: string) {
  const check = checkClient();
  if (!check.success) return { success: false as const, error: check.error, data: [] as Workout[] };

  try {
    const records: Workout[]=[];
    for(let offset=0;;offset+=500) {
      const {data,error}=await check.client.from('workouts').select('*').eq('user_id',userId).order('id',{ascending:true}).range(offset,offset+499).abortSignal(AbortSignal.timeout(15000));
      if(error)throw error;
      records.push(...(data ?? []) as Workout[]);
      if(!data || data.length<500)break;
    }
    return { success: true, data: sortWorkoutsByLastModified(records.filter(workout => !isNutritionRecord(workout) && !isTestedMaxRecord(workout))) };
  } catch (error) {
    console.error('Erreur récupération séances:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erreur inconnue', data: [] as Workout[] };
  }
}

export async function updateWorkout(workoutId: string, updates: Partial<Workout>) {
  const check = checkClient();
  if (!check.success) return check;

  try {
    const { data, error } = await check.client
      .from('workouts')
      .update({
        name: updates.name,
        exercises: updates.exercises && stampWorkoutExercises(updates.exercises),
      })
      .eq('id', workoutId).select('*').abortSignal(AbortSignal.timeout(15000)).single();

    if (error) throw error;
    return { success: true, data: data as Workout };
  } catch (error) {
    console.error('Erreur mise à jour séance:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erreur inconnue' };
  }
}

export async function deleteWorkout(workoutId: string, userId: string) {
  const check = checkClient();
  if (!check.success) return check;

  try {
    const { data, error } = await check.client.from('workouts').delete()
      .eq('id', workoutId).eq('user_id', userId).select('id').abortSignal(AbortSignal.timeout(15000)).single();
    if (data?.id !== workoutId) return { success: false, error: 'Suppression impossible.' };

    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Erreur suppression séance:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erreur inconnue' };
  }
}
