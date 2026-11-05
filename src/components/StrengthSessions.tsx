import { useState } from 'react';
import { BENCH_VARIANTS, configureStrengthSession, DEFAULT_STRENGTH_SETS, MAX_STRENGTH_SESSIONS, MAX_STRENGTH_SETS, planStrengthLoads, removeStrengthSession, strengthSessionPlans, updateStrengthSessionCoefficient } from '../strength';
import type { BenchVariant, StrengthBlock, StrengthExercise, StrengthSessionConfig } from '../strength';
import { locale, t, useLanguage, useWeightUnit } from '../i18n';
import { parseDecimalInput, toDisplayWeight } from '../weightUnits';
import { DecimalInput } from './DecimalInput';
import { Icon } from './Icon';
import { NutritionModal } from './NutritionModal';
import '../strengthSessions.css';

export function StrengthCoefficientEditor({percent,disabled,onSave,label}:{percent:number;disabled:boolean;onSave:(percent:number)=>Promise<boolean>;label:string}) {
  const [value,setValue]=useState(String(percent));
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const parsed=parseDecimalInput(value);
  return <form className="force-coefficient-editor" onSubmit={event=>{
    event.preventDefault();if(disabled || saving)return;
    if(!Number.isFinite(parsed) || parsed<50 || parsed>100){setError(t('Choisis un coefficient de charge entre 50 et 100 %.'));return;}
    setSaving(true);setError('');void Promise.resolve().then(()=>onSave(parsed)).then(ok=>{if(!ok)setError(t('Enregistrement impossible. Tes saisies sont conservées à l’écran ; réessaie.'));}).catch(error=>setError(t(error instanceof Error?error.message:'Enregistrement impossible. Réessaie.'))).finally(()=>setSaving(false));
  }}><label>{t('Coefficient de charge (%)')}<DecimalInput required min={50} max={100} step={0.5} value={value} disabled={disabled || saving} aria-label={`${t('Coefficient de charge (%)')} · ${label}`} onChange={event=>setValue(event.target.value)}/></label><button type="submit" className="btn btn-secondary btn-small" disabled={disabled || saving || !Number.isFinite(parsed) || parsed===percent || parsed<50 || parsed>100}><Icon name="refresh" size={16}/>{t(saving?'Enregistrement…':'Appliquer au bloc')}</button><small>{t('Recalcule les charges de cette séance sur toutes les semaines. Les séries, répétitions et performances enregistrées sont conservées.')}</small>{error && <p className="training-error" role="alert">{error}</p>}</form>;
}

