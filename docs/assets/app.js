'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const safe=u=>/^https?:\/\//i.test(u)?esc(u):'#';
const num=n=>Number(n).toLocaleString('en-US');
const pct=(a,b)=>b?(a/b*100).toFixed(1)+'%':'－';
const roc=y=>(+y-1911)+'年';
const rocDate=d=>{const[a,b,c]=String(d).split('-');return `${+a-1911}.${b}${c?'.'+c:''}`};
const TYPES=['自動續訂','退費機制不明確','內容變更下架','取消訂閱障礙','價格調整','其他消費爭議'];
const ND='未揭露';
const PAGES=[['overview','總覽'],['stats','統計分析'],['cases','案例流程'],['official','官方統計'],['process','流程與建議'],['method','資料說明']];
const D={cases:[],reviews:[],rmeta:null,off:null,recs:[],ctx:null,upload:[],pool:[],pmeta:null};
const S={src:'reviews',y:'',m:'',cat:'',plat:'',region:'',age:'',q:'',page:0,oc:'有線電視',oy:'',cg:'',cc:'',co:'',cq:'',tab:'done',ps:'',pc:'',pp:'',py:'',pg:'',pq:'',pn:0};
let picks=new Set();try{picks=new Set(JSON.parse(localStorage.getItem('ott-picks')||'[]'))}catch{}
const savePicks=()=>{try{localStorage.setItem('ott-picks',JSON.stringify([...picks]))}catch{}};

const get=async(f,opt)=>{try{const r=await fetch('data/'+f,{cache:'no-cache'});if(!r.ok)throw r.status;return await r.json()}catch(e){if(opt)return null;throw e}};
const count=(a,f)=>{const o={};a.forEach(r=>{const k=f(r)||ND;o[k]=(o[k]||0)+1});return o};
const ranked=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-Hant'));

/* ---------- 圖表元件 ---------- */
function bars(entries,total,fmt){
  if(!entries.length)return '<p class="empty">目前條件沒有資料。</p>';
  const mx=Math.max(...entries.map(e=>e[1]),1);
  return '<ul class="bars">'+entries.map(([k,v])=>`<li class="${k===ND||k==='處理中或未揭露'?'dim':''}"><span>${esc(k)}</span><i style="width:${v/mx*100}%"></i><span class="v">${fmt?fmt(v):num(v)}${total?` <small>${pct(v,total)}</small>`:''}</span></li>`).join('')+'</ul>';
}
function columns(labels,vals,o={}){
  const W=1100,H=o.h||230,L=46,B=34,T=18,n=labels.length,w=(W-L)/n,mx=Math.max(...vals,1);
  const p=Math.pow(10,Math.floor(Math.log10(mx))),st=[1,2,5,10].map(x=>x*p/2).find(x=>mx/x<=5&&x>=1)||Math.max(1,p),top=Math.ceil(mx/st)*st,y=v=>T+(H-T-B)*(1-v/top);
  let g='';for(let v=0;v<=top;v+=st)g+=`<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${v?'#e4e9e8':'#9fb0b0'}"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${num(v)}</text>`;
  labels.forEach((l,i)=>{const x=L+i*w,bw=Math.min(w-4,26),h=y(0)-y(vals[i]),bx=x+(w-bw)/2,r=Math.min(2,h);
    g+=`<g class="h" data-tip="${esc((o.tips||labels)[i])}：${num(vals[i])} 件"><rect x="${x}" y="${T}" width="${w}" height="${H-T-B}" fill="transparent"/>${h?`<path d="M${bx} ${y(0)}v${-(h-r)}q0 ${-r} ${r} ${-r}h${bw-2*r}q${r} 0 ${r} ${r}v${h-r}z" ${o.part===i?'class="part"':''}/>`:''}${n<=12&&vals[i]?`<text class="v" x="${x+w/2}" y="${y(vals[i])-6}" text-anchor="middle">${num(vals[i])}</text>`:''}</g>`;
    if(n<=12||i%3===0)g+=`<text x="${x+w/2}" y="${H-14}" text-anchor="middle">${esc(l)}</text>`;});
  return `<div class="scroll"><svg class="plot" style="min-width:${n>12?760:460}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label||'長條圖')}">${g}</svg></div>`;
}
const shade=(v,mx)=>{if(!v)return 'color:#98a2ae';const t=Math.sqrt(v/mx),a=[240,245,250],b=[132,170,209];return `background:rgb(${a.map((x,i)=>Math.round(x+(b[i]-x)*t))})`};
function matrix(rows,cols,cell,o={}){
  const V=rows.map(r=>cols.map(c=>cell(r,c))),mx=Math.max(1,...V.flat().map(v=>v||0)),sum=a=>a.reduce((x,y)=>x+(y||0),0),tot=sum(V.map(sum));
  return `<div class="scroll"><table class="heat"><thead><tr><th>${esc(o.corner||'')}</th>${cols.map(c=>`<th>${esc(o.col?o.col(c):c)}</th>`).join('')}<th>合計</th>${o.share?'<th>占比</th>':''}</tr></thead><tbody>${rows.map((r,i)=>`<tr><th>${esc(o.row?o.row(r):r)}</th>${V[i].map(v=>v===null?'<td class="n" title="尚未屆至">－</td>':`<td class="n h" style="${shade(v,mx)}">${num(v)}</td>`).join('')}<td class="n"><b>${num(sum(V[i]))}</b></td>${o.share?`<td class="n">${pct(sum(V[i]),tot)}</td>`:''}</tr>`).join('')}</tbody>${o.foot===false?'':`<tfoot><tr><th>合計</th>${cols.map((c,j)=>`<td class="n">${num(sum(V.map(r=>r[j])))}</td>`).join('')}<td class="n">${num(tot)}</td>${o.share?'<td class="n">100%</td>':''}</tr></tfoot>`}</table></div>`;
}
const sel=(id,label,opts,v,all='全部')=>`<label>${label}<select data-f="${id}"><option value="">${all}</option>${opts.map(o=>{const[k,t]=Array.isArray(o)?o:[o,o];return `<option value="${esc(k)}"${String(v)===String(k)?' selected':''}>${esc(t)}</option>`}).join('')}</select></label>`;

