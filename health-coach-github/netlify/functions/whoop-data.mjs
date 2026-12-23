import {uid,getTok} from '../lib.mjs';
const B='https://api.prod.whoop.com/developer/v2/';
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const r1=v=>v==null?null:Math.round(v*10)/10;
const hrs=sc=>{const x=sc&&sc.stage_summary;return x?Math.round((x.total_light_sleep_time_milli+x.total_slow_wave_sleep_time_milli+x.total_rem_sleep_time_milli)/36e5*10)/10:null};
const gj=async(p,tk)=>{const r=await fetch(B+p,{headers:{Authorization:'Bearer '+tk}});return{s:r.status,j:r.ok?await r.json():null}};
// WHOOP's own method for "current recovery": take the current cycle, then fetch the recovery of THAT cycle.
// The recovery list is only used for trends and for an honestly labelled fallback.
const run=async tk=>{
const cy=await gj('cycle?limit=7',tk);if(cy.s===401)return{unauth:1};if(!cy.j)return{err:'WHOOP cycle request failed (status '+cy.s+')'};
const cyc=cy.j.records||[],cur=cyc[0];if(!cur)return{err:'WHOOP returned no cycle yet'};
const [rc,rcCol,slCol,wk]=await Promise.all([gj('cycle/'+cur.id+'/recovery',tk),gj('recovery?limit=7',tk),gj('activity/sleep?limit=7',tk),gj('activity/workout?limit=25',tk)]);
if([rc,rcCol,slCol,wk].some(x=>x.s===401))return{unauth:1};
const recs=(rcCol.j&&rcCol.j.records)||[],slps=((slCol.j&&slCol.j.records)||[]).filter(x=>!x.nap),cr=rc.j;
let recState='none',R=null,recAt=null,older=null;
if(cr){recState=cr.score_state==='SCORED'?'today':cr.score_state==='PENDING_SCORE'?'pending':'unscorable';recAt=cr.updated_at||cr.created_at||null;if(recState==='today')R=cr.score||null}
if(!R){const o=recs.find(x=>x.score_state==='SCORED'&&x.score);if(o)older={rec:o.score.recovery_score,at:o.created_at||o.updated_at||null}}
let S1=null,sleepEnd=null,sleepState='none';
if(cr&&cr.sleep_id){const sl=await gj('activity/sleep/'+cr.sleep_id,tk);if(sl.s===401)return{unauth:1};if(sl.j&&sl.j.score){S1=sl.j.score;sleepEnd=sl.j.end||null;sleepState='linked'}}
if(!S1){const f=slps.find(x=>x.score_state==='SCORED'&&x.score);if(f){S1=f.score;sleepEnd=f.end||null;sleepState='latest'}}
return{connected:true,asOf:new Date().toISOString(),cycle:{id:cur.id,start:cur.start||null,end:cur.end||null},recState,recAt,sleepState,sleepEnd,older,
wo:wk.j?(wk.j.records||[]).map(w=>{const c=w.score||{};return{id:String(w.id),n:w.sport_name||'activity',s:w.start,m:Math.round((new Date(w.end)-new Date(w.start))/6e4),st:r1(c.strain),hr:c.average_heart_rate??null,mx:c.max_heart_rate??null,kc:c.kilojoule!=null?Math.round(c.kilojoule/4.184):null,km:c.distance_meter?Math.round(c.distance_meter/10)/100:null}}):null,woErr:wk.j?null:wk.s,
latest:{rec:R?R.recovery_score:null,hrv:R&&R.hrv_rmssd_milli!=null?Math.round(R.hrv_rmssd_milli):null,rhr:R?R.resting_heart_rate:null,sleepH:hrs(S1),sleepP:S1?S1.sleep_performance_percentage:null,strain:r1(cur.score&&cur.score.strain)},
rec:recs.map(x=>({d:(x.created_at||'').slice(0,10),v:x.score?x.score.recovery_score:null})),
hrv:recs.map(x=>x.score&&x.score.hrv_rmssd_milli!=null?Math.round(x.score.hrv_rmssd_milli):null),
rhr:recs.map(x=>x.score?x.score.resting_heart_rate:null),
sleep:slps.map(x=>({d:(x.end||'').slice(0,10),v:hrs(x.score)})),
cyc:cyc.map(x=>({d:(x.start||'').slice(0,10),s:x.start||null,st:(x.step_count!=null?x.step_count:(x.score&&x.score.step_count!=null?x.score.step_count:null)),v:x.score?r1(x.score.strain):null}))}};
export default async req=>{const u=await uid(req);if(!u)return J({error:'auth'},401);let t=await getTok(u);if(!t)return J({connected:false});
let o=await run(t);if(o.unauth){t=await getTok(u,true);if(!t)return J({connected:false});o=await run(t)}
if(o.unauth)return J({connected:true,error:'WHOOP rejected the login. Tap Connect Whoop again.'});
if(o.err)return J({connected:true,error:o.err});
return J(o)};
