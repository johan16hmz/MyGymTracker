import { useState } from 'react';
import type { Workout } from '../types';
import type { StrengthBlock } from '../strength';
import { getStrengthWeeks } from '../strength';
import { choices, workoutWeek, liftId, matchLink, normalizeLift } from '../strengthLinks';
import { formatWeight, t } from '../i18n';

type Links = NonNullable<StrengthBlock['workoutLinks']>;
type Props = { block: StrengthBlock; title:string; models:Workout[]; save:(value:Links)=>Promise<void> };
const number = (w:Workout)=>Number(normalizeLift(w.name).match(/\bseance 0*([1-5])\b/)?.[1] ?? 99);

export function StrengthLinks({block,title,models,save}:Props) {
  const weeks = getStrengthWeeks(block);
  const initialWeek = Math.min(block.workoutLinks?.week ?? 1,weeks.length);
  const [week,setWeek] = useState(initialWeek);
  const [links,setLinks] = useState<Links['links']>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  const slots = choices(block,week);
  const sorted = [...models].sort((a,b)=>number(a)-number(b));
  const saved = block.workoutLinks?.links ?? [];
  const count = new Set(saved.map(link=>link.workoutId)).size;
  function suggest() {
    const next = [...(links ?? saved)];
    const used = new Set(next.map(link=>link.slotId));
    for (const w of sorted) {
      if (number(w)===99) continue;
      for (const ex of w.exercises) {
        if (matchLink({...block,workoutLinks:{week,links:next}},w,ex)) continue;
        const id = liftId(ex.name);
        const day = number(w);
        const movement = id==='bench' && day===3 ? 'bench-tempo' : id;
        const candidates = slots.filter(slot=>slot.movement.id===movement);
        const days:Record<string,number[]> = {pullup:[1,5], dips:[1,5], squat:[2,4]};
        const position = days[movement ?? '']?.indexOf(day) ?? -1;
        const slot = movement==='bench' && (day===1 || day===5)
          ? candidates.find(item=>item.row.reps===(day===1 ? 5 : 3))
          : position>=0 && candidates.length>1 ? candidates[position] : candidates.find(item=>!used.has(item.slotId));
        if (!slot || used.has(slot.slotId)) continue;
        used.add(slot.slotId);
        next.push({workoutId:w.id,exerciseId:ex.id,variantId:ex.activeVariantId ?? ex.id,name:normalizeLift(ex.name),movementId:slot.movement.id,slotId:slot.slotId});
      }
    }
    setLinks(next);
  }
  async function apply(value:Links) {
    setBusy(true);setError(false);
    try { const weeksByWorkout = Object.fromEntries(Object.entries(block.workoutLinks?.weeksByWorkout ?? {})
        .filter(([id])=>value.links.some(link=>link.workoutId===id)));
      await save({...value,weeksByWorkout}); setLinks(undefined); }
    catch { setError(true); if (!links) setWeek(initialWeek); }
    finally { setBusy(false); }
  }
  return <section className="lift-links">
    <div className="lift-bar"><div><small>{t('Bloc actuel')}</small><strong>{title}</strong></div>
      <label>{t('Semaine')} <select value={week} disabled={busy} onChange={event=>{
        const next=Number(event.target.value);
        setWeek(next);
        if (!links && count) void apply({week:next,links:saved});
      }}>{weeks.map(w=><option key={w}>{w}</option>)}</select></label>
      <button className="btn btn-secondary" disabled={busy} onClick={()=>{
        setError(false);
        if (links) {setLinks(undefined);setWeek(initialWeek);}
        else if (count) setLinks(saved);
        else suggest();
      }}>{links?t('Annuler'):count?t('Gérer les liens')+' ('+count+')':t('Lier mes séances')}</button>
    </div>
    {links && <fieldset disabled={busy}>
      <p>{t('Les séances 1 à 5 suivent l’ordre du bloc pour chaque mouvement. Vérifie les propositions. Les séries, répétitions et charges suivent la semaine choisie. Délier restaure ton modèle.')}</p>
      <button className="force-link" onClick={suggest}>{t('Suggérer les correspondances')}</button>
      {sorted.map(w=>{
        const localWeek = block.workoutLinks?.weeksByWorkout?.[w.id];
        const slots = choices(block,localWeek ? workoutWeek(block,w.id) : week);
        const active=links.filter(link=>link.workoutId===w.id);
        return <details key={w.id} open={active.length>0 || number(w)!==99}>
          <summary>{w.name} · {active.length} · {t('Semaine')} {localWeek ? workoutWeek(block,w.id) : week}</summary>
          {active.length>0 && <button className="force-link" onClick={()=>setLinks(links.filter(l=>l.workoutId!==w.id))}>{t('Délier cette séance')}</button>}
          {w.exercises.map(ex=>{
            const link=matchLink({...block,workoutLinks:{links,week}},w,ex);
            const value=slots.some(s=>s.slotId===link?.slotId && s.movement.id===link.movementId)?link?.slotId:'';
            return <label key={ex.id}>{ex.name}
              <select value={value ?? ''} onChange={event=>{
                const next=links.filter(l=>l.workoutId!==w.id || l.exerciseId!==ex.id);
                if(event.target.value) next.push({workoutId:w.id,exerciseId:ex.id,variantId:ex.activeVariantId ?? ex.id,name:normalizeLift(ex.name),movementId:slots.find(slot=>slot.slotId===event.target.value)!.movement.id,slotId:event.target.value});
                setLinks(next);
              }}>
                <option value="">{t('Poids du modèle')}</option>
                {slots.map(({slotId,movement,index,row})=><option key={slotId} value={slotId}>{t(movement.name)} · {t('Séance')} {index} · {row.sets ?? 3} × {row.reps} · {formatWeight(row.weight)}</option>)}
              </select>
            </label>;
          })}
        </details>;
      })}
      <div className="lift-bar"><button className="btn btn-primary" onClick={()=>apply({week,links})}>{t('Enregistrer les liens')}</button>
        <button className="btn btn-secondary" onClick={()=>setLinks([])}>{t('Tout délier')}</button></div>
    </fieldset>}
    {error && <p role="alert">{t('Enregistrement impossible. Réessaie.')}</p>}
  </section>;
}

export function WorkoutWeek({block,workout,title,save}:{
  block:StrengthBlock; workout:Workout; title?:string; save:(block:StrengthBlock)=>Promise<void>
}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const links=block.workoutLinks;
  if (!links) return null;
  async function change(value:string) {
    if (!links) return;
    const weeksByWorkout={...links.weeksByWorkout};
    if (value) weeksByWorkout[workout.id]=Number(value);
    else delete weeksByWorkout[workout.id];
    setBusy(true);
    setError(false);
    try { await save({...block,workoutLinks:{...links,weeksByWorkout}}); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="linked-note workout-week">
    <strong>Force{title && ' · '+title}</strong>
    <label>{t('Semaine')}
      <select disabled={busy} value={links.weeksByWorkout?.[workout.id] ? workoutWeek(block,workout.id) : ''}
        onChange={event=>void change(event.target.value)}>
        <option value="">{t('Bloc actuel')} · {links.week}</option>
        {getStrengthWeeks(block).map(n=><option key={n} value={n}>{n}</option>)}
      </select>
    </label>
    {error && <span role="alert">{t('Enregistrement impossible. Réessaie.')}</span>}
  </div>;
}