/* ---------- 資料整備 ---------- */
const YEARS=()=>{const w=(D.rmeta?.window||['2024-01-01','2026-12-31']);const a=+w[0].slice(0,4),b=+w[1].slice(0,4);return Array.from({length:b-a+1},(_,i)=>String(a+i))};
const MONTHS=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
const lastMonth=()=>{const d=D.rmeta?.window?.[1]||'2026-12-31';return d.slice(0,7)};
const source=()=>S.src==='cases'?D.cases:S.src==='upload'?D.upload:D.reviews;
const pass=(r,skip)=>(!S.y||r.date.slice(0,4)===S.y)&&(!S.m||r.date.slice(5,7)===S.m)&&(!S.cat||r.category===S.cat)&&(!S.plat||r.platform===S.plat)&&(!S.region||(r.region||ND)===S.region)&&(!S.age||(r.age||ND)===S.age);
function scanned(ym,plat){let n=0;Object.entries(D.rmeta?.scanned_by_month||{}).forEach(([k,o])=>{if(plat&&k.split('|')[0]!==plat)return;Object.entries(o).forEach(([m,v])=>{if(m.startsWith(ym))n+=v})});return n}

/* ---------- 頁面 ---------- */
const V={};
V.overview=()=>{
  const full=D.cases.filter(c=>c.grade!=='C').length,R=D.reviews,ys=YEARS(),t=ranked(count(R,r=>r.category)).filter(x=>x[0]!=='其他消費爭議');
  const refuse=D.cases.filter(c=>c.outcome==='業者拒絕').length,gov=D.cases.filter(c=>/消保官|調解|行政調查/.test(c.stage)).length;
  return `<h1>近三年 OTT 消費爭議總覽</h1>
  <p class="abs">${R.length?`${roc(ys[0])}至${roc(ys.at(-1))}，自 ${num(scanned(''))} 則應用程式商店評論判別出 <b>${num(R.length)}</b> 則消費爭議。可歸類的爭議以<b>${t[0][0]}</b>（${t[0][1]} 則）最多，其次為<b>${t[1][0]}</b>（${t[1][1]} 則）與<b>${t[2][0]}</b>（${t[2][1]} 則）。`:''}另整理 ${D.cases.length} 件案例之處理經過，其中業者拒絕 ${refuse} 件，僅 ${gov} 件進入消保官、調解或行政調查程序。</p>
  <div class="figs"><div><em>爭議評論</em><b>${R.length?num(R.length):'待更新'}</b><small>每千則評論 ${scanned('')?(R.length/scanned('')*1000).toFixed(1):'－'} 則</small></div>
  <div><em>流程完整案例</em><b>${full}</b><small>具備起因、接洽與結果</small></div>
  <div><em>候選案例</em><b>${num(D.pool.length)}</b><small>自動爬取，可供挑選查證</small></div>
  <div><em>官方 OTT 類別</em><b>未設置</b><small>行政院申訴統計查詢系統</small></div></div>
  ${R.length?`<h2>各月爭議評論件數</h2><p class="sub">${peak(R)}淺色為未完整月份。件數受平台評論量影響，比較時請併看「統計分析」之每千則比率。</p>${trend(R,ys)}`:''}
  <div class="cols"><section><h2>爭議類型：商店評論</h2><p class="sub">消費者自發評論，每則取一個主類型</p>${bars(TYPES.map(k=>[k,R.filter(r=>r.category===k).length]).sort((a,b)=>(a[0]==='其他消費爭議')-(b[0]==='其他消費爭議')||b[1]-a[1]),R.length)}</section>
  <section><h2>處理結果：案例庫</h2><p class="sub">人工整理之 ${D.cases.length} 件案例</p>${bars(ranked(count(D.cases,c=>c.outcome)),D.cases.length)}</section></div>
  <h2>主要發現</h2>
  <div class="scroll"><table><thead><tr><th>發現</th><th>依據</th><th>對應建議</th></tr></thead><tbody>
  ${[['官方統計無法回答 OTT 爭議有多少','行政院消保會查詢系統服務類別未列 OTT；指定主管機關清單亦查無此項','R1','R2'],
  ['自動續扣多由帳單才察覺',`案例庫中自動續訂 ${D.cases.filter(c=>c.category==='自動續訂').length} 件，多源自試用、贈品或優惠期滿`,'R3'],
  ['相似情形，退費結果不一',`Disney+、friDay影音、Hami Video 均同時出現退費與拒退案例；全庫業者拒絕 ${refuse} 件`,'R5'],
  ['電信代收形成責任缺口',`${D.cases.filter(c=>c.recs.includes('R7')).length} 件涉及代收、搭售或雙邊取消不同步`,'R7'],
  ['集體爭議缺乏後續程序','「終身方案」調解不成立後，查無集體後續程序；頻道下架案業者認定無補償問題','R6','R12']].map(([a,b,...r])=>`<tr><th style="white-space:normal;min-width:11em">${a}</th><td>${b}</td><td style="white-space:nowrap">${r.map(x=>`<a href="#process/${x}">${x}</a>`).join('、')}</td></tr>`).join('')}</tbody></table></div>`;
};
function peak(R){const[m,n]=ranked(count(R,r=>r.date.slice(0,7)))[0],t=ranked(count(R.filter(r=>r.date.startsWith(m)),r=>r.platform)).slice(0,2);return `最高為 ${roc(m.slice(0,4))}${+m.slice(5)}月 ${n} 則，主要來自 ${t.map(x=>`${esc(x[0])}（${x[1]} 則）`).join('、')}。`}
function trend(R,ys){const lab=[],val=[],tip=[],cut=lastMonth();ys.forEach(y=>MONTHS.forEach(m=>{const k=y+'-'+m;if(k>cut)return;lab.push(m==='01'?`${+y-1911}年1月`:(+m)+'月');tip.push(`${roc(y)}${+m}月`);val.push(R.filter(r=>r.date.startsWith(k)).length)}));return columns(lab,val,{tips:tip,part:lab.length-1,label:'各月件數'})}

