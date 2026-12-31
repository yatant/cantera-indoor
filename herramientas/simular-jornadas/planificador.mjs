// Planificador de referencia: acomoda las 3 canchas juntas y llena los horarios (máx. 2 partidos por equipo). Solo sirve
// para saber si algo es posible; no se usa en la app ni en el panel.
import{SLOTS,azar,temporada,finales,crear}from'./simulador.mjs';
const CAN=['rapido','mini6','f7'];
// Referencia: acomoda las 3 canchas JUNTAS. Ronda del todos contra todos + partidos extra para llenar (máx. 2 por equipo).
export function planificador(llenar){const rnd=azar(77);return(ts,w)=>{
  const M={},sin={};
  for(const c of CAN){const L=M[c]=[];const vez={},pares=new Map(),del=ts.filter(t=>t.cancha===c);const key=(a,b)=>[a,b].sort().join('|');
    for(const t of del)for(const g of t.games){const k=key(g.local.nombre,g.visitor.nombre);pares.set(k,(pares.get(k)||0)+1)}
    const pon=(t,a,b)=>{L.push({t,a,b});vez[a]=(vez[a]||0)+1;vez[b]=(vez[b]||0)+1;const k=key(a,b);pares.set(k,(pares.get(k)||0)+1)};
    const mejor=(t,oblig)=>{let m=null;const es=t.equipos.map(e=>e.nombre);for(let i=0;i<es.length;i++)for(let j=i+1;j<es.length;j++){const a=es[i],b=es[j],va=vez[a]||0,vb=vez[b]||0;if(va>1||vb>1||(oblig&&va&&vb))continue;const s=(pares.get(key(a,b))||0)*10+va+vb+rnd()*.5;if(!m||s<m.s)m={t,a,b,s}}return m};
    for(const t of del){const es=t.equipos.map(e=>e.nombre);if(es.length%2)es.push(null);const n=es.length;let best=null;
      for(let r=0;r<n-1;r++){const g=[es[0],...Array.from({length:n-1},(_,k)=>es[1+(k+r)%(n-1)])];const ps=Array.from({length:n/2},(_,i)=>[g[i],g[n-1-i]]).filter(p=>p[0]&&p[1]);const s=ps.reduce((q,p)=>q+(pares.get(key(...p))||0),0);if(!best||s<best.s)best={s,ps}}
      best.ps.forEach(p=>pon(t,...p));const x=mejor(t,true);if(x&&t.equipos.some(e=>!vez[e.nombre]))pon(t,x.a,x.b)}
    if(llenar)while(L.length<57){let m=null;for(const t of del){const x=mejor(t);if(x&&(!m||x.s<m.s))m=x}if(!m)break;pon(m.t,m.a,m.b)}
    while(L.length<57)L.push(null);
    for(const p of L)if(p){const js=new Set();for(const e of p.t.equipos)if(e.nombre===p.a||e.nombre===p.b)e.jugadores.forEach(j=>js.add(j.jugadorId));p.js=js}
  }
  // local: intercambia horarios dentro de una cancha hasta 0 choques
  const memo=new Map();let id=0;for(const c of CAN)for(const p of M[c])if(p)p.id=id++;
  const choca=(p,q)=>{if(!p||!q)return 0;const k=p.id*1000+q.id;let v=memo.get(k);if(v==null){v=0;for(const j of p.js)if(q.js.has(j)){v=1;break}memo.set(k,v)}return v};
  const costo=(c,p,i)=>p?CAN.reduce((s,d)=>s+(d===c?0:choca(p,M[d][i])),0)+(p.t.horariosPermitidos.includes(SLOTS[i])?0:1):0;
  let malos=0;for(let it=0;it<60000;it++){const mal=[];for(const c of CAN)M[c].forEach((p,i)=>{if(costo(c,p,i))mal.push([c,i])});malos=mal.length;if(!malos)break;
    const[c,i]=mal[Math.floor(rnd()*mal.length)];let b=Infinity,bj=[];for(let j=0;j<57;j++)if(j!==i){const d=costo(c,M[c][i],j)+costo(c,M[c][j],i)-costo(c,M[c][i],i)-costo(c,M[c][j],j);if(d<b){b=d;bj=[j]}else if(d===b)bj.push(j)}
    if(b>0&&rnd()>.1)continue;const j=bj[Math.floor(rnd()*bj.length)];[M[c][i],M[c][j]]=[M[c][j],M[c][i]]}
  // lo que no se pudo: se quita
  for(const c of CAN)M[c].forEach((p,i)=>{if(costo(c,p,i))M[c][i]=null});
  const jor={};for(const c of CAN){jor[c]={};M[c].forEach((p,i)=>{if(p)jor[c][SLOTS[i]]={local:p.a,visitor:p.b,torneoId:p.t.id}});const v=new Set(Object.values(jor[c]).flatMap(p=>[p.local,p.visitor]));sin[c]=ts.filter(t=>t.cancha===c).flatMap(t=>t.equipos.map(e=>e.nombre)).filter(n=>!v.has(n))}
  return{jor,sin}}}
