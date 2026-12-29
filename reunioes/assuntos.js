/* =====================================================================
   Reuniões & Tarefas · ASSUNTOS e REUNIÃO GUIADA (dez/2026)
   Um assunto = um registro de lola_assuntos (eh_tarefa) com UM responsável principal (dono),
   os envolvidos (responsaveis) e etapas por setor (lola_assunto_etapas).
   Etapa pode aguardar outra. "Pedir a outro setor" cria uma etapa nova e deixa a atual
   aguardando: é assim que o assunto vai e volta entre setores sem virar cópia.
   Tarefa antiga, sem etapas, continua funcionando: aparece na fila de todos os responsáveis.
   Depende de planejamento.js (PLANEJAMENTO.h).
   ===================================================================== */
(function(){
'use strict';
var P=PLANEJAMENTO,H=P.h,S=H.S,ic=H.ic,val=H.val,PARADO=7,REUS=H.reunioes;
var SETORES=CATS.filter(function(c){return c!=='Reunião';});
var MODELOS={
  'Data especial':[['Cozinha','Definir o menu especial',0],['Compras','Cotar e comprar os insumos',1],['Marketing','Fazer a divulgação',1],['RH','Fechar a escala da equipe',0]],
  'Item novo no cardápio':[['Cozinha','Testar e aprovar a receita',0],['Financeiro','Conferir custo e preço',1],['Marketing','Foto e texto',1],['Salão','Treinar a equipe',1]],
  'Conserto':[['Manutenções','Pedir orçamento',0],['Financeiro','Aprovar o pagamento',1],['Manutenções','Fazer o conserto',1]]};
var A={et:[],hi:[],re:[],modo:'fila',quem:null,setor:SETORES[0],uni:'',busca:'',id:null,rasc:{},suj:{},reu:null,at:[],ata:null,it:null,link:new URLSearchParams(location.search).get('ata')};
window.__AS=A;

/* ---------- leitura e regras ---------- */
H.extras.push(async function(){
  var r=await Promise.all([H.ler(sb.from('lola_assunto_etapas').select('*').eq('arquivada',false).order('ordem',{ascending:true})),H.ler(sb.from('lola_assunto_historico').select('*').order('created_at',{ascending:false})),H.ler(sb.from('lola_reunioes').select('*').neq('status','descartada').order('data',{ascending:false}).order('created_at',{ascending:false}).limit(80))]);
  if(r[0])A.et=r[0];if(r[1])A.hi=r[1];if(r[2]){if(!A.salvando)A.re=r[2].filter(function(x){return x.status==='aberta';});A.at=r[2].filter(function(x){return x.status==='encerrada';});}
  if(A.link&&r[2]){var lk=A.link;A.link=null;setTimeout(function(){asAta(lk);},0);}
});
function uid(){return crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,function(c){return (+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16);});}
function eu(){return H.autor()||'';}
function mesmo(a,b){return norm(a)===norm(b)&&!!a;}
function ass(id){return REG.find(function(x){return x.id==id;});}
function restrita(f){return arr(f.tags).indexOf('socias')>=0;} /* só das sócias: não aparece nesta tela, como na lista antiga */
function abertos(){return REG.filter(function(f){return f.eh_tarefa&&!f.concluido&&!restrita(f);});}
function etapas(id){return A.et.filter(function(e){return e.assunto_id==id;}).sort(function(a,b){return a.ordem-b.ordem;});}
function et(id){return A.et.find(function(e){return e.id===id;});}
function espera(e){var p=e.aguarda&&et(e.aguarda);return p&&!p.feita?p:null;}
function naVez(e){return !e.feita&&!espera(e);}
function dono(f){return f.dono||(f.origem?'':arr(f.responsaveis)[0])||'';} /* ficha de reunião sem responsável fica "A definir" */
function titulo(f){return String(f.titulo||'(sem título)');}
function ultimo(f){var m=[f.updated_at,f.data];A.hi.forEach(function(h){if(h.assunto_id==f.id)m.push(h.created_at);});etapas(f.id).forEach(function(e){m.push(e.created_at,e.feita_em);});
  return m.filter(Boolean).map(function(x){return String(x).length>10?H.iso(new Date(x)):String(x);}).sort().pop()||H.hoje();}
function parado(f){return -H.falta(ultimo(f));}
function prazoHTML(p){if(!p)return '';var n=H.falta(p);return '<span class="as-pz'+(n<0?' ruim':n<=2?' perto':'')+'">'+(n<0?'Atrasado '+H.pl(-n,'dia','dias'):n===0?'Vence hoje':n===1?'Vence amanhã':'Até '+H.curta(p))+'</span>';}
function porPrazo(a,b){return (a.p||'9')<(b.p||'9')?-1:(a.p||'9')>(b.p||'9')?1:0;}

/* itens de lista: etapa ou assunto antigo sem etapas */
function itEt(e){var f=ass(e.assunto_id);return {id:e.assunto_id,p:e.prazo,t:e.titulo,setor:e.setor,quem:e.resp,sub:titulo(f),e:e,f:f};}
function itAs(f){return {id:f.id,p:f.prazo&&String(f.prazo).slice(0,10),t:titulo(f),setor:arr(f.categorias)[0]||'',quem:dono(f),sub:'Sem etapas'+(f.conteudo?': '+String(f.conteudo).slice(0,70):''),f:f};}
function vivas(){return A.et.filter(function(e){var f=ass(e.assunto_id);return f&&!f.concluido&&!restrita(f)&&!e.feita;});}
function linha(i,extra){
  var es=i.e&&espera(i.e);
  return '<button class="as-it'+(A.id==i.id?' on':'')+'" onclick="asAbrir('+(+i.id)+')"><span class="as-cor" style="background:'+catColor(i.setor)+'"></span><span class="pl-mio"><strong>'+esc(i.t)+(i.f&&i.f.destaque?' <em class="as-pu">Urgente</em>':'')+'</strong><span class="pl-det">'+esc(i.sub)+'</span><span class="as-lin">'+[i.setor?'<b style="color:'+catColor(i.setor)+'">'+esc(i.setor)+'</b>':'',extra!=='fila'?(i.quem?esc(i.quem):'<span class="as-falta">sem responsável</span>'):'',es?'aguarda '+esc(es.setor):'',prazoHTML(i.p)].filter(Boolean).join('<i>·</i>')+'</span></span></button>';
}
function grupo(t,l,extra,vz){return l.length?'<h3 class="as-g">'+t+' <span>'+l.length+'</span></h3><div class="pl-lista">'+l.map(function(i){return linha(i,extra);}).join('')+'</div>':(vz?'<h3 class="as-g">'+t+'</h3>'+H.vazio(vz):'');}

/* ===================== @ MARCA OS ENVOLVIDOS (28/12/2026) =====================
   Em qualquer campo de texto da ata, da ficha, do comentário e da pauta: @ abre a equipe do portal.
   Quem é marcado entra em "participam" da ficha. Só entra uma vez: se a pessoa for desmarcada, o texto não a traz de volta. */
function rxNome(n){return new RegExp('(^|[^a-z0-9_@.])@'+norm(n).trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')+'(?![a-z0-9_])','g');}
function porTam(){return TEAM.slice().sort(function(a,b){return b.length-a.length;});} /* "Bruna Intelecta" antes de "Bruna" */
function citados(t){var s=norm(t),o=[];if(s.indexOf('@')<0)return o;porTam().forEach(function(n){var p=s.search(rxNome(n));if(p>=0){o.push([p,n]);s=s.replace(rxNome(n),function(m,a){return a+' '.repeat(m.length-a.length);});}});return o.sort(function(a,b){return a[0]-b[0];}).map(function(x){return x[1];});}
function men(t){return highlightMentions(esc(t||''));}
/* título: tira quem foi marcado no fim; no meio da frase fica só o nome */
function visivel(s){return String(s||'').replace(/[\u200B\u2060\uFEFF]/g,'');} /* o WhatsApp põe isso nas listas */
function semArroba(s){
  s=visivel(s).replace(/\s+/g,' ').trim();var mudou=true;
  while(mudou){mudou=false;porTam().some(function(n){var f='@'+norm(n).trim(),b=s.replace(/[\s,;:]+$/,'').replace(/\s+e$/i,'');
    if(b.length>f.length&&norm(b).length===b.length&&norm(b).slice(-f.length)===f&&/[\s,(]/.test(b.charAt(b.length-f.length-1))){s=b.slice(0,-f.length).replace(/\s+$/,'');return mudou=true;}});}
  return s.replace(/(^|[^A-Za-zÀ-ÿ0-9_.])@/g,'$1').replace(/[\s:,(-]+$/,'').trim();
}
function soma(l,nomes){nomes.forEach(function(n){if(n&&!l.some(function(x){return mesmo(x,n);}))l.push(n);});return l;}
var CAMPO='#lista textarea,#lista input:not([type]),#lista input[type=text],#fp #nTit,#fp #nDesc,#fp #eTit,#fp #spTx,#fp .as-linha input:not([type])';
var mu=null,mt=null,ml=[],ms=0,mi=-1;
function mFecha(){if(mu)mu.classList.remove('show');mt=null;ml=[];}
function mPoe(){
  if(!mt||!mt.isConnected){mFecha();return;}
  var r=mt.getBoundingClientRect(),vv=window.visualViewport,topo=vv?vv.offsetTop:0,fim=topo+(vv?vv.height:innerHeight),w=Math.min(Math.max(r.width,220),340),alt=Math.min(mu.scrollHeight,232),baixo=fim-r.bottom-10,cima=r.top-topo-10;
  var emb=baixo>=Math.min(alt,150)||baixo>=cima;mu.style.maxHeight=Math.max(96,Math.min(232,emb?baixo:cima))+'px';mu.style.width=w+'px';mu.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';
  mu.style.top=(emb?r.bottom+4:Math.max(topo+4,r.top-4-Math.min(alt,cima)))+'px';
}
function mDesenha(){
  if(!mu){mu=document.createElement('div');mu.className='as-menu';mu.setAttribute('role','listbox');mu.setAttribute('aria-label','Marcar pessoa');document.body.appendChild(mu);
    mu.addEventListener('mousedown',function(e){e.preventDefault();var b=e.target.closest('[data-n]');if(b)mEscolhe(+b.dataset.n);});}
  mu.innerHTML=ml.map(function(n,i){return '<div role="option" aria-selected="'+(i===ms)+'" class="'+(i===ms?'sel':'')+'" data-n="'+i+'">@'+esc(n)+'</div>';}).join('');mu.classList.add('show');mPoe();
  var s=mu.querySelector('.sel');if(s)s.scrollIntoView({block:'nearest'});
}
function mVe(c){
  var p=c.selectionStart,m=/(^|[^A-Za-zÀ-ÿ0-9_@.])@([A-Za-zÀ-ÿ0-9]*(?: [A-Za-zÀ-ÿ0-9]+)?)$/.exec(c.value.slice(0,p));if(!m){mFecha();return;}
  var k=norm(m[2]),l=TEAM.filter(function(n){return norm(n).indexOf(k)===0;}).concat(k?TEAM.filter(function(n){return norm(n).indexOf(' '+k)>0;}):[]);
  if(!l.length){mFecha();return;}mt=c;ml=l;ms=0;mi=p-m[2].length-1;mDesenha();
}
function mEscolhe(i){
  var n=ml[i],c=mt;if(!n||!c)return;var p=c.selectionStart,pos=mi+n.length+2;c.value=c.value.slice(0,mi)+'@'+n+' '+c.value.slice(p).replace(/^ /,'');
  mFecha();c.focus();c.setSelectionRange(pos,pos);c.dispatchEvent(new Event('input',{bubbles:true}));
}
function acende(raiz,n){raiz.querySelectorAll('.pick .opt').forEach(function(o){if(o.textContent===n)o.classList.add('on');});}
/* registra quem foi citado no campo, sem redesenhar a tela (o cursor fica onde está) */
function marca(c){
  var t=citados(c.value);if(!t.length)return;
  var art=c.closest('.as-item[data-it]'),o=art&&A.reu?it(art.dataset.it):c.closest('#fp')&&document.getElementById('nTit')?A.nv:null;
  if(o){o.cit=o.cit||[];var novos=t.filter(function(n){return o.cit.indexOf(n)<0;});if(novos.length){o.cit=o.cit.concat(novos);soma(o.env,novos);novos.forEach(function(n){acende(art||document.getElementById('fp'),n);});
    var sd=art?art.querySelector('label.pl-campo>select'):document.getElementById('nDono'); /* o primeiro citado vira o responsável, se ninguém foi escolhido */
    if(art?!o.dono:(!sd.value||(!o.id&&!o.dm&&sd.value===o.d0))){o.dono=novos[0];o.dm=1;if(sd)sd.value=novos[0];}
    if(art){art.querySelector('.as-itcab .as-lin').innerHTML=resumoIt(o);guarda();}}}
  /* citou na linha do que fazer e ainda não escolheu quem faz: já preenche */
  var q=null,cx=c.closest('.as-faz');
  if(cx&&art){q=cx.querySelectorAll('select')[1];var k=[].indexOf.call(art.querySelectorAll('.as-faz'),cx),e=o.ets[k];if(e&&(!e.resp||e.auto)){e.resp=t[0];e.auto=false;q.value=t[0];guarda();}}
  else if(c.id==='eTit')q=document.getElementById('eResp');else if(/^lt\d+$/.test(c.id))q=document.getElementById('lr'+c.id.slice(2));
  if(q&&!q.value)q.value=t[0];
}
document.addEventListener('input',function(e){var c=e.target;if(!c.matches||!c.matches(CAMPO))return;mVe(c);if(!mt)marca(c);});
document.addEventListener('focusout',function(e){var c=e.target;if(!c.matches||!c.matches(CAMPO))return;if(mt===c)setTimeout(function(){if(mt===c&&document.activeElement!==c)mFecha();},150);marca(c);});
document.addEventListener('keydown',function(e){
  if(!mt||e.target!==mt||e.isComposing)return;var k=e.key;
  if(k==='ArrowDown'||k==='ArrowUp'){ms=(ms+(k==='ArrowDown'?1:-1)+ml.length)%ml.length;mDesenha();}else if(k==='Enter'||k==='Tab')mEscolhe(ms);else if(k==='Escape')mFecha();else return;
  e.preventDefault();e.stopPropagation();
},true);
window.addEventListener('scroll',function(e){if(mt&&e.target!==mu)mPoe();},true);if(window.visualViewport)visualViewport.addEventListener('resize',function(){if(mt)mPoe();});

/* ===================== TELA ASSUNTOS ===================== */
function fila(){
  var q=A.quem||eu(),v=vivas().filter(function(e){return mesmo(e.resp,q);}).map(itEt);
  var ant=abertos().filter(function(f){return !etapas(f.id).length&&(mesmo(f.dono,q)||arr(f.responsaveis).some(function(r){return mesmo(r,q);}));}).map(itAs);
  var seus=abertos().filter(function(f){return mesmo(dono(f),q)&&etapas(f.id).length;});
  var prontos=seus.filter(function(f){return etapas(f.id).every(function(e){return e.feita;});});
  var par=seus.filter(function(f){return prontos.indexOf(f)<0&&parado(f)>=PARADO;});
  var eh=mesmo(q,eu()),ja={};v.concat(ant).forEach(function(i){ja[i.id]=1;});seus.forEach(function(f){ja[f.id]=1;});
  var marc=abertos().filter(function(f){return !ja[f.id]&&!mesmo(dono(f),q)&&arr(f.responsaveis).some(function(r){return mesmo(r,q);});}).map(function(f){
    var i=itResumo(f),c=A.hi.find(function(x){return x.assunto_id==f.id&&citados(x.texto).some(function(n){return mesmo(n,q);});});if(c)i.sub=(c.autor||'Alguém')+': '+String(c.texto).replace(/@/g,'').slice(0,110);return i;});
  return '<label class="as-de">Fila de <select onchange="asQuem(this.value)">'+H.opcoes((TEAM.some(function(t){return mesmo(t,q);})?[]:[['',q||'Escolha a pessoa']]).concat(TEAM),TEAM.find(function(t){return mesmo(t,q);})||'')+'</select></label>'
    +urgentes(suasUrg(q))
    +grupo(eh?'Na sua vez':'Na vez de '+esc(q),v.filter(function(i){return naVez(i.e);}).concat(ant).filter(calmo).sort(porPrazo),'fila',q?(suasUrg(q).length?'':'Nada pendente agora.'):'Escolha a pessoa ali em cima.')
    +grupo(eh?'Você participa':'Também participa',marc)
    +grupo('Prontos para encerrar',prontos.map(itResumo))
    +grupo('Fichas paradas há '+PARADO+' dias ou mais',par.map(itResumo))
    +grupo('Vem depois',v.filter(function(i){return !naVez(i.e);}).sort(porPrazo),'fila');
}
/* ---------- urgente: marcado à mão (destaque) ou prazo vencido, de hoje ou de amanhã ---------- */
function ehUrg(i){return !!(i.f&&i.f.destaque)||!!(i.p&&H.falta(i.p)<=1);}
function porUrg(a,b){var d=(b.f&&b.f.destaque?1:0)-(a.f&&a.f.destaque?1:0);return d||porPrazo(a,b);}
function urgentes(l,extra){var u=l.filter(ehUrg).sort(porUrg);return u.length?'<section class="as-urg"><h3>'+ic('ph-warning')+'Urgente <span>'+u.length+'</span></h3><div class="pl-lista">'+u.map(function(i){return linha(i,extra);}).join('')+'</div></section>':'';}
function calmo(i){return !ehUrg(i);}
function suasUrg(q){ /* o que é urgente para a pessoa: a vez dela, ou ficha dela na mão de outro */
  var v=vivas().filter(function(e){return mesmo(e.resp,q)&&naVez(e);}).map(itEt),ant=abertos().filter(function(f){return !etapas(f.id).length&&(mesmo(f.dono,q)||arr(f.responsaveis).some(function(r){return mesmo(r,q);}));}).map(itAs),ja={};
  v.concat(ant).forEach(function(i){ja[i.id]=1;});
  return v.concat(ant,abertos().filter(function(f){return !ja[f.id]&&mesmo(dono(f),q)&&etapas(f.id).some(function(e){return !e.feita;});}).map(itResumo)).filter(ehUrg);
}
function itResumo(f){
  var l=etapas(f.id),n=l.filter(function(e){return e.feita;}).length,vz=l.filter(naVez)[0];
  return {id:f.id,f:f,t:titulo(f),setor:vz?vz.setor:arr(f.categorias)[0]||'',quem:dono(f),p:(vz&&vz.prazo)||(f.prazo&&String(f.prazo).slice(0,10)),
    sub:[l.length?n+' de '+l.length+' feitas':'Nada combinado ainda',vz?'agora: '+vz.titulo+(vz.resp?' ('+vz.resp+')':''):l.length?'pronta para encerrar':'',f.origem||''].filter(Boolean).join(' · ')};
}
function setorial(){
  var v=vivas(),ant=abertos().filter(function(f){return !etapas(f.id).length;});
  function conta(s){return v.filter(function(e){return e.setor===s&&naVez(e);}).length+ant.filter(function(f){return arr(f.categorias).indexOf(s)>=0;}).length;}
  var s=A.setor,l=v.filter(function(e){return e.setor===s;}).map(itEt),ag=l.filter(function(i){return naVez(i.e);}).concat(ant.filter(function(f){return arr(f.categorias).indexOf(s)>=0;}).map(itAs));
  return '<div class="pl-chips">'+SETORES.map(function(x,i){var c=conta(x);return '<button class="pl-chip'+(x===s?' on':'')+'" style="--c:'+catColor(x)+'" onclick="asSetor('+i+')">'+x+(c?' <b style="background:'+catColor(x)+'">'+c+'</b>':'')+'</button>';}).join('')+'</div>'
    +urgentes(ag)+grupo('Agora: '+s,ag.filter(calmo).sort(porPrazo),'',ag.length?'':'Nada pendente neste setor.')
    +grupo('Vem depois',l.filter(function(i){return !naVez(i.e);}).sort(porPrazo));
}
function todos(){
  var b=norm(A.busca),l=abertos().filter(function(f){return (!A.uni||arr(f.unidades).indexOf(A.uni)>=0)&&(!b||norm([f.titulo,f.conteudo,dono(f)].concat(etapas(f.id).map(function(e){return e.titulo;})).join(' ')).indexOf(b)>=0);}),it0=l.map(itResumo);
  return '<div class="pl-filtros"><input class="as-busca" id="asBusca" type="search" placeholder="Buscar ficha" value="'+esc(A.busca)+'" oninput="asBusca(this.value)"><select aria-label="Unidade" onchange="asUni(this.value)">'+H.opcoes([['','Todas as unidades']].concat(UNIDADES),A.uni)+'</select></div>'+urgentes(it0)+grupo('Assuntos abertos',it0.filter(calmo).sort(porPrazo),'',it0.length?'':'Nenhum assunto aberto com esse filtro.');
}
function tela(box){
  var lst=A.modo==='fila'?fila():A.modo==='setor'?setorial():todos();
  if(A.id&&!ass(A.id))A.id=null;
  var id=A.id,m=!id&&lst.match(/asAbrir\((\d+)\)/);if(m)id=+m[1];
  var sel=document.activeElement&&document.activeElement.id==='asBusca'?document.activeElement.selectionStart:null;
  box.innerHTML=H.topo('Fichas','Uma ficha por assunto, com tudo o que foi decidido e quem faz o quê','<button class="btn btn-primary btn-sm" style="width:auto" onclick="asNovo()">'+ic('ph-plus')+' Nova ficha</button>')
    +'<div class="as-tela'+(A.id?' aberto':'')+'"><div class="as-esq">'+'<div class="as-modos">'+[['fila','Minha fila'],['setor','Por setor'],['todos','Todos']].map(function(o){return '<button class="'+(A.modo===o[0]?'on':'')+'" onclick="asModo(\''+o[0]+'\')">'+o[1]+'</button>';}).join('')+'</div>'+lst+'</div><div class="as-dir">'+(id?ficha(id):H.vazio('Escolha uma ficha na lista.'))+'</div></div>';
  if(sel!=null){var i=document.getElementById('asBusca');if(i){i.focus();i.setSelectionRange(sel,sel);}}
}
window.asModo=function(m){A.modo=m;A.id=null;render();};window.asQuem=function(v){A.quem=v;A.id=null;render();};window.asSetor=function(i){A.setor=SETORES[i];A.id=null;render();};window.asUni=function(v){A.uni=v;render();};window.asBusca=function(v){A.busca=v;render();};
window.asAbrir=function(id){var f=ass(id);if(!f)return;if(!f.eh_tarefa){asVerAta(id);return;}A.id=id;try{fecharFicha();}catch(e){}if(VIEW!=='assuntos')setView('assuntos');else render();if(innerWidth<900)window.scrollTo(0,0);};
window.asFechar=function(){A.id=null;render();};

/* ---------- a ficha ---------- */
function agora(f,l){ /* a situação em uma frase */
  if(f.concluido)return '';var v=l.filter(naVez);
  return v.length?'<div class="as-agora"><small>Agora</small>'+v.map(function(e){return '<div><b style="color:'+catColor(e.setor)+'">'+esc(e.setor)+'</b> '+esc(e.titulo)+' <span class="as-lin">'+[e.resp?'com '+esc(e.resp):'<span class="as-falta">sem responsável</span>',prazoHTML(e.prazo)].filter(Boolean).join('<i>·</i>')+'</span></div>';}).join('')+'</div>':'';
}
function decisoes(id){var d=A.hi.filter(function(x){return x.assunto_id==id&&x.tipo==='decisao';});return d.length?'<h3 class="as-g">O que foi decidido</h3><ul class="as-dec">'+d.map(function(x){return '<li><small>'+H.comDia(H.iso(new Date(x.created_at)))+'</small>'+men(x.texto)+'</li>';}).join('')+'</ul>':'';}
function ficha(id){
  var f=ass(id),l=etapas(id),n=l.filter(function(e){return e.feita;}).length,env=arr(f.responsaveis).filter(function(r){return !mesmo(r,dono(f));}),u=H.link(f.origem_url),pr=parado(f);
  var h='<article class="as-ficha"><button class="as-volta" onclick="asFechar()">'+ic('ph-caret-left')+' Voltar</button><div class="as-cab"><h2>'+esc(titulo(f))+(f.destaque?' <em class="as-pu">Urgente</em>':'')+'</h2><button class="btn btn-ghost btn-sm" onclick="asNovo('+(+id)+')">'+ic('ph-pencil-simple')+' Editar</button></div>'+(f.concluido?'':'<button class="as-burg'+(f.destaque?' on':'')+'" onclick="asUrg('+(+id)+','+!f.destaque+')">'+ic('ph-warning')+(f.destaque?'Tirar de urgente':'Marcar como urgente')+'</button>')
    +'<dl class="pl-dl"><dt>Responsável</dt><dd>'+(dono(f)?esc(dono(f)):'<span class="as-falta">A definir</span> <button class="as-lk" onclick="asNovo('+(+id)+')">escolher</button>')+'</dd>'+(env.length?'<dt>Participam</dt><dd>'+esc(env.join(', '))+'</dd>':'')+(arr(f.unidades).length?'<dt>Unidade</dt><dd>'+esc(arr(f.unidades).join(', '))+'</dd>':'')+(f.prazo?'<dt>Prazo final</dt><dd>'+H.comDia(String(f.prazo).slice(0,10))+' ('+H.quando(String(f.prazo).slice(0,10))+')'+'</dd>':'')+(f.origem?'<dt>Veio de</dt><dd>'+(u?(function(){var m=u.match(/[?&]ata=([\w-]+)/);return m?'<button class="as-lk" onclick="asAta(\''+m[1]+'\')">'+esc(f.origem)+', ver a ata</button>':'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(f.origem)+'</a>';})():esc(f.origem))+'</dd>':'')+'</dl>'
    +agora(f,l)
    +'<h3 class="as-g">Do que se trata</h3>'+(f.conteudo?'<p class="as-desc">'+men(f.conteudo)+'</p>':'<p class="as-exp">Ninguém explicou ainda. <button class="as-lk" onclick="asNovo('+(+id)+')">Escrever</button></p>')
    +(eLista(f)?'<div class="pl-aviso">'+ic('ph-stack')+'<span>Há '+linhas(f.conteudo).length+' assuntos neste texto.</span><button onclick="asSeparar('+(+id)+')">Separar em fichas</button></div>':'')
    +decisoes(id);
  if(f.concluido)h+='<div class="pl-aviso calmo"><span>Esta ficha está encerrada.</span><button onclick="asEncerrar('+(+id)+',false)">Reabrir</button></div>';
  else if(l.length&&n===l.length)h+='<div class="pl-goog on"><span>Todas as etapas foram feitas.</span><button onclick="asEncerrar('+(+id)+',true)">Encerrar ficha</button></div>';
  else if(pr>=PARADO)h+='<div class="pl-aviso">'+ic('ph-hourglass-medium')+'<span>Sem movimento há '+pr+' dias.</span></div>';
  h+='<h3 class="as-g">O que fazer'+(l.length?' <span>'+n+' de '+l.length+'</span>':'')+'</h3>';
  h+=l.length?'<ol class="as-ets">'+l.map(function(e){var w=espera(e),nv=naVez(e),cor=catColor(e.setor);
    return '<li class="'+(e.feita?'feita':w?'espera':'vez')+'" style="--c:'+cor+'"><button class="as-ck" onclick="asFeita(\''+e.id+'\')" '+(w?'disabled ':'')+'aria-label="'+(e.feita?'Reabrir etapa':'Marcar como feita')+'">'+(e.feita?ic('ph-check'):'')+'</button><div class="pl-mio"><span class="as-set">'+esc(e.setor)+(nv?' <em>É a vez</em>':'')+'</span><strong>'+esc(e.titulo)+'</strong><span class="as-lin">'+[esc(e.resp||'Sem responsável'),e.feita?'feito em '+H.curta(H.iso(new Date(e.feita_em)))+(e.feita_por&&!mesmo(e.feita_por,e.resp)?' por '+esc(e.feita_por):''):prazoHTML(e.prazo),w?'aguarda '+esc(w.setor)+': '+esc(w.titulo):'',e.adiada&&!e.feita?'adiada '+H.pl(e.adiada,'vez','vezes'):''].filter(Boolean).join('<i>·</i>')+'</span>'
      +(nv&&!f.concluido?'<div class="as-acoes"><button class="btn btn-primary btn-sm" onclick="asFeita(\''+e.id+'\')">Feito</button><button class="btn btn-ghost btn-sm" onclick="asPedir(\''+e.id+'\')">Pedir a outro setor</button><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="'+esc(zap(f,e))+'">Avisar no WhatsApp</a></div>':'')+'</div>'+(f.concluido?'':'<button class="as-ed" onclick="asEtapa(\''+e.id+'\')" aria-label="Editar etapa">'+ic('ph-pencil-simple')+'</button>')+'</li>';}).join('')+'</ol>'
    :'<div class="pl-vazio" style="text-align:left;padding:4px 0 10px">Nada combinado ainda. Escreva o que precisa ser feito, em qual setor e por quem.</div>';
  if(!f.concluido)h+='<div class="as-acoes"><button class="btn btn-ghost btn-sm" onclick="asEtapa(null,'+(+id)+')">'+ic('ph-plus')+' O que fazer</button>'+(l.length?'':'<button class="btn btn-ghost btn-sm" onclick="asEncerrar('+(+id)+',true)">Encerrar ficha</button>')+'</div>';
  var hi=A.hi.filter(function(x){return x.assunto_id==id;}).map(function(x){return {q:x.autor,d:x.created_at,t:x.texto,k:x.tipo,f:x.foto_url};}).concat(H.jsn(f.observacoes).map(function(o){return {q:o.autor,d:o.data,t:o.texto,k:'comentou'};})).sort(function(a,b){return String(a.d)<String(b.d)?1:-1;});
  h+='<h3 class="as-g">Linha do tempo</h3><div class="as-novo"><textarea id="asCom" rows="2" placeholder="Escreva uma atualização. Use @ para marcar alguém" oninput="asRasc('+(+id)+',this.value)">'+esc(A.rasc[id]||'')+'</textarea><div class="as-acoes"><button class="btn btn-primary btn-sm" id="asComB" onclick="asComentar('+(+id)+')">Comentar</button><label class="btn btn-ghost btn-sm">'+ic('ph-camera')+' <span id="asFotoN">Foto</span><input type="file" accept="image/*" id="asFoto" hidden onchange="document.getElementById(\'asFotoN\').textContent=this.files.length?\'Foto escolhida\':\'Foto\'"></label></div></div>';
  h+='<ul class="as-tempo">'+hi.map(function(x){var g=H.link(x.f);return '<li class="'+(x.k==='comentou'||x.k==='decisao'?'fala':'')+'"><small>'+esc(x.q||'Sem nome')+', '+atvWhen(x.d)+(x.k==='decisao'?', <b>decisão de reunião</b>':'')+'</small><div>'+men(x.t)+'</div>'+(g?'<a href="'+esc(g)+'" target="_blank" rel="noopener"><img src="'+esc(g)+'" alt="Foto anexada" loading="lazy"></a>':'')+'</li>';}).join('')+'<li><small>'+esc(f.criado_por||'Sem nome')+', '+fmtDate(f.data)+'</small><div>Abriu a ficha</div></li></ul></article>';
  return h;
}
function zap(f,e){return 'https://wa.me/?text='+encodeURIComponent((e.resp?e.resp+', ':'')+'é a vez de '+e.setor+' em "'+titulo(f)+'": '+e.titulo+(e.prazo?' (até '+H.curta(e.prazo)+')':'')+'\nhttps://equipelola.net/reunioes/?open='+f.id);}
function hist(id,tipo,texto,foto){return H.gravar(sb.from('lola_assunto_historico').insert({assunto_id:id,tipo:tipo,texto:texto,foto_url:foto||null,autor:eu()||null}));}
async function atual(){await load();await H.recarregar();}
window.asRasc=function(id,v){A.rasc[id]=v;};
window.asComentar=async function(id){var t=(A.rasc[id]||'').trim(),fi=document.getElementById('asFoto'),b=document.getElementById('asComB'),foto=null;if(!t&&!(fi&&fi.files[0])){toast('Escreva a atualização.');return;}if(b.disabled)return;b.disabled=true;
  try{if(fi&&fi.files[0]){try{foto=await H.subirFoto(fi.files[0],'assuntos/'+id);}catch(e){toast('A foto não subiu: '+(e.message||e));return;}}if(await hist(id,'comentou',t,foto)){delete A.rasc[id];var q=citados(t);if(q.length){var fc=ass(id);await envolver(id,q);if(fc&&!dono(fc)&&await H.gravar(sb.from('lola_assuntos').update({dono:q[0]}).eq('id',id)))await hist(id,'dono','Passou a responsabilidade para '+q[0]);await atual();}else await H.recarregar();}}finally{b.disabled=false;}};
window.asFeita=async function(id){
  var e=et(id),v=!e.feita;if(v&&espera(e))return;
  if(!v&&!confirm('Reabrir esta etapa?'))return;
  if(!await H.gravar(sb.from('lola_assunto_etapas').update({feita:v,feita_em:v?new Date().toISOString():null,feita_por:v?eu()||null:null}).eq('id',id)))return;
  await hist(e.assunto_id,v?'concluiu':'reabriu',(v?'Concluiu ':'Reabriu ')+e.setor+': '+e.titulo);
  var prox=v?A.et.filter(function(x){return x.aguarda===id&&!x.feita;}):[];
  A.id=e.assunto_id;await H.recarregar();
  toast(!v?'Etapa reaberta':prox.length?'Feito. Agora: '+prox.map(function(x){return x.setor;}).filter(function(x,i,a){return a.indexOf(x)===i;}).join(' e '):'Etapa feita');
};
window.asUrg=async function(id,v){if(!await H.gravar(sb.from('lola_assuntos').update({destaque:v,updated_at:new Date().toISOString()}).eq('id',id),v?'Marcada como urgente':'Não está mais como urgente'))return;await hist(id,'urgente',v?'Marcou como urgente':'Tirou de urgente');await atual();};
window.asEncerrar=async function(id,v){
  var l=etapas(id).filter(function(e){return !e.feita;});if(v&&l.length&&!confirm('Ainda há etapas abertas. Encerrar mesmo assim?'))return;
  var g=new Date().toISOString();if(!await H.gravar(sb.from('lola_assuntos').update({concluido:v,concluido_em:v?g:null,etapa:v?'feito':'afazer',updated_at:g}).eq('id',id),v?'Ficha encerrada':'Ficha reaberta'))return;
  await hist(id,v?'encerrou':'reabriu',v?'Encerrou a ficha':'Reabriu a ficha');if(v)A.id=null;await atual();
};

/* ---------- etapa: criar, editar, pedir a outro setor ---------- */
function formEtapa(tit,e,pe,extra){
  var out=e.assunto_id?etapas(e.assunto_id).filter(function(x){return x.id!==e.id&&!depende(x,e.id);}):[];
  H.abrir(tit,'',(extra||'')+H.campo('Setor','<select id="eSet">'+H.opcoes(SETORES,e.setor)+'</select>')+H.campo('O que precisa ser feito','<input id="eTit" maxlength="300" value="'+esc(e.titulo||'')+'">')+'<div class="pl-2">'+H.campo('Quem','<select id="eResp">'+H.opcoes([['','A definir']].concat(TEAM),e.resp||'')+'</select>')+H.campo('Prazo','<input type="date" id="ePrazo" value="'+esc(e.prazo||'')+'">')+'</div>'+(extra?'':H.campo('Quando começa','<select id="eAg">'+H.opcoes([['','Já pode começar']].concat(out.map(function(x){return [x.id,'Depois de '+x.setor+': '+x.titulo];})),e.aguarda||'')+'</select>')),pe);
}
function depende(x,id){var n=0;while(x&&x.aguarda&&n++<50){if(x.aguarda===id)return true;x=et(x.aguarda);}return false;}
window.asEtapa=function(id,aid){var l=aid?etapas(aid):[],e=id?et(id):{assunto_id:aid,setor:SETORES[0],aguarda:''};A.ed=Object.assign({},e,{ordem:id?e.ordem:l.length?l[l.length-1].ordem+1:0});formEtapa(id?'Editar etapa':'Nova etapa',A.ed,'<button class="btn btn-primary btn-sm" style="width:auto" onclick="asSalvaEtapa()">Salvar</button>'+(id?'<button class="btn btn-ghost btn-sm" onclick="asTiraEtapa()">Excluir</button>':''));};
async function envolver(id,nomes){var f=ass(id),r=arr(f.responsaveis).slice(),n=r.length;nomes.forEach(function(x){if(x&&!r.some(function(y){return mesmo(x,y);}))r.push(x);});if(r.length>n)await H.gravar(sb.from('lola_assuntos').update({responsaveis:r,updated_at:new Date().toISOString()}).eq('id',id));}
window.asSalvaEtapa=async function(){
  var e=A.ed,p={setor:val('eSet'),titulo:val('eTit'),resp:val('eResp')||null,prazo:val('ePrazo')||null,aguarda:val('eAg')||null},cit=citados(p.titulo);p.titulo=semArroba(p.titulo);if(!p.titulo){toast('Escreva o que precisa ser feito.');return;}
  var novo=!e.id;if(novo){p.id=uid();p.assunto_id=e.assunto_id;p.ordem=e.ordem;}
  if(!await H.gravar(novo?sb.from('lola_assunto_etapas').insert(p):sb.from('lola_assunto_etapas').update(p).eq('id',e.id),'Etapa salva'))return;
  if(novo)await hist(e.assunto_id,'etapa','Incluiu '+p.setor+': '+p.titulo);else if((e.prazo||null)!==p.prazo)await hist(e.assunto_id,'prazo','Mudou o prazo de '+p.setor+' para '+(p.prazo?H.curta(p.prazo):'sem data'));
  await envolver(e.assunto_id,[p.resp].concat(cit));fecharFicha();await atual();
};
window.asTiraEtapa=async function(){var e=A.ed;if(!confirm('Excluir esta etapa?'))return;
  await H.gravar(sb.from('lola_assunto_etapas').update({aguarda:e.aguarda||null}).eq('aguarda',e.id));
  if(await H.gravar(sb.from('lola_assunto_etapas').update({arquivada:true}).eq('id',e.id),'Etapa excluída')){await hist(e.assunto_id,'etapa','Excluiu '+e.setor+': '+e.titulo);fecharFicha();H.recarregar();}};
window.asPedir=function(id){var e=et(id),ant=etapas(e.assunto_id).filter(function(x){return x.feita;}).pop();A.ed=e;formEtapa('Pedir a outro setor',{setor:ant?ant.setor:SETORES[0],resp:ant?ant.resp:''},'<button class="btn btn-primary btn-sm" style="width:auto" onclick="asSalvaPedido()">Pedir</button>','<div class="pl-aviso calmo"><span>A sua etapa ('+esc(e.setor)+': '+esc(e.titulo)+') fica aguardando e volta para você quando isto terminar.</span></div>');};
window.asSalvaPedido=async function(){
  var e=A.ed,p={id:uid(),assunto_id:e.assunto_id,ordem:e.ordem,setor:val('eSet'),titulo:val('eTit'),resp:val('eResp')||null,prazo:val('ePrazo')||null,aguarda:null},cit=citados(p.titulo);p.titulo=semArroba(p.titulo);if(!p.titulo){toast('Escreva o que precisa ser feito.');return;}
  if(!await H.gravar(sb.from('lola_assunto_etapas').insert(p)))return;
  /* a nova entra logo antes da que ficou aguardando */
  var dep=etapas(e.assunto_id).filter(function(x){return x.ordem>=e.ordem;});
  for(var i=0;i<dep.length;i++)await H.gravar(sb.from('lola_assunto_etapas').update(dep[i].id===e.id?{ordem:dep[i].ordem+1,aguarda:p.id}:{ordem:dep[i].ordem+1}).eq('id',dep[i].id));
  await hist(e.assunto_id,'pediu',e.setor+' pediu a '+p.setor+': '+p.titulo);await envolver(e.assunto_id,[p.resp].concat(cit));
  fecharFicha();A.id=e.assunto_id;await atual();toast('Pedido feito. Agora: '+p.setor);
};

/* ---------- novo assunto / editar ---------- */
window.asNovo=function(id,pre){var f=id?ass(id):null,d0=TEAM.find(function(t){return mesmo(t,eu());})||'';A.nv=Object.assign(f?{id:f.id,titulo:titulo(f),dono:dono(f),env:arr(f.responsaveis).slice(),uni:arr(f.unidades)[0]||'',prazo:f.prazo?String(f.prazo).slice(0,10):'',desc:f.conteudo||'',urg:!!f.destaque}:{titulo:'',urg:false,dono:TEAM.find(function(t){return mesmo(t,eu());})||'',env:[],uni:'',prazo:'',desc:'',et:[],d0:d0},pre||{});formNovo();};
function formNovo(){
  var n=A.nv,h=H.campo('Assunto','<input id="nTit" maxlength="200" value="'+esc(n.titulo)+'" placeholder="Ex.: Carnaval no MAC">')+H.campo('Responsável principal (uma pessoa)','<select id="nDono">'+H.opcoes([['','Escolha']].concat(TEAM),n.dono)+'</select>')
    +'<div class="pl-campo"><span>Envolvidos</span><p class="as-exp as-arr">Toque no nome, ou digite @. O primeiro citado vira o responsável.</p><div class="pick">'+TEAM.map(function(t,i){return '<span class="opt'+(n.env.some(function(x){return mesmo(x,t);})?' on':'')+'" onclick="asEnv('+i+')">'+esc(t)+'</span>';}).join('')+'</div></div>'
    +'<div class="pl-2">'+H.campo('Unidade','<select id="nUni">'+H.opcoes([['','Todas']].concat(UNIDADES),n.uni)+'</select>')+H.campo('Prazo final','<input type="date" id="nPrazo" value="'+esc(n.prazo)+'">')+'</div>'+H.campo('Do que se trata','<textarea id="nDesc" rows="4" placeholder="O que está acontecendo e o que se espera. Use @ para marcar alguém">'+esc(n.desc)+'</textarea>')+'<label class="as-ckl"><input type="checkbox" id="nUrg" '+(n.urg?'checked':'')+'> É urgente</label>';
  if(!n.id){h+='<div class="pl-sub">O que fazer, por setor</div><div class="pl-chips">'+Object.keys(MODELOS).map(function(m){return '<button class="pl-chip" onclick="asModelo(\''+m+'\')">'+m+'</button>';}).join('')+'</div>'
    +n.et.map(function(e,i){return '<div class="as-linha"><select id="ls'+i+'" aria-label="Setor">'+H.opcoes(SETORES,e.setor)+'</select><button onclick="asTiraLinha('+i+')" aria-label="Tirar etapa">'+ic('ph-x')+'</button><input id="lt'+i+'" class="tudo" value="'+esc(e.titulo)+'" placeholder="O que precisa ser feito" aria-label="O que precisa ser feito"><select id="lr'+i+'" aria-label="Quem">'+H.opcoes([['','Quem?']].concat(TEAM),e.resp||'')+'</select><input type="date" id="lp'+i+'" value="'+esc(e.prazo||'')+'" aria-label="Prazo">'+(i?'<label class="tudo"><input type="checkbox" id="la'+i+'" '+(e.seq?'checked':'')+'> Só começa depois da etapa anterior</label>':'')+'</div>';}).join('')
    +'<button class="btn btn-ghost btn-sm" onclick="asMaisLinha()">'+ic('ph-plus')+' Etapa</button>';}
  H.abrir(n.id?'Editar ficha':'Nova ficha','',h,'<button class="btn btn-primary btn-sm" id="nSalva" style="width:auto" onclick="asSalvaNovo()">'+(n.id?'Salvar':'Criar ficha')+'</button>');
}
function colher(){var n=A.nv;n.titulo=val('nTit');n.dono=val('nDono');n.uni=val('nUni');n.prazo=val('nPrazo');n.desc=val('nDesc');n.urg=document.getElementById('nUrg').checked;if(!n.id)n.et=n.et.map(function(e,i){return {setor:val('ls'+i),titulo:val('lt'+i),resp:val('lr'+i),prazo:val('lp'+i),seq:i>0&&document.getElementById('la'+i).checked};});}
window.asEnv=function(i){colher();var t=TEAM[i],n=A.nv,k=n.env.findIndex(function(x){return mesmo(x,t);});if(k>=0)n.env.splice(k,1);else n.env.push(t);var y=document.getElementById('fp').scrollTop;formNovo();document.getElementById('fp').scrollTop=y;};
window.asModelo=function(m){colher();A.nv.et=MODELOS[m].map(function(x){return {setor:x[0],titulo:x[1],seq:!!x[2]};});formNovo();};
window.asMaisLinha=function(){colher();A.nv.et.push({setor:SETORES[0],titulo:'',seq:A.nv.et.length>0});formNovo();};window.asTiraLinha=function(i){colher();A.nv.et.splice(i,1);formNovo();};
async function criarAssunto(n){
  var l=n.et.filter(function(e){return e.titulo;}),env=[];[n.dono].concat(n.env,l.map(function(e){return e.resp;})).forEach(function(x){if(x&&!env.some(function(y){return mesmo(x,y);}))env.push(x);});
  var r=await H.gravar(sb.from('lola_assuntos').insert({titulo:n.titulo,destaque:!!n.urg,dono:n.dono||null,origem:n.origem||null,origem_url:n.origem_url||null,criado_por:eu()||null,tipo:'Tarefa',eh_tarefa:true,unidades:n.uni?[n.uni]:[],categorias:l.map(function(e){return e.setor;}).filter(function(x,i,a){return a.indexOf(x)===i;}),pessoas:[],responsaveis:env,conteudo:n.desc||null,prazo:n.prazo||null,tags:[],oks:{},concluido:false,relacionados:[],data:H.hoje(),updated_at:new Date().toISOString()}).select('id').single());
  if(!r)return null;var id=r.data.id,ant=null;
  if(l.length&&!await H.gravar(sb.from('lola_assunto_etapas').insert(l.map(function(e,i){var x={id:uid(),assunto_id:id,ordem:i,setor:e.setor,titulo:e.titulo,resp:e.resp||null,prazo:e.prazo||null,aguarda:e.seq?ant:null,reuniao:n.reuniao||null};ant=x.id;return x;}))))return id;
  return id;
}
window.asSalvaNovo=async function(){
  colher();var n=A.nv;n.titulo=semArroba(n.titulo);if(!n.id)n.et.forEach(function(e){e.titulo=semArroba(e.titulo);});if(!n.titulo){toast('Dê um nome ao assunto.');return;}if(!n.dono){toast('Escolha o responsável principal.');return;}
  var b=document.getElementById('nSalva');if(b.disabled)return;b.disabled=true;
  try{
    if(n.id){var env=n.env.slice();if(!env.some(function(x){return mesmo(x,n.dono);}))env.unshift(n.dono);var ant=dono(ass(n.id));
      if(!await H.gravar(sb.from('lola_assuntos').update({titulo:n.titulo,destaque:!!n.urg,dono:n.dono,responsaveis:env,unidades:n.uni?[n.uni]:[],prazo:n.prazo||null,conteudo:n.desc||null,updated_at:new Date().toISOString()}).eq('id',n.id),'Ficha salva'))return;
      if(ant&&!mesmo(ant,n.dono))await hist(n.id,'dono','Passou a responsabilidade de '+ant+' para '+n.dono);}
    else{var id=await criarAssunto(n);if(!id)return;A.id=id;toast('Ficha criada');if(n.data_id)await H.gravar(sb.from('lola_datas').update({assunto_id:id}).eq('id',n.data_id));}
    fecharFicha();await load();await H.carregar();if(VIEW!=='assuntos')setView('assuntos');else render();
  }finally{b.disabled=false;}
};
window.asDeEvento=function(id){var e=S.ev.find(function(x){return x.id===id;});if(!e)return;asNovo(null,{titulo:e.nome||'Evento',prazo:e.data,dono:TEAM.find(function(t){return mesmo(t,e.responsavel);})||'',uni:{ccmq:'Lola CCMQ',mac:'Lola MAC',central:'Cozinha Central'}[e.local]||'',origem:'Evento de '+H.curta(e.data),origem_url:'https://equipelola.net/eventos/?ev='+e.id});};
window.asDeData=function(){var d=S.ed,m={Menu:'Cozinha',Divulga:'Marketing',Compras:'Compras',Escala:'RH'};asNovo(null,{titulo:d.titulo,prazo:d.data,uni:d.unidade||'',data_id:d.id,origem:'Agenda, '+H.curta(d.data),et:H.jsn(d.preparos).filter(function(p){return !p.feito&&p.t;}).map(function(p){var k=Object.keys(m).find(function(x){return p.t.indexOf(x)===0;});return {setor:m[k]||'Operacional',titulo:p.t,resp:p.resp,prazo:H.mais(d.data,-p.dias),seq:false};})});};

/* ===================== ATA: A REUNIÃO INTEIRA, UMA FICHA POR ASSUNTO (28/12/2026) =====================
   lola_reunioes.conteudo = {presentes, mesa, itens}. Cada item vira (ou atualiza) uma ficha ao encerrar:
   {id, pauta, aid (ficha), ant (já existia), titulo, ctx, dec, dono, env, ets:[{setor,titulo,resp,prazo}], feitos:{etapa:'sim'|data}, fim} */
var UNI={'Central':'Cozinha Central','Líderes CCMQ':'Lola CCMQ'};
function doTipo(t,e){var f=ass(e.assunto_id);if(t==='Central')return arr(f.unidades).indexOf('Cozinha Central')>=0;if(t==='Líderes CCMQ')return arr(f.unidades).indexOf('Lola MAC')<0&&arr(f.unidades).indexOf('Cozinha Central')<0;return e.setor===t;}
function daReuniao(t){return abertos().sort(function(a,b){return a.id-b.id;}).filter(function(f){return String(f.origem||'').indexOf('Reunião '+t)===0||etapas(f.id).some(function(e){return !e.feita&&(e.reuniao===t||(naVez(e)&&e.prazo&&e.prazo<=H.hoje()&&doTipo(t,e)));});});}
function item(txt,x){var t=String(txt||'').trim(),env=citados(t),lim=semArroba(t);return Object.assign({id:uid(),pauta:null,aid:null,ant:false,titulo:lim.slice(0,200),ctx:lim.length>200?lim:'',dec:'',dono:env[0]||'',dm:1,env:env,cit:env.slice(),ets:[],feitos:{},fim:'andamento'},x||{});}
function itemDe(f){return item('',{aid:f.id,ant:true,titulo:titulo(f),ctx:f.conteudo||'',dono:f.dono||'',env:[],urg:!!f.destaque});}
function linhas(t){return visivel(t).split(/\n+/).map(function(l){return l.replace(/^\s*(?:[-•*–]|\d+[.)])\s*/,'').trim();}).filter(function(l){return l.length>2;});}
function eLista(f){return f&&f.eh_tarefa&&!f.concluido&&!etapas(f.id).length&&(String(f.conteudo||'').match(/^\s*(?:[-•*–]|\d+[.)])\s*\S/gm)||[]).length>=3;}
/* reunião aberta antes desta versão: passa pautas e combinados para itens */
function norma(c,t){
  if(c.itens)return false;c.itens=[];
  daReuniao(t).forEach(function(f){var i=itemDe(f);etapas(f.id).forEach(function(e){if((c.feitos||{})[e.id])i.feitos[e.id]=c.feitos[e.id];});c.itens.push(i);});
  function ets(l){return l.map(function(n){return {setor:n.setor,titulo:n.titulo,resp:n.resp,prazo:n.prazo};});}
  (c.pautas||[]).forEach(function(id){var p=S.pt.find(function(x){return x.id===id;});if(!p)return;var nn=(c.novos||[]).filter(function(n){return n.pauta===id;});c.itens.push(item(p.texto,{pauta:id,dec:(c.dec||{})[id]||'',ets:ets(nn),dono:nn[0]?nn[0].resp:'',fim:(c.fica||{})[id]?'proxima':'andamento'}));});
  (c.novos||[]).filter(function(n){return !n.pauta;}).forEach(function(n){c.itens.push(item(n.nome,{ets:ets([n]),dono:n.resp}));});
  return true;
}
window.asIniciarReuniao=async function(t){
  if(A.criando)return;A.criando=true;
  try{var c={presentes:[],mesa:H.naMesa(t).map(function(i){return H.curta(i.d)+' '+i.t;}),itens:daReuniao(t).map(function(f){return [f,itResumo(f)];}).sort(function(a,b){return (ehUrg(b[1])?1:0)-(ehUrg(a[1])?1:0)||a[0].id-b[0].id;}).map(function(x){return itemDe(x[0]);}).concat(H.pautasDe(t).filter(function(p){return !S.fora[p.id];}).map(function(p){return item(p.texto,{pauta:p.id});}))};
    var r=await H.gravar(sb.from('lola_reunioes').insert({tipo:t,data:H.hoje(),status:'aberta',conteudo:c,criado_por:eu()||null}).select('*').single());if(r){A.re.push(r.data);S.fora={};A.ata=null;A.it=null;render();window.scrollTo(0,0);}else await H.recarregar();
  }finally{A.criando=false;}
};
var tm=null;
function guarda(){clearTimeout(tm);A.salvando=true;var r=A.reu;tm=setTimeout(function(){salva(r).then(function(){if(!tm)A.salvando=false;});tm=null;},700);}
/* Mais de um aparelho na mesma ata: só grava por cima do que já leu. Se alguém gravou antes, junta assunto por assunto. */
var vez=Promise.resolve();
function base(r){r._b={};r.conteudo.itens.forEach(function(i){r._b[i.id]=1;});}
function salva(r){return vez=vez.then(function(){return salvaJa(r);}).catch(function(){return false;});}
async function salvaJa(r){
  for(var n=0;n<4;n++){
    var s=A.suj;A.suj={};var ids=r.conteudo.itens.map(function(i){return i.id;});
    var q=sb.from('lola_reunioes').update({conteudo:r.conteudo,updated_at:new Date().toISOString()}).eq('id',r.id).eq('status','aberta');if(r.updated_at)q=q.eq('updated_at',r.updated_at);
    var o=await H.gravar(q.select('updated_at'));
    if(o&&o.data.length){r.updated_at=o.data[0].updated_at;r._b={};ids.forEach(function(x){r._b[x]=1;});return true;}
    A.suj=Object.assign(s,A.suj);if(!o)return false;
    var d=await H.gravar(sb.from('lola_reunioes').select('*').eq('id',r.id).single());if(!d)return false;
    if(d.data.status!=='aberta'){toast('Esta reunião já foi encerrada em outro aparelho.');return false;}
    junta(r,d.data);
  }
  return false;
}
function junta(r,rem){
  var c=r.conteudo,m=rem.conteudo||{},b=r._b||{},loc={},ta={},l=[];c.itens.forEach(function(i){loc[i.id]=i;});
  (m.itens||[]).forEach(function(x){ta[x.id]=1;var y=loc[x.id];if(y)l.push(A.suj[x.id]?y:x);else if(!b[x.id])l.push(x);});
  c.itens.forEach(function(y){if(!ta[y.id]&&(!b[y.id]||A.suj[y.id]))l.push(y);});
  c.itens=l;if(!A.suj._p)c.presentes=m.presentes||[];c.fora=Object.assign({},m.fora,c.fora);r.updated_at=rem.updated_at;base(r);
  var f=document.activeElement;if(A.reu===r&&!(f&&f.closest&&f.closest('#lista')&&/^(TEXTAREA|INPUT|SELECT)$/.test(f.tagName))){var y=window.scrollY;render();window.scrollTo(0,y);}
}
function mexe(f){f(A.reu.conteudo);guarda();var y=window.scrollY;render();window.scrollTo(0,y);}
function it(id){A.suj[id]=1;return A.reu.conteudo.itens.find(function(x){return x.id===id;});}
var FIM={andamento:'Em andamento',resolvido:'Resolvido',proxima:'Falar na próxima'};

/* ---------- a ata aberta, durante a reunião ---------- */
function emReuniao(box){
  if(A.ata){var fe=A.at.find(function(x){return x.id===A.ata;});if(fe){A.reu=null;verAta(box,fe);return true;}A.ata=null;}
  var r=A.re.find(function(x){return x.tipo===S.reuniao&&x.status==='aberta';});if(!r){A.reu=null;return false;}A.reu=r;
  var c=r.conteudo;if(norma(c,r.tipo)){r._b={};guarda();}if(!r._b)base(r);
  var fal=c.itens.filter(function(i){return !i.ant&&!i.dm;});if(fal.length){fal.forEach(function(i){i.dm=1;if(!i.dono&&(i.cit||[])[0]||!i.dono&&!i.cit&&i.env.length===1){i.dono=(i.cit||i.env)[0];}A.suj[i.id]=1;});guarda();}
  var ant=c.itens.filter(function(i){return i.ant;}),nov=c.itens.filter(function(i){return !i.ant;}),tem={};c.itens.forEach(function(i){if(i.pauta)tem[i.pauta]=1;});
  var cheg=H.pautasDe(r.tipo).filter(function(p){return !tem[p.id]&&!(c.fora||{})[p.id];}),velho=document.getElementById('itNovo'),txt=velho?velho.value:'';
  var h=H.topo('Ata: '+esc(r.tipo),H.comDia(r.data)+'. Uma pessoa escreve; tudo fica salvo sozinho.','<button class="btn btn-ghost btn-sm" onclick="asDescarta()">Cancelar reunião</button>');
  h+='<section class="pl-caixa as-reu"><h3>Quem está</h3><div class="pick">'+TEAM.map(function(t,i){return '<span class="opt'+(c.presentes.indexOf(t)>=0?' on':'')+'" onclick="asPres('+i+')">'+esc(t)+'</span>';}).join('')+'</div></section>';
  if(ant.length)h+='<h3 class="as-g">Fichas que continuam <span>'+ant.length+'</span></h3><p class="as-exp">Abra cada uma, marque o que foi feito e anote o que mudou.</p>'+ant.map(cartao).join('');
  h+='<h3 class="as-g">Assuntos de hoje <span>'+nov.length+'</span></h3><p class="as-exp">Cada assunto vira uma ficha separada quando a reunião encerrar.</p>'+nov.map(cartao).join('')
    +'<div class="pl-caixa as-mais"><textarea id="itNovo" rows="2" placeholder="Escreva um assunto" aria-label="Novo assunto" onkeydown="if(event.key===\'Enter\'&&!event.shiftKey){event.preventDefault();asMaisItem();}">'+esc(txt)+'</textarea><button class="btn btn-primary btn-sm" style="width:auto" onclick="asMaisItem()">'+ic('ph-plus')+' Assunto</button><span class="as-exp">O @ citado vira o responsável. Dá para colar uma lista: cada linha vira uma ficha.</span></div>';
  if(cheg.length)h+='<div class="pl-aviso calmo"><span>'+H.pl(cheg.length,'assunto novo foi deixado','assuntos novos foram deixados')+' depois que a reunião começou.</span><button onclick="asTraz()">Trazer para a ata</button></div>';
  if(c.mesa&&c.mesa.length)h+='<section class="pl-caixa as-reu"><h3>Próximos 14 dias</h3><ul class="pl-ul">'+c.mesa.map(function(m){return '<li>'+esc(m)+'</li>';}).join('')+'</ul></section>';
  h+='<div class="pl-inicio"><button class="btn btn-primary" id="asEnc" style="width:auto" onclick="asEncerraReuniao()">Encerrar e gerar a ata</button><span>A ata fica com tudo e cada assunto ganha a sua ficha.</span></div>';
  box.innerHTML=h;return true;
}
function resumoIt(i){return [i.urg?'<em class="as-pu">Urgente</em>':'',i.dono?esc(i.dono):'<span class="as-falta">sem responsável</span>',i.dec?'decisão anotada':'',i.ets.length?H.pl(i.ets.length,'coisa a fazer','coisas a fazer'):'',i.fim!=='andamento'?'<b>'+FIM[i.fim]+'</b>':''].filter(Boolean).join('<i>·</i>');}
function cartao(i){
  var c=A.reu.conteudo,n=c.itens.indexOf(i)+1,ab=A.it===i.id,f=i.aid&&ass(i.aid),pend=f?etapas(i.aid).filter(function(e){return !e.feita;}):[],q="'"+i.id+"'";
  var res=resumoIt(i);
  var h='<article class="as-item'+(ab?' ab':'')+'" data-it="'+i.id+'"><button class="as-itcab" aria-expanded="'+ab+'" onclick="asIt('+q+')"><span class="as-num">'+n+'</span><span class="pl-mio"><strong>'+esc(i.titulo)+'</strong><span class="as-lin">'+res+'</span></span>'+ic(ab?'ph-caret-up':'ph-caret-down')+'</button>';
  if(!ab)return h+'</article>';
  function area(k,rot,ph,v){return '<label class="pl-campo"><span>'+rot+'</span><textarea rows="2" placeholder="'+ph+'" oninput="asItv('+q+',\''+k+'\',this.value)">'+esc(v||'')+'</textarea></label>';}
  h+='<div class="as-itc">';
  if(!i.ant)h+='<label class="pl-campo"><span>Assunto</span><input maxlength="200" value="'+esc(i.titulo)+'" oninput="asItv('+q+',\'titulo\',this.value)"></label>';
  h+=area('ctx','Do que se trata','O que está acontecendo. Use @ para marcar alguém',i.ctx);
  if(pend.length)h+='<div class="pl-campo"><span>Foi feito?</span>'+pend.map(function(e){var v=i.feitos[e.id];return '<div class="as-conf"><div class="pl-mio"><strong>'+esc(e.titulo)+'</strong><span class="as-lin">'+['<b style="color:'+catColor(e.setor)+'">'+esc(e.setor)+'</b>',esc(e.resp||'Sem responsável'),prazoHTML(e.prazo),e.adiada?'adiada '+H.pl(e.adiada,'vez','vezes'):''].filter(Boolean).join('<i>·</i>')+'</span></div><div class="as-sn"><button class="'+(v==='sim'?'on sim':'')+'" onclick="asConf('+q+',\''+e.id+'\',\'sim\')">Feito</button><button class="'+(v&&v!=='sim'?'on nao':'')+'" onclick="asConf('+q+',\''+e.id+'\',\'nao\')">Ainda não</button></div>'+(v&&v!=='sim'?'<label class="as-nova">Novo prazo <input type="date" min="'+H.hoje()+'" value="'+esc(v)+'" onchange="asConf('+q+',\''+e.id+'\',this.value)"></label>':'')+'</div>';}).join('')+'</div>';
  h+=area('dec',i.ant?'O que foi conversado e decidido hoje':'O que foi decidido','A decisão, em uma ou duas frases. Use @ para marcar alguém',i.dec);
  h+='<div class="pl-campo"><span>O que fazer</span>'+i.ets.map(function(e,k){return '<div class="as-faz"><input class="oq" value="'+esc(e.titulo||'')+'" placeholder="O que precisa ser feito" aria-label="O que precisa ser feito" oninput="asItE('+q+','+k+',\'titulo\',this.value)"><button onclick="asItX('+q+','+k+')" aria-label="Tirar">'+ic('ph-x')+'</button><label>Setor<select onchange="asItE('+q+','+k+',\'setor\',this.value)">'+H.opcoes(SETORES,e.setor)+'</select></label><label>Quem<select onchange="asItE('+q+','+k+',\'resp\',this.value)">'+H.opcoes([['','Escolha']].concat(TEAM),e.resp||'')+'</select></label><label>Até quando<input type="date" value="'+esc(e.prazo||'')+'" onchange="asItE('+q+','+k+',\'prazo\',this.value)"></label></div>';}).join('')+'<div class="as-acoes"><button class="btn btn-ghost btn-sm" onclick="asItM('+q+')">'+ic('ph-plus')+' '+(i.ets.length?'Mais uma':'Combinar algo')+'</button></div></div>';
  h+='<label class="pl-campo"><span>Responsável pela ficha (uma pessoa)</span><select onchange="asItD('+q+',this.value)">'+H.opcoes([['','Escolha']].concat(TEAM),i.dono||'')+'</select></label>';
  h+='<div class="pl-campo"><span>Quem mais participa</span><p class="as-exp as-arr">Toque no nome, ou digite @ em qualquer campo. O primeiro citado vira o responsável.</p><div class="pick">'+TEAM.map(function(t,k){return '<span class="opt'+(i.env.indexOf(t)>=0?' on':'')+'" onclick="asItP('+q+','+k+')">'+esc(t)+'</span>';}).join('')+'</div></div>';
  h+='<div class="pl-campo"><span>Como ficou</span><div class="as-modos">'+Object.keys(FIM).map(function(k){return '<button class="'+(i.fim===k?'on':'')+'" onclick="asItF('+q+',\''+k+'\')">'+FIM[k]+'</button>';}).join('')+'</div><label class="as-ckl"><input type="checkbox" '+(i.urg?'checked':'')+' onchange="asItU('+q+',this.checked)"> É urgente</label></div>';
  h+='<div class="as-acoes"><button class="btn btn-primary btn-sm" onclick="asProx('+q+')">Próximo assunto</button>'+(f?'<button class="btn btn-ghost btn-sm" onclick="asAbrir('+(+i.aid)+')">Abrir a ficha</button>':'')+'<button class="btn btn-ghost btn-sm" onclick="asTiraItem('+q+')">Tirar da ata</button></div></div>';
  return h+'</article>';
}
function rolar(){var e=document.querySelector('.as-item.ab');if(e)e.scrollIntoView({block:'start',behavior:'smooth'});}
window.asIt=function(id){var y=window.scrollY;A.it=A.it===id?null:id;render();window.scrollTo(0,y);};
window.asItv=function(id,k,v){it(id)[k]=v;guarda();};
window.asItE=function(id,k,c,v){var e=it(id).ets[k];e[c]=v;if(c==='resp')e.auto=false;guarda();};
window.asItD=function(id,v){mexe(function(){it(id).dono=v;});};
window.asItM=function(id){mexe(function(){var i=it(id),u=i.ets[i.ets.length-1];i.ets.push({setor:u?u.setor:SETORES[0],titulo:'',resp:i.dono||'',auto:true,prazo:H.mais(H.hoje(),7)});});};
window.asItX=function(id,k){mexe(function(){it(id).ets.splice(k,1);});};
window.asItP=function(id,k){mexe(function(){var e=it(id).env,p=e.indexOf(TEAM[k]);if(p>=0)e.splice(p,1);else e.push(TEAM[k]);});};
window.asItU=function(id,v){mexe(function(){it(id).urg=v;});};
window.asItF=function(id,v){mexe(function(){it(id).fim=v;});};
window.asProx=function(id){var l=A.reu.conteudo.itens,n=l[l.findIndex(function(x){return x.id===id;})+1];A.it=n?n.id:null;render();if(n)rolar();else{var e=document.getElementById('itNovo');if(e)e.focus();}};
window.asTiraItem=function(id){var i=it(id);if(!confirm(i.ant?'Tirar da ata de hoje? A ficha continua aberta.':i.pauta?'Tirar da ata de hoje? O assunto continua guardado para a próxima.':'Tirar este assunto da ata? O que foi anotado nele se perde.'))return;mexe(function(c){if(i.pauta){c.fora=c.fora||{};c.fora[i.pauta]=1;}c.itens=c.itens.filter(function(x){return x.id!==id;});});};
window.asMaisItem=function(){var e=document.getElementById('itNovo'),l=linhas(e.value);if(!l.length){toast('Escreva o assunto.');return;}e.value='';mexe(function(c){l.forEach(function(t){c.itens.push(item(t));});});var n=document.getElementById('itNovo');if(n)n.focus({preventScroll:true});if(l.length>1)toast(l.length+' assuntos na ata');};
window.asTraz=function(){mexe(function(c){var tem={};c.itens.forEach(function(i){if(i.pauta)tem[i.pauta]=1;});H.pautasDe(A.reu.tipo).forEach(function(p){if(!tem[p.id]&&!(c.fora||{})[p.id])c.itens.push(item(p.texto,{pauta:p.id}));});});};
window.asPres=function(i){A.suj._p=1;mexe(function(c){var t=TEAM[i],k=c.presentes.indexOf(t);if(k>=0)c.presentes.splice(k,1);else c.presentes.push(t);});};
window.asConf=function(id,e,v){mexe(function(){it(id).feitos[e]=v==='nao'?H.mais(H.hoje(),7):v||H.mais(H.hoje(),7);});};
window.asDescarta=async function(){if(!confirm('Cancelar esta reunião? Os assuntos deixados antes continuam guardados, e o que foi anotado aqui se perde.'))return;clearTimeout(tm);A.salvando=false;if(await H.gravar(sb.from('lola_reunioes').update({status:'descartada'}).eq('id',A.reu.id),'Reunião cancelada'))H.recarregar();};

/* ---------- encerrar: ata + fichas ---------- */
function etsBoas(i){return i.ets.filter(function(e){return (e.titulo||'').trim();});}
async function fichaNova(i,r){
  var id=await criarAssunto({titulo:i.titulo||'(sem título)',urg:i.urg,dono:i.dono,env:i.env,uni:UNI[r.tipo]||'',desc:(i.ctx||'').trim(),et:etsBoas(i),origem:'Reunião '+r.tipo+' de '+H.curta(r.data),origem_url:'https://equipelola.net/reunioes/?ata='+r.id,reuniao:r.tipo});
  if(!id)return null;i.aid=id;if((i.dec||'').trim())await hist(id,'decisao',i.dec.trim());
  if(i.fim==='resolvido'){var g=new Date().toISOString();await H.gravar(sb.from('lola_assuntos').update({concluido:true,concluido_em:g,etapa:'feito'}).eq('id',id));await hist(id,'encerrou','Resolvido na reunião');}
  return id;
}
async function fichaAtualiza(i,r){
  var f=ass(i.aid),g=new Date().toISOString(),ok=true,ets=etsBoas(i),o=etapas(i.aid),ch=[];if(!f)return true;
  i.conf=[];for(var k=0;k<o.length;k++){var e=o[k],v=i.feitos[e.id];if(!v)continue;i.conf.push({t:e.titulo,q:e.resp,v:v});
    if(v==='sim'){ok=!!await H.gravar(sb.from('lola_assunto_etapas').update({feita:true,feita_em:g,feita_por:e.resp||eu()||null}).eq('id',e.id))&&ok;await hist(i.aid,'concluiu','Concluiu '+e.setor+': '+e.titulo+' (visto na reunião '+r.tipo+')');}
    else{ok=!!await H.gravar(sb.from('lola_assunto_etapas').update({prazo:v,adiada:(e.adiada||0)+1,reuniao:r.tipo}).eq('id',e.id))&&ok;await hist(i.aid,'prazo','Reunião '+r.tipo+': '+e.setor+' ficou para '+H.curta(v));}}
  if(ets.length)ok=!!await H.gravar(sb.from('lola_assunto_etapas').insert(ets.map(function(e,k){return {id:uid(),assunto_id:i.aid,ordem:(o.length?o[o.length-1].ordem:0)+1+k,setor:e.setor,titulo:e.titulo.trim(),resp:e.resp||null,prazo:e.prazo||null,reuniao:r.tipo};})))&&ok;
  if((i.dec||'').trim())await hist(i.aid,'decisao',i.dec.trim());
  var p={},dn=i.dono&&!mesmo(i.dono,f.dono);if(dn)p.dono=i.dono;if((i.ctx||'').trim()!==String(f.conteudo||'').trim())p.conteudo=i.ctx.trim()||null;if(i.urg!==undefined&&!!i.urg!==!!f.destaque)p.destaque=!!i.urg;
  if(i.fim==='resolvido'){p.concluido=true;p.concluido_em=g;p.etapa='feito';}
  if(Object.keys(p).length){p.updated_at=g;ok=!!await H.gravar(sb.from('lola_assuntos').update(p).eq('id',i.aid))&&ok;}
  if(dn&&f.dono)await hist(i.aid,'dono','Passou a responsabilidade de '+f.dono+' para '+i.dono);if(i.fim==='resolvido')await hist(i.aid,'encerrou','Resolvido na reunião');
  await envolver(i.aid,[i.dono].concat(i.env,ets.map(function(e){return e.resp;})));return ok;
}
/* antes de virar ficha: títulos sem @, quem foi citado já está em env */
function limpa(i){if(!i.ant)i.titulo=semArroba(i.titulo);i.ets.forEach(function(e){e.titulo=semArroba(e.titulo);delete e.auto;});}
/* texto da ata: vale para a versão atual, a busca e o WhatsApp. Sem @, que criaria tarefa pelo caminho antigo */
function textoAta(r){
  var c=r.conteudo,L=['Reunião '+r.tipo+', '+H.comDia(r.data)];if(c.presentes&&c.presentes.length)L.push('Presentes: '+c.presentes.join(', '));
  c.itens.forEach(function(i,n){var l=[(n+1)+'. '+i.titulo+(i.urg?' (URGENTE)':'')];if((i.ctx||'').trim()&&i.ctx.trim()!==i.titulo)l.push('Do que se trata: '+i.ctx.trim());(i.conf||[]).forEach(function(x){l.push((x.v==='sim'?'Feito: ':'Ainda não, até '+H.curta(x.v)+': ')+x.t+(x.q?' ('+x.q+')':''));});if((i.dec||'').trim())l.push('Decidido: '+i.dec.trim());etsBoas(i).forEach(function(e){l.push('- '+e.titulo+' ('+[e.setor,e.resp,e.prazo?'até '+H.curta(e.prazo):''].filter(Boolean).join(', ')+')');});if(i.dono)l.push('Responsável: '+i.dono);var pa=soma((i.env||[]).slice(),etsBoas(i).map(function(e){return e.resp;})).filter(function(x){return !mesmo(x,i.dono);});if(pa.length)l.push('Participam: '+pa.join(', '));if(i.fim!=='andamento')l.push(FIM[i.fim]);L.push(l.join('\n'));});
  if(c.mesa&&c.mesa.length)L.push('Próximos 14 dias\n'+c.mesa.map(function(x){return '- '+x;}).join('\n'));
  return L.join('\n\n').replace(/@/g,'');
}
window.asEncerraReuniao=async function(){
  var r=A.reu,c=r.conteudo,b=document.getElementById('asEnc');if(b.disabled)return;
  if(!c.itens.length){toast('A ata ainda não tem nenhum assunto.');return;}
  var sem=c.itens.filter(function(i){return !i.dono&&i.fim==='andamento';});
  if(!confirm((sem.length?H.pl(sem.length,'ficha está','fichas estão')+' sem responsável e vão aparecer como "A definir". ':'')+'Encerrar a reunião e gerar a ata?'))return;
  b.disabled=true;b.textContent='Gerando a ata…';clearTimeout(tm);tm=null;var jun=await salva(r);A.salvando=false;if(!jun){b.disabled=false;b.textContent='Encerrar e gerar a ata';await atual();return;}c.itens.forEach(limpa);var g=new Date().toISOString(),ok=true;
  try{
    /* fecha primeiro e só se ainda estiver aberta: dois aparelhos não encerram a mesma reunião */
    var q=await H.gravar(sb.from('lola_reunioes').update({status:'encerrada',conteudo:c,updated_at:g}).eq('id',r.id).eq('status','aberta').select('id'));
    if(!q)return;if(!q.data.length){toast('Esta reunião já foi encerrada em outro aparelho.');await atual();return;}
    var trat=[];
    for(var k=0;k<c.itens.length;k++){var i=c.itens[k];
      if(i.ant){ok=await fichaAtualiza(i,r)&&ok;continue;}
      if(i.fim==='proxima'){if(!i.pauta)ok=!!await H.gravar(sb.from('lola_pautas').insert({reuniao:r.tipo,texto:(i.titulo||'(sem título)').slice(0,400),autor:eu()||null,status:'aberta'}))&&ok;continue;}
      if(await fichaNova(i,r)){if(i.pauta)trat.push(i.pauta);}else ok=false;}
    var a=await H.gravar(sb.from('lola_assuntos').insert({titulo:'Ata: '+r.tipo+' '+H.curta(r.data),criado_por:eu()||null,tipo:'Aviso',eh_tarefa:false,unidades:UNI[r.tipo]?[UNI[r.tipo]]:[],categorias:['Reunião'],pessoas:[],responsaveis:[],conteudo:textoAta(r),prazo:null,tags:[],oks:{},concluido:false,relacionados:[],data:r.data,updated_at:g}).select('id').single());
    await H.gravar(sb.from('lola_reunioes').update({conteudo:c,ata_id:a?a.data.id:null}).eq('id',r.id));
    if(trat.length)await H.gravar(sb.from('lola_pautas').update({status:'tratada',assunto_id:a?a.data.id:null,tratada_em:g}).in('id',trat));
    A.reu=null;A.it=null;A.ata=r.id;r.status='encerrada';r.ata_id=a?a.data.id:null;A.re=A.re.filter(function(x){return x.id!==r.id;});A.at.unshift(r);await atual();window.scrollTo(0,0);toast(ok&&a?'Ata pronta, com uma ficha para cada assunto':'A reunião foi encerrada, mas parte não salvou. Confira as fichas na ata.');
  }finally{b.disabled=false;}
};

/* ---------- a ata pronta ---------- */
function verAta(box,r){
  var c=r.conteudo,l=c.itens||[],h=H.topo('Ata: '+esc(r.tipo),H.comDia(r.data)+(c.presentes&&c.presentes.length?'. Presentes: '+esc(c.presentes.join(', ')):''),'<button class="btn btn-ghost btn-sm" onclick="asAtaFecha()">'+ic('ph-caret-left')+' Reuniões</button>');
  h+='<div class="as-acoes as-imp"><button class="btn btn-ghost btn-sm" onclick="window.print()">Imprimir ou salvar em PDF</button><button class="btn btn-ghost btn-sm" onclick="asAtaCopia()">Copiar para o WhatsApp</button></div>';
  if(!l.length){var velha=r.ata_id&&ass(r.ata_id);box.innerHTML=h+(velha?'<p class="as-desc">'+esc(velha.conteudo||'')+'</p>':H.vazio('Esta ata não tem assuntos.'));return;}
  h+=l.map(function(i,n){var f=i.aid&&ass(i.aid),et0=f?etapas(i.aid):[],ab=et0.filter(function(e){return !e.feita;}).length,d=f?f.dono:i.dono;
    var st=f?(f.concluido?['ok','Encerrada']:et0.length?(ab?['','Em andamento, '+(et0.length-ab)+' de '+et0.length+' feitas']:['ok','Tudo feito']):['','Aberta']):i.fim==='proxima'?['','Ficou para a próxima']:['falta','A ficha não foi criada'];
    return '<article class="as-item as-doc"><div class="as-itcab"><span class="as-num">'+(n+1)+'</span><span class="pl-mio"><strong>'+esc(f?titulo(f):i.titulo)+((f?f.destaque&&!f.concluido:i.urg)?' <em class="as-pu">Urgente</em>':'')+'</strong><span class="as-lin"><b class="as-st '+st[0]+'">'+st[1]+'</b><i>·</i>'+(d?'Responsável: '+esc(d):'<span class="as-falta">sem responsável</span>')+'</span></span></div><div class="as-itc">'+(function(){var pa=(f?arr(f.responsaveis):i.env||[]).filter(function(x){return !mesmo(x,d);});return pa.length?'<p><b>Participam</b>'+esc(pa.join(', '))+'</p>':'';})()
      +((i.ctx||'').trim()&&i.ctx.trim()!==i.titulo?'<p><b>Do que se trata</b>'+men(i.ctx)+'</p>':'')
      +((i.conf||[]).length?'<p><b>Conferido na reunião</b>'+i.conf.map(function(x){return (x.v==='sim'?'Feito: ':'Ainda não, até '+H.curta(x.v)+': ')+esc(x.t);}).join('<br>')+'</p>':'')
      +((i.dec||'').trim()?'<p><b>Decidido</b>'+men(i.dec)+'</p>':'')
      +(etsBoas(i).length?'<p><b>O que fazer</b>'+etsBoas(i).map(function(e){var x=et0.find(function(y){return y.titulo===e.titulo.trim();});return (x&&x.feita?'✓ ':'')+esc(e.titulo)+' <small>'+[esc(e.setor),esc(e.resp||''),e.prazo?'até '+H.curta(e.prazo):''].filter(Boolean).join(', ')+'</small>';}).join('<br>')+'</p>':'')
      +(i.ant&&!(i.conf||[]).length&&!(i.dec||'').trim()&&!etsBoas(i).length&&i.fim!=='resolvido'?'<p class="as-exp">Sem novidade nesta reunião.</p>':'')
      +'<div class="as-acoes">'+(f?'<button class="btn btn-ghost btn-sm" onclick="asAbrir('+(+i.aid)+')">Abrir a ficha</button>'+(d||f.concluido?'':'<button class="btn btn-ghost btn-sm" onclick="asNovo('+(+i.aid)+')">Definir responsável</button>'):i.fim==='proxima'?'':'<button class="btn btn-primary btn-sm" onclick="asCriaFalta(\''+i.id+'\')">Criar a ficha</button>')+'</div></div></article>';}).join('');
  if(c.mesa&&c.mesa.length)h+='<section class="pl-caixa as-reu"><h3>O que vinha nos 14 dias seguintes</h3><ul class="pl-ul">'+c.mesa.map(function(m){return '<li>'+esc(m)+'</li>';}).join('')+'</ul></section>';
  box.innerHTML=h;
}
window.asAta=function(id){var r=A.at.find(function(x){return x.id===id;});if(!r){toast('Não encontrei esta ata.');return;}A.ata=id;S.reuniao=r.tipo;try{fecharFicha();}catch(e){}if(VIEW!=='pautas')setView('pautas');else render();window.scrollTo(0,0);};
window.asAtaFecha=function(){A.ata=null;render();window.scrollTo(0,0);};
window.asAtaCopia=function(){var r=A.at.find(function(x){return x.id===A.ata;}),t=textoAta(r)+'\n\nhttps://equipelola.net/reunioes/?ata='+r.id;navigator.clipboard.writeText(t).then(function(){toast('Ata copiada. É só colar no grupo.');},function(){toast('Não consegui copiar neste aparelho.');});};
window.asCriaFalta=async function(iid){if(A.criando)return;A.criando=true;try{var r=A.at.find(function(x){return x.id===A.ata;}),i=r.conteudo.itens.find(function(x){return x.id===iid;});if(i.aid)return;if(await fichaNova(i,r)){await H.gravar(sb.from('lola_reunioes').update({conteudo:r.conteudo}).eq('id',r.id),'Ficha criada');await atual();}}finally{A.criando=false;}};
/* lista das atas, na tela Reuniões */
function atasDe(t){
  var l=A.at.filter(function(r){return r.tipo===t;}),jun=abertos().filter(eLista),h='';
  jun.forEach(function(f){var n=linhas(f.conteudo).length;h+='<div class="pl-aviso">'+ic('ph-stack')+'<span><b>"'+esc(titulo(f))+'", de '+H.curta(String(f.data||H.hoje()).slice(0,10))+', tem '+n+' assuntos num texto só.</b><br>Dá para guardar como ata e criar uma ficha para cada um.</span><button onclick="asSeparar('+(+f.id)+')">Separar em fichas</button></div>';});
  if(l.length)h+='<h3 class="pl-mes">Atas</h3><div class="pl-lista">'+l.slice(0,12).map(function(r){var c=r.conteudo||{},fs=(c.itens||[]).map(function(i){return i.aid&&ass(i.aid);}).filter(Boolean),a=fs.filter(function(f){return !f.concluido;}).length;return '<button class="as-it" onclick="asAta(\''+r.id+'\')"><span class="as-cor" style="background:#2C5AA0"></span><span class="pl-mio"><strong>'+H.comDia(r.data)+'</strong><span class="pl-det">'+(fs.length?H.pl(fs.length,'ficha','fichas')+(a?', '+a+(a===1?' ainda aberta':' ainda abertas'):', todas encerradas'):'')+'</span></span></button>';}).join('')+'</div>';
  return h;
}
/* ---------- texto antigo com vários assuntos: vira ata + fichas ---------- */
window.asSeparar=function(id){var f=ass(id);if(!f)return;A.sep=id;H.abrir('Separar em fichas',esc(titulo(f)),'<p class="as-exp">Uma linha por assunto. Corrija, junte ou apague linhas antes de criar.</p>'+H.campo('Assuntos','<textarea id="spTx" rows="12">'+esc(linhas(f.conteudo).join('\n'))+'</textarea>')+'<div class="pl-2">'+H.campo('Reunião','<select id="spTp">'+H.opcoes(REUS,/l[ií]der/i.test(titulo(f))?'Líderes CCMQ':S.reuniao)+'</select>')+H.campo('Data','<input type="date" id="spDt" value="'+esc(String(f.data||H.hoje()).slice(0,10))+'">')+'</div><p class="as-exp">O primeiro @ de cada linha vira o responsável; os outros participam. O texto original continua guardado como a ata.</p>','<button class="btn btn-primary btn-sm" id="spB" style="width:auto" onclick="asSeparaJa()">Criar ata e fichas</button>');};
window.asSeparaJa=async function(){
  var f=ass(A.sep),l=linhas(val('spTx')),t=val('spTp'),d=val('spDt'),b=document.getElementById('spB');if(!l.length||!d||b.disabled)return;b.disabled=true;b.textContent='Criando…';
  try{var c={presentes:[],mesa:[],itens:l.map(function(x){return item(x);})},ok=true;
    var r=await H.gravar(sb.from('lola_reunioes').insert({tipo:t,data:d,status:'encerrada',conteudo:c,ata_id:f.id,criado_por:eu()||null}).select('*').single());if(!r)return;r=r.data;r.conteudo=c;
    for(var k=0;k<c.itens.length;k++)ok=!!await fichaNova(c.itens[k],r)&&ok;
    await H.gravar(sb.from('lola_reunioes').update({conteudo:c}).eq('id',r.id));
    await H.gravar(sb.from('lola_assuntos').update({eh_tarefa:false,tipo:'Aviso',categorias:['Reunião'],titulo:'Ata: '+t+' '+H.curta(d),updated_at:new Date().toISOString()}).eq('id',f.id));
    fecharFicha();A.id=null;await atual();asAta(r.id);toast(ok?l.length+' fichas criadas':'Parte não salvou. Confira na ata.');
  }finally{b.disabled=false;}
};

/* ---------- ligação ---------- */
window.ASSUNTOS={emReuniao:emReuniao,atasDe:atasDe,agenda:function(){return vivas().filter(function(e){return e.prazo;}).map(function(e){return {d:e.prazo,k:'tarefa',t:e.titulo,s:[titulo(ass(e.assunto_id)),e.setor,e.resp].filter(Boolean).join(' · '),f:'asAbrir('+(+e.assunto_id)+')'};});}};
P.tela('assuntos',tela);
/* links antigos (?open=, sino, Central) continuam valendo e agora abrem o assunto */
window.asVerAta=function(id){var a=A.at.find(function(x){return x.ata_id==id;});if(a)asAta(a.id);else abrirFicha(id);};
var focarAntigo=window.focar;window.focar=function(id){var f=ass(id);if(f&&!f.eh_tarefa&&A.at.some(function(x){return x.ata_id==id;})){asVerAta(id);return;}if(f&&f.eh_tarefa)asAbrir(f.id);else focarAntigo(id);};
var css=document.createElement('style');css.textContent=`
.viewtoggle [data-v=minhas]{display:none!important}
body.mode-plan #lista:has(.as-tela){max-width:1240px}
.as-tela{display:grid;grid-template-columns:minmax(320px,5fr) 7fr;gap:20px;align-items:start}
.as-esq,.as-dir{min-width:0}.as-dir{position:sticky;top:10px;max-height:calc(100vh - 20px);overflow-y:auto;background:#fff;border:1px solid var(--border);border-radius:16px}
.as-modos{display:flex;background:#F3ECE4;border-radius:12px;padding:4px;margin-bottom:12px}.as-modos button{flex:1;font:inherit;font-size:.88rem;font-weight:700;color:var(--body);background:none;border:0;border-radius:9px;padding:10px 6px;cursor:pointer}.as-modos .on{background:#fff;color:var(--vinho-deep);box-shadow:0 1px 3px rgba(42,26,23,.14)}
.as-de{display:flex;align-items:center;gap:8px;font-size:.88rem;color:var(--body)}.as-de select,.as-busca{font:inherit;font-weight:600;color:var(--ink);background:#fff;border:1.5px solid var(--border);border-radius:10px;padding:8px 10px;min-width:0}.as-busca{flex:1 1 170px;font-weight:400;font-size:1rem}
.as-g{font-family:'Fraunces',serif;font-weight:600;font-size:1.02rem;margin:18px 0 8px}.as-g span{font-family:'Manrope',sans-serif;font-size:.8rem;color:var(--body);font-weight:600;margin-left:3px}
.as-it{display:flex;gap:12px;width:100%;text-align:left;font:inherit;color:var(--ink);background:#fff;border:0;border-top:1px solid #F3ECE4;padding:13px 14px;cursor:pointer}.as-it:hover{background:#FCF9F5}.as-it.on{background:#F9EFEC}.as-it:focus-visible,.as-modos button:focus-visible{outline:2px solid var(--vinho);outline-offset:-2px}
.as-cor{width:10px;height:10px;border-radius:50%;margin-top:6px;flex-shrink:0}
.as-lin{display:block;font-size:.8rem;color:var(--body);margin-top:4px}.as-lin>i{font-style:normal;margin:0 5px;opacity:.6}.as-lin b{font-weight:700}
.as-pz{font-weight:600}.as-pz.perto{color:#8A4B00}.as-pz.ruim{color:#A82A2A;font-weight:700}
.as-ficha{padding:20px}.as-volta{display:none}.as-cab{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:12px}.as-cab h2{font-family:'Fraunces',serif;font-weight:600;font-size:1.4rem;line-height:1.2;color:var(--vinho-deep);overflow-wrap:anywhere}.as-cab .btn{flex-shrink:0}
.as-desc{font-size:.9rem;white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0;line-height:1.5}.as-ficha .pl-aviso,.as-ficha .pl-goog{margin:14px 0 0}
.as-ets{list-style:none}.as-ets li{position:relative;display:flex;gap:12px;padding:0 0 18px}.as-ets li:not(:last-child)::before{content:'';position:absolute;left:14px;top:30px;bottom:0;width:2px;background:var(--border)}.as-ets li.feita:not(:last-child)::before{background:var(--c)}
.as-ck{width:30px;height:30px;border-radius:50%;border:2px solid var(--c);background:#fff;color:#fff;flex-shrink:0;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:.95rem;padding:0}.feita .as-ck{background:var(--c)}.espera .as-ck{border-style:dashed;border-color:#B8A99F;cursor:default}
.as-set{display:block;font-size:.8rem;font-weight:700;color:var(--c)}.espera .as-set{color:var(--body)}.as-set em{font-style:normal;color:#fff;background:var(--c);border-radius:6px;padding:2px 7px;margin-left:5px;font-size:.74rem}.as-ets strong{display:block;font-size:.95rem;margin-top:1px;overflow-wrap:anywhere}.feita strong,.espera strong{font-weight:600;color:var(--body)}
.as-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px}.as-acoes .btn{width:auto;text-decoration:none;cursor:pointer}
.as-ed,.as-comb button,.as-linha button{background:none;border:0;color:var(--body);font-size:1rem;cursor:pointer;min-width:34px;height:34px}
.as-novo textarea,.as-reu textarea{width:100%;font:inherit;font-size:.92rem;border:1.5px solid var(--border);border-radius:11px;padding:10px 12px;background:var(--cream);resize:vertical;color:var(--ink)}
.as-tempo{list-style:none;margin-top:14px}.as-tempo li{padding:8px 0;font-size:.86rem;color:var(--body);border-top:1px solid #F3ECE4;overflow-wrap:anywhere}.as-tempo small{font-size:.76rem}.as-tempo .fala div{color:var(--ink);font-size:.92rem;white-space:pre-wrap;margin-top:2px}.as-tempo img{max-width:220px;width:100%;border-radius:10px;margin-top:6px;display:block}
.as-linha{display:grid;grid-template-columns:1fr 1fr 34px;gap:8px;padding:12px 0;border-top:1px solid #F3ECE4}.as-linha>select:first-child{grid-column:1/3}.as-linha .tudo{grid-column:1/4}.as-linha label{font-size:.84rem;color:var(--body);display:flex;gap:8px;align-items:center}.as-linha label input{width:18px;height:18px;accent-color:var(--vinho)}.as-linha input[type=date]{grid-column:2/4}
.as-exp{font-size:.88rem;color:var(--body);line-height:1.5;margin:0 0 10px}.as-falta{color:#8A4B00;font-weight:700}.as-lk{background:none;border:0;padding:4px 0;font:inherit;font-weight:700;color:var(--vinho);text-decoration:underline;cursor:pointer;text-align:left}
.as-agora{background:#FBF4EC;border-left:0;border-radius:12px;padding:12px 14px;margin:14px 0 0;font-size:.95rem;line-height:1.5}.as-agora small{display:block;font-weight:700;color:var(--body);font-size:.8rem}.as-agora .as-lin{display:inline;font-size:.84rem;margin-left:4px}
.as-dec{list-style:none}.as-dec li{padding:9px 0;border-top:1px solid #F3ECE4;font-size:.93rem;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}.as-dec small{display:block;color:var(--body);font-size:.78rem}
.as-item{background:#fff;border:1px solid var(--border);border-radius:14px;margin-bottom:9px;scroll-margin-top:10px}.as-item.ab{border-color:#C98F88;box-shadow:0 4px 16px rgba(42,26,23,.08)}.as-itcab{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;font:inherit;color:var(--ink);background:none;border:0;padding:14px;border-radius:14px}button.as-itcab{cursor:pointer}button.as-itcab:focus-visible{outline:2px solid var(--vinho);outline-offset:-2px}.as-itcab strong{display:block;font-size:.98rem;line-height:1.35;overflow-wrap:anywhere}.as-itcab>i{font-size:1.1rem;color:var(--body);margin-top:3px}
.as-num{flex:none;width:28px;height:28px;border-radius:50%;background:#F3ECE4;color:var(--vinho-deep);font-weight:700;font-size:.86rem;display:flex;align-items:center;justify-content:center}.as-itc{padding:0 14px 14px}.as-itc .pl-campo{margin-top:12px}.as-itc textarea,.as-mais textarea,.as-itc>.pl-campo>input,.as-itc>.pl-campo>select{width:100%;font:inherit;font-size:.95rem;border:1.5px solid var(--border);border-radius:11px;padding:10px 12px;background:var(--cream);color:var(--ink);resize:vertical}
.as-faz{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) 40px;gap:9px;background:#FCF9F5;border:1px solid var(--border);border-radius:12px;padding:11px;margin-bottom:9px}.as-faz .oq{grid-column:1/4}.as-faz>button{background:none;border:0;color:var(--body);font-size:1.05rem;cursor:pointer;min-height:42px}.as-faz label{font-size:.78rem;font-weight:600;color:var(--body);display:flex;flex-direction:column;gap:4px;min-width:0}.as-faz input,.as-faz select{width:100%;min-width:0;min-height:42px;font:inherit;font-size:.95rem;font-weight:500;color:var(--ink);background:#fff;border:1.5px solid var(--border);border-radius:10px;padding:8px 10px}@media(max-width:560px){.as-faz{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.as-faz .oq{grid-column:1/3}.as-faz>button{grid-column:2;grid-row:3;align-self:end;justify-self:end;min-width:42px}.as-faz label:last-child{grid-column:1;grid-row:3}}
.as-menu{position:fixed;z-index:10050;background:#fff;border:1.5px solid var(--border);border-radius:12px;box-shadow:0 10px 30px rgba(42,26,24,.2);overflow-y:auto;display:none;overscroll-behavior:contain}.as-menu.show{display:block}.as-menu div{padding:11px 14px;min-height:44px;font-size:.95rem;font-weight:600;color:var(--ink);cursor:pointer}.as-menu div+div{border-top:1px solid #F3ECE4}.as-menu .sel,.as-menu div:hover{background:var(--vinho-pale);color:var(--vinho-deep)}.as-exp.as-arr{margin:0 0 7px}
.as-urg{background:#FDEDEA;border:1.5px solid #D9756B;border-radius:16px;padding:12px;margin:12px 0 18px}.as-urg h3{display:flex;align-items:center;gap:7px;margin:0 2px 9px;font-family:'Fraunces',serif;font-weight:600;font-size:1.08rem;color:#8E1B1B}.as-urg h3 span{font:700 .82rem Manrope,sans-serif;background:#A82A2A;color:#fff;border-radius:20px;padding:2px 9px}.as-urg .pl-lista{border-color:#EFC6C0}.as-pu{display:inline-block;font:700 .74rem/1.5 Manrope,sans-serif;font-style:normal;background:#A82A2A;color:#fff;border-radius:6px;padding:1px 7px;vertical-align:2px;letter-spacing:0}.as-burg{display:inline-flex;align-items:center;gap:7px;font:700 .86rem Manrope,sans-serif;min-height:42px;padding:0 13px;border-radius:11px;border:1.5px solid #D9756B;background:#fff;color:#A82A2A;cursor:pointer;margin:2px 0 12px}.as-burg.on{background:#FDEDEA}.as-ckl{display:flex;align-items:center;gap:9px;min-height:42px;font-size:.93rem;font-weight:600;cursor:pointer;margin-top:6px}.as-ckl input{width:20px;height:20px;accent-color:#A82A2A}
.as-mais{display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin-bottom:12px}.as-mais textarea{flex:1 1 100%}.as-mais .as-exp{margin:0;flex:1 1 200px}.as-itc .as-modos{margin:0}
.as-doc .as-itc{padding-left:54px}.as-doc p{font-size:.93rem;line-height:1.55;margin:0 0 9px;white-space:pre-line;overflow-wrap:anywhere}.as-doc p>b{display:block;font-size:.8rem;color:var(--body)}.as-doc small{color:var(--body);font-size:.84rem}.as-st{color:#2C5AA0}.as-st.ok{color:#1F6B40}.as-st.falta{color:#A82A2A}.as-imp{margin:0 0 14px}
@media(max-width:560px){.as-doc .as-itc{padding-left:14px}}
@media print{header,.freqbar,.unibar,.filters,.viewtoggle,.as-acoes,.pl-top .btn,.pl-aviso{display:none!important}.as-item{break-inside:avoid;box-shadow:none}body{background:#fff}}
.as-reu{margin-bottom:12px}.as-reu h3{font-family:'Fraunces',serif;font-weight:600;font-size:1.1rem;margin-bottom:10px}
.as-conf{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:12px 0;border-top:1px solid #F3ECE4}.as-conf .pl-mio{flex:1 1 240px}.as-sn{display:flex;gap:6px}.as-sn button{font:inherit;font-size:.86rem;font-weight:700;padding:10px 14px;border-radius:10px;border:1.5px solid var(--border);background:#fff;color:var(--body);cursor:pointer}.as-sn .sim{background:#1F6B40;border-color:#1F6B40;color:#fff}.as-sn .nao{background:#8A4B00;border-color:#8A4B00;color:#fff}.as-nova{flex-basis:100%;font-size:.86rem;color:var(--body)}.as-nova input{font:inherit;border:1.5px solid var(--border);border-radius:9px;padding:7px 9px;margin-left:6px}.as-dica{font-size:.82rem;color:#8A4B00;font-weight:600}
.as-pauta{padding:14px 0;border-top:1px solid #F3ECE4}.as-pt{margin-bottom:8px}.as-pt strong{font-size:.97rem;overflow-wrap:anywhere}.as-pt small{color:var(--body);margin-left:8px}.as-pauta.fica strong{color:var(--body);font-weight:600}.as-comb{display:flex;align-items:center;gap:10px;background:#E6F3EA;border-radius:11px;padding:9px 12px;margin-top:8px}.as-comb>i{color:#1F6B40;font-size:1.2rem}
@media(max-width:899px){.as-tela{display:block}.as-dir{display:none;position:static;max-height:none}.as-tela.aberto .as-esq{display:none}.as-tela.aberto .as-dir{display:block}body.mode-plan .pl-top:has(+.as-tela.aberto){display:none}.as-tela.aberto{margin-top:10px}.as-ficha{padding:14px}.as-volta{display:inline-flex;align-items:center;gap:4px;font:inherit;font-weight:700;color:var(--vinho);background:none;border:0;padding:8px 8px 8px 0;margin-bottom:4px;cursor:pointer;min-height:44px}.as-ck{width:34px;height:34px}.as-ets li:not(:last-child)::before{left:16px;top:34px}.as-acoes .btn{min-height:42px;display:inline-flex;align-items:center}}
@media(max-width:560px){.freqbar{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;margin-inline:-14px;padding:4px 14px!important}.freqbar::-webkit-scrollbar{display:none}.freqbar .freq{flex:none}.as-sn{flex-basis:100%}.as-sn button{flex:1}}
`;document.head.appendChild(css);
P.pronto();
/* no celular o menu é uma faixa só: mostra o botão da tela aberta */
var barra=renderFreqBar;window.renderFreqBar=function(){barra();var b=document.getElementById('freqbar'),lk=b&&b.querySelector('[onclick*="assuntos"]'),nu=eu()?suasUrg(eu()).length:0;if(lk&&nu)lk.insertAdjacentHTML('beforeend','<span class="fq-badge" title="Urgentes para você">'+nu+'</span>');b=document.getElementById('freqbar');var o=b&&b.querySelector('.on');if(o&&b.scrollWidth>b.clientWidth)b.scrollLeft=o.offsetLeft-b.offsetLeft-14;};
/* sem link específico, a ferramenta abre nos assuntos */
if(VIEW==='lista'&&!H.link0())setView('assuntos');
})();
