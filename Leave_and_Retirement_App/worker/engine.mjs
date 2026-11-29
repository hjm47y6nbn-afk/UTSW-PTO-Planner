export const initial = {
  snapshot:'2026-11-29',pto:287.67,vacation:210.92,sick:1325.52,floating:8,
  anniversary:'2010-09-01',extraService:0,fte:1,dayHours:8,frequency:'monthly',nextAccrual:'2026-11-30',
  reservationMode:'gross',order:'floating',capMode:'published',crossing:'partial',sameDay:'leave-first',
  terminalAccrual:true,finalAccrual:false,confirmed:false,retirement:'2027-08-31',lastClinical:'2027-06-30',
  vacationStart:'2027-07-01',vacationEnd:'2027-08-30',hourly:0,leadDays:14,
  events:['2026-11-30','2026-12-28','2026-12-29','2026-12-30','2026-12-31'].map((date,i)=>({id:'reserved-'+i,date,hours:8,status:'approved',label:'Reserved vacation',allocation:'auto'})),
  holidays:['2026-12-25','2027-01-01','2027-01-18','2027-05-31','2027-06-18','2027-07-05'],
  history:[]
};
export const iso=d=>d.toISOString().slice(0,10);
export const day=s=>new Date(s+'T12:00:00Z');
export const addDays=(s,n)=>{let d=day(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
export function years(s,date){const a=day(s.anniversary),b=day(date);return Math.max(0,b.getUTCFullYear()-a.getUTCFullYear()-(b.getUTCMonth()<a.getUTCMonth()||(b.getUTCMonth()===a.getUTCMonth()&&b.getUTCDate()<a.getUTCDate())?1:0)+Number(s.extraService||0))}
export function rules(s,date){let y=years(s,date),annual=(160+4*Math.min(y,20))*s.fte;let cap=s.capMode==='exact'?annual*1.35:Math.round((160+4*Math.min(y,20))*1.35)*s.fte;let payout=(y<2?180:y<5?244:y<10?268:y<15?292:y<20?340:y<25?388:y<30?436:y<35?484:532);return {years:y,annual,cap,payout}}
export function workday(s,date){return ![0,6].includes(day(date).getUTCDay())&&!s.holidays.includes(date)}
export function interval(s,start,end){let out=[];if(!start||!end||end<start)return out;for(let d=start;d<=end&&out.length<4000;d=addDays(d,1))if(workday(s,d))out.push({id:'scenario-'+d,date:d,hours:s.dayHours,status:'tentative',label:'Scenario vacation',allocation:'auto'});return out}
export function accrualDates(s,end){let out=[],d=s.nextAccrual;for(let i=0;d&&d<=end&&i<1200;i++){if(d>=s.snapshot)out.push(d);if(s.frequency==='biweekly')d=addDays(d,14);else {let x=day(d);x.setUTCMonth(x.getUTCMonth()+2,0);d=iso(x)}}return out}
export function simulate(s,end,additional=[]){
  let p=+s.pto,v=+s.vacation,f=+s.floating,earned=0,lost=0,usedPto=0,usedVac=0,usedFloat=0,shortfall=0,firstRisk=null,ledger=[],paused=p>=rules(s,s.snapshot).cap-1e-8,resumeAfter=null;
  const events=[...s.events.filter(e=>!['cancelled','posted'].includes(e.status)&&e.date>=s.snapshot&&(s.reservationMode!=='net'||e.status==='tentative')), ...additional];
  // Scenario intervals replace a reservation on the same date instead of charging it twice.
  const dedup=new Map();for(const e of events){if(e.date<=end){const old=dedup.get(e.date);dedup.set(e.date,old?{...old,hours:Math.max(old.hours,e.hours)}:e)}}
  const dates=new Set([...dedup.keys(),...accrualDates(s,end)]);let ad=new Set(accrualDates(s,end));
  const record=(date,kind,amount,note='')=>ledger.push({date,kind,amount,note,pto:p,vacation:v,floating:f,total:p+v});
  record(s.snapshot,'Snapshot',0);
  for(const d of [...dates].sort()){
    const leave=()=>{const e=dedup.get(d);if(!e)return;let n=+e.hours,uf=0,up=0,uv=0;
      if(e.allocation==='floating'||(e.allocation==='auto'&&s.order==='floating')){uf=Math.min(f,n);f-=uf;n-=uf}
      if(e.allocation!=='floating'){up=Math.min(p,n);p-=up;n-=up;uv=Math.min(v,n);v-=uv;n-=uv}
      if(up>0&&paused&&p<rules(s,d).cap-1e-8&&!resumeAfter)resumeAfter=d;
      usedPto+=up;usedVac+=uv;usedFloat+=uf;shortfall+=n;record(d,'Leave',uf+up+uv,`${e.label}: floating ${uf.toFixed(2)}, PTO ${up.toFixed(2)}, prior vacation ${uv.toFixed(2)}${n?' • insufficient '+n.toFixed(2):''}`)};
    const accrue=()=>{if(!ad.has(d))return;if((!s.terminalAccrual&&d>s.lastClinical)||(!s.finalAccrual&&d===end))return;
      // Anniversary rate becomes effective only on a pay period starting after the anniversary.
      let start;if(s.frequency==='monthly')start=d.slice(0,8)+'01';else start=addDays(d,-13);
      const r=rules(s,addDays(start,-1)),grant=+(r.annual/(s.frequency==='monthly'?12:26)).toFixed(4),room=Math.max(0,r.cap-p);
      if(paused&&resumeAfter&&start>resumeAfter){paused=false;resumeAfter=null}
      let actual=paused?0:s.crossing==='full-only'?(room+1e-8>=grant?grant:0):Math.min(grant,room);let missed=grant-actual;
      if(missed>1e-6&&!firstRisk)firstRisk={date:d,hours:missed,grant,cap:r.cap};p+=actual;if(p>=r.cap-1e-8){paused=true;resumeAfter=null}earned+=actual;lost+=missed;record(d,'Accrual',actual,missed>1e-6?'Constrained: '+missed.toFixed(2)+' h not accrued':'')};
    if(s.sameDay==='leave-first'){leave();accrue()}else{accrue();leave()}
  }
  const r=rules(s,end),total=p+v;record(end,'Separation',0);return {pto:p,vacation:v,floating:f,total,earned,lost,usedPto,usedVac,usedFloat,shortfall,firstRisk,payout:Math.min(total,r.payout),excess:Math.max(0,total-r.payout),cap:r.payout,ledger};
}
export function solve(s,end){
  const baseline=simulate(s,end),r=rules(s,end);if(baseline.excess<.001)return {result:baseline,events:[],hours:0,start:null};
  let slots=[];for(let d=addDays(end,-1);d>s.snapshot&&slots.length<1500;d=addDays(d,-1))if(workday(s,d)&&d>s.lastClinical&&!s.events.some(e=>e.date===d&&!['cancelled','posted'].includes(e.status)))slots.push(d);
  let chosen=[],result=baseline;
  for(const d of slots){chosen.push({id:'solve-'+d,date:d,hours:s.dayHours,status:'tentative',label:'Calculated additional vacation',allocation:'auto'});result=simulate(s,end,chosen);if(result.total<=r.payout+.0001){let current=chosen.at(-1),lo=0,hi=s.dayHours;for(let j=0;j<12;j++){let mid=(lo+hi)/2;current.hours=mid;let x=simulate(s,end,chosen);if(x.total>r.payout)lo=mid;else hi=mid}current.hours=Math.ceil(hi*4)/4;result=simulate(s,end,chosen);break}}
  return {result,events:chosen.sort((a,b)=>a.date.localeCompare(b.date)),hours:chosen.reduce((n,e)=>n+e.hours,0),start:chosen.length?chosen[0].date:null,feasible:result.excess<.01};
}
export function candidateEnd(s){let d=s.lastClinical;for(let i=0;i<730;i++){d=addDays(d,1);const extra=interval(s,addDays(s.lastClinical,1),addDays(d,-1));let x=simulate(s,d,extra);if(x.excess<.01&&x.shortfall<.01)return {date:d,result:x,days:extra.length}}return null}
export function validate(s){if(!s||typeof s!=='object')return false;for(const k of ['pto','vacation','floating','sick','extraService','fte','dayHours','hourly','leadDays'])if(typeof s[k]!=="number"||!Number.isFinite(s[k])||s[k]<0)return false;if(!Number.isInteger(s.extraService))return false;if(s.fte<.5||s.fte>1||s.dayHours<=0||s.dayHours>24)return false;for(const k of ['snapshot','anniversary','nextAccrual','retirement','lastClinical','vacationStart','vacationEnd'])if(!/^\d{4}-\d{2}-\d{2}$/.test(s[k])||Number.isNaN(+day(s[k]))||iso(day(s[k]))!==s[k])return false;if(s.retirement<s.snapshot||day(s.retirement)-day(s.snapshot)>3660*86400000)return false;if(!['monthly','biweekly'].includes(s.frequency)||!['gross','net'].includes(s.reservationMode)||!['floating','pto'].includes(s.order)||!['published','exact'].includes(s.capMode)||!['partial','full-only'].includes(s.crossing)||!['leave-first','accrual-first'].includes(s.sameDay))return false;if(!Array.isArray(s.events)||s.events.length>500||!Array.isArray(s.holidays)||s.holidays.length>500)return false;return s.events.every(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&!Number.isNaN(+day(e.date))&&iso(day(e.date))===e.date&&e.hours>=0&&e.hours<=24&&typeof e.label==='string'&&e.label.length<=200&&['approved','tentative','taken','posted','cancelled'].includes(e.status)&&['auto','floating','pto'].includes(e.allocation))&&s.holidays.every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(+day(d)))}
