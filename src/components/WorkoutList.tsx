import { currentPlan, linkedWorkout } from '../strengthLinks';
import { StrengthLinks, WorkoutWeek } from './StrengthLinks';
import { t, useLanguage, locale, formatWeight, useWeightUnit } from '../i18n';
import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type { Workout, Exercise, TrainingSession } from '../types';
import { TrainingHistory } from './TrainingHistory';
import { Icon } from './Icon';
import { toDisplayWeight, toStoredWeight } from '../weightUnits';
import { DecimalInput } from './DecimalInput';
import { sortWorkoutsByLastModified, stampWorkoutExercises } from '../workoutOrder';
import { selectExerciseVariant } from '../exerciseVariants';
import { ExerciseVariantPicker } from './ExerciseVariantPicker';
import { PageHeading } from './PageHeading';

interface WorkoutListProps {
  records?: Workout[];
  saveLinks?: (record:Workout,block:import('../strength').StrengthBlock)=>Promise<void>;
  workouts: Workout[];
  onNew: () => void;
  onView: (workout: Workout) => void;
  onEdit: (workout: Workout) => void;
  onDelete: (id: string) => void;
  onUpdate?: (workout: Workout) => void | Promise<void>;
  sessions?: TrainingSession[];
  onComplete?: (workout: Workout) => void;
  onRemoveSession?: (id:string) => Promise<void>;
  trainingDays?: number;
}