function SessionEditor({ exercise, bodyWeight, initial, onSave, onClose }: {
  exercise: StrengthExercise; bodyWeight: number; initial?: ReturnType<typeof strengthSessionPlans>[number];
  onSave: (config: StrengthSessionConfig) => Promise<boolean>; onClose: () => void;
}) {
  const unit = useWeightUnit();
  const [variant,setVariant]=useState<BenchVariant>(initial?.row.variant ?? 'standard');
  const [reps,setReps]=useState(String(initial?.row.reps ?? 6));
  const [sets,setSets]=useState(initial?.row.sets ?? DEFAULT_STRENGTH_SETS);
  const [percent,setPercent]=useState(String(initial?.row.variantPercent ?? BENCH_VARIANTS.find(item=>item.id===variant)!.percent));
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const config:StrengthSessionConfig={variant,reps:Number(reps),sets,variantPercent:variant==='standard'?100:parseDecimalInput(percent)};
  let preview:number|undefined;
  try {
    if (!Number.isInteger(config.reps) || config.reps<1 || config.reps>12) throw new Error();
    const row={...exercise.prescriptions[0],reps:config.reps,sets,variant,variantPercent:config.variantPercent};
    preview=planStrengthLoads({...exercise,prescriptions:[row]},bodyWeight)[0].weight;
  } catch { /* The form keeps the draft and validates before saving. */ }
  const locked=initial?.hasLegacyPerformances;
  return <NutritionModal title={t(initial?'Modifier la séance programmée':'Ajouter une séance par semaine')} subtitle={t(exercise.name)} busy={saving} onClose={onClose}>
    <form className="force-session-form" onSubmit={event=>{
      event.preventDefault();if(saving)return;setSaving(true);setError('');
      void Promise.resolve().then(()=>onSave(config)).then(ok=>{if(ok)onClose();else setError(t('Enregistrement impossible. Tes saisies sont conservées à l’écran ; réessaie.'));}).catch(error=>setError(t(error instanceof Error?error.message:'Vérifie les informations saisies.'))).finally(()=>setSaving(false));
    }}>
      <p className="training-hint">{t('Cette séance est programmée chaque semaine du bloc. Les autres séances et les performances déjà enregistrées sont conservées.')}</p>
      <fieldset disabled={saving}>
        {exercise.id==='bench' && <label>{t('Variante du bench')}<select value={variant} disabled={locked} onChange={event=>{
          const next=event.target.value as BenchVariant;setVariant(next);setPercent(String(BENCH_VARIANTS.find(item=>item.id===next)!.percent));
        }}>{BENCH_VARIANTS.map(item=><option key={item.id} value={item.id}>{t(item.name)}</option>)}</select></label>}
        <div className="force-session-inputs"><label>{t('Nombre de séries')}<select value={sets} onChange={event=>setSets(Number(event.target.value))}>{Array.from({length:MAX_STRENGTH_SETS},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label><label>{t('Répétitions par série')}<input type="number" inputMode="numeric" min={1} max={12} step={1} required disabled={locked} value={reps} onChange={event=>setReps(event.target.value)}/></label></div>
        {variant!=='standard' && <>
          <label>{t('Coefficient de charge (%)')}<DecimalInput min={50} max={100} step={0.5} required value={percent} onChange={event=>setPercent(event.target.value)}/></label>
          <p className="training-hint">{t('Appliqué à la charge RPE du bench classique, à répétitions et séries identiques, avant arrondi. Ce n’est pas un pourcentage direct de ton 1RM ni une mesure de ton maximum sur la variante.')}</p>
          <details className="force-coefficient-source"><summary>{t('Comment le coefficient par défaut est calculé')}</summary><p>{t('Repères de départ inspirés des fourchettes de l’article : Larsen (75 + 85) / 2 = 80 % ; tempo (60 + 75) / 2 = 67,5 %. Leur application à la charge RPE est une règle prudente de l’application, pas une conversion scientifique validée. Ajuste selon ton RPE réel.')}</p><a href="https://www.powerlifting-fa.com/guides/variantes-bench-press-spoto-larsen-board-press-powerlifting" target="_blank" rel="noreferrer">Powerlifting FA · {t('Variantes du bench')}</a><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7126254/" target="_blank" rel="noreferrer">{t('Étude : tempo et charge maximale')}</a></details>
          <p className="force-session-technique">{t(variant==='larsen'?'Larsen : pas de leg drive, fesses au contact du banc.':'Tempo 3-1-1-0 : descente 3 s, pause basse 1 s, montée 1 s, aucune pause en haut.')}</p>
        </>}
        {locked && <p className="training-hint">{t('La variante et les répétitions restent verrouillées pour préserver les anciennes performances de cette séance.')}</p>}
        <div className="force-session-preview"><span>{t('Charge indicative · première semaine')}</span><strong>{preview===undefined?'—':toDisplayWeight(preview,unit).toLocaleString(locale(),{maximumFractionDigits:2})} <small>{unit}</small></strong><p>{t('Le RPE de chaque semaine, le volume et le pas d’arrondi restent pris en compte. Commence léger et ajuste selon ton ressenti.')}</p></div>
      </fieldset>
      {error && <p className="training-error" role="alert">{error}</p>}
      <div className="nutrition-actions"><button type="submit" className="btn btn-primary" disabled={saving || preview===undefined}>{t(saving?'Enregistrement…':initial?'Enregistrer la séance':'Ajouter et enregistrer')}</button><button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>{t('Annuler')}</button></div>
    </form>
  </NutritionModal>;
}

export function StrengthSessions({ block, exercise, disabled, onSave }: {
  block:StrengthBlock; exercise:StrengthExercise; disabled:boolean; onSave:(next:StrengthBlock)=>Promise<boolean>;
}) {
  useLanguage();
  const plans=strengthSessionPlans(exercise);
  const [editor,setEditor]=useState<string>();
  const [removing,setRemoving]=useState<string>();
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const selected=plans.find(plan=>plan.id===editor);
  const removePlan=plans.find(plan=>plan.id===removing);
  return <details className="force-session-manager" aria-label={t('Séances hebdomadaires de cet exercice')}>
    <summary className="force-session-summary"><span>{t('Mes séances par semaine')}</span><span className="count-pill">{plans.length}</span><Icon name="chevron-down" size={18}/></summary>
    <header><div><p>{plans.length} / {MAX_STRENGTH_SESSIONS} · {t('Une séance supplémentaire ne remplace pas les autres.')}</p></div><button type="button" className="btn btn-secondary btn-small" disabled={disabled || plans.length>=MAX_STRENGTH_SESSIONS} onClick={()=>setEditor('new')}><Icon name="plus" size={17}/>{t('Ajouter une séance')}</button></header>
    <div className="force-session-list">{plans.map(plan=><article key={plan.id}>
      <div><strong>{t('Séance')} {plan.index} · {t(plan.movement.name)}</strong><small>{plan.row.reps} {t('répétitions')} · {t((plan.row.variant ?? 'standard')==='standard'?'Calcul RPE classique':'Coefficient de charge')} {(plan.row.variant ?? 'standard')!=='standard' && `${(plan.row.variantPercent ?? BENCH_VARIANTS.find(item=>item.id===plan.row.variant)!.percent).toLocaleString(locale())} %`}</small></div>
      <div className="force-session-actions"><button type="button" className="btn btn-secondary btn-small" disabled={disabled} aria-label={`${t('Modifier la séance programmée')} · ${t('Séance')} ${plan.index} · ${t(plan.movement.name)}`} onClick={()=>setEditor(plan.id)}><Icon name="edit" size={16}/>{t('Modifier')}</button><button type="button" className="btn btn-secondary btn-small" disabled={disabled || plans.length<=1 || plan.hasLegacyPerformances} title={plan.hasLegacyPerformances?t('Cette séance contient des performances historiques et ne peut pas être supprimée.'):undefined} aria-label={`${t('Retirer la séance programmée')} · ${t('Séance')} ${plan.index} · ${t(plan.movement.name)}`} onClick={()=>{setError('');setRemoving(plan.id);}}><Icon name="trash" size={16}/></button></div>
      {(plan.row.variant ?? 'standard')!=='standard' && <StrengthCoefficientEditor key={`${plan.id}-${plan.row.variantPercent}`} percent={plan.row.variantPercent ?? BENCH_VARIANTS.find(item=>item.id===plan.row.variant)!.percent} label={`${t('Séance')} ${plan.index} · ${t(plan.movement.name)}`} disabled={disabled} onSave={percent=>onSave(updateStrengthSessionCoefficient(block,exercise.id,plan.id,percent))}/>}
    </article>)}</div>
    {editor && <SessionEditor key={editor} exercise={exercise} bodyWeight={block.bodyWeight ?? 0} initial={selected} onClose={()=>setEditor(undefined)} onSave={config=>{
      const coefficientOnly=selected && config.variant!=='standard' && config.variant===selected.row.variant && config.reps===selected.row.reps && config.sets===(selected.row.sets ?? DEFAULT_STRENGTH_SETS);
      return onSave(coefficientOnly?updateStrengthSessionCoefficient(block,exercise.id,selected.id,config.variantPercent):configureStrengthSession(block,exercise.id,editor==='new'?undefined:editor,config));
    }}/>}
    {removePlan && <NutritionModal title={t('Retirer la séance programmée')} subtitle={`${t('Séance')} ${removePlan.index} · ${t(removePlan.movement.name)}`} busy={saving} onClose={()=>setRemoving(undefined)}><p className="training-hint">{t('La programmation de cette séance sera retirée de toutes les semaines. Les entraînements datés déjà enregistrés restent conservés dans l’historique et les statistiques.')}</p>{error && <p className="training-error" role="alert">{error}</p>}<div className="nutrition-actions"><button className="btn btn-secondary" disabled={saving} onClick={()=>setRemoving(undefined)}>{t('Annuler')}</button><button className="btn btn-danger" disabled={saving} onClick={()=>{
      setSaving(true);setError('');void Promise.resolve().then(()=>onSave(removeStrengthSession(block,exercise.id,removePlan.id))).then(ok=>{if(ok)setRemoving(undefined);else setError(t('Enregistrement impossible. Réessaie.'));}).catch(error=>setError(t(error instanceof Error?error.message:'Enregistrement impossible. Réessaie.'))).finally(()=>setSaving(false));
    }}>{t(saving?'Enregistrement…':'Retirer')}</button></div></NutritionModal>}
  </details>;
}
