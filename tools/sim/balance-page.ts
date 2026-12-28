// La page de l'équilibrage : une page HTML autonome, dessinée dans le navigateur à partir des mesures.

export const SAMPLE = 5
export type Curves = Record<'level' | 'leg' | 'purse' | 'spent' | 'low', number[]>
export type PlayerMeasure = {
  curves: Curves
  ko: { from: number; to: number; pct: number | null }[]
  steps: Record<'lv10' | 'lv20' | 'lv30' | 'lv50' | 'leg1' | 'leg4', number | null>
  marks: Record<'purse200' | 'spentPct200' | 'goldPerPrompt' | 'ko200' | 'koPer200' | 'low200', number>
}
export type Measure = { label: string; date: string; players: Record<'moyen' | 'sense' | 'passif', PlayerMeasure> }
/** Les fourchettes visées par joueur (tools/balance/cibles.json) : [mini, maxi]. Un joueur absent n'a pas de cible. */
export type Targets = Partial<Record<keyof Measure['players'], Record<string, [number, number]>>>

const STYLE = `
.viz-root{color-scheme:light;--bg:#fff;--card:#f6f6f4;--ink:#191919;--ink2:#666;--grid:#e2e2e2;--s1:#257de0;--s2:#f47230;--band:rgba(0,0,0,.07)}
@media (prefers-color-scheme:dark){.viz-root{color-scheme:dark;--bg:#191919;--card:#222;--ink:#efefef;--ink2:#a4a4a4;--grid:#363636;--s1:#338ced;--s2:#e76624;--band:rgba(255,255,255,.1)}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 -apple-system,system-ui,sans-serif}
main{max-width:1200px;margin:0 auto;padding:20px 16px 40px}h1{font-size:21px;margin:0}h2{font-size:16px;margin:28px 0 8px}p{margin:4px 0}
.dim,small{color:var(--ink2)}.controls{display:flex;flex-wrap:wrap;gap:10px 18px;margin:14px 0;align-items:center}
select{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--grid);border-radius:6px;padding:4px 6px;max-width:260px}
.key{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}.k1{background:var(--s1)}.k2{background:var(--s2)}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}.tile{background:var(--card);border-radius:8px;padding:10px 12px}
.tile b{display:block;font-size:24px;line-height:1.25}.tile .state{font-weight:600}.tile span,.tile small{display:block}
.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr));gap:14px}
figure{margin:0;background:var(--card);border-radius:8px;padding:12px;position:relative}figcaption small{display:block}svg{display:block;width:100%;height:auto;margin-top:6px}
.g{stroke:var(--grid)}text{fill:var(--ink2);font-size:12px;font-variant-numeric:tabular-nums}text.v{fill:var(--ink)}
path{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.l1{stroke:var(--s1)}.l2{stroke:var(--s2)}.f1{fill:var(--s1)}.f2{fill:var(--s2)}
circle{stroke:var(--card);stroke-width:2}.band{fill:var(--band)}.link{stroke:var(--ink2);stroke-width:1.5;opacity:.5}.cross{stroke:var(--ink2)}
.tip{position:absolute;pointer-events:none;background:var(--bg);border:1px solid var(--grid);border-radius:6px;padding:6px 8px;font-size:12px;top:44px;z-index:2;white-space:nowrap}
.scroll{overflow-x:auto}table{border-collapse:collapse;font-variant-numeric:tabular-nums;white-space:nowrap}th,td{text-align:right;padding:5px 12px 5px 0;border-bottom:1px solid var(--grid)}th:first-child{text-align:left}th{font-weight:600}
ul{padding-left:18px;color:var(--ink2)}`