export function WorkoutList({ 
  workouts, 
  records, saveLinks, onNew,
  onView,
  onEdit, 
  onDelete,
  onUpdate,
  sessions = [],
  onComplete,
  onRemoveSession,
  trainingDays
}: WorkoutListProps) {
  useLanguage();
  const unit = useWeightUnit();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingSet, setEditingSet] = useState<{ workoutId: string; exerciseId: string; setId: string; field: 'weight' | 'reps' } | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [localWorkouts, setLocalWorkouts] = useState<Workout[]>(workouts);
  const [query, setQuery] = useState('');
  const [updateBusy, setUpdateBusy] = useState(false);
  const updateRef = useRef(false);
  const [failedUpdate, setFailedUpdate] = useState<Workout>();
  const sortedWorkouts = useMemo(() => sortWorkoutsByLastModified(localWorkouts), [localWorkouts]);
  const visibleWorkouts = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return sortedWorkouts.filter(workout => workout.name.toLocaleLowerCase().includes(search));
  }, [sortedWorkouts, query]);
  const plan = useMemo(()=>currentPlan(records ?? []),[records]);
  const totalSets = workouts.map(w=>linkedWorkout(w,plan?.block)).reduce((total, workout) => total + workout.exercises.reduce((sum, ex) => sum + ex.sets.length, 0), 0);
  const days = trainingDays ?? new Set(sessions.map(session => session.date)).size;

  useEffect(() => {
    setLocalWorkouts(workouts);
  }, [workouts]);

  const toggleExpand = useCallback((id: string) => {
    setExpandedId(prevId => prevId === id ? null : id);
  }, []);

  const handleSetClick = (workoutId: string, exerciseId: string, setId: string, field: 'weight' | 'reps', currentValue: string) => {
    if (updateRef.current || failedUpdate) return;
    setEditingSet({ workoutId, exerciseId, setId, field });
    setEditValue(currentValue === '?' ? '' : currentValue);
  };

  const persist = async (workout: Workout) => {
    if (updateRef.current) return;
    updateRef.current = true; setUpdateBusy(true); setFailedUpdate(undefined);
    setLocalWorkouts(previous => previous.map(item => item.id === workout.id ? workout : item));
    try { await onUpdate?.(workout); }
    catch { setFailedUpdate(workout); }
    finally { updateRef.current = false; setUpdateBusy(false); }
  };

  const handleSetBlur = () => {
    if (!editingSet) return;

    const workout = localWorkouts.find(w => w.id === editingSet.workoutId);
    if (!workout) {
      setEditingSet(null);
      return;
    }

    const current = workout.exercises.find(ex => ex.id === editingSet.exerciseId)?.sets.find(set => set.id === editingSet.setId);
    if (!current || editValue.trim() === getSetValue(current, editingSet.field).replace('?', '')) {
      setEditingSet(null);
      return;
    }
    let newWeight = 0;
    let newRepsMin = 0;
    let newRepsMax = 0;
    let newReps = 0;

    if (editingSet.field === 'weight') {
      newWeight = editValue.trim() === '' ? 0 : Number(editValue.replace(',', '.'));
      if (!Number.isFinite(newWeight) || newWeight < 0) return;
      newWeight = toStoredWeight(newWeight, unit);
    } else {
      const value = editValue.trim();
      if (value && (!/^\d+(?:\s*-\s*\d+)?$/.test(value) || value.split('-').some(v=>!Number.isSafeInteger(Number(v))) || (value.includes('-') && Number(value.split('-')[0]) > Number(value.split('-')[1])))) {
        alert(t('Vérifie les informations saisies.'));
        setEditingSet(null);
        return;
      }
      if (value === '') {
        newReps = 0;
        newRepsMin = 0;
        newRepsMax = 0;
      } else if (value.includes('-')) {
        const [min, max] = value.split('-').map(v => parseInt(v.trim()) || 0);
        newRepsMin = min;
        newRepsMax = max;
        newReps = 0;
      } else {
        newReps = parseInt(value) || 0;
        newRepsMin = 0;
        newRepsMax = 0;
      }
    }
    
    const updatedExercises = workout.exercises.map(ex => {
      if (ex.id !== editingSet.exerciseId) return ex;
      return {
        ...ex,
        sets: ex.sets.map(s => {
          if (s.id !== editingSet.setId) return s;
          if (editingSet.field === 'weight') {
            return { ...s, weight: newWeight };
          } else {
            return { ...s, reps: newReps, repsMin: newRepsMin, repsMax: newRepsMax };
          }
        })
      };
    });

    const updatedWorkout = { ...workout, exercises: stampWorkoutExercises(updatedExercises) };
    void persist(updatedWorkout);
    
    setEditingSet(null);
  };

  const getSetValue = (set: Exercise['sets'][0], field: 'weight' | 'reps'): string => {
    if (field === 'weight') {
      return set.weight > 0 ? `${toDisplayWeight(set.weight, unit)}` : '?';
    }
    return set.repsMin && set.repsMax ? `${set.repsMin}-${set.repsMax}` : set.reps ? `${set.reps}` : '?';
  };

  return (
    <div className="workout-list">
      <PageHeading eyebrow="Ton entraînement" title="Mes séances" description="Tes programmes, prêts pour ta prochaine séance." actions={<button className="btn btn-primary" onClick={onNew}><Icon name="plus" size={18}/>{t('Nouvelle séance')}</button>}/>
      <section className="overview-stats" aria-label={t('Vue d’ensemble')}><div><span><Icon name="workout" />{t('Modèles de séance')}</span><strong>{workouts.length.toString().padStart(2, '0')}<small>{t('depuis le début')}</small></strong></div><div><span><Icon name="strength" />{t('Séries planifiées')}</span><strong>{totalSets.toLocaleString(locale())}<small>{t('dans tes séances')}</small></strong></div><div><span><Icon name="calendar" />{t('Jours d’entraînement')}</span><strong>{days.toString().padStart(2, '0')}<small>{t('dates validées')}</small></strong></div></section>
      <p className="training-model-note">{t('Tes séances sont des modèles. Valide chaque entraînement pour alimenter la régularité, sans recréer ton programme.')}</p>
      {updateBusy && <p role="status">{t('Enregistrement…')}</p>}
      {failedUpdate && <div className="variant-save-error" role="alert"><p>{t('Modification non enregistrée. Tes valeurs sont conservées ici.')}</p><button className="btn btn-secondary btn-small" onClick={() => void persist(failedUpdate)}>{t('Réessayer')}</button><button className="btn btn-secondary btn-small" onClick={() => {setLocalWorkouts(workouts);setFailedUpdate(undefined);}}>{t('Annuler')}</button></div>}
      {plan && saveLinks && workouts.length>0 && <StrengthLinks key={plan.workout.id} title={plan.workout.name} block={plan.block} models={workouts}
        save={workoutLinks=>saveLinks(plan.workout,{...plan.block,workoutLinks})}/>}
      <div className="list-header">
        <h2>{t('Bibliothèque de séances')} <span className="count-pill">{workouts.length}</span></h2>
        <label className="search-field"><Icon name="search" /><input aria-label={t('Rechercher une séance')} placeholder={t('Rechercher une séance')} value={query} onChange={event => setQuery(event.target.value)} /></label>
      </div>

      {workouts.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="workout" size={32} /></div>
          <p>{t("Aucune séance enregistrée")}</p>
          <p className="hint">{t("Commencez par créer votre première séance !")}</p>
        </div>
      ) : (
        <div className="workout-cards">
          {visibleWorkouts.length === 0 && <p className="empty-state">{t('Aucune séance ne correspond à ta recherche.')}</p>}
          {visibleWorkouts.map((workout, index) => {
            const display = linkedWorkout(workout,plan?.block);
            const isExpanded = expandedId === workout.id;
            return (
              <div 
                key={workout.id} 
                className={`workout-card ${isExpanded ? 'expanded' : ''}`}
              >
                <div 
                  className="card-header"
                >
                  <div className="card-title">
                    <span className="card-index">{t('Séance')} / {String(index + 1).padStart(2, '0')}</span>
                    <h3><button className="card-title-link" onClick={() => onView(workout)}>{workout.name}</button></h3>
                    <span className="workout-date">
                      {new Date(workout.date).toLocaleDateString(locale(), {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="expand-icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExpand(workout.id);
                    }}
                    aria-label={isExpanded ? t("Masquer les séries") : t("Afficher les séries")}
                    aria-expanded={isExpanded}
                    title={isExpanded ? t("Masquer les séries") : t("Afficher les séries")}
                  >
                    <span className={isExpanded ? 'chevron open' : 'chevron'}><Icon name="chevron-down" size={18}/></span>
                  </button>
                </div>

                <div className="card-stats" onClick={(e) => e.stopPropagation()}>
                  <span className="stat">
                    {workout.exercises.length} {t("exercices")} </span>
                  <span className="stat">
                    {display.exercises.reduce((sum, ex) => sum + ex.sets.length, 0)} {t("séries")} </span>
                </div>

                {display!==workout && plan && saveLinks && <WorkoutWeek workout={workout} block={plan.block} title={plan.workout.name} save={next=>saveLinks(plan.workout,next)}/>}
                {isExpanded && (
                  <div className="card-details" onClick={(e) => e.stopPropagation()}>
                    <div className="exercises-list">
                      <h4>{t("Exercices :")}</h4>
                      {display.exercises.map((exercise, exIdx) => (
                        <div key={exercise.id} className="exercise-item">
                          <div className="exercise-name">
                            {exIdx + 1}. {exercise.name}
                          </div>
                          {onUpdate && <ExerciseVariantPicker exercise={exercise} disabled={updateBusy || !!failedUpdate} onChange={id => {setEditingSet(null);void persist({...workout,exercises:stampWorkoutExercises(workout.exercises.map(item => item.id === exercise.id ? selectExerciseVariant(item,id) : item))});}}/>}
                          {exercise !== workout.exercises[exIdx] ? <strong className="lift-value">Force · {exercise.sets.length} × {exercise.sets[0].reps} · {formatWeight(exercise.sets[0].weight)}</strong> : <div className="sets-preview">
                            {exercise.sets.map((set, setIdx) => (
                              <div key={set.id} className="set-edit-group">
                                <span 
                                  className={`set-badge editable ${editingSet?.workoutId === workout.id && editingSet.exerciseId === exercise.id && editingSet.setId === set.id && editingSet.field === 'weight' ? 'editing' : ''}`}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`${t('Modifier')} · ${exercise.name} · ${t('Série')} ${setIdx + 1} · ${t('Poids (kg)')}`}
                                  onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); handleSetClick(workout.id, exercise.id, set.id, 'weight', getSetValue(set, 'weight')); } }}
                                  onClick={event => { if (!(event.target instanceof HTMLInputElement)) handleSetClick(workout.id, exercise.id, set.id, 'weight', getSetValue(set, 'weight')); }}
                                >
                                  {editingSet?.workoutId === workout.id && editingSet.exerciseId === exercise.id && editingSet.setId === set.id && editingSet.field === 'weight' ? (
                                    <DecimalInput
                                      min="0"
                                      value={editValue}
                                      onChange={e => setEditValue(e.target.value)}
                                      onBlur={handleSetBlur}
                                      onKeyDown={e => { if (e.key === 'Escape') setEditingSet(null); if (e.key === 'Enter') e.currentTarget.blur(); }}
                                      autoFocus
                                      className="set-edit-input"
                                    />
                                  ) : (
                                    <>S{setIdx + 1}: {set.weight > 0 ? formatWeight(set.weight) : '?'}</>
                                  )}
                                </span>
                                <span 
                                  className={`set-badge editable ${editingSet?.workoutId === workout.id && editingSet.exerciseId === exercise.id && editingSet.setId === set.id && editingSet.field === 'reps' ? 'editing' : ''}`}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`${t('Modifier')} · ${exercise.name} · ${t('Série')} ${setIdx + 1} · Reps`}
                                  onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); handleSetClick(workout.id, exercise.id, set.id, 'reps', getSetValue(set, 'reps')); } }}
                                  onClick={event => { if (!(event.target instanceof HTMLInputElement)) handleSetClick(workout.id, exercise.id, set.id, 'reps', getSetValue(set, 'reps')); }}
                                >
                                  {editingSet?.workoutId === workout.id && editingSet.exerciseId === exercise.id && editingSet.setId === set.id && editingSet.field === 'reps' ? (
                                    <input
                                      type="text"
                                      value={editValue}
                                      onChange={e => setEditValue(e.target.value)}
                                      onBlur={handleSetBlur}
                                      onKeyDown={e => { if (e.key === 'Escape') setEditingSet(null); if (e.key === 'Enter') e.currentTarget.blur(); }}
                                      autoFocus
                                      className="set-edit-input"
                                    />
                                  ) : (
                                    <>×{set.repsMin && set.repsMax ? `${set.repsMin}-${set.repsMax}` : set.reps || '?'}</>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                  {onComplete && <button type="button" className="btn btn-primary btn-sm" onClick={()=>onComplete(display)}><Icon name="check" size={17}/>{t('Séance réalisée')}</button>}
                  <button 
                    type="button"
                    className="btn btn-secondary btn-sm" 
                    onClick={(e) => {
                      e.stopPropagation();
                      onView(workout);
                    }}
                    title={t("Voir détails")}
                  >
                    {t('Voir détails')}<Icon name="arrow" size={16} />
                  </button>
                  <button 
                    type="button"
                    className="btn btn-secondary btn-sm" 
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(workout);
                    }}
                    title={t("Modifier")}
                  >
                    <Icon name="edit" size={18} /><span className="sr-only">{t('Modifier')}</span>
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(t("Supprimer cette séance ?"))) {
                        onDelete(workout.id);
                      }
                    }}
                    title={t("Supprimer")}
                  >
                    <Icon name="trash" size={18} /><span className="sr-only">{t('Supprimer')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <TrainingHistory sessions={sessions} onRemove={onRemoveSession}/>
    </div>
  );
}
