'use strict';
const metrics = {
  strike: {label:'Strike rate', unit:'runs per 100 balls', formula:'100.0 * SUM(runs) / COUNT(*)', meaning:'Batter runs per 100 legal balls in this extras-free sample.'},
  boundary: {label:'Boundary share', unit:'%', formula:'100.0 * SUM(runs IN (4, 6)) / COUNT(*)', meaning:'Percentage of sampled deliveries hit for four or six.'},
  speed: {label:'Mean tracked speed', unit:'km/h', formula:'AVG(speed)', meaning:'Arithmetic mean over observed speeds. Missing readings are excluded.'}
};
const examples = [...document.querySelectorAll('[data-q]')];
const field = document.querySelector('#question');
const thread = document.querySelector('#thread');
let result=thread;
const opening = examples[0].dataset.q;
let db, previous;
function parse(question, resolved) {
  let words = question.toLowerCase().replace(/[’']/g,'').replace(/[?,.!]/g,' ').trim();
  const take = re => {const m=words.match(re); if(m) words=words.replace(re,' '); return m;};
  const follow = take(/^(?:how does that change\b|and\b|what about\b|now\b|only\b|instead\b)/);
  if(follow && !previous) throw Error('Run a question first to establish the scope.');
  const p = follow ? {...previous} : {group:'batter',min:0};
  const metric = take(/\b(?:strike rate|scoring rate|boundary (?:share|percentage|rate)|average speed|mean speed|pace coverage)\b/);
  if(metric) p.metric = /speed|pace/.test(metric[0])?'speed':/boundary/.test(metric[0])?'boundary':'strike';
  const group = take(/\bby (phase|season|club|batter)s?\b/);
  if(group) p.group=group[1];
  const phase = take(/\b(death|middle|powerplay)(?: overs?)?\b/);
  if(phase)p.phase=phase[1][0].toUpperCase()+phase[1].slice(1);
  const season=take(/\b(202[3-5])\b/);
  if(season)p.season=Number(season[0]);
  const club=take(/\b(harbour|orchard)(?: xi)?\b/);
  if(club)p.club=club[1][0].toUpperCase()+club[1].slice(1);
  const floor=take(/\b(?:at least|minimum(?: of)?) (\d+) (?:balls|deliveries)\b/);
  if(floor)p.min=Number(floor[1]);
  const name=take(/\b(?:(?:virat|arun) kohli|eli moss|tara shah|noor finn|ira cole|kohli)s?\b/);
  let candidates=[];
  if(name){
    const mention=name[0].replace(/s$/,'');
    candidates=players.filter(n=>n.toLowerCase().includes(mention));
    p.player=resolved||candidates[0];
  }
  if(take(/\ball seasons\b/))delete p.season;
  if(take(/\ball phases\b/))delete p.phase;
  if(take(/\ball clubs\b/))delete p.club;
  words=words.replace(/\b(rank|compare|show|me|the|by|batters|batting|players|in|during|for|with|at|of|their|across|to|please|and|only|what|is|was)\b/g,' ').trim();
  if(words||!p.metric)throw Error('This question is outside the demo grammar. Try strike rate, boundary share or average speed, grouped by batter, phase, club or season. Filter by club, player, phase, 2023–2025, or a minimum ball count.');
  return {p,candidates};
}
function execute(p){
  const filters=['club','season','phase','player'].filter(k=>p[k]!==undefined);
  const sql=['SELECT '+p.group+' AS cohort,','       ROUND('+metrics[p.metric].formula+', 2) AS value,','       COUNT(*) AS balls, COUNT(speed) AS tracked','FROM balls'];
  if(filters.length)sql.push('WHERE '+filters.map(k=>(k==='player'?'batter':k)+' = ?').join(' AND '));
  sql.push('GROUP BY '+p.group,'HAVING COUNT(*) >= ?','ORDER BY '+(p.group==='season'?'cohort ASC':'value DESC, cohort ASC'));
  const params=[...filters.map(k=>p[k]),p.min];
  const stmt=db.prepare(sql.join('\n'));const rows=[];
  try{stmt.bind(params);while(stmt.step())rows.push(stmt.getAsObject());}finally{stmt.free();}
  return {rows,sql:sql.join('\n'),params};
}
function node(tag,text,parent=result){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;}
function run(resolved){
  const question=field.value.trim();
  if(!db || !question)return;
  thread.querySelectorAll('article button').forEach(b=>b.disabled=true);
  const turn=node('div','',thread);turn.className='turn';
  node('p',question,turn).className='user';
  result=node('article','',turn);
  field.value='';
  turn.scrollIntoView({block:'start'});

  try{
    const {p,candidates}=parse(question,resolved);
    if(candidates.length>1&&!resolved){
      node('h2','Which Kohli?');node('p','Two batters match this surname. Choose the identity to use for this question.');
      candidates.forEach(n=>node('button',n).onclick=()=>{field.value=question;run(n);});return;
    }
    const {rows,sql,params}=execute(p);
    previous=p;
    const comparePhases=p.metric==='strike' && p.group==='season' && p.phase==='Death';
    const baseline=new Map();
    if(comparePhases){
      const allPhases={...p};delete allPhases.phase;
      for(const row of execute(allPhases).rows) baseline.set(row.cohort,row.value);
    }
    const m=metrics[p.metric];
    node('small','CRICKET LAB');node('h2',m.label+' by '+p.group);
    const scope=[p.club,p.player,p.phase,p.season,p.min?'Minimum '+p.min+' balls':null].filter(Boolean);
    node('p',scope.join(' · ')||'All sampled deliveries');
    if(p.player==='Virat Kohli' && p.metric==='strike' && p.group==='season' && !p.phase){
      const q='How does that change in the death overs?';
      node('button',q).onclick=()=>ask(q);
    }
    if(rows.length){
      const row=rows[0];
      node('p',p.group==='season'?rows.map(r=>r.cohort+': '+(r.value??'unavailable')).join(' · ')+' '+m.unit:row.cohort+' leads this comparison at '+(row.value??'unavailable')+' '+m.unit+' across '+row.balls+' sampled balls.');
      const chart=node('div','');chart.className='chart';chart.setAttribute('aria-hidden','true');
      const max=Math.max(1,...rows.map(r=>r.value));
      rows.forEach(r=>{const line=node('div','',chart);node('span',r.cohort,line);const bar=node('i','',line);bar.style.width=(100*r.value/max)+'%';node('b',r.value??'—',line);});
      const wrap=node('div','');wrap.className='scroll';const table=node('table','',wrap);
      const head=node('tr','',node('thead','',table));
      [p.group,m.label+' ('+m.unit+')',...(comparePhases?['All phases','Difference']:[]),'Balls',...(p.metric==='speed'?['Tracked','Coverage']:[])].forEach(v=>node('th',v,head));
      const body=node('tbody','',table);
      rows.forEach(r=>{const tr=node('tr','',body);[r.cohort,r.value??'—',...(comparePhases?[baseline.get(r.cohort),(r.value-baseline.get(r.cohort)).toFixed(2)]:[]),r.balls,...(p.metric==='speed'?[r.tracked,Math.round(100*r.tracked/r.balls)+'%']:[])].forEach(v=>node('td',v,tr));});
    }else node('p','No cohort meets these filters and the minimum ball count.');
    const d=node('details','');node('summary','Inspect executed SQL and bindings',d);node('pre',sql+'\n\nBindings: '+JSON.stringify(params),d);
    const coverage=rows.reduce((a,r)=>[a[0]+r.tracked,a[1]+r.balls],[0,0]);
    const checks=node('ul','');checks.className='checks';checks.setAttribute('aria-label','Query checks');
    ['Execution · SQL succeeded','Metric · '+m.label,'Coverage · '+(p.metric==='speed'?coverage[0]+'/'+coverage[1]+' tracked':coverage[1]+' balls'),'Identity · '+(p.player||'all players')].forEach(check=>node('li',check,checks));
    node('h3','What supports this answer?');node('p',m.meaning+' '+(p.metric==='speed'?'Tracked '+coverage[0]+' of '+coverage[1]+' balls across returned groups. Missing speeds can bias the comparison.':p.min?'The minimum applies after grouping. Smaller cohorts drop out.':'No minimum sample size was requested. Check the ball counts before interpreting a ranking.'));
    node('small','Refine this result');const nav=node('nav','');
    ['Only in 2025','Now by season','Now with at least 50 balls'].forEach(q=>node('button',q,nav).onclick=()=>ask(q));
  }catch(e){node('h2','Question needs clarification');node('p',e.message);}
}
function ask(q){field.value=q;run();}
function reset(){previous=undefined;thread.replaceChildren();ask(opening);}
document.querySelector('#reset').onclick=()=>{if(db)reset();};
document.querySelector('form').onsubmit=e=>{e.preventDefault();run();};
examples.forEach(b=>b.onclick=()=>ask(b.dataset.q));
(async()=>{try{const SQL=await initSqlJs();db=new SQL.Database();seed(db);document.querySelector('#run').disabled=false;reset();}catch{thread.textContent='The SQLite runtime could not load. Reload with a network connection or open System architecture above.';}})();