const SCRIPT = `
const D=JSON.parse(document.getElementById('data').textContent),{all,targets,sample,shown}=D;let T={}
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';')
const nf=(v,d=0)=>v==null?'jamais':v.toLocaleString('fr-FR',{maximumFractionDigits:d})
const nice=v=>{if(v<=0)return 1;const p=10**Math.floor(Math.log10(v));return [1,1.2,1.6,2,2.4,3,4,5,6,8,10].find(m=>m*p>=v)*p}
const STEPS=[['lv10','Niveau 10'],['lv20','Niveau 20'],['lv30','Niveau 30'],['lv50','Niveau 50'],['leg1','1re légendaire'],['leg4','4 légendaires']]
// low / high : ce que veut dire être sous ou au-dessus de la cible
const GOALS=[['lv30','Niveau 30','prompts',0,'steps','trop rapide','trop lent'],['leg1','1re légendaire','prompts',0,'steps','trop facile','trop long'],['leg4','4 légendaires','prompts',0,'steps','trop facile','trop long'],['spentPct200','Or dépensé en 200 prompts','%',0,'marks','l’or ne sert pas assez','bien'],['ko200','Prompts avec un KO','%',1,'marks','trop facile','trop dur'],['low200','PV au plus bas (moyenne)','% du max',0,'marks','trop dur','trop facile']]
const COLS=[...STEPS.map(([k,n])=>[n,p=>nf(p.steps[k])]),['Or par prompt',p=>nf(p.marks.goldPerPrompt)],['Or en poche à 200',p=>nf(p.marks.purse200)],['Or dépensé à 200',p=>nf(p.marks.spentPct200)+' %'],['Prompts avec KO',p=>nf(p.marks.ko200,1)+' %'],['KO par prompt',p=>nf(p.marks.koPer200,2)],['PV au plus bas',p=>nf(p.marks.low200)+' %']]
function hover(fig,svg,W,at){const tip=document.createElement('div');tip.className='tip';tip.hidden=true;fig.append(tip)
 svg.addEventListener('pointermove',e=>{const b=svg.getBoundingClientRect(),h=at((e.clientX-b.left)/b.width*W,(e.clientY-b.top)*W/b.width);if(!h){tip.hidden=true;return}
  tip.innerHTML=h;tip.hidden=false;const x=e.clientX-b.left;tip.style.left=Math.max(4,x>b.width/2?x-tip.offsetWidth-8:x+24)+'px'})
 svg.addEventListener('pointerleave',()=>{tip.hidden=true;const c=svg.querySelector('.cross');if(c)c.setAttribute('visibility','hidden')})}
function fig(title,note,svg){const f=document.createElement('figure');f.innerHTML='<figcaption><b>'+title+'</b><small>'+note+'</small></figcaption>'+svg;$('charts').append(f);return[f,f.querySelector('svg')]}
function lines(title,note,series,o={}){const W=460,H=210,l=46,r=52,t=10,b=24,n=series[0].v.length,top=o.max||nice(Math.max(1,...series.flatMap(s=>s.v)))
 const x=i=>l+i/(n-1)*(W-l-r),y=v=>H-b-v/top*(H-t-b);let s=''
 if(o.band)s+='<rect class="band" x="'+l+'" width="'+(W-l-r)+'" y="'+y(o.band[1])+'" height="'+(y(o.band[0])-y(o.band[1]))+'"/>'
 for(let k=0;k<=4;k++){const v=top*k/4;s+='<line class="g" x1="'+l+'" x2="'+(W-r)+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="'+(l-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+(top>=10000?nf(v/1000,1)+'k':nf(v,1))+'</text>'}
 for(let p=100;p<=shown;p+=100)s+='<text x="'+x(p/sample-1)+'" y="'+(H-6)+'" text-anchor="middle">'+p+'</text>'
 for(const q of series)s+='<path class="l'+q.c+'" d="'+q.v.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('')+'"/>'
 const e=series.map(q=>[q,y(q.v[n-1])]);const near=e.length>1&&Math.abs(e[0][1]-e[1][1])<14
 e.forEach(([q,yy],i)=>{s+='<circle class="f'+q.c+'" cx="'+x(n-1)+'" cy="'+yy+'" r="4"/>';if(!near||i===e.length-1)s+='<text class="v" x="'+(x(n-1)+8)+'" y="'+(yy+4)+'">'+(top>=10000?nf(q.v[n-1]/1000,0)+'k':nf(q.v[n-1],1))+'</text>'})
 const[f,g]=fig(title,note,'<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+title+'">'+s+'<line class="cross" y1="'+t+'" y2="'+(H-b)+'" visibility="hidden"/></svg>')
 hover(f,g,W,px=>{const i=Math.max(0,Math.min(n-1,Math.round((px-l)/(W-l-r)*(n-1)))),c=g.querySelector('.cross');c.setAttribute('x1',x(i));c.setAttribute('x2',x(i));c.setAttribute('visibility','visible')
  return 'Prompt '+(i+1)*sample+series.slice().reverse().map(q=>'<br><span class="key k'+q.c+'"></span>'+esc(q.n)+' : <b>'+nf(q.v[i],1)+(o.unit||'')+'</b>').join('')})}
function steps(cur,ref,cn,rn){const W=460,l=108,r=44,row=32,H=STEPS.length*row+30,top=nice(Math.max(...STEPS.flatMap(([k])=>[cur.steps[k]||0,ref?ref.steps[k]||0:0]))),x=v=>l+v/top*(W-l-r);let s=''
 for(let k=0;k<=4;k++){const v=top*k/4;s+='<line class="g" x1="'+x(v)+'" x2="'+x(v)+'" y1="4" y2="'+(H-22)+'"/><text x="'+x(v)+'" y="'+(H-6)+'" text-anchor="middle">'+nf(v)+'</text>'}
 STEPS.forEach(([k,n],i)=>{const y=i*row+20,a=cur.steps[k],b=ref&&ref.steps[k];if(T[k])s+='<rect class="band" rx="3" x="'+x(T[k][0])+'" width="'+(x(Math.min(top,T[k][1]))-x(T[k][0]))+'" y="'+(y-11)+'" height="22"/>'
  s+='<text class="v" x="0" y="'+(y+4)+'">'+n+'</text>';if(a!=null&&b!=null)s+='<line class="link" x1="'+x(b)+'" x2="'+x(a)+'" y1="'+y+'" y2="'+y+'"/>'
  if(b!=null)s+='<circle class="f2" cx="'+x(b)+'" cy="'+y+'" r="5.5"/>';if(a!=null)s+='<circle class="f1" cx="'+x(a)+'" cy="'+y+'" r="5.5"/>'
  s+='<text class="v" x="'+(Math.max(x(a||0),x(b||0))+10)+'" y="'+(y+4)+'">'+nf(a)+'</text>'})
 const[f,g]=fig('Combien de prompts pour y arriver ?','Le chiffre est celui de la version regardée. Zone grise : la cible.','<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Prompts par palier">'+s+'</svg>')
 hover(f,g,W,(px,py)=>{const q=STEPS[Math.floor((py-4)/row)];return q&&q[1]+'<br><span class="key k1"></span>'+esc(cn)+' : <b>'+nf(cur.steps[q[0]])+'</b>'+(ref?'<br><span class="key k2"></span>'+esc(rn)+' : <b>'+nf(ref.steps[q[0]])+'</b>':'')+(T[q[0]]?'<br>Cible : '+T[q[0]].join(' à '):'')})}
function bars(cur,ref,cn,rn){const W=460,H=210,l=46,r=8,t=16,b=24,ks=cur.ko,top=nice(Math.max(4,...ks.map(k=>k.pct||0),...(ref?ref.ko.map(k=>k.pct||0):[]))),bw=(W-l-r)/ks.length,y=v=>H-b-v/top*(H-t-b);let s=''
 for(let k=0;k<=4;k++){const v=top*k/4;s+='<line class="g" x1="'+l+'" x2="'+(W-r)+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="'+(l-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+nf(v,1)+' %</text>'}
 const name=k=>k.to>100?k.from+' et +':k.from+'-'+(k.to-1)
 ks.forEach((k,i)=>{const c=l+bw*(i+.5),bar=(v,xx,cl)=>v==null?'':'<path style="stroke:none" class="f'+cl+'" d="M'+xx+' '+y(0)+'V'+(y(v)+Math.min(4,y(0)-y(v)))+'q0 -'+Math.min(4,y(0)-y(v))+' 4 -'+Math.min(4,y(0)-y(v))+'h12q4 0 4 '+Math.min(4,y(0)-y(v))+'V'+y(0)+'z"/>'
  if(ref)s+=bar(ref.ko[i].pct,c-21,2);s+=bar(k.pct,ref?c+1:c-10,1)+'<text class="v" x="'+(ref?c+11:c)+'" y="'+(y(k.pct||0)-4)+'" text-anchor="middle">'+(k.pct==null?'–':nf(k.pct,1))+'</text><text x="'+c+'" y="'+(H-6)+'" text-anchor="middle">'+name(k)+'</text>'})
 const[f,g]=fig('Prompts avec un KO, par niveau du héros','En %. « – » : niveau trop peu joué pour avoir un chiffre.','<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="KO par niveau">'+s+'</svg>')
 const val=k=>k.pct==null?'pas de chiffre':nf(k.pct,2)+' %'
 hover(f,g,W,px=>{const i=Math.floor((px-l)/bw),k=ks[i];return k&&'Niveaux '+name(k)+'<br><span class="key k1"></span>'+esc(cn)+' : <b>'+val(k)+'</b>'+(ref?'<br><span class="key k2"></span>'+esc(rn)+' : <b>'+val(ref.ko[i])+'</b>':'')})}
function draw(){const A=all[$('cur').value],B=$('ref').value===''?null:all[$('ref').value],pl=$('player').value;T=targets[pl]||{};const a=A.players[pl],b=B&&B.players[pl]
 $('legend').innerHTML='<span class="key k1"></span>'+esc(A.label)+(B?' &nbsp; <span class="key k2"></span>'+esc(B.label):'')
 $('tiles').innerHTML=GOALS.map(([k,n,u,d,g,lo,hi])=>{const v=a[g][k],w=b&&b[g][k],[m,M]=T[k]||[],st=m==null?'':v==null||v>M?'▲ '+hi:v<m?'▼ '+lo:'✓ dans la cible'
  return '<div class="tile"><span>'+n+'</span><b>'+nf(v,d)+'</b><small>'+u+(b?' · avant : '+nf(w,d):'')+'</small><span class="state">'+st+'</span><small>'+(m==null?'pas de cible':'cible : '+m+' à '+M)+'</small></div>'}).join('')
 $('charts').replaceChildren();const two=k=>[...(b?[{n:B.label,c:2,v:b.curves[k]}]:[]),{n:A.label,c:1,v:a.curves[k]}]
 steps(a,b,A.label,B&&B.label);bars(a,b,A.label,B&&B.label)
 lines('Niveau du héros','Selon le nombre de prompts joués.',two('level'))
 lines('Légendaires portées','Sur 4, en moyenne.',two('leg'),{max:4})
 lines('Or en poche','Ce qui reste après les achats : plus ça monte, moins l’or sert.',two('purse'),{unit:' or'})
 lines('Or dépensé','Au total depuis le début.',two('spent'),{unit:' or'})
 lines('PV au plus bas pendant un prompt','En % du max. Zone grise : la cible. Plus bas, c’est plus tendu.',two('low'),{max:100,unit:' %',band:T.low200})
 $('table').innerHTML='<thead><tr><th>Version</th>'+COLS.map(c=>'<th>'+c[0]+'</th>').join('')+'</tr></thead><tbody>'+all.map(m=>'<tr><th>'+esc(m.label)+'</th>'+COLS.map(c=>'<td>'+c[1](m.players[pl])+'</td>').join('')+'</tr>').join('')+'</tbody>'}
const o=all.map((m,i)=>'<option value="'+i+'">'+esc(m.label)+'</option>').join('');$('cur').innerHTML=o;$('ref').innerHTML='<option value="">aucune</option>'+o
$('cur').value=all.length-1;$('ref').value=all.length>1?all.length-2:''
for(const i of ['cur','ref','player'])$(i).addEventListener('change',draw);draw()`

