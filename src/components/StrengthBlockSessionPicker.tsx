import { BENCH_VARIANTS, MAX_STRENGTH_SESSIONS, MAX_STRENGTH_SETS, resizeStrengthSessions } from '../strength';
import type { StrengthSessionConfig } from '../strength';
import { locale, t } from '../i18n';
import { DecimalInput } from './DecimalInput';
import { parseDecimalInput } from '../weightUnits';
import '../strengthSessions.css';

export function StrengthBlockSessionPicker({exerciseId,name,sessions,onChange}:{
  exerciseId:string;name:string;sessions:StrengthSessionConfig[];onChange:(next:StrengthSessionConfig[])=>void;
}) {
  const update=(index:number,change:Partial<StrengthSessionConfig>)=>onChange(sessions.map((session,i)=>i===index?{...session,...change}:session));
  return <div className="force-block-session-picker">
    <label>{t('Séances par semaine')}<select aria-label={`${t('Séances par semaine')} · ${t(name)}`} value={sessions.length} onChange={event=>onChange(resizeStrengthSessions(sessions,Number(event.target.value)))}>{Array.from({length:MAX_STRENGTH_SESSIONS},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
    <div className="force-block-session-cards">{sessions.map((session,index)=><fieldset className="force-block-session-card" key={index}><legend>{t('Séance')} {index+1}</legend>
      {exerciseId==='bench' && <label>{t('Variante du bench')}<select aria-label={`${t('Variante du bench')} · ${t('Séance')} ${index+1}`} value={session.variant} onChange={event=>{
        const variant=BENCH_VARIANTS.find(item=>item.id===event.target.value)!;update(index,{variant:variant.id,variantPercent:variant.percent});
      }}>{BENCH_VARIANTS.map(variant=><option key={variant.id} value={variant.id}>{t(variant.name)}</option>)}</select></label>}
      <div className="force-session-inputs"><label>{t('Nombre de séries')}<select aria-label={`${t('Nombre de séries')} · ${t(name)} · ${t('Séance')} ${index+1}`} value={session.sets} onChange={event=>update(index,{sets:Number(event.target.value)})}>{Array.from({length:MAX_STRENGTH_SETS},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
      <label>{t('Répétitions par série')}<input required type="number" inputMode="numeric" min={1} max={12} step={1} aria-label={`${t('Répétitions par série')} · ${t(name)} · ${t('Séance')} ${index+1}`} value={session.reps || ''} onChange={event=>update(index,{reps:Number(event.target.value)})}/></label></div>
      {exerciseId==='bench' && session.variant!=='standard' && <><label>{t('Coefficient de charge (%)')}<DecimalInput required min={50} max={100} step={0.5} aria-label={`${t('Coefficient de charge (%)')} · ${t('Séance')} ${index+1}`} value={Number.isFinite(session.variantPercent)?String(session.variantPercent):''} onChange={event=>update(index,{variantPercent:parseDecimalInput(event.target.value)})}/></label><small className="force-help">{t('Coefficient appliqué à la charge RPE avant arrondi.')} {Number.isFinite(session.variantPercent)?session.variantPercent.toLocaleString(locale()):'—'} %</small></>}
    </fieldset>)}</div>
  </div>;
}