V.stats=()=>{
  const all=source(),rows=all.filter(r=>pass(r)),ys=[...new Set([...(S.src==='upload'?[]:YEARS()),...all.map(r=>r.date.slice(0,4))])].sort(),isR=S.src==='reviews';
  const opt=k=>ranked(count(all,r=>r[k])).map(x=>x[0]);
  const known=k=>all.filter(r=>r[k]&&r[k]!==ND).length;
  const srcNote={reviews:'應用程式商店繁體中文評論，每日自動更新；以規則或 AI 判別，評論者多為不滿意者，不能推論全體用戶。',cases:'人工蒐集整理之案例，屬立意取樣，占比不代表母體分布。',upload:'您匯入的機關資料，僅在這台裝置的瀏覽器處理，不會上傳。'}[S.src];
  const cut=lastMonth(),A=rows;
  const demo=(k,name)=>{const n=known(k);return `<section><h2>${name}</h2>${n?`<p class="sub">揭露率 ${pct(n,all.length)}</p>${bars(ranked(count(A,r=>r[k])),A.length)}`:`<p class="sub">揭露率 0%</p><p class="note">${isR?'應用程式商店不提供評論者的'+name.slice(0,2)+'資訊，':'本資料未含此欄位，'}因此無法統計。可匯入消保單位案件資料取得，或參考<a href="#official">官方統計</a>。</p>`}</section>`};
  return `<h1>統計分析</h1>
  <div class="seg" role="group" aria-label="資料來源">${[['reviews',`商店評論 ${num(D.reviews.length)}`],['cases',`案例庫 ${D.cases.length}`],['upload',D.upload.length?`機關資料 ${num(D.upload.length)}`:'匯入機關資料']].map(([k,t])=>`<button data-src="${k}" aria-pressed="${S.src===k}">${t}</button>`).join('')}</div>
  <p class="result">${srcNote}</p>
  ${S.src==='upload'?`<div class="note"><b>匯入去識別化案件資料，即可產生分年齡、分區統計</b><br>請依範本欄位整理為 CSV（UTF-8）。勿含姓名、電話、證號等個人資料。<div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><a class="btn" href="data/cases_template.csv" download>下載範本</a><input type="file" id="up" accept=".csv,text/csv" aria-label="選擇 CSV 檔案"></div><div id="upmsg" role="alert"></div></div>`:''}
  ${!all.length?(isR?'<p class="empty">評論資料尚未產生。首次自動更新完成後即會顯示。</p>':''):`
  <div class="split"><aside class="filters" aria-label="篩選條件"><h3>篩選條件</h3>${sel('y','年度',ys.map(y=>[y,roc(y)]),S.y)}${sel('m','月份',MONTHS.map(m=>[m,+m+'月']),S.m)}${sel('cat','爭議類型',TYPES,S.cat)}${sel('plat','平台',opt('platform'),S.plat)}${known('region')?sel('region','縣市',opt('region'),S.region):''}${known('age')?sel('age','年齡',opt('age'),S.age):''}<button data-act="reset">清除條件</button><button class="pri" data-act="csv">匯出 CSV</button></aside><div>
  <p class="result" role="status" style="margin-top:0">符合條件 <b>${num(A.length)}</b> 件，共 ${num(all.length)} 件</p>
  <h2>分年分月</h2><p class="sub">列為年度、欄為月份</p>
  ${matrix(ys,MONTHS,(y,m)=>isR&&y+'-'+m>cut?null:A.filter(r=>r.date.startsWith(y+'-'+m)).length,{corner:'年度',row:roc,col:m=>+m+'月'})}
  ${isR?`<h2>每千則評論之爭議數</h2><p class="sub">以同期間掃描評論總數為分母，排除評論量增減的影響；含目前篩選之平台與類型</p>${rateTable(A,ys)}`:''}
  <h2>爭議類型與年度</h2>${matrix(TYPES,ys,(t,y)=>A.filter(r=>r.category===t&&r.date.startsWith(y)).length,{corner:'類型',col:roc,share:true})}
  <h2>平台與爭議類型</h2><p class="sub">${isR?'件數與各平台評論量有關，不宜直接視為服務優劣排名':'案例數為立意取樣，不宜視為平台優劣排名'}</p>${matrix(ranked(count(A,r=>r.platform)).slice(0,20).map(x=>x[0]),TYPES,(p,t)=>A.filter(r=>r.platform===p&&r.category===t).length,{corner:'平台'})}
  <div class="cols"><section><h2>處理階段</h2>${bars(ranked(count(A,r=>r.stage_reached||r.stage)),A.length)}</section><section><h2>處理結果</h2>${bars(ranked(count(A,r=>r.outcome)),A.length)}</section>
  ${demo('region','縣市分布')}${demo('age','年齡分布')}</div>
  ${isR?reviewList(A):''}</div></div>`}`;
};
function rateTable(A,ys){
  return `<div class="scroll"><table><thead><tr><th>年度</th><th class="n">掃描評論</th><th class="n">爭議評論</th><th class="n">每千則</th></tr></thead><tbody>${ys.map(y=>{const s=S.m?scanned(y+'-'+S.m,S.plat):scanned(y,S.plat),n=A.filter(r=>r.date.startsWith(y)).length;return `<tr><th>${roc(y)}</th><td class="n">${num(s)}</td><td class="n">${num(n)}</td><td class="n">${s?(n/s*1000).toFixed(1):'－'}</td></tr>`}).join('')}</tbody></table></div>`}
function reviewList(A){
  const q=S.q.trim().toLowerCase(),L=q?A.filter(r=>(r.content+r.reply+r.platform).toLowerCase().includes(q)):A,N=15,mx=Math.max(0,Math.ceil(L.length/N)-1);S.page=Math.min(S.page,mx);
  return `<h2 id="list">評論內容</h2><div class="filters row"><label>關鍵字<input type="search" data-f="q" value="${esc(S.q)}" placeholder="例如：退費、客服"></label></div><p class="result">${num(L.length)} 則</p>
  ${L.slice(S.page*N,S.page*N+N).map(r=>`<article class="rv"><div class="m">${rocDate(r.date)}　${esc(r.platform)}　${esc(r.source)}　${r.rating} 星　<span class="tag">${esc(r.category)}</span> <span class="tag c">${esc(r.stage_reached)}</span></div><p>${esc(r.content)}</p>${r.reply?`<blockquote><b>業者回覆</b> ${r.reply_date?rocDate(r.reply_date):''}<br>${esc(r.reply)}</blockquote>`:''}<a class="m" href="${safe(r.url)}" target="_blank" rel="noopener">來源頁面</a></article>`).join('')||'<p class="empty">沒有符合的評論。</p>'}
  <div class="pager"><button data-pg="-1"${S.page?'':' disabled'}>上一頁</button><span>第 ${S.page+1} 頁，共 ${mx+1} 頁</span><button data-pg="1"${S.page<mx?'':' disabled'}>下一頁</button></div>`}