export function balanceHtml(all: Measure[], targets: Targets, meta: { seeds: number; shown: number }): string {
  const data = JSON.stringify({ all, targets, sample: SAMPLE, shown: meta.shown }).replace(/</g, '\\u003c')
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vibe Sorcery · équilibrage</title><style>${STYLE}</style></head>
<body class="viz-root"><main><h1>Vibe Sorcery · équilibrage</h1><p class="dim">Des parties simulées avec le vrai moteur du jeu, ${meta.seeds} par version, toujours les mêmes prompts.</p>
<div class="controls"><label>Version <select id="cur"></select></label><label>Comparée à <select id="ref"></select></label><label>Joueur <select id="player"><option value="moyen">moyen : s’en occupe parfois</option><option value="sense">appliqué : s’équipe à chaque prompt</option><option value="passif">ne touche à rien</option></select></label></div>
<div id="tiles" class="tiles"></div><p id="legend" style="margin:20px 0 8px"></p><div id="charts" class="charts"></div>
<h2>Toutes les versions</h2><p class="dim">Les paliers sont en nombre de prompts.</p><div class="scroll"><table id="table"></table></div>
<h2>À savoir</h2><ul><li>Le joueur simulé dépense selon une règle fixe : une nouvelle façon de dépenser l’or doit lui être apprise, sinon la courbe ne bouge pas.</li><li>Les prompts sont inventés. Ils servent à comparer deux versions, pas à prédire une vraie partie au prompt près.</li><li>Chaque type de joueur a ses cibles : qui joue peu avance moins vite, qui s’en occupe à chaque prompt avance bien plus vite, et c’est voulu. Elles sont dans tools/balance/cibles.json.</li></ul>
</main><script type="application/json" id="data">${data}</script><script>${SCRIPT}</script></body></html>
`
}
