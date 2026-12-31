// Temporada simulada con el generador REAL del panel (sin Firebase): crea torneos, juega las jornadas y las finales,
// y revisa las reglas por su cuenta (jugador por jugador, sin usar empalmes.js para revisar). Lo usa correr.mjs.
const R=new URL('../../public/js/admin/',import.meta.url).href;
const {generarJornada}=await import(R+'jornada/generador.js');
const E=await import(R+'jornada/empalmes.js');
const D=await import(R+'torneos/dominio.js');
const {DIAS,ESQUEMA,slotKey}=await import(R+'comun/horarios.js');
export const SLOTS=DIAS.flatMap(d=>ESQUEMA[d].map(h=>slotKey(d,h)));
const CAN=['rapido','mini6','f7'], TAM=[7,8,9,10,10,10,12,18,9,10];
export const azar=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const mezcla=(l,r)=>{l=[...l];for(let i=l.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[l[i],l[j]]=[l[j],l[i]]}return l};
// m = equipos promedio por persona; holgura = horarios permitidos por torneo (null = todos)
export function crear({modo,m,holgura,seed}){
  const r=azar(seed),ts=[];
  const defs=modo==='A'?CAN.flatMap(c=>TAM.map((n,i)=>[c,n,i])):TAM.map((n,i)=>[CAN[i%3],n,i]);
  const lugares=defs.reduce((s,d)=>s+d[1]*15,0),P=Math.max(300,Math.round(lugares/m));
  // bolsa: todas las personas salen una vez antes de repetir → promedio m
  let bolsa=[];
  for(const [c,n,i] of defs){
    const id=`${c}${i+1}`,usados=new Set();
    const saca=()=>{for(let v=0;v<bolsa.length;v++){const p=bolsa[bolsa.length-1-v];if(!usados.has(p)){bolsa.splice(bolsa.length-1-v,1);usados.add(p);return p}}
      bolsa=[...mezcla([...Array(P).keys()],r),...bolsa];return saca()};
    ts.push({id,nombre:id,cancha:c,status:'activo',games:[],configLiguilla:null,
      equipos:Array.from({length:n},(_,k)=>({nombre:`${id}-E${k+1}`,jugadores:Array.from({length:15},()=>{const p=saca();return{nombre:`J${p}`,jugadorId:`p${p}`}})})),
      horariosPermitidos:holgura?mezcla(SLOTS,r).slice(0,Math.min(57,Math.ceil(n/2*holgura))):[...SLOTS]});
  }
  return {ts,r,P};
}
const plant=t=>Object.fromEntries(t.equipos.map(e=>[e.nombre,e.jugadores]));
function jugar(t,p,cuando,r){
  const pl=t._pl??=plant(t);const lado=n=>{const js=pl[n].map(j=>({...j,goles:0}));for(let g=Math.floor(r()*7);g>0;g--)js[Math.floor(r()*15)].goles++;return{nombre:n,jugadores:js}};
  const local=lado(p.local),visitor=lado(p.visitor),g={local,visitor,timestamp:cuando};
  if(D.golesDe(local)===D.golesDe(visitor))g.ganadorShootouts=r()<.5?p.local:p.visitor;
  t.games.push(g);return g;
}
export function semanaActual(ts,orden=CAN,blo=new Set()){
  const jor={},sin={};
  for(const c of orden){const o=E.bloqueos(E.ocupados(c,ts,jor));const r=generarJornada(ts.filter(t=>t.cancha===c),{},blo,o,{llenar:true});jor[c]=r.partidos;sin[c]=r.sinPartido}
  return{jor,sin};
}
export function revisar(ts,jor,err){ // independiente de empalmes.js
  const T=Object.fromEntries(ts.map(t=>[t.id,t]));let empalmes=0;const porJug={};
  for(const k of SLOTS){const quien=new Map();for(const c of CAN){const p=jor[c]?.[k];if(!p)continue;const t=T[p.torneoId],pl=t._pl??=plant(t);
    if(!t.horariosPermitidos.includes(k))err('fuera de horario');if(t.cancha!==c)err('cancha ajena');if(!pl[p.local]||!pl[p.visitor]||p.local===p.visitor)err('cruce inválido');
    for(const n of[p.local,p.visitor])for(const j of pl[n]||[]){if(quien.has(j.jugadorId))empalmes++;quien.set(j.jugadorId,1);const dia=k.split('-')[0];const q=(porJug[j.jugadorId]??={});(q[dia]??=[]).push(SLOTS.indexOf(k))}}}
  const v={};for(const c of CAN)for(const p of Object.values(jor[c]||{}))for(const n of[p.local,p.visitor])v[n]=(v[n]||0)+1;
  if(Object.values(v).some(x=>x>2))err('más de 2 por semana');
  let maxDia=0,seguidos=0;for(const q of Object.values(porJug))for(const l of Object.values(q)){maxDia=Math.max(maxDia,l.length);l.sort((a,b)=>a-b);for(let i=1;i<l.length;i++)if(l[i]-l[i-1]===1)seguidos++}
  return{empalmes,maxDia,seguidos,dobles:Object.values(v).filter(x=>x===2).length};
}
export function resumenCruces(t){const m=new Map(),pj=Object.fromEntries(t.equipos.map(e=>[e.nombre,0]));
  for(const g of t.games){const a=g.local.nombre,b=g.visitor.nombre;const k=[a,b].sort().join('|');m.set(k,(m.get(k)||0)+1);pj[a]++;pj[b]++}
  const n=t.equipos.length,tot=n*(n-1)/2;return{tot,faltan:tot-m.size,max:Math.max(0,...m.values()),pjMin:Math.min(...Object.values(pj)),pjMax:Math.max(...Object.values(pj))}}