const SIG=['接洽','業者回應','結果','金額','時序','公部門'];
function poolRows(){const q=S.pq.trim().toLowerCase();return D.pool.filter(r=>(S.tab!=='mine'||picks.has(r.id))&&(!S.ps||r.source===S.ps)&&(!S.pc||r.category===S.pc)&&(!S.pp||r.platform===S.pp)&&(!S.py||r.date.startsWith(S.py))&&(!S.pg||(S.pg==='full'?['接洽','結果'].every(x=>r.signals.includes(x)):r.signals.includes(S.pg)))&&(!q||(r.title+r.excerpt+r.platform+r.place).toLowerCase().includes(q)))}
function poolView(){
  const L=poolRows(),N=20,mx=Math.max(0,Math.ceil(L.length/N)-1);S.pn=Math.min(S.pn,mx);
  const full=D.pool.filter(r=>['接洽','結果'].every(x=>r.signals.includes(x))).length;
  const o=k=>ranked(count(D.pool,r=>r[k])).map(x=>x[0]);
  return `<p class="lead" style="margin:16px 0 0">${S.tab==='mine'?`已挑選 ${picks.size} 件。挑選紀錄存在這台裝置的瀏覽器，請匯出保存。`:`系統每日自動爬取 PTT、新聞與商店評論，目前 ${num(D.pool.length)} 件，其中 ${num(full)} 件看得到接洽與結果。依流程完整度排序，勾選後可匯出調查表。`}</p>
  <div class="split"><aside class="filters" aria-label="篩選條件"><h3>篩選條件</h3>${sel('pg','流程線索',[['full','接洽與結果俱全'],...SIG.map(x=>[x,'有'+x])],S.pg)}${sel('ps','來源',o('source'),S.ps)}${sel('py','年度',YEARS().map(y=>[y,roc(y)]),S.py)}${sel('pc','爭議類型',TYPES,S.pc)}${sel('pp','平台',o('platform'),S.pp)}<label>關鍵字<input type="search" data-f="pq" value="${esc(S.pq)}" placeholder="例如：退費成功"></label><button class="pri" data-act="pickcsv"${picks.size?'':' disabled'}>匯出已挑選（${picks.size}）</button>${S.tab==='mine'?`<button data-act="pickclear"${picks.size?'':' disabled'}>清空挑選</button>`:''}</aside><div>
  <p class="result" role="status" style="margin-top:0">${num(L.length)} 件</p>
  ${L.slice(S.pn*N,S.pn*N+N).map(r=>`<article class="rv pick"><label class="ck"><input type="checkbox" data-pick="${esc(r.id)}"${picks.has(r.id)?' checked':''}><span>挑選</span></label><div><div class="m">${rocDate(r.date)}　${esc(r.source)} ${esc(r.place)}　${esc(r.platform)}　<span class="tag">${esc(r.category)}</span></div>${r.source==='商店評論'?`<p>${esc(r.excerpt||r.title)}</p>`:`<p><strong>${esc(r.title)}</strong></p>${r.excerpt?`<p>${esc(r.excerpt)}</p>`:''}`}<div class="m">看得到：<span class="on">${SIG.filter(x=>r.signals.includes(x)).join('、')||'僅反映問題'}</span>${SIG.some(x=>!r.signals.includes(x))?`　尚缺：${SIG.filter(x=>!r.signals.includes(x)).join('、')}`:''}　<a href="${safe(r.url)}" target="_blank" rel="noopener">查看原始來源</a></div></div></article>`).join('')||`<p class="empty">${S.tab==='mine'?'尚未挑選案件。請到「候選池」勾選。':'沒有符合條件的案件。'}</p>`}
  <div class="pager"><button data-pn="-1"${S.pn?'':' disabled'}>上一頁</button><span>第 ${S.pn+1} 頁，共 ${mx+1} 頁</span><button data-pn="1"${S.pn<mx?'':' disabled'}>下一頁</button></div>
  <p class="note">流程線索由關鍵字自動判別，用於縮小人工查閱範圍，可能誤判。正式採用前請開啟原始來源確認。</p></div></div>`}
