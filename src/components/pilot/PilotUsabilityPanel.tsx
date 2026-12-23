import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PILOT_STUDY_LIMIT, studyElapsedSeconds, validStudyCounter } from '../../lib/controlledPilotRc3';
import { STUDY_TASKS, buildStudyCsv, summarizeStudy, type StudyRole, type StudyResult, type StudyTaskId, type StudyOutcome } from '../../lib/pilotUsability';

interface Attempt { taskId: StudyTaskId; started: number; role: StudyRole; clicks: number; errors: number }
const outcomeLabels: Record<StudyOutcome,string> = {independent:'Completada sin ayuda', assisted:'Completada con ayuda', not_completed:'No completada'};

export function PilotUsabilityPanel({role,resetEpoch}:{role:StudyRole;resetEpoch:number}) {
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState<StudyTaskId>(role==='owner'?'owner_calendar':'vet_patient');
  const [attempt,setAttempt]=useState<Attempt|null>(null);
  const [results,setResults]=useState<StudyResult[]>([]);
  const [notice,setNotice]=useState('');
  const [seconds,setSeconds]=useState(0);
  const panel=useRef<HTMLElement>(null);
  const liveAttempt=useRef<Attempt|null>(null);
  const tasks=STUDY_TASKS.filter(t=>t.role===role);
  const current=tasks.find(t=>t.id===selected)||tasks[0];
  const summary=useMemo(()=>summarizeStudy(results),[results]);
  useEffect(()=>{
    if(liveAttempt.current){liveAttempt.current=null;setAttempt(null);setNotice('Medición cancelada al cambiar el perfil o reiniciar la demo. Los resultados terminados se conservan.');}
    setSelected(role==='owner'?'owner_calendar':'vet_patient');
  },[role,resetEpoch]);
  useEffect(()=>{
    if(!attempt)return;
    const tick=()=>setSeconds(studyElapsedSeconds(attempt.started,performance.now()));
    tick();
    const timer=window.setInterval(tick,1000);
    const count=(event:MouseEvent)=>{
      const target=event.target;
      if(!(target instanceof Element)||panel.current?.contains(target)||target.closest('#pilotDemoBanner'))return;
      if(!target.closest('button,a,input,select,textarea,[role="button"],[role="tab"]'))return;
      const active=liveAttempt.current;
      if(active){active.clicks=validStudyCounter(active.clicks+1);setAttempt({...active});}
    };
    const cancelHidden=()=>{
      if(document.hidden && liveAttempt.current){liveAttempt.current=null;setAttempt(null);setNotice('Medición cancelada porque la pestaña dejó de estar visible. Reiníciala para obtener un tiempo válido.');}
    };
    document.addEventListener('visibilitychange',cancelHidden);
    document.addEventListener('click',count,true);
    return()=>{window.clearInterval(timer);document.removeEventListener('click',count,true);document.removeEventListener('visibilitychange',cancelHidden);};
  },[attempt?.started]);
  const begin=()=>{
    if(liveAttempt.current)return;
    if(results.length>=PILOT_STUDY_LIMIT){setNotice('Límite de la sesión alcanzado. Exporta los resultados antes de salir.');return;}
    const next={taskId:current.id,role,started:performance.now(),clicks:0,errors:0};
    liveAttempt.current=next;setAttempt({...next});setSeconds(0);setNotice('');
  };
  const finish=(outcome:StudyOutcome)=>{
    const active=liveAttempt.current;if(!active||active.role!==role)return;
    liveAttempt.current=null;
    setResults(prev=>[...prev,{taskId:active.taskId,outcome,elapsedSeconds:studyElapsedSeconds(active.started,performance.now()),clicks:active.clicks,errors:active.errors}]);
    setAttempt(null);setNotice('Resultado registrado en memoria. No se ha enviado información.');
  };
  const download=()=>{
    const url=URL.createObjectURL(new Blob([buildStudyCsv(results)],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='zoovio-piloto-usabilidad.csv';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <section ref={panel} className={`card zds-study${open ? "" : " zrf-study-compact"}`} aria-label="Evaluación de usabilidad del piloto">
    <div className="bar"><div><h3>Excelencia operativa</h3><p className="muted">Evaluación voluntaria RC3 · solo datos ficticios</p></div><button type="button" className="pp-btn alt" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Ocultar evaluación':'Evaluar tareas'}</button></div>
    {open&&<div className="zds-study-body">
      <p>Usa únicamente los datos ficticios. El observador elige la tarea, mide la ejecución y marca el resultado real; no se recopilan nombres, textos ni registros clínicos. Exporta antes de salir: los resultados se conservan solo en esta sesión.</p>
      <label className="pp-label">Tarea a evaluar<select className="pp-select" disabled={Boolean(attempt)} value={current.id} onChange={e=>setSelected(e.target.value as StudyTaskId)}>{tasks.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
      <p>{current.instruction}</p>
      {!attempt?<button type="button" className="pp-btn" onClick={begin}>Iniciar medición</button>:<div className="zds-study-active"><strong>Medición en curso</strong><p>{seconds} s · {attempt.clicks} clics o activaciones observadas · {attempt.errors} errores marcados</p>
        <div className="controls"><button type="button" className="pp-btn alt" onClick={()=>{liveAttempt.current=null;setAttempt(null);setNotice('Medición cancelada. No se añadió un resultado.');}}>Cancelar medición</button><button type="button" className="pp-btn alt" onClick={()=>{if(liveAttempt.current){liveAttempt.current.errors=validStudyCounter(liveAttempt.current.errors+1);setAttempt({...liveAttempt.current});}}}>Marcar error</button>{(Object.keys(outcomeLabels) as StudyOutcome[]).map(o=><button key={o} type="button" className="pp-btn alt" onClick={()=>finish(o)}>{outcomeLabels[o]}</button>)}</div>
        <small>El conteo no incluye los controles de evaluación ni el banner. No equivale a todas las pulsaciones de teclado. Si ocurre un fallo de seguridad, pérdida de datos o bloqueo, detén la tarea y repórtalo sin información personal.</small></div>}
      <p role="status">{notice}</p>
      <div className="bar"><h4>Resultados observados ({results.length})</h4><button type="button" className="pp-btn alt" onClick={download} disabled={!results.length}>Exportar CSV anónimo</button></div>
      {results.length===0?<p className="muted">Sin mediciones todavía.</p>:<div className="zds-study-results">{summary.filter(r=>r.attempts>0).map(r=><article key={r.id}><strong>{r.label}</strong><p>{r.independent}/{r.attempts} sin ayuda ({r.independentPercent}%) · mediana {r.medianSeconds} s · {r.errorCount} errores</p></article>)}</div>}
      <small className="muted">Resultados descriptivos de intentos, no porcentajes de usuarios únicos. Una muestra pequeña no demuestra cumplimiento del objetivo del 90 %.</small>
    </div>}
  </section>;
}