export function temporada(cfg,semanas=18,gen=(ts)=>semanaActual(ts)){
  const {ts,r}=crear(cfg),errs={},err=e=>errs[e]=(errs[e]||0)+1;const X={sin:{rapido:0,mini6:0,f7:0},empalmes:0,maxDia:0,seguidos:0,dobles:0,partidos:0,errs,completo:{}};
  const base=Date.parse('2026-01-05T00:00:00Z');
  for(let w=1;w<=semanas;w++){const{jor,sin}=gen(ts,w,cfg);const v=revisar(ts,jor,err);X.empalmes+=v.empalmes;X.maxDia=Math.max(X.maxDia,v.maxDia);X.seguidos+=v.seguidos;X.dobles+=v.dobles;
    for(const c of CAN){X.sin[c]+=sin[c].length;for(const[k,p]of Object.entries(jor[c])){X.partidos++;jugar(ts.find(t=>t.id===p.torneoId),p,new Date(base+w*6048e5+SLOTS.indexOf(k)*6e4).toISOString(),r)}}
    for(const t of ts)if(!X.completo[t.id]&&!resumenCruces(t).faltan)X.completo[t.id]=w}
  X.cruces=ts.map(t=>({id:t.id,n:t.equipos.length,...resumenCruces(t),completo:X.completo[t.id]||null}));
  return{X,ts,r,err};
}
// Ganador del último partido del cruce, contado aquí con los goles (sin usar dominio.js)
function gano(t,c){const g=t.games.findLast(g=>[g.local.nombre,g.visitor.nombre].sort().join()===[c.local,c.visitante].sort().join());
  const n=l=>l.jugadores.reduce((s,j)=>s+j.goles,0),a=n(g.local),b=n(g.visitor);return a>b?g.local.nombre:b>a?g.visitor.nombre:g.ganadorShootouts}
export function finales({ts,r,err}){
  const F={semanas:0,sinCupo:0,empalmes:0,rondas:{},campeones:{},partidos:0,errs:{}};
  let mom=Date.now()+1e3;const elim=new Set();
  for(const t of ts){const q=t.equipos.length<8?4:8;t.configLiguilla=D.iniciarLiguilla(t,q);t.status='liguilla';t._q=q;t._lig=0}
  while(ts.some(t=>!t.configLiguilla.campeon)&&F.semanas<25){F.semanas++;
    const act=ts.filter(t=>!t.configLiguilla.campeon),pend=act.reduce((s,t)=>s+D.crucesPendientes(t).length,0);
    const{jor}=semanaActual(act);const v=revisar(act,jor,err);F.empalmes+=v.empalmes;let n=0;
    for(const c of CAN)for(const p of Object.values(jor[c])){n++;const t=act.find(t=>t.id===p.torneoId);if(elim.has(p.local)||elim.has(p.visitor))err('juega eliminado');if(!D.crucesPendientes(t).some(x=>x.local===p.local&&x.visitante===p.visitor))err('cruce que no toca');jugar(t,p,new Date(mom+=6e4).toISOString(),r);t._lig++}
    F.partidos+=n;F.sinCupo+=pend-n;
    for(const t of act)if(!D.crucesPendientes(t).length){const a=D.avanzarLiguilla(t);if(a.error){err('avanzar: '+a.error);continue}const rr=t.configLiguilla.rondaActual;for(const c of D.partidosDe(a.config.rondas[rr])){if(c.ganador!==gano(t,c))err('avanza quien perdió');elim.add(c.ganador===c.local?c.visitante:c.local)}t.configLiguilla=a.config;if(a.campeon)F.campeones[t.id]={campeon:a.campeon,lugar:t.configLiguilla.equiposClasificados.indexOf(a.campeon)+1,semana:F.semanas}}}
  for(const t of ts){if(!t.configLiguilla.campeon)err('sin campeón');if(t._lig!==t._q-1)err('número de partidos de liguilla')}
  return F;
}