V.cases=open=>{
  if(open)S.tab='done';
  const tabs=`<div class="seg" role="group" aria-label="案例檢視">${[['done',`已整理案例 ${D.cases.length}`],['pool',`候選池 ${num(D.pool.length)}`],['mine',`我的挑選 ${picks.size}`]].map(([k,t])=>`<button data-tab="${k}" aria-pressed="${S.tab===k}">${t}</button>`).join('')}</div>`;
  if(S.tab!=='done')return `<h1>案例處理流程</h1>${tabs}${poolView()}`;
  const q=S.cq.trim().toLowerCase(),L=D.cases.filter(c=>(!S.cg||(S.cg==='AB'?c.grade!=='C':c.grade===S.cg))&&(!S.cc||c.category===S.cc)&&(!S.co||c.outcome===S.co)&&(!q||JSON.stringify(c).toLowerCase().includes(q))).sort((a,b)=>b.date.localeCompare(a.date));
  const n=g=>D.cases.filter(c=>c.grade===g).length;
  return `<h1>案例處理流程</h1>${tabs}<p class="lead" style="margin:16px 0">已人工整理 ${D.cases.length} 件，其中 ${n('A')+n('B')} 件具備起因、接洽與結果。點選案例可查看時間軸、待改進之處與原始來源。</p>
  <div class="scroll"><table><thead><tr><th>完整度</th><th>認定標準</th><th class="n">件數</th></tr></thead><tbody><tr><th>A 級</th><td>有行政調查或調解程序，並有官方資料或新聞佐證</td><td class="n">${n('A')}</td></tr><tr><th>B 級</th><td>起因、接洽（或業者主動處理）與結果三段齊備，多為當事人公開陳述</td><td class="n">${n('B')}</td></tr><tr><th>C 級</th><td>尚缺接洽過程或結果，列為待追蹤</td><td class="n">${n('C')}</td></tr></tbody></table></div>
  <div class="split"><aside class="filters" aria-label="篩選條件"><h3>篩選條件</h3>${sel('cg','完整度',[['AB','A 級與 B 級'],['A','A 級'],['B','B 級'],['C','C 級']],S.cg)}${sel('cc','爭議類型',TYPES,S.cc)}${sel('co','處理結果',ranked(count(D.cases,c=>c.outcome)).map(x=>x[0]),S.co)}<label>關鍵字<input type="search" data-f="cq" value="${esc(S.cq)}" placeholder="例如：電信、奧運"></label><button class="pri" data-act="ccsv">匯出 CSV</button><button data-act="print">展開並列印</button></aside><div>
  <p class="result" role="status" style="margin:0 0 8px">${L.length} 件</p>
  <div class="reg"><div class="rowh" aria-hidden="true"><span>編號</span><span>日期</span><span>案由</span><span>平台</span><span>結果</span><span>完整度</span></div>${L.map(c=>`<details class="case" id="case-${c.id}"${open===c.id?' open':''}><summary><span class="id">${c.id}</span><span class="dt">${rocDate(c.date)}</span><span class="t"><strong>${esc(c.title)}</strong><span class="m">${esc(c.category)}<span class="pm">　${esc(c.platform)}</span></span></span><span class="pl">${esc(c.platform)}</span><span class="oc">${esc(c.outcome)}</span><span class="g"><span class="tag ${c.grade==='C'?'c':''}">${c.grade} 級</span></span></summary>
  <div class="body"><section><h3>處理經過</h3><ol class="tl">${c.steps.map((s,i)=>`<li class="${i===c.steps.length-1?'end':''}"><small>${esc(s.d)}　${esc(s.who)}</small>${esc(s.text)}</li>`).join('')}</ol></section>
  <section><h3>研析</h3><dl class="kv"><dt>待改進之處</dt><dd>${esc(c.gap)}</dd><dt>對應建議</dt><dd>${c.recs.map(r=>`<a href="#process/${r}">${r} ${esc(D.recs.find(x=>x.id===r)?.title)}</a>`).join('<br>')}</dd><dt>最高處理層級</dt><dd>${esc(c.stage)}</dd><dt>爭議金額</dt><dd>${c.amount==null?ND:num(c.amount)+' 元'}</dd><dt>付費管道</dt><dd>${esc(c.payment)}</dd><dt>歷時</dt><dd>${c.days==null?ND:c.days===0?'當日':c.days+' 日'}</dd><dt>縣市／年齡</dt><dd>${esc(c.region)}／${esc(c.age)}</dd><dt>來源（${esc(c.evidence)}）</dt><dd>${c.sources.map(s=>`<a href="${safe(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a>`).join('<br>')}</dd>${c.note?`<dt>註記</dt><dd>${esc(c.note)}</dd>`:''}</dl></section></div></details>`).join('')||'<p class="empty">沒有符合條件的案例，請放寬篩選。</p>'}</div></div></div>`;
};

V.official=()=>{
  const o=D.off,s=o.series[S.oc],ys=[...new Set(o.months.map(m=>m.slice(0,4)))],y=S.oy,idx=o.months.map((m,i)=>i).filter(i=>!y||o.months[i].startsWith(y));
  const tot=o.months.map((_,i)=>Object.values(s).reduce((a,v)=>a+v[i],0)),x=D.ctx,all=idx.reduce((a,i)=>a+tot[i],0);
  const city=Object.entries(s).map(([k,v])=>[k,idx.reduce((a,i)=>a+v[i],0)]).filter(e=>e[1]).sort((a,b)=>b[1]-a[1]);
  return `<h1>官方統計</h1><p class="lead">行政院消保會各縣市受理第 1 次申訴件數，可分年、分月、分縣市查詢。</p>
  <p class="note"><b>這不是 OTT 案件數。</b>官方系統沒有 OTT 類別，此處呈現最接近的有線電視與電信，以及服務類合計，僅作背景對照。</p>
  <div class="filters row">${`<label>類別<select data-f="oc">${Object.keys(o.series).map(k=>`<option${k===S.oc?' selected':''}>${k}</option>`).join('')}</select></label>`}${sel('oy','年度',ys.map(v=>[v,roc(v)]),S.oy)}<button class="pri" data-act="ocsv">匯出 CSV</button></div>
  <p class="result">${S.oc}　${y?roc(y):`${roc(ys[0])}至${roc(ys.at(-1))}`}合計 <b>${num(all)}</b> 件；資料擷取日 ${rocDate(o.retrieved_at)}，當月尚未完整</p>
  <h2>逐月件數</h2>${columns(idx.map(i=>{const m=+o.months[i].slice(5);return !y&&m===1?`${+o.months[i].slice(0,4)-1911}年1月`:m+'月'}),idx.map(i=>tot[i]),{tips:idx.map(i=>roc(o.months[i].slice(0,4))+(+o.months[i].slice(5))+'月'),part:o.months[idx.at(-1)]===o.retrieved_at.slice(0,7)?idx.length-1:-1,label:S.oc+'逐月申訴件數'})}
  <h2>縣市${y?'與月份':'與年度'}</h2><p class="sub">未列縣市為期間內無申報；件數受人口規模影響</p>
  ${y?matrix(city.map(c=>c[0]),idx,(c,i)=>s[c][i],{corner:'縣市',col:i=>+o.months[i].slice(5)+'月',share:true}):matrix(city.map(c=>c[0]),ys,(c,v)=>s[c].reduce((a,n,i)=>a+(o.months[i].startsWith(v)?n:0),0),{corner:'縣市',col:roc,share:true})}
  <p class="sub">來源：<a href="${safe(o.url)}" target="_blank" rel="noopener">行政院消費者保護會</a></p>
  <h2>政府曾公布之 OTT 申訴件數</h2><p class="sub">各期統計範圍與期間不同，不可直接相加或比較趨勢</p>
  <div class="scroll"><table><thead><tr><th>期間</th><th class="n">件數</th><th>範圍</th><th>來源</th></tr></thead><tbody>${x.ott_official.map(r=>`<tr><th>${r.period}</th><td class="n">${r.count}</td><td>${esc(r.scope)}</td><td><a href="${safe(r.u)}" target="_blank" rel="noopener">${esc(r.s)}</a></td></tr>`).join('')}</tbody></table></div>
  <h2>OTT 使用者之年齡與地區背景</h2><p class="sub">爭議資料缺乏年齡與地區時，可作為調查設計與宣導對象之參考，不代表爭議發生率。來源：<a href="${safe(x.ncc.u)}" target="_blank" rel="noopener">${esc(x.ncc.source)}</a></p>
  <div class="figs">${x.ncc.headline.map(h=>`<div><em>${h[0]}</em><b style="font-size:23px">${h[1]}</b><small>${h[2]}</small></div>`).join('')}</div>
  <div class="cols"><section><h3 style="margin-top:22px">付費訂閱者每月平均花費（元）</h3>${bars(x.ncc.spend_region)}</section><section><h3 style="margin-top:22px">看過 OTT 但未付費之比例</h3>${bars(x.ncc.nonsub_age,0,v=>v+'%')}<p class="sub">${esc(x.ncc.age_note)}</p></section></div>`;
};

