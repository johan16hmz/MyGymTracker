import { t, useLanguage, locale, useWeightUnit } from '../i18n';
import type { WeightUnit } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Workout } from '../types';
import { createStrengthBlock, DEFAULT_SET_REDUCTION_PERCENT, DEFAULT_STRENGTH_SETS, DEFAULT_STRENGTH_EXERCISES, getCurrentStrengthBlockIndex, getStrengthWeeks, MAX_BLOCK_WEEKS, MAX_STRENGTH_SETS, nextCurrentStrengthRank, planStrengthLoads, RPE_TABLE, STRENGTH_EXERCISES, strengthMovement, strengthPrescriptionPercentage, strengthSessionKey, strengthSessionPlans, updateStrengthLoads, updateStrengthSets, WEEK_RPES } from '../strength';
import type { StrengthBlock, StrengthExercise, StrengthExerciseId, StrengthPrescription, StrengthSessionConfig } from '../strength';
import { blockSessionSettings, reviseStrengthBlock, defaultStrengthSessions } from '../strength';
import { StrengthBlockSessionPicker } from './StrengthBlockSessionPicker';
import { getStrengthBlock, saveStrengthBlock } from '../strengthService';
import { convertWeightInput, parseDecimalInput, toDisplayWeight, toStoredWeight } from '../weightUnits';
import { trainingSessions } from '../trainingSessions';
import { TrainingHistory } from './TrainingHistory';
import { strengthLogs } from '../statistics';
import { StrengthWeightInput } from './StrengthWeightInput';
import { StrengthTestedMaxes } from './StrengthTestedMaxes';
import { StrengthSessions } from './StrengthSessions';
import type { TestedMax } from '../testedMaxes';
import { PageHeading } from './PageHeading';
import { Icon } from './Icon';

interface Props {
  userId: string;
  workouts: Workout[];
  onSaved: (workout: Workout) => void;
  onPendingChange: (pending: boolean) => void;
  onRecordSession?: (workout:Workout,week:number,prescriptionId?:string) => void;
  onRemoveSession?: (id:string) => Promise<void>;
  onDeleteBlock?: (id: string) => Promise<void>;
  saveBlock?: typeof saveStrengthBlock;
  maxTests?: TestedMax[];
  onSaveMax?: (value:TestedMax) => Promise<void>;
  onRemoveMax?: (id:string) => Promise<void>;
  initialTab?: 'program'|'maxes';
}

const n = (value: number) => value.toLocaleString(locale());
const weightText = (kg: number, unit: WeightUnit) => `${n(toDisplayWeight(kg, unit))} ${unit}`;
const emptyTargets = (): Record<string, string> => Object.fromEntries(STRENGTH_EXERCISES.map(ex => [ex.id, '0']));
const decimalPattern = '(?:[0-9]+(?:[.,][0-9]+)?|[.,][0-9]+)';

function StrengthSummaryTable({ block, caption, unit }: { block: StrengthBlock; caption: string; unit: WeightUnit }) {
  const weeks = getStrengthWeeks(block);
  return <div className="force-table-scroll force-preview"><table>
    <caption>{caption} ({unit})</caption>
    <thead><tr><th scope="col">{t("Exercice")}</th>{weeks.map(week => <th key={week} scope="col">{t("Sem.")} {week}<small>RPE {n(block.exercises.flatMap(ex => ex.prescriptions).find(row => row.week === week)?.rpe ?? 0)}</small></th>)}</tr></thead>
    <tbody>{block.exercises.flatMap(ex => strengthSessionPlans(ex).map(plan => <tr key={`${ex.id}-${plan.id}`}><th scope="row">{t(plan.movement.name)}<small>{t('Séance')} {plan.index} · ×{plan.row.reps}</small></th>{weeks.map(week => {
      const row = ex.prescriptions.find(item => item.week === week && strengthSessionKey(item) === plan.id);
      return <td key={week}>{row ? <>{n(toDisplayWeight(row.weight, unit))}<small>{row.sets ?? DEFAULT_STRENGTH_SETS} × {row.reps}</small></> : '—'}</td>;
    })}</tr>))}</tbody>
  </table></div>;
}


function StrengthLoadEditor({ exercise, bodyWeight, saving, onApply }: {
  exercise: StrengthExercise;
  bodyWeight?: number;
  saving: boolean;
  onApply: (target: number, bodyWeight?: number, setReductionPercent?: number) => void;
}) {
  useLanguage();
  const weightUnit = useWeightUnit();
  const [inputUnit, setInputUnit] = useState(weightUnit);
  const [target, setTarget] = useState(String(toDisplayWeight(exercise.target, weightUnit)));
  const [bodyWeightInput, setBodyWeightInput] = useState(bodyWeight === undefined ? '' : String(toDisplayWeight(bodyWeight, weightUnit)));
  const [reductionInput, setReductionInput] = useState(String(exercise.setReductionPercent ?? DEFAULT_SET_REDUCTION_PERCENT));
  useEffect(() => {
    if (weightUnit === inputUnit) return;
    setTarget(value => convertWeightInput(value, inputUnit, weightUnit));
    setBodyWeightInput(value => convertWeightInput(value, inputUnit, weightUnit));
    setInputUnit(weightUnit);
  }, [weightUnit, inputUnit]);
  const recalculated = planStrengthLoads(exercise, bodyWeight ?? 0);
  const parsedTarget = parseDecimalInput(target);
  const parsedBodyWeight = parseDecimalInput(bodyWeightInput);
  const reductionPercent = parseDecimalInput(reductionInput);
  const validInputs = Number.isFinite(reductionPercent) && reductionPercent >= 0 && reductionPercent <= 5 && Number.isFinite(parsedTarget) && parsedTarget >= (exercise.weighted ? 0 : toDisplayWeight(exercise.step, inputUnit)) && (!exercise.weighted || (Number.isFinite(parsedBodyWeight) && parsedBodyWeight >= toDisplayWeight(1, inputUnit)));
  const changed = reductionPercent !== (exercise.setReductionPercent ?? DEFAULT_SET_REDUCTION_PERCENT) || parsedTarget !== toDisplayWeight(exercise.target, inputUnit) || (exercise.weighted && parsedBodyWeight !== (bodyWeight === undefined ? undefined : toDisplayWeight(bodyWeight, inputUnit))) || recalculated.some((row, index) => row.weight !== exercise.prescriptions[index].weight);
  return <form className="force-load-editor" onSubmit={event => {
    event.preventDefault();
    if (!changed || !validInputs) return;
    onApply(toStoredWeight(parsedTarget, inputUnit), exercise.weighted ? toStoredWeight(parsedBodyWeight, inputUnit) : undefined, reductionPercent);
  }}>
    <label>{t("1RM visé")} ({exercise.weighted ? t("lest ajouté") : t("charge totale")}, {inputUnit})
      <input type="text" inputMode="decimal" pattern={decimalPattern} required disabled={saving} value={target} onChange={event => setTarget(event.target.value)} />
    </label>
    {exercise.weighted && <label>{t("Poids du corps")} ({inputUnit})
      <input type="text" inputMode="decimal" pattern={decimalPattern} required disabled={saving} value={bodyWeightInput} onChange={event => setBodyWeightInput(event.target.value)} />
    </label>}
    <label>{t("Réduction par série au-delà de 3 (%)")}
      <input type="text" inputMode="decimal" pattern={decimalPattern} required disabled={saving} value={reductionInput} onChange={event => setReductionInput(event.target.value)} />
      <small>{t("Réglable de 0 à 5 % selon ton ressenti.")}</small>
    </label>
    <button className="btn btn-secondary btn-small" type="submit" disabled={!changed || !validInputs || saving}>{t("Recalculer et enregistrer")}</button>
    <small>{exercise.weighted ? t("Le poids du corps est commun aux dips, tractions et muscle-ups. Les charges prévues sont recalculées ; les performances enregistrées restent intactes.") : t("Les charges prévues de cet exercice sont recalculées ; les performances enregistrées restent intactes.")}</small>
  </form>;
}