V.process=()=>{
  const st=k=>D.cases.filter(c=>c.stage===k).length,ev=id=>D.cases.filter(c=>c.recs.includes(id));
  return `<h1>申訴處理流程與強化建議</h1><p class="lead">由 ${D.cases.length} 件案例歸納現行流程的缺口，提出 ${D.recs.length} 項建議。建議內容為幕僚研析意見，尚待主管機關確認。</p>
  <h2>現行流程</h2><p class="sub">依消費者保護法第 43 條、第 44 條</p>
  <ol class="flow"><li><b>1 業者客服</b>自行尋找窗口，常無案號或中文客服</li><li><b>2 第 1 次申訴</b>向業者、消保團體或地方消費者服務中心提出，業者應於 15 日內妥適處理</li><li><b>3 第 2 次申訴</b>未獲妥適處理，向直轄市、縣市消保官提出</li><li><b>4 調解</b>向消費爭議調解委員會申請，雙方合意始成立</li><li><b>5 訴訟</b>小額訴訟或由消保團體提起團體訴訟</li></ol>
  <div class="cols"><section><h3>案例停留的最高層級</h3>${bars(ranked(count(D.cases,c=>c.stage)),D.cases.length)}</section><section><h3>現行流程的主要缺口</h3>${bars(D.recs.map(r=>[r.id+' '+r.title.slice(0,16)+(r.title.length>16?'…':''),ev(r.id).length]).sort((a,b)=>b[1]-a[1]).slice(0,7))}<p class="sub">以涉及案例數排序，一案可對應多項</p></section></div>
  <h2>建議流程</h2>
  <ol class="flow new"><li><b>1 事前預防</b>明示同意、續扣前 7 日通知、取消有憑證</li><li><b>2 業者立案</b>給予案號，3 日回覆、15 日結案；代收方首接負責</li><li><b>3 分類受理</b>以 OTT 類別登錄平台、金額、縣市與年齡</li><li><b>4 預警調查</b>同類 30 日達 10 件（建議值）即啟動，並行個案調解</li><li><b>5 回饋修正</b>按季公布統計，修正定型化契約規範</li></ol>
  <h2>強化建議</h2>
  ${D.recs.map(r=>{const e=ev(r.id);return `<article class="rec" id="rec-${r.id}"><div class="no">${r.id}</div><div><h3>${esc(r.title)} <span class="tag">${r.term}</span></h3><dl><dt>待改進</dt><dd>${esc(r.problem)}</dd><dt>建議作法</dt><dd>${esc(r.action)}</dd><dt>建議主責</dt><dd>${esc(r.owner)}</dd><dt>參考依據</dt><dd>${esc(r.basis)}</dd><dt>成效指標</dt><dd>${esc(r.kpi)}</dd><dt>案例佐證</dt><dd>${e.length?`${e.length} 件：${e.map(c=>`<a href="#cases/${c.id}" title="${esc(c.title)}">${c.id}</a>`).join('、')}`:'制度性建議，無直接對應案例'}</dd></dl></div></article>`}).join('')}
  <p class="sub" style="margin-top:20px">短期：6 個月內；中期：6 至 18 個月。數發部電商訂閱制草案於 115 年 6 月報導時仍在審議，是否已核定公告須再確認；適用對象為零售業等網路交易，OTT 能否直接適用尚待釐清。<a href="https://www.cna.com.tw/news/ahel/202606130025.aspx" target="_blank" rel="noopener">中央社報導</a></p>`;
};