export function Strength({ onDeleteBlock, userId, workouts, onSaved, onPendingChange, onRecordSession, onRemoveSession, saveBlock = saveStrengthBlock, maxTests, onSaveMax, onRemoveMax, initialTab='program' }: Props) {
  useLanguage();
  const weightUnit = useWeightUnit();
  const [forceTab,setForceTab]=useState(initialTab);
  const records = workouts.filter(workout => getStrengthBlock(workout));
  const recordBlocks = records.map(record => getStrengthBlock(record)!);
  const currentIndex = getCurrentStrengthBlockIndex(recordBlocks);
  const currentRecord = records[currentIndex];
  const currentRank = recordBlocks[currentIndex]?.currentRank ?? 0;
  const hasCurrentChoice = Number.isSafeInteger(currentRank) && currentRank > 0;
  const [selected, setSelected] = useState<Workout | undefined>(currentRecord);
  const [block, setBlock] = useState<StrengthBlock | undefined>(() => currentRecord && getStrengthBlock(currentRecord));
  const [creating, setCreating] = useState(!records.length);
  const [exerciseId, setExerciseId] = useState('pullup');
  const [activeWeek, setActiveWeek] = useState(1);
  const [targets, setTargets] = useState<Record<string, string>>(emptyTargets);
  const [entryUnit, setEntryUnit] = useState(weightUnit);
  const [exerciseIds, setExerciseIds] = useState<StrengthExerciseId[]>([...DEFAULT_STRENGTH_EXERCISES]);
  const [sessionsByExercise, setSessionsByExercise] = useState<Record<string, StrengthSessionConfig[]>>(()=>Object.fromEntries(STRENGTH_EXERCISES.map(ex=>[ex.id,defaultStrengthSessions()])));
  const [weekRpes, setWeekRpes] = useState<number[]>([...WEEK_RPES]);
  const [bodyWeightInput, setBodyWeightInput] = useState('');
  const [name, setName] = useState(`${t('Bloc force')} ${records.length + 1}`);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [formChanged, setFormChanged] = useState(false);
  const pending = dirty || saving || formChanged;
  function openBuilder(source?: StrengthBlock) {
    const targets = emptyTargets();
    const sessions = Object.fromEntries(STRENGTH_EXERCISES.map(ex => [ex.id, defaultStrengthSessions()]));
    for (const ex of source?.exercises ?? []) {
      targets[ex.id] = String(toDisplayWeight(ex.target, weightUnit));
      sessions[ex.id] = blockSessionSettings(ex);
    }
    setName(source ? selected!.name : t('Bloc force') + ' ' + (records.length + 1));
    setEntryUnit(weightUnit);
    setTargets(targets);
    setSessionsByExercise(sessions);
    setExerciseIds(source ? source.exercises.map(ex => ex.id as StrengthExerciseId) : [...DEFAULT_STRENGTH_EXERCISES]);
    setBodyWeightInput(source?.bodyWeight ? String(toDisplayWeight(source.bodyWeight, weightUnit)) : '');
    setWeekRpes(source ? getStrengthWeeks(source).map(week => source.exercises[0].prescriptions.find(row => row.week === week)!.rpe) : [...WEEK_RPES]);
    setEditing(Boolean(source));
    setCreating(true);
    setForceTab('program');
    setMessage(''); setError(''); setFormChanged(false);
    window.scrollTo(0, 0);
  }
  const savingRef=useRef(false);
  const latestBlock=useRef(block);
  latestBlock.current=block;
  useEffect(() => {
    if (weightUnit === entryUnit) return;
    setTargets(previous => Object.fromEntries(Object.entries(previous).map(([id, value]) => [id, convertWeightInput(value, entryUnit, weightUnit)])));
    setBodyWeightInput(value => convertWeightInput(value, entryUnit, weightUnit));
    setEntryUnit(weightUnit);
  }, [weightUnit, entryUnit]);
  const needsBodyWeight = exerciseIds.some(id => STRENGTH_EXERCISES.find(ex => ex.id === id)?.weighted);
  const preview = useMemo(() => {
    if (!creating) return undefined;
    const selectedExercises = STRENGTH_EXERCISES.filter(ex => exerciseIds.includes(ex.id));
    const parsedTargets = Object.fromEntries(selectedExercises.map(ex => [ex.id, parseDecimalInput(targets[ex.id] ?? '')]));
    const parsedBodyWeight = parseDecimalInput(bodyWeightInput);
    if (selectedExercises.some(ex => !Number.isFinite(parsedTargets[ex.id]) || parsedTargets[ex.id] < (ex.weighted ? 0 : toDisplayWeight(ex.step, entryUnit))) || (needsBodyWeight && (!Number.isFinite(parsedBodyWeight) || parsedBodyWeight < toDisplayWeight(1, entryUnit)))) return undefined;
    try {
      const draft = createStrengthBlock(Object.fromEntries(selectedExercises.map(ex => [ex.id, toStoredWeight(parsedTargets[ex.id], entryUnit)])), needsBodyWeight ? toStoredWeight(parsedBodyWeight, entryUnit) : 0, { exerciseIds, weekRpes, sessionsByExercise });
      return editing && block ? reviseStrengthBlock(block, draft) : draft;
    } catch { return undefined; }
  }, [creating, editing, block, targets, bodyWeightInput, exerciseIds, weekRpes, sessionsByExercise, needsBodyWeight, entryUnit]);

  useEffect(() => {
    onPendingChange(pending);
    const warn = (event: BeforeUnloadEvent) => {
      if (pending) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); onPendingChange(false); };
  }, [pending, onPendingChange]);

  async function removeBlock() {
    if (!selected || !block || !onDeleteBlock || savingRef.current || dirty) return;
    const embedded = [...block.exercises, ...block.archivedExercises ?? []]
      .some(ex => ex.prescriptions.some(row => row.performances.length));
    const warning = embedded ? t('Les performances intégrées à ce bloc seront aussi supprimées.') : '';
    if (!confirm([t('Supprimer définitivement ce bloc ?'), selected.name, warning,
      t('Les entraînements enregistrés séparément seront conservés.')].filter(Boolean).join('\n'))) return;
    savingRef.current = true;
    setSaving(true); setMessage(''); setError('');
    try {
      await onDeleteBlock(selected.id);
      const remaining = records.filter(record => record.id !== selected.id);
      const fallback = remaining[getCurrentStrengthBlockIndex(remaining.map(record => getStrengthBlock(record)!))];
      setSelected(fallback);
      setBlock(fallback && getStrengthBlock(fallback));
      setActiveWeek(1);
      if (!fallback) openBuilder();
      setMessage(t('Bloc supprimé.'));
    } catch { setError(t('Suppression impossible.')); }
    finally { savingRef.current = false; setSaving(false); }
  }

  const persist = async (next: StrengthBlock, title: string, existing?: Workout, successMessage = t("Bloc enregistré dans ton compte.")) => {
    if(savingRef.current)return false;
    savingRef.current=true;
    setSaving(true); setError(''); setMessage('');
    try {
      const saved = await saveBlock(userId, title, next, existing);
      if (creating) {
        setActiveWeek(1); setExerciseId(next.exercises[0].id);
        setEditing(false); setFormChanged(false); window.scrollTo(0, 0);
      }
      onSaved(saved); setSelected(saved); setBlock(next); setCreating(false); setDirty(false);
      setMessage(successMessage);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Enregistrement impossible. Réessaie."));
      return false;
    } finally { savingRef.current=false;setSaving(false); }
  };

  const updatePrescription = (id: string, update: Partial<StrengthPrescription>) => {
    setBlock(previous => previous && ({ ...previous, exercises: previous.exercises.map(ex => ({
      ...ex, prescriptions: ex.prescriptions.map(row => row.id === id ? { ...row, ...update } : row),
    })) }));
    setDirty(true); setMessage('');
  };
  const exercise = block?.exercises.find(ex => ex.id === exerciseId) ?? block?.exercises[0];
  const weeks = block ? getStrengthWeeks(block) : [];
  const plannedRows = exercise ? planStrengthLoads(exercise, block?.bodyWeight ?? 0) : [];
  const sessionsForBlock=trainingSessions(workouts).filter(session=>session.source==='strength' && session.sourceId===selected?.id);
  const completed = new Set([...(selected?strengthLogs([selected]).map(log=>log.date):[]),...sessionsForBlock.map(session=>session.date)]).size;

  return <section className="force-page">
    <PageHeading eyebrow="Powerlifting & streetlifting" title="Force" description="" actions={!creating?<button className="btn btn-primary" disabled={dirty || saving} onClick={()=>openBuilder()}><Icon name="plus" size={18}/>{t('Nouveau bloc')}</button>:undefined}/>
    <div className="force-view-tabs" role="tablist" aria-label={t('Espace Force')} onKeyDown={event=>{
      if(saving || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const next=event.key==='Home'?'program':event.key==='End'?'maxes':forceTab==='program'?'maxes':'program';
      setForceTab(next);
      event.currentTarget.querySelector<HTMLButtonElement>(`#force-${next}-tab`)?.focus();
    }}><button type="button" role="tab" tabIndex={forceTab==='program'?0:-1} aria-selected={forceTab==='program'} aria-controls="force-program-panel" id="force-program-tab" disabled={saving} onClick={()=>setForceTab('program')}>{t('Mon programme')}</button><button type="button" role="tab" tabIndex={forceTab==='maxes'?0:-1} aria-selected={forceTab==='maxes'} aria-controls="force-maxes-panel" id="force-maxes-tab" disabled={saving} onClick={()=>setForceTab('maxes')}>{t('Tests 1RM')}</button></div>
    {error && <p className="force-error" role="alert">{error}</p>}
    {message && <p className="force-success" role="status">{message}</p>}
    <div role="tabpanel" id="force-maxes-panel" aria-labelledby="force-maxes-tab" hidden={forceTab!=='maxes'}><StrengthTestedMaxes key={userId} userId={userId} exercises={recordBlocks.flatMap(item=>item.exercises.map(exercise=>({id:exercise.id,name:exercise.name,weighted:exercise.weighted})))} tests={maxTests} onSave={onSaveMax} onRemove={onRemoveMax}/></div>
    <div role="tabpanel" id="force-program-panel" aria-labelledby="force-program-tab" hidden={forceTab!=='program'}>

    {creating ? <form className="force-panel block-builder" onInvalidCapture={event=>{if(event.target instanceof Element) event.target.closest("details")?.setAttribute("open","");}} onChange={()=>setFormChanged(true)} onSubmit={event => {
      event.preventDefault();
      try {
        if (!preview) return;
        const next = preview;
        if (editing && block) {
          const removed = block.exercises.some(ex => {
            const updated = next.exercises.find(item => item.id === ex.id);
            return !updated || strengthSessionPlans(updated).length < strengthSessionPlans(ex).length;
          }) || weekRpes.length < weeks.length;
          if (removed && !confirm(t('Retirer les éléments supprimés du programme ? Les performances réalisées resteront dans ton historique.'))) return;
          void persist(next, name.trim(), selected);
        } else void persist(records.length ? next : { ...next, currentRank: 1 }, name.trim());
      } catch (err) { setError(err instanceof Error ? t(err.message) : t('Vérifie les informations saisies.')); }
    }}>
      <header className="builder-head"><h3>{t(editing ? 'Modifier le bloc' : 'Préparer mon bloc')}</h3>
        {selected && <button type="button" className="btn btn-secondary" disabled={saving} onClick={()=>{
          setCreating(false); setEditing(false); setFormChanged(false); setError(''); window.scrollTo(0,0);
        }}>{t('Annuler')}</button>}</header>
      <p>{t('Choisis tes séances pour chaque exercice : fréquence, séries, répétitions et variante pour le bench. Chaque séance est répétée sur les semaines du bloc.')}</p>
      <fieldset className="force-configuration" disabled={saving}>
      <label>{t("Nom du bloc")}<input value={name} onChange={event => setName(event.target.value)} required maxLength={100} /></label>
      <label className="force-duration">{t("Nombre de semaines")}<select value={weekRpes.length} onChange={event => {
        const count = Number(event.target.value);
        setWeekRpes(previous => Array.from({ length: count }, (_, index) => previous[index] ?? previous[previous.length - 1]));
      }}>{Array.from({ length: MAX_BLOCK_WEEKS }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label>
      <div className="force-rpe-planner">{weekRpes.map((rpe, index) => <label key={index}>{t("Semaine")} {index + 1}<select aria-label={`${t('Semaine')} ${index + 1} · RPE`} value={rpe} onChange={event => setWeekRpes(previous => previous.map((value, i) => i === index ? Number(event.target.value) : value))}>{[...RPE_TABLE].reverse().map(row => <option key={row.rpe} value={row.rpe}>RPE {n(row.rpe)}</option>)}</select></label>)}</div>
      <fieldset className="force-exercise-picker"><legend>{t("Exercices du bloc")}</legend>{STRENGTH_EXERCISES.map(ex => <label key={ex.id} className={exerciseIds.includes(ex.id) ? 'selected' : ''}><input type="checkbox" checked={exerciseIds.includes(ex.id)} onChange={event => setExerciseIds(previous => event.target.checked ? [...previous, ex.id] : previous.filter(id => id !== ex.id))} /><span>{t(ex.name)}</span></label>)}</fieldset>
      {!exerciseIds.length && <p className="force-help">{t("Choisis au moins un exercice valide.")}</p>}
      {needsBodyWeight && <label className="force-bodyweight">{t("Poids du corps")} ({entryUnit})<input type="text" inputMode="decimal" pattern={decimalPattern} required value={bodyWeightInput} onChange={event => setBodyWeightInput(event.target.value)} />
        <small>{t("Utilisé pour calculer le lest des dips, tractions et muscle-ups.")}</small>
      </label>}
      <div className="force-targets force-custom-session-targets">{exerciseIds.map(id => STRENGTH_EXERCISES.find(ex => ex.id === id)!).map(ex => <details className="builder-exercise" key={ex.id} open={!editing || ex.id===exerciseIds[0] || !block?.exercises.some(item=>item.id===ex.id)}>
        <summary><strong>{t(ex.name)}</strong><span>{targets[ex.id]} {entryUnit} · {sessionsByExercise[ex.id].map(s=>s.sets+' × '+s.reps).join(' / ')}</span><Icon name="chevron-down" size={16}/></summary><label><span>{t("1RM visé ·")} {ex.weighted ? t("lest ajouté") : t("charge totale")} ({entryUnit})</span>
        <input type="text" inputMode="decimal" pattern={decimalPattern} required value={targets[ex.id]} onChange={event => setTargets({ ...targets, [ex.id]: event.target.value })} />
        <small>{t("Arrondi au plus proche :")} {weightText(ex.step, entryUnit)}</small></label>
        <StrengthBlockSessionPicker exerciseId={ex.id} name={ex.name} sessions={sessionsByExercise[ex.id]} onChange={sessions=>setSessionsByExercise(previous=>({...previous,[ex.id]:sessions}))}/>
      </details>)}</div>
      <details className="builder-help"><summary>{t("Calcul des charges")}</summary><p className="force-help">{t("Base : 3 séries. Chaque série supplémentaire réduit la charge calculée de 1 % avant arrondi (5 séries : −2 %). Le RPE reste une cible estimée ; ajuste selon ton ressenti. Avec 1 ou 2 séries, la charge reste identique. La réduction est réglable par exercice après création.")}</p>
      {needsBodyWeight && <p className="force-help">{t("Pour les dips, tractions et muscle-ups, le calcul porte sur le poids du corps + le lest. Les charges prévues correspondent uniquement au lest ajouté.")} ({t("minimum")} 0 {entryUnit})</p>}
      <p className="force-help">{t("Sans réduction de charge, les arrondis suivent le calcul d’origine, quel que soit le nombre de séries. Avec une réduction active, des semaines peuvent garder la même charge pour préserver cette réduction. Les charges restent modifiables.")}</p>
      </details>
      {preview && <StrengthSummaryTable block={preview} caption={t("Aperçu des charges")} unit={entryUnit} />}
      </fieldset>
      <div className="force-buttons"><button type="submit" className="btn btn-primary" disabled={saving || !name.trim() || !preview}>{saving ? t("Enregistrement…") : t(editing ? 'Enregistrer les modifications' : 'Générer et enregistrer le bloc')}</button>
        {error && <span role="alert">{error}</span>}
        {!preview && <span>{t('Vérifie les charges, les répétitions et le poids du corps.')}</span>}</div>
    </form> : block && exercise && <>
      <div className="force-toolbar">
        <label>{t("Mes blocs")}<select value={selected?.id ?? ''} disabled={dirty || saving} onChange={event => {
          const record = records.find(item => item.id === event.target.value);
          setSelected(record); setBlock(record && getStrengthBlock(record)); setActiveWeek(1); setMessage(''); setError('');
        }}>{records.map(record => <option key={record.id} value={record.id}>{record.name}{hasCurrentChoice && record.id === currentRecord?.id ? ` · ${t("Bloc actuel")}` : ''}</option>)}</select></label>
        <div className="block-actions">
          <button type="button" className="btn btn-primary" disabled={dirty || saving} onClick={()=>openBuilder(block)}><Icon name="edit" size={16}/>{t('Modifier le bloc')}</button>
          {onDeleteBlock && <button type="button" aria-label={t('Supprimer le bloc')} className="btn btn-danger" disabled={dirty || saving} onClick={removeBlock}><Icon name="trash" size={16}/>{t('Supprimer')}</button>}
        </div>
        <div className="force-toolbar-actions">
          <span>{completed} {t(completed===1?'jour d’entraînement enregistré':'jours d’entraînement enregistrés')}</span>
          <button type="button" className="btn btn-secondary btn-small" disabled={dirty || saving || (hasCurrentChoice && selected?.id === currentRecord?.id)} onClick={() => {
            if (selected) void persist({ ...block, currentRank: nextCurrentStrengthRank(recordBlocks) }, selected.name, selected, t("Ce bloc s’ouvrira par défaut."));
          }}>{hasCurrentChoice && selected?.id === currentRecord?.id ? t("Bloc actuel") : t("Définir comme bloc actuel")}</button>
        </div>
      </div>
      {onRecordSession && selected && <section className="force-record-session"><div><strong>{t('Ce que tu as réellement soulevé')}</strong><p>{t('Enregistre un entraînement du jour ou passé. Les charges prévues restent séparées des performances.')}</p></div><button className="btn btn-primary" disabled={dirty || saving} onClick={()=>onRecordSession(selected,activeWeek)}>{t('Saisir mes performances Force')}</button></section>}
      <details key={selected?.id} className="force-panel force-block-summary">
        <summary>{t("Récapitulatif du bloc")}</summary>
        <StrengthSummaryTable block={block} caption={t("Charges prévues")} unit={weightUnit} />
      </details>
      <div className="force-exercise-tabs" aria-label={t("Exercices de force")}>{block.exercises.map(ex => <button key={ex.id} className={exercise.id === ex.id ? 'active' : ''} onClick={() => setExerciseId(ex.id)} aria-pressed={exercise.id === ex.id}>
        {t(ex.name)}<small>{t("1RM visé")} {weightText(ex.target, weightUnit)}</small>
      </button>)}</div>
      <div className="force-exercise-heading"><h3>{t(exercise.name)}</h3><span>{exercise.weighted ? t("Lest ajouté") : t("Charge totale")} {t("· pas de")} {weightText(exercise.step, weightUnit)}</span></div>
      {exercise.weighted && block.bodyWeight === undefined && <p className="force-error" role="status">{t("Ce bloc utilise encore l’ancien calcul. Renseigne ton poids du corps puis recalcule les charges.")}</p>}
      <details className="force-exercise-settings"><summary><Icon name="chevron-down" size={16}/>{t('Réglages de l’exercice')}<span>{t('1RM visé, poids du corps et calcul des charges')}</span></summary><StrengthLoadEditor key={`${selected?.id}-${exercise.id}-${exercise.target}-${block.bodyWeight}-${exercise.setReductionPercent}`} exercise={exercise} bodyWeight={block.bodyWeight} saving={saving} onApply={(target, bodyWeight, reductionPercent) => {
        try {
          const next=updateStrengthLoads(latestBlock.current!, exercise.id, target, bodyWeight, reductionPercent);
          setBlock(next);
          setDirty(true); setMessage(''); setError('');
          void persist(next,selected!.name,selected,t('Charges recalculées et enregistrées.'));
        } catch (err) { setError(err instanceof Error ? t(err.message) : t('Vérifie les informations saisies.')); }
      }}/></details>
      <StrengthSessions key={`${selected?.id}-${exercise.id}`} block={block} exercise={exercise} disabled={dirty || saving} onSave={next=>persist(next,selected!.name,selected,t('Séances du bloc enregistrées.'))}/>
      <fieldset className="force-editor" disabled={saving}>
        <div className="force-week-tabs" aria-label={t("Semaine du bloc")}>{weeks.map(week => <button type="button" key={week} aria-pressed={activeWeek === week} onClick={() => setActiveWeek(week)}>{t("Sem.")} {week}</button>)}</div>
        <p className="force-help">{t("Enregistrement automatique en quittant le champ ou avec Entrée.")} · {t("Réduction par série au-delà de 3 (%)")} {n(exercise.setReductionPercent ?? DEFAULT_SET_REDUCTION_PERCENT)} %</p>
        <div className="force-weeks">{weeks.filter(week => week === activeWeek).map(week => <section className="force-week" data-active={activeWeek === week} key={week}>
          <header><h4>{t("Semaine")} {week}</h4><span>RPE {n(exercise.prescriptions.find(row => row.week === week)?.rpe ?? 0)}</span></header>
          {exercise.prescriptions.filter(row => row.week === week).map(row => <div className="force-prescription" key={row.id}>
            <div className="force-prescription-heading"><div><span className="force-session-row-label">{t('Séance')} {strengthSessionPlans(exercise).find(plan=>plan.id===strengthSessionKey(row))!.index} · {t(strengthMovement(exercise,row).name)}</span><strong>{row.sets ?? DEFAULT_STRENGTH_SETS} × {row.reps} reps</strong></div><small>{n(Number(strengthPrescriptionPercentage(exercise,row).toFixed(2)))} {t("% du 1RM")}</small></div>
            <label>{t("Nombre de séries")}<select aria-label={`${t('Nombre de séries')} · ${t(strengthMovement(exercise,row).name)} · ${t('Séance')} ${strengthSessionPlans(exercise).find(plan=>plan.id===strengthSessionKey(row))!.index} · ${t('Semaine')} ${row.week} · ${row.reps} reps`} value={row.sets ?? DEFAULT_STRENGTH_SETS} onChange={event => {
              const sets = Number(event.target.value);
              setBlock(previous => previous && updateStrengthSets(previous, exercise.id, row.id, sets));
              setDirty(true); setMessage('');
            }}>{Array.from({ length: MAX_STRENGTH_SETS }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label>
            <label>{t("Charge prévue")} ({weightUnit})<StrengthWeightInput weight={row.weight} unit={weightUnit} disabled={saving} label={`${t("Charge prévue")} ${t(strengthMovement(exercise,row).name)} · ${t('Séance')} ${strengthSessionPlans(exercise).find(plan=>plan.id===strengthSessionKey(row))!.index} · ${t("semaine")} ${row.week}, ${row.reps} reps (${weightUnit})`}
              onChange={weight=>{if(weight!==row.weight)updatePrescription(row.id,{weight});}}
              onCommit={weight=>{
                if(!dirty && weight===row.weight)return;
                const next={...latestBlock.current!,exercises:latestBlock.current!.exercises.map(ex=>({...ex,prescriptions:ex.prescriptions.map(item=>item.id===row.id?{...item,weight}:item)}))};
                setBlock(next);setDirty(true);void persist(next,selected!.name,selected,t('Charge enregistrée automatiquement.'));
              }}/></label>
            {row.weight !== plannedRows.find(planned => planned.id === row.id)?.weight && <button className="force-link" onClick={() => {
              updatePrescription(row.id, { weight: plannedRows.find(planned => planned.id === row.id)!.weight });
            }}>{t("Rétablir le calcul RPE")}</button>}
            <p className="force-help">{row.performances.length + sessionsForBlock.reduce((sum,session)=>sum+session.exercises.reduce((count,ex)=>count+ex.sets.filter(set=>set.prescriptionId===row.id).length,0),0)} {t('séries dans l’historique')}</p>
            {row.performances.map((perf, perfIndex) => <div className="force-result" key={perfIndex}>
              <strong>{weightText(perf.weight, weightUnit)} × {perf.reps} · RPE {n(perf.rpe)}</strong>
              <small>{new Date(perf.date).toLocaleDateString(locale())}{perf.note && ` · ${perf.note}`}</small>
              <button className="force-link" onClick={() => {
                if (confirm(t("Retirer cette performance du bloc ?"))) updatePrescription(row.id, { performances: row.performances.filter((_, i) => i !== perfIndex) });
              }}>{t("Retirer")}</button>
            </div>)}
            {onRecordSession && selected && <button type="button" className="btn btn-secondary btn-small" disabled={dirty || saving} onClick={()=>onRecordSession(selected,row.week,row.id)}>{t('Enregistrer ces séries réalisées')}</button>}
          </div>)}
        </section>)}</div>
      </fieldset>
      {(dirty || saving) && <div className="force-save"><span>{t("Modifications à enregistrer")}<small>{t("La date des performances est ajoutée automatiquement.")}</small></span><button className="btn btn-primary" disabled={saving} onClick={() => void persist(block, selected!.name, selected)}>{saving ? t("Enregistrement…") : t("Enregistrer le bloc")}</button></div>}
      {dirty && <p className="force-help">{t("Enregistre le bloc avant de quitter cette page ou de changer de bloc.")}</p>}
      {!!block.archivedExercises?.length && <details className="force-panel"><summary>{t('Performances archivées')}</summary>
        {block.archivedExercises.map((ex,i)=>ex.prescriptions.map(row=>row.performances.map((perf,j)=>
          <p key={i+'-'+row.id+'-'+j}>{new Date(perf.date).toLocaleDateString(locale())} · {t(strengthMovement(ex,row).name)} · {weightText(perf.weight,weightUnit)} × {perf.reps} · RPE {perf.rpe} {perf.note}</p>)))}
      </details>}
      <TrainingHistory sessions={sessionsForBlock} onRemove={onRemoveSession}/>
    </>}

    <details className="force-panel force-rpe">
      <summary>{t("Tableau RPE · % du 1RM")}</summary>
      <p>{t("Référence fournie pour les calculs. Les colonnes correspondent au nombre de répétitions.")}</p>
      <div className="force-table-scroll"><table><caption>{t("Pourcentage du 1RM selon le RPE et les répétitions")}</caption><thead><tr><th scope="col">RPE / Reps</th>{Array.from({ length: 12 }, (_, i) => <th scope="col" key={i}>{i + 1}</th>)}</tr></thead>
        <tbody>{RPE_TABLE.map(row => <tr key={row.rpe}><th scope="row">{n(row.rpe)}</th>{row.percentages.map((percentage, i) => <td key={i} style={{ backgroundColor: `hsl(${(100 - percentage) * 2.7} 65% 78%)` }}>{n(percentage)} %</td>)}</tr>)}</tbody>
      </table></div>
    </details>
    </div>
  </section>;
}