V.method=()=>{
  const cov=Object.entries(D.rmeta?.coverage||{});
  return `<h1>資料說明</h1><p class="lead">說明資料從何而來、可以回答什麼、不能回答什麼。</p>
  <h2>資料來源與更新</h2><div class="scroll"><table><thead><tr><th>資料</th><th>來源</th><th>更新方式</th><th>最近更新</th></tr></thead><tbody>
  <tr><th>商店評論</th><td>Google Play 與 App Store 繁體中文 1 至 3 星評論</td><td>每日 06:23 自動抓取、判別</td><td>${D.rmeta?rocDate(D.rmeta.updated_at.slice(0,10))+D.rmeta.updated_at.slice(10):'尚未執行'}</td></tr>
  <tr><th>候選池</th><td>PTT 17 個看板、Google 新聞，以及具流程線索之商店評論</td><td>每日自動抓取；僅存摘錄與連結</td><td>${D.pmeta?rocDate(D.pmeta.updated_at.slice(0,10))+D.pmeta.updated_at.slice(10):'尚未執行'}</td></tr>
  <tr><th>官方統計</th><td>行政院消費者保護會</td><td>每日自動檢查，加總不符即不更新</td><td>${rocDate(D.off.retrieved_at)}</td></tr>
  <tr><th>案例庫</th><td>政府資料、新聞、公開論壇</td><td>由候選池挑選，人工查證後新增</td><td>${rocDate(D.compiled)}</td></tr></tbody></table></div>
  ${D.pmeta?`<p class="sub">候選池抓取狀態：${Object.entries(D.pmeta.status).map(([k,v])=>`${k}${v.ok?'正常':'無法連線'}${v.pending?`（尚有 ${num(v.pending)} 篇待下次讀取）`:''}`).join('、')}</p>`:''}<h2>各維度可用性</h2><div class="scroll"><table><thead><tr><th>維度</th><th>商店評論</th><th>案例庫</th><th>官方統計</th></tr></thead><tbody>
  ${[['分年、分月','可','可','可'],['爭議類型','可','可','僅產業類別，無爭議類型'],['平台','可','可','無'],['縣市','來源不提供',`${pct(D.cases.filter(c=>c.region!==ND).length,D.cases.length)} 有揭露`,'可，惟非 OTT'],['年齡','來源不提供',`${pct(D.cases.filter(c=>c.age!==ND).length,D.cases.length)} 有揭露`,'未公布'],['處理結果','僅評論自述','可','未公布']].map(r=>`<tr><th>${r[0]}</th>${r.slice(1).map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p>要取得完整的年齡、縣市與結案資料，建議函請行政院消保處及地方政府提供去識別化 OTT 申訴案件，再由「<a href="#stats" data-goto="upload">統計分析</a>」匯入。<a href="data/cases_template.csv" download>下載欄位範本</a></p>
  <h2>判讀限制</h2><ul><li>評論與論壇屬自發陳述，未經雙方查證；案例敘述不代表對業者違法之認定。</li><li>爭議判別可能誤判或漏判，正式引用前應抽樣複核。</li><li>App Store 來源僅提供近期評論且時有中斷，早期資料以 Google Play 為主。</li><li>Google Play 依語言而非所在地提供評論；已依用字排除明顯的港澳用戶，仍可能有少數混入。</li><li>案例庫為立意取樣，占比不可推論市場整體。</li><li>B 級案例如需作為正式報告附件，宜以機關調卷資料補強。</li></ul>
  <h2>爭議類型定義</h2><div class="scroll"><table><tbody>${[['自動續訂','試用、優惠或契約期滿後自動扣款，或未同意、重複扣款'],['退費機制不明確','退費條件、計算或申請方式不清，或遭拒絕'],['內容變更下架','影片、頻道或方案內容減少、終止、移轉，或付費後仍有廣告'],['取消訂閱障礙','找不到、無法完成取消，或取消後仍扣款'],['價格調整','調漲、額外付費、幣別或優惠規則不明'],['其他消費爭議','付費後無法使用、帳號盜用、服務中斷、同住認定等']].map(r=>`<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</tbody></table></div>
  ${cov.length?`<h2>評論抓取涵蓋範圍</h2><p class="sub">「未回溯至起點」表示評論量超過單次上限，較早月份可能低估</p><div class="scroll"><table><thead><tr><th>平台</th><th>來源</th><th>狀態</th><th>最早</th><th>最新</th><th class="n">掃描則數</th></tr></thead><tbody>${cov.map(([k,c])=>{const[p,s]=k.split('|');return `<tr><th>${esc(p)}</th><td>${esc(s)}</td><td>${c.status==='正常'?(c.complete_to_floor?'正常':'未回溯至起點'):c.status==='無回傳'?'本次無回傳，待下次重試':'抓取失敗，沿用前次'}</td><td>${c.earliest?rocDate(c.earliest):'－'}</td><td>${c.latest?rocDate(c.latest):'－'}</td><td class="n">${num(c.scanned||0)}</td></tr>`}).join('')}</tbody></table></div>`:''}
  <h2>原始資料下載</h2><p><a href="data/disputes.csv" download>爭議評論 CSV</a>　<a href="data/cases.json" download>案例庫 JSON</a>　<a href="data/official_stats.json" download>官方統計 JSON</a></p>`;
};

/* ---------- 匯入、匯出 ---------- */
function download(name,rows){const q=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
function parseCSV(t){const R=[];let r=[],c='',q=false;t=t.replace(/^\ufeff/,'');for(let i=0;i<t.length;i++){const x=t[i];if(q){if(x==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=x}else if(x==='"')q=true;else if(x===','){r.push(c);c=''}else if(x==='\n'){r.push(c.replace(/\r$/,''));R.push(r);r=[];c=''}else c+=x}if(c||r.length){r.push(c);R.push(r)}return R.filter(a=>a.some(v=>v.trim()))}
const normDate=s=>{const m=String(s).trim().match(/^(\d{2,4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2}))?/);if(!m||+m[2]<1||+m[2]>12)return null;const y=+m[1]<1911?+m[1]+1911:+m[1];return `${y}-${m[2].padStart(2,'0')}-${(m[3]||'1').padStart(2,'0')}`};
async function importCSV(f){
  const msg=$('#upmsg'),R=parseCSV(await f.text()),h=(R.shift()||[]).map(x=>x.trim()),ix=n=>h.indexOf(n),need=['受理日期','平台','爭議類型'].filter(n=>ix(n)<0);
  if(need.length){msg.textContent=`缺少欄位：${need.join('、')}。請依範本調整後再匯入。`;return}
  const g=(r,n)=>(ix(n)<0?'':r[ix(n)]||'').trim();let bad=0;
  const L=R.filter(r=>!g(r,'案件編號').startsWith('範例')).map(r=>{const d=normDate(g(r,'受理日期'));if(!d){bad++;return null}const t=g(r,'爭議類型');return{date:d,platform:g(r,'平台')||ND,category:TYPES.includes(t)?t:'其他消費爭議',region:g(r,'縣市')||ND,age:g(r,'年齡級距')||ND,stage:g(r,'處理階段')||ND,outcome:g(r,'處理結果')||ND}}).filter(Boolean);
  if(!L.length){msg.textContent='沒有可匯入的案件。請確認受理日期格式，例如 2026-01-15 或 115/1/15。';return}
  D.upload=L;clearF();render();if(bad)$('#upmsg').textContent=`已匯入 ${L.length} 件，另有 ${bad} 列日期無法辨識而略過。`}
const clearF=()=>Object.assign(S,{y:'',m:'',cat:'',plat:'',region:'',age:'',q:'',page:0});

/* ---------- 路由與事件 ---------- */
function route(){const[p,a]=location.hash.slice(1).split('/');return[V[p]?p:'overview',a]}
function render(move){
  const[p,a]=route();$('#main').innerHTML=V[p](a);
  $('#nav').innerHTML=PAGES.map(([k,t])=>`<a href="#${k}"${k===p?' aria-current="page"':''}>${t}</a>`).join('');
  document.title=`${PAGES.find(x=>x[0]===p)[1]}｜OTT 消費爭議分析資料庫`;
  if(move){const t=a&&(document.getElementById('case-'+a)||document.getElementById('rec-'+a));t?t.scrollIntoView({behavior:'instant'}):scrollTo({top:0,behavior:'instant'})}
}
let tm;
function setF(el){const k=el.dataset.f,y=scrollY;S[k]=el.value;S.page=0;S.pn=0;const pos=el.selectionStart;render();const n=$(`[data-f="${k}"]`);if(n){n.focus({preventScroll:true});if(n.type==='search')n.setSelectionRange(pos,pos)}scrollTo({top:y,behavior:'instant'})}
document.addEventListener('change',e=>{const pk=e.target.dataset.pick;if(pk){picks[e.target.checked?'add':'delete'](pk);savePicks();const b=$('[data-act=pickcsv]');b.disabled=!picks.size;b.textContent=`匯出已挑選（${picks.size}）`;$('[data-tab=mine]').textContent=`我的挑選 ${picks.size}`;return}if(e.target.id==='up'&&e.target.files[0])importCSV(e.target.files[0]);else if(e.target.matches('select[data-f]'))setF(e.target)});
document.addEventListener('input',e=>{if(e.target.matches('input[data-f]')&&!e.isComposing){clearTimeout(tm);tm=setTimeout(()=>setF(e.target),250)}});
document.addEventListener('compositionend',e=>{if(e.target.matches('input[data-f]')){clearTimeout(tm);tm=setTimeout(()=>setF(e.target),250)}});
document.addEventListener('click',e=>{
  const b=e.target.closest('button,a');if(!b)return;const d=b.dataset,y=scrollY;
  if(d.src){S.src=d.src;clearF();render()}
  else if(d.goto){S.src=d.goto;clearF()}
  else if(d.pg){S.page+=+d.pg;render();$('#list').scrollIntoView()}
  else if(d.act==='reset'){clearF();render();scrollTo({top:y,behavior:'instant'})}
  else if(d.act==='csv')download('OTT爭議統計資料.csv',[['日期','平台','來源','類型','處理階段','處理結果','縣市','年齡','內容','連結'],...source().filter(r=>pass(r)).map(r=>[r.date,r.platform,r.source||'',r.category,r.stage_reached||r.stage,r.outcome,r.region||ND,r.age||ND,r.content||r.title||'',r.url||''])]);
  else if(d.act==='ccsv')download('OTT爭議案例流程.csv',[['編號','日期','案例','平台','類型','完整度','最高層級','結果','金額','付費管道','歷時日數','縣市','年齡','處理經過','待改進之處','對應建議','來源','註記'],...D.cases.map(c=>[c.id,c.date,c.title,c.platform,c.category,c.grade,c.stage,c.outcome,c.amount,c.payment,c.days,c.region,c.age,c.steps.map((s,i)=>`${i+1}. ${s.d} ${s.who}：${s.text}`).join('\n'),c.gap,c.recs.join('、'),c.sources.map(s=>s.u).join('\n'),c.note])]);
  else if(d.act==='ocsv')download(`官方申訴統計_${S.oc}.csv`,[['縣市',...D.off.months],...Object.entries(D.off.series[S.oc]).map(([k,v])=>[k,...v])]);
  else if(d.tab){S.tab=d.tab;S.pn=0;if(location.hash.split('/')[1])history.replaceState(null,'','#cases');render()}
  else if(d.pn){S.pn+=+d.pn;render();scrollTo(0,0)}
  else if(d.act==='pickclear'){if(confirm(`確定清空 ${picks.size} 件挑選紀錄？`)){picks.clear();savePicks();render()}}
  else if(d.act==='pickcsv')download('OTT爭議候選案例調查表.csv',[['日期','來源','版面或媒體','平台','爭議類型','標題','摘錄','流程線索','自述結果','連結','查證：業者回應','查證：處理結果','查證：歷時日數','縣市','年齡級距','待改進之處','承辦備註'],...D.pool.filter(r=>picks.has(r.id)).map(r=>[r.date,r.source,r.place,r.platform,r.category,r.title,r.excerpt,r.signals.join('、'),r.outcome,r.url,'','','','','','',''])]);
  else if(d.act==='print'){$$('.case').forEach(x=>x.open=true);print()}
});
document.addEventListener('mousemove',e=>{const g=e.target.closest&&e.target.closest('[data-tip]'),t=$('#tip');if(!g){t.style.opacity=0;return}t.textContent=g.dataset.tip;t.style.opacity=1;t.style.left=Math.min(e.clientX+12,innerWidth-t.offsetWidth-8)+'px';t.style.top=e.clientY-38+'px'});
history.scrollRestoration='manual';
addEventListener('hashchange',()=>render(true));
(async()=>{
  try{
    const[c,o,r,x,d,p]=await Promise.all([get('cases.json'),get('official_stats.json'),get('recommendations.json'),get('context.json'),get('disputes.json',true),get('candidates.json',true)]);
    Object.assign(D,{cases:c.cases,compiled:c.compiled_at,off:o,recs:r,ctx:x,rmeta:d,reviews:d?.records||[]});D.pmeta=p;
    // 評論中看得到接洽且有結果者，一併納入候選池
    const rv=D.reviews.filter(r=>r.stage_reached!=='僅反映問題').map(r=>{const t=r.content,s=['接洽'];if(r.reply||/客服.{0,14}(說|回|表示|告知)|罐頭/.test(t))s.push('業者回應');if(r.outcome!==ND)s.push('結果');if(/\d[\d,]*\s*(元|塊)|\$\s*\d{2,}/.test(t))s.push('金額');if(/\d{1,2}\/\d{1,2}|\d+月|隔天|隔月|下個月/.test(t))s.push('時序');if(r.stage_reached==='申訴消保單位')s.push('公部門');return{id:r.id,date:r.date,source:'商店評論',place:r.source,platform:r.platform,title:r.summary,excerpt:t.length>40?t:'',category:r.category,stage:r.stage_reached,outcome:r.outcome,signals:s,url:r.url}});
    const w=r=>r.signals.reduce((a,x)=>a+({接洽:2,業者回應:2,結果:3}[x]||1),0);
    D.pool=[...(p?.records||[]),...rv].sort((a,b)=>w(b)-w(a)||b.date.localeCompare(a.date));
    if(!D.reviews.length)S.src='cases';
    $('#stamp').innerHTML=`資料期間 ${rocDate(YEARS()[0]+'-01')} 至 ${rocDate(lastMonth())}<br>最近更新 ${d?rocDate(d.updated_at.slice(0,10))+d.updated_at.slice(10):rocDate(c.compiled_at)}`;
    $('#foot').textContent='本網站為研究分析用途，非政府機關官方網站。案例與評論為公開資料整理，不代表對特定業者之違法認定；申訴請至行政院消費者保護會。';
    render(true);
  }catch(e){$('#main').innerHTML='<h1>資料載入失敗</h1><p>請重新整理頁面。若以檔案直接開啟，請改用網頁伺服器瀏覽。</p>';console.error(e)}
})();
