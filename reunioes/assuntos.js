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
var P=PLANEJAMENTO,H=P.h,S=H.S,ic=H.ic,val=H.val,PARADO=7;
var SETORES=CATS.filter(function(c){return c!=='Reunião';});
var MODELOS={
  'Data especial':[['Cozinha','Definir o menu especial',0],['Compras','Cotar e comprar os insumos',1],['Marketing','Fazer a divulgação',1],['RH','Fechar a escala da equipe',0]],
  'Item novo no cardápio':[['Cozinha','Testar e aprovar a receita',0],['Financeiro','Conferir custo e preço',1],['Marketing','Foto e texto',1],['Salão','Treinar a equipe',1]],
  'Conserto':[['Manutenções','Pedir orçamento',0],['Financeiro','Aprovar o pagamento',1],['Manutenções','Fazer o conserto',1]]};
var A={et:[],hi:[],re:[],modo:'fila',quem:null,setor:SETORES[0],uni:'',busca:'',id:null,rasc:{},reu:null};
window.__AS=A;

/* ---------- leitura e regras ---------- */
H.extras.push(async function(){
  var r=await Promise.all([H.ler(sb.from('lola_assunto_etapas').select('*').eq('arquivada',false).order('ordem',{ascending:true})),H.ler(sb.from('lola_assunto_historico').select('*').order('created_at',{ascending:false})),H.ler(sb.from('lola_reunioes').select('*').eq('status','aberta'))]);
  if(r[0])A.et=r[0];if(r[1])A.hi=r[1];if(r[2]&&!A.salvando)A.re=r[2];
});
function uid(){return crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,function(c){return (+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16);});}
function eu(){return H.autor()||'';}
function mesmo(a,b){return norm(a)===norm(b)&&!!a;}
function ass(id){return REG.find(function(x){return x.id==id;});}
function abertos(){return REG.filter(function(f){return f.eh_tarefa&&!f.concluido;});}
function etapas(id){return A.et.filter(function(e){return e.assunto_id==id;}).sort(function(a,b){return a.ordem-b.ordem;});}
function et(id){return A.et.find(function(e){return e.id===id;});}
function espera(e){var p=e.aguarda&&et(e.aguarda);return p&&!p.feita?p:null;}
function naVez(e){return !e.feita&&!espera(e);}
function dono(f){return f.dono||arr(f.responsaveis)[0]||'';}
function titulo(f){return String(f.titulo||'(sem título)');}
function ultimo(f){var m=[f.updated_at,f.data];A.hi.forEach(function(h){if(h.assunto_id==f.id)m.push(h.created_at);});etapas(f.id).forEach(function(e){m.push(e.created_at,e.feita_em);});
  return m.filter(Boolean).map(function(x){return String(x).length>10?H.iso(new Date(x)):String(x);}).sort().pop()||H.hoje();}
function parado(f){return -H.falta(ultimo(f));}
function prazoHTML(p){if(!p)return '';var n=H.falta(p);return '<span class="as-pz'+(n<0?' ruim':n<=2?' perto':'')+'">'+(n<0?'Atrasado '+H.pl(-n,'dia','dias'):n===0?'Vence hoje':n===1?'Vence amanhã':'Até '+H.curta(p))+'</span>';}
function porPrazo(a,b){return (a.p||'9')<(b.p||'9')?-1:(a.p||'9')>(b.p||'9')?1:0;}

/* itens de lista: etapa ou assunto antigo sem etapas */
function itEt(e){var f=ass(e.assunto_id);return {id:e.assunto_id,p:e.prazo,t:e.titulo,setor:e.setor,quem:e.resp,sub:titulo(f),e:e,f:f};}
function itAs(f){return {id:f.id,p:f.prazo&&String(f.prazo).slice(0,10),t:titulo(f),setor:arr(f.categorias)[0]||'',quem:dono(f),sub:'Sem etapas'+(f.conteudo?': '+String(f.conteudo).slice(0,70):''),f:f};}
function vivas(){return A.et.filter(function(e){var f=ass(e.assunto_id);return f&&!f.concluido&&!e.feita;});}
function linha(i,extra){
  var es=i.e&&espera(i.e);
  return '<button class="as-it'+(A.id==i.id?' on':'')+'" onclick="asAbrir('+(+i.id)+')"><span class="as-cor" style="background:'+catColor(i.setor)+'"></span><span class="pl-mio"><strong>'+esc(i.t)+'</strong><span class="pl-det">'+esc(i.sub)+'</span><span class="as-lin">'+[i.setor?'<b style="color:'+catColor(i.setor)+'">'+esc(i.setor)+'</b>':'',extra!=='fila'?esc(i.quem||'Sem responsável'):'',es?'aguarda '+esc(es.setor):'',prazoHTML(i.p)].filter(Boolean).join('<i>·</i>')+'</span></span></button>';
}
function grupo(t,l,extra,vz){return l.length?'<h3 class="as-g">'+t+' <span>'+l.length+'</span></h3><div class="pl-lista">'+l.map(function(i){return linha(i,extra);}).join('')+'</div>':(vz?'<h3 class="as-g">'+t+'</h3>'+H.vazio(vz):'');}

/* ===================== TELA ASSUNTOS ===================== */
function fila(){
  var q=A.quem||eu(),v=vivas().filter(function(e){return mesmo(e.resp,q);}).map(itEt);
  var ant=abertos().filter(function(f){return !etapas(f.id).length&&(mesmo(f.dono,q)||arr(f.responsaveis).some(function(r){return mesmo(r,q);}));}).map(itAs);
  var seus=abertos().filter(function(f){return mesmo(dono(f),q)&&etapas(f.id).length;});
  var prontos=seus.filter(function(f){return etapas(f.id).every(function(e){return e.feita;});});
  var par=seus.filter(function(f){return prontos.indexOf(f)<0&&parado(f)>=PARADO;});
  var eh=mesmo(q,eu());
  return '<label class="as-de">Fila de <select onchange="asQuem(this.value)">'+H.opcoes((TEAM.some(function(t){return mesmo(t,q);})?[]:[['',q||'Escolha a pessoa']]).concat(TEAM),TEAM.find(function(t){return mesmo(t,q);})||'')+'</select></label>'
    +grupo(eh?'Na sua vez':'Na vez de '+esc(q),v.filter(function(i){return naVez(i.e);}).concat(ant).sort(porPrazo),'fila',q?'Nada pendente agora.':'Escolha a pessoa ali em cima.')
    +grupo('Prontos para encerrar',prontos.map(itResumo))
    +grupo('Assuntos parados há '+PARADO+' dias ou mais',par.map(itResumo))
    +grupo('Vem depois',v.filter(function(i){return !naVez(i.e);}).sort(porPrazo),'fila');
}
function itResumo(f){
  var l=etapas(f.id),n=l.filter(function(e){return e.feita;}).length,vz=l.filter(naVez);
  return {id:f.id,t:titulo(f),setor:vz[0]?vz[0].setor:arr(f.categorias)[0]||'',quem:dono(f),p:f.prazo&&String(f.prazo).slice(0,10),sub:l.length?n+' de '+l.length+' etapas'+(vz.length?', agora com '+vz.map(function(e){return e.setor;}).filter(function(x,i,a){return a.indexOf(x)===i;}).join(' e '):''):'Sem etapas',f:f};
}
function setorial(){
  var v=vivas(),ant=abertos().filter(function(f){return !etapas(f.id).length;});
  function conta(s){return v.filter(function(e){return e.setor===s&&naVez(e);}).length+ant.filter(function(f){return arr(f.categorias).indexOf(s)>=0;}).length;}
  var s=A.setor,l=v.filter(function(e){return e.setor===s;}).map(itEt);
  return '<div class="pl-chips">'+SETORES.map(function(x,i){var c=conta(x);return '<button class="pl-chip'+(x===s?' on':'')+'" style="--c:'+catColor(x)+'" onclick="asSetor('+i+')">'+x+(c?' <b style="background:'+catColor(x)+'">'+c+'</b>':'')+'</button>';}).join('')+'</div>'
    +grupo('Agora: '+s,l.filter(function(i){return naVez(i.e);}).concat(ant.filter(function(f){return arr(f.categorias).indexOf(s)>=0;}).map(itAs)).sort(porPrazo),'','Nada pendente neste setor.')
    +grupo('Vem depois',l.filter(function(i){return !naVez(i.e);}).sort(porPrazo));
}
function todos(){
  var b=norm(A.busca),l=abertos().filter(function(f){return (!A.uni||arr(f.unidades).indexOf(A.uni)>=0)&&(!b||norm([f.titulo,f.conteudo,dono(f)].concat(etapas(f.id).map(function(e){return e.titulo;})).join(' ')).indexOf(b)>=0);});
  return '<div class="pl-filtros"><input class="as-busca" id="asBusca" type="search" placeholder="Buscar assunto" value="'+esc(A.busca)+'" oninput="asBusca(this.value)"><select aria-label="Unidade" onchange="asUni(this.value)">'+H.opcoes([['','Todas as unidades']].concat(UNIDADES),A.uni)+'</select></div>'+grupo('Assuntos abertos',l.map(itResumo).sort(porPrazo),'','Nenhum assunto aberto com esse filtro.');
}
function tela(box){
  var lst=A.modo==='fila'?fila():A.modo==='setor'?setorial():todos();
  if(A.id&&!ass(A.id))A.id=null;
  var id=A.id,m=!id&&lst.match(/asAbrir\((\d+)\)/);if(m)id=+m[1];
  var sel=document.activeElement&&document.activeElement.id==='asBusca'?document.activeElement.selectionStart:null;
  box.innerHTML=H.topo('Assuntos','Cada assunto é um só e passa pelos setores, com um responsável principal','<button class="btn btn-primary btn-sm" style="width:auto" onclick="asNovo()">'+ic('ph-plus')+' Novo assunto</button>')
    +'<div class="as-tela'+(A.id?' aberto':'')+'"><div class="as-esq">'+'<div class="as-modos">'+[['fila','Minha fila'],['setor','Por setor'],['todos','Todos']].map(function(o){return '<button class="'+(A.modo===o[0]?'on':'')+'" onclick="asModo(\''+o[0]+'\')">'+o[1]+'</button>';}).join('')+'</div>'+lst+'</div><div class="as-dir">'+(id?ficha(id):H.vazio('Escolha um assunto na lista.'))+'</div></div>';
  if(sel!=null){var i=document.getElementById('asBusca');if(i){i.focus();i.setSelectionRange(sel,sel);}}
}
window.asModo=function(m){A.modo=m;A.id=null;render();};window.asQuem=function(v){A.quem=v;A.id=null;render();};window.asSetor=function(i){A.setor=SETORES[i];A.id=null;render();};window.asUni=function(v){A.uni=v;render();};window.asBusca=function(v){A.busca=v;render();};
window.asAbrir=function(id){var f=ass(id);if(!f)return;if(!f.eh_tarefa){abrirFicha(id);return;}A.id=id;try{fecharFicha();}catch(e){}if(VIEW!=='assuntos')setView('assuntos');else render();if(innerWidth<900)window.scrollTo(0,0);};
window.asFechar=function(){A.id=null;render();};

/* ---------- o assunto ---------- */
function ficha(id){
  var f=ass(id),l=etapas(id),n=l.filter(function(e){return e.feita;}).length,env=arr(f.responsaveis).filter(function(r){return !mesmo(r,dono(f));}),u=H.link(f.origem_url),pr=parado(f);
  var h='<article class="as-ficha"><button class="as-volta" onclick="asFechar()">'+ic('ph-caret-left')+' Voltar</button><div class="as-cab"><h2>'+esc(titulo(f))+'</h2><button class="btn btn-ghost btn-sm" onclick="asNovo('+(+id)+')">'+ic('ph-pencil-simple')+' Editar</button></div>'
    +'<dl class="pl-dl"><dt>Responsável principal</dt><dd>'+esc(dono(f)||'A definir')+'</dd>'+(env.length?'<dt>Envolvidos</dt><dd>'+esc(env.join(', '))+'</dd>':'')+(arr(f.unidades).length?'<dt>Unidade</dt><dd>'+esc(arr(f.unidades).join(', '))+'</dd>':'')+(f.prazo?'<dt>Prazo final</dt><dd>'+H.comDia(String(f.prazo).slice(0,10))+' ('+H.quando(String(f.prazo).slice(0,10))+')'+'</dd>':'')+(f.origem?'<dt>Veio de</dt><dd>'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(f.origem)+'</a>':esc(f.origem))+'</dd>':'')+'</dl>'
    +(f.conteudo?'<p class="as-desc">'+esc(f.conteudo)+'</p>':'');
  if(f.concluido)h+='<div class="pl-aviso calmo"><span>Este assunto está encerrado.</span><button onclick="asEncerrar('+(+id)+',false)">Reabrir</button></div>';
  else if(l.length&&n===l.length)h+='<div class="pl-goog on"><span>Todas as etapas foram feitas.</span><button onclick="asEncerrar('+(+id)+',true)">Encerrar assunto</button></div>';
  else if(pr>=PARADO)h+='<div class="pl-aviso">'+ic('ph-hourglass-medium')+'<span>Sem movimento há '+pr+' dias.</span></div>';
  h+='<h3 class="as-g">Etapas'+(l.length?' <span>'+n+' de '+l.length+'</span>':'')+'</h3>';
  h+=l.length?'<ol class="as-ets">'+l.map(function(e){var w=espera(e),nv=naVez(e),cor=catColor(e.setor);
    return '<li class="'+(e.feita?'feita':w?'espera':'vez')+'" style="--c:'+cor+'"><button class="as-ck" onclick="asFeita(\''+e.id+'\')" '+(w?'disabled ':'')+'aria-label="'+(e.feita?'Reabrir etapa':'Marcar como feita')+'">'+(e.feita?ic('ph-check'):'')+'</button><div class="pl-mio"><span class="as-set">'+esc(e.setor)+(nv?' <em>É a vez</em>':'')+'</span><strong>'+esc(e.titulo)+'</strong><span class="as-lin">'+[esc(e.resp||'Sem responsável'),e.feita?'feito em '+H.curta(H.iso(new Date(e.feita_em)))+(e.feita_por&&!mesmo(e.feita_por,e.resp)?' por '+esc(e.feita_por):''):prazoHTML(e.prazo),w?'aguarda '+esc(w.setor)+': '+esc(w.titulo):'',e.adiada&&!e.feita?'adiada '+H.pl(e.adiada,'vez','vezes'):''].filter(Boolean).join('<i>·</i>')+'</span>'
      +(nv&&!f.concluido?'<div class="as-acoes"><button class="btn btn-primary btn-sm" onclick="asFeita(\''+e.id+'\')">Feito</button><button class="btn btn-ghost btn-sm" onclick="asPedir(\''+e.id+'\')">Pedir a outro setor</button><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="'+esc(zap(f,e))+'">Avisar no WhatsApp</a></div>':'')+'</div>'+(f.concluido?'':'<button class="as-ed" onclick="asEtapa(\''+e.id+'\')" aria-label="Editar etapa">'+ic('ph-pencil-simple')+'</button>')+'</li>';}).join('')+'</ol>'
    :'<div class="pl-vazio" style="text-align:left;padding:4px 0 10px">Este assunto ainda não tem etapas. Divida entre os setores ou conclua direto.</div>';
  if(!f.concluido)h+='<div class="as-acoes"><button class="btn btn-ghost btn-sm" onclick="asEtapa(null,'+(+id)+')">'+ic('ph-plus')+' Etapa</button>'+(l.length?'':'<button class="btn btn-ghost btn-sm" onclick="asEncerrar('+(+id)+',true)">Concluir assunto</button>')+'</div>';
  var hi=A.hi.filter(function(x){return x.assunto_id==id;}).map(function(x){return {q:x.autor,d:x.created_at,t:x.texto,k:x.tipo,f:x.foto_url};}).concat(H.jsn(f.observacoes).map(function(o){return {q:o.autor,d:o.data,t:o.texto,k:'comentou'};})).sort(function(a,b){return String(a.d)<String(b.d)?1:-1;});
  h+='<h3 class="as-g">Linha do tempo</h3><div class="as-novo"><textarea id="asCom" rows="2" placeholder="Escreva uma atualização" oninput="asRasc('+(+id)+',this.value)">'+esc(A.rasc[id]||'')+'</textarea><div class="as-acoes"><button class="btn btn-primary btn-sm" id="asComB" onclick="asComentar('+(+id)+')">Comentar</button><label class="btn btn-ghost btn-sm">'+ic('ph-camera')+' <span id="asFotoN">Foto</span><input type="file" accept="image/*" id="asFoto" hidden onchange="document.getElementById(\'asFotoN\').textContent=this.files.length?\'Foto escolhida\':\'Foto\'"></label></div></div>';
  h+='<ul class="as-tempo">'+hi.map(function(x){var g=H.link(x.f);return '<li class="'+(x.k==='comentou'||x.k==='decisao'?'fala':'')+'"><small>'+esc(x.q||'Sem nome')+', '+atvWhen(x.d)+(x.k==='decisao'?', <b>decisão de reunião</b>':'')+'</small><div>'+esc(x.t||'')+'</div>'+(g?'<a href="'+esc(g)+'" target="_blank" rel="noopener"><img src="'+esc(g)+'" alt="Foto anexada" loading="lazy"></a>':'')+'</li>';}).join('')+'<li><small>'+esc(f.criado_por||'Sem nome')+', '+fmtDate(f.data)+'</small><div>Abriu o assunto</div></li></ul></article>';
  return h;
}
function zap(f,e){return 'https://wa.me/?text='+encodeURIComponent((e.resp?e.resp+', ':'')+'é a vez de '+e.setor+' em "'+titulo(f)+'": '+e.titulo+(e.prazo?' (até '+H.curta(e.prazo)+')':'')+'\nhttps://equipelola.net/reunioes/?open='+f.id);}
function hist(id,tipo,texto,foto){return H.gravar(sb.from('lola_assunto_historico').insert({assunto_id:id,tipo:tipo,texto:texto,foto_url:foto||null,autor:eu()||null}));}
async function atual(){await load();await H.recarregar();}
window.asRasc=function(id,v){A.rasc[id]=v;};
window.asComentar=async function(id){var t=(A.rasc[id]||'').trim(),fi=document.getElementById('asFoto'),b=document.getElementById('asComB'),foto=null;if(!t&&!(fi&&fi.files[0])){toast('Escreva a atualização.');return;}if(b.disabled)return;b.disabled=true;
  try{if(fi&&fi.files[0]){try{foto=await H.subirFoto(fi.files[0],'assuntos/'+id);}catch(e){toast('A foto não subiu: '+(e.message||e));return;}}if(await hist(id,'comentou',t,foto)){delete A.rasc[id];await H.recarregar();}}finally{b.disabled=false;}};
window.asFeita=async function(id){
  var e=et(id),v=!e.feita;if(v&&espera(e))return;
  if(!v&&!confirm('Reabrir esta etapa?'))return;
  if(!await H.gravar(sb.from('lola_assunto_etapas').update({feita:v,feita_em:v?new Date().toISOString():null,feita_por:v?eu()||null:null}).eq('id',id)))return;
  await hist(e.assunto_id,v?'concluiu':'reabriu',(v?'Concluiu ':'Reabriu ')+e.setor+': '+e.titulo);
  var prox=v?A.et.filter(function(x){return x.aguarda===id&&!x.feita;}):[];
  A.id=e.assunto_id;await H.recarregar();
  toast(!v?'Etapa reaberta':prox.length?'Feito. Agora: '+prox.map(function(x){return x.setor;}).filter(function(x,i,a){return a.indexOf(x)===i;}).join(' e '):'Etapa feita');
};
window.asEncerrar=async function(id,v){
  var l=etapas(id).filter(function(e){return !e.feita;});if(v&&l.length&&!confirm('Ainda há etapas abertas. Encerrar mesmo assim?'))return;
  var g=new Date().toISOString();if(!await H.gravar(sb.from('lola_assuntos').update({concluido:v,concluido_em:v?g:null,etapa:v?'feito':'afazer',updated_at:g}).eq('id',id),v?'Assunto encerrado':'Assunto reaberto'))return;
  await hist(id,v?'encerrou':'reabriu',v?'Encerrou o assunto':'Reabriu o assunto');if(v)A.id=null;await atual();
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
  var e=A.ed,p={setor:val('eSet'),titulo:val('eTit'),resp:val('eResp')||null,prazo:val('ePrazo')||null,aguarda:val('eAg')||null};if(!p.titulo){toast('Escreva o que precisa ser feito.');return;}
  var novo=!e.id;if(novo){p.id=uid();p.assunto_id=e.assunto_id;p.ordem=e.ordem;}
  if(!await H.gravar(novo?sb.from('lola_assunto_etapas').insert(p):sb.from('lola_assunto_etapas').update(p).eq('id',e.id),'Etapa salva'))return;
  if(novo)await hist(e.assunto_id,'etapa','Incluiu '+p.setor+': '+p.titulo);else if((e.prazo||null)!==p.prazo)await hist(e.assunto_id,'prazo','Mudou o prazo de '+p.setor+' para '+(p.prazo?H.curta(p.prazo):'sem data'));
  await envolver(e.assunto_id,[p.resp]);fecharFicha();await atual();
};
window.asTiraEtapa=async function(){var e=A.ed;if(!confirm('Excluir esta etapa?'))return;
  await H.gravar(sb.from('lola_assunto_etapas').update({aguarda:e.aguarda||null}).eq('aguarda',e.id));
  if(await H.gravar(sb.from('lola_assunto_etapas').update({arquivada:true}).eq('id',e.id),'Etapa excluída')){await hist(e.assunto_id,'etapa','Excluiu '+e.setor+': '+e.titulo);fecharFicha();H.recarregar();}};
window.asPedir=function(id){var e=et(id),ant=etapas(e.assunto_id).filter(function(x){return x.feita;}).pop();A.ed=e;formEtapa('Pedir a outro setor',{setor:ant?ant.setor:SETORES[0],resp:ant?ant.resp:''},'<button class="btn btn-primary btn-sm" style="width:auto" onclick="asSalvaPedido()">Pedir</button>','<div class="pl-aviso calmo"><span>A sua etapa ('+esc(e.setor)+': '+esc(e.titulo)+') fica aguardando e volta para você quando isto terminar.</span></div>');};
window.asSalvaPedido=async function(){
  var e=A.ed,p={id:uid(),assunto_id:e.assunto_id,ordem:e.ordem,setor:val('eSet'),titulo:val('eTit'),resp:val('eResp')||null,prazo:val('ePrazo')||null,aguarda:null};if(!p.titulo){toast('Escreva o que precisa ser feito.');return;}
  if(!await H.gravar(sb.from('lola_assunto_etapas').insert(p)))return;
  /* a nova entra logo antes da que ficou aguardando */
  var dep=etapas(e.assunto_id).filter(function(x){return x.ordem>=e.ordem;});
  for(var i=0;i<dep.length;i++)await H.gravar(sb.from('lola_assunto_etapas').update(dep[i].id===e.id?{ordem:dep[i].ordem+1,aguarda:p.id}:{ordem:dep[i].ordem+1}).eq('id',dep[i].id));
  await hist(e.assunto_id,'pediu',e.setor+' pediu a '+p.setor+': '+p.titulo);await envolver(e.assunto_id,[p.resp]);
  fecharFicha();A.id=e.assunto_id;await atual();toast('Pedido feito. Agora: '+p.setor);
};

/* ---------- novo assunto / editar ---------- */
window.asNovo=function(id,pre){var f=id?ass(id):null;A.nv=Object.assign(f?{id:f.id,titulo:titulo(f),dono:dono(f),env:arr(f.responsaveis).slice(),uni:arr(f.unidades)[0]||'',prazo:f.prazo?String(f.prazo).slice(0,10):'',desc:f.conteudo||''}:{titulo:'',dono:TEAM.find(function(t){return mesmo(t,eu());})||'',env:[],uni:'',prazo:'',desc:'',et:[]},pre||{});formNovo();};
function formNovo(){
  var n=A.nv,h=H.campo('Assunto','<input id="nTit" maxlength="200" value="'+esc(n.titulo)+'" placeholder="Ex.: Carnaval no MAC">')+H.campo('Responsável principal (uma pessoa)','<select id="nDono">'+H.opcoes([['','Escolha']].concat(TEAM),n.dono)+'</select>')
    +'<div class="pl-campo"><span>Envolvidos</span><div class="pick">'+TEAM.map(function(t,i){return '<span class="opt'+(n.env.some(function(x){return mesmo(x,t);})?' on':'')+'" onclick="asEnv('+i+')">'+esc(t)+'</span>';}).join('')+'</div></div>'
    +'<div class="pl-2">'+H.campo('Unidade','<select id="nUni">'+H.opcoes([['','Todas']].concat(UNIDADES),n.uni)+'</select>')+H.campo('Prazo final','<input type="date" id="nPrazo" value="'+esc(n.prazo)+'">')+'</div>'+H.campo('Detalhes','<textarea id="nDesc" rows="2">'+esc(n.desc)+'</textarea>');
  if(!n.id){h+='<div class="pl-sub">Etapas por setor</div><div class="pl-chips">'+Object.keys(MODELOS).map(function(m){return '<button class="pl-chip" onclick="asModelo(\''+m+'\')">'+m+'</button>';}).join('')+'</div>'
    +n.et.map(function(e,i){return '<div class="as-linha"><select id="ls'+i+'" aria-label="Setor">'+H.opcoes(SETORES,e.setor)+'</select><button onclick="asTiraLinha('+i+')" aria-label="Tirar etapa">'+ic('ph-x')+'</button><input id="lt'+i+'" class="tudo" value="'+esc(e.titulo)+'" placeholder="O que precisa ser feito" aria-label="O que precisa ser feito"><select id="lr'+i+'" aria-label="Quem">'+H.opcoes([['','Quem?']].concat(TEAM),e.resp||'')+'</select><input type="date" id="lp'+i+'" value="'+esc(e.prazo||'')+'" aria-label="Prazo">'+(i?'<label class="tudo"><input type="checkbox" id="la'+i+'" '+(e.seq?'checked':'')+'> Só começa depois da etapa anterior</label>':'')+'</div>';}).join('')
    +'<button class="btn btn-ghost btn-sm" onclick="asMaisLinha()">'+ic('ph-plus')+' Etapa</button>';}
  H.abrir(n.id?'Editar assunto':'Novo assunto','',h,'<button class="btn btn-primary btn-sm" id="nSalva" style="width:auto" onclick="asSalvaNovo()">'+(n.id?'Salvar':'Criar assunto')+'</button>');
}
function colher(){var n=A.nv;n.titulo=val('nTit');n.dono=val('nDono');n.uni=val('nUni');n.prazo=val('nPrazo');n.desc=val('nDesc');if(!n.id)n.et=n.et.map(function(e,i){return {setor:val('ls'+i),titulo:val('lt'+i),resp:val('lr'+i),prazo:val('lp'+i),seq:i>0&&document.getElementById('la'+i).checked};});}
window.asEnv=function(i){colher();var t=TEAM[i],n=A.nv,k=n.env.findIndex(function(x){return mesmo(x,t);});if(k>=0)n.env.splice(k,1);else n.env.push(t);var y=document.getElementById('fp').scrollTop;formNovo();document.getElementById('fp').scrollTop=y;};
window.asModelo=function(m){colher();A.nv.et=MODELOS[m].map(function(x){return {setor:x[0],titulo:x[1],seq:!!x[2]};});formNovo();};
window.asMaisLinha=function(){colher();A.nv.et.push({setor:SETORES[0],titulo:'',seq:A.nv.et.length>0});formNovo();};window.asTiraLinha=function(i){colher();A.nv.et.splice(i,1);formNovo();};
async function criarAssunto(n){
  var l=n.et.filter(function(e){return e.titulo;}),env=[];[n.dono].concat(n.env,l.map(function(e){return e.resp;})).forEach(function(x){if(x&&!env.some(function(y){return mesmo(x,y);}))env.push(x);});
  var r=await H.gravar(sb.from('lola_assuntos').insert({titulo:n.titulo,dono:n.dono||null,origem:n.origem||null,origem_url:n.origem_url||null,criado_por:eu()||null,tipo:'Tarefa',eh_tarefa:true,unidades:n.uni?[n.uni]:[],categorias:l.map(function(e){return e.setor;}).filter(function(x,i,a){return a.indexOf(x)===i;}),pessoas:[],responsaveis:env,conteudo:n.desc||null,prazo:n.prazo||null,tags:[],oks:{},concluido:false,relacionados:[],data:H.hoje(),updated_at:new Date().toISOString()}).select('id').single());
  if(!r)return null;var id=r.data.id,ant=null;
  if(l.length&&!await H.gravar(sb.from('lola_assunto_etapas').insert(l.map(function(e,i){var x={id:uid(),assunto_id:id,ordem:i,setor:e.setor,titulo:e.titulo,resp:e.resp||null,prazo:e.prazo||null,aguarda:e.seq?ant:null,reuniao:n.reuniao||null};ant=x.id;return x;}))))return id;
  return id;
}
window.asSalvaNovo=async function(){
  colher();var n=A.nv;if(!n.titulo){toast('Dê um nome ao assunto.');return;}if(!n.dono){toast('Escolha o responsável principal.');return;}
  var b=document.getElementById('nSalva');if(b.disabled)return;b.disabled=true;
  try{
    if(n.id){var env=n.env.slice();if(!env.some(function(x){return mesmo(x,n.dono);}))env.unshift(n.dono);var ant=dono(ass(n.id));
      if(!await H.gravar(sb.from('lola_assuntos').update({titulo:n.titulo,dono:n.dono,responsaveis:env,unidades:n.uni?[n.uni]:[],prazo:n.prazo||null,conteudo:n.desc||null,updated_at:new Date().toISOString()}).eq('id',n.id),'Assunto salvo'))return;
      if(ant&&!mesmo(ant,n.dono))await hist(n.id,'dono','Passou a responsabilidade de '+ant+' para '+n.dono);}
    else{var id=await criarAssunto(n);if(!id)return;A.id=id;toast('Assunto criado');if(n.data_id)await H.gravar(sb.from('lola_datas').update({assunto_id:id}).eq('id',n.data_id));}
    fecharFicha();await load();await H.carregar();if(VIEW!=='assuntos')setView('assuntos');else render();
  }finally{b.disabled=false;}
};
window.asDeEvento=function(id){var e=S.ev.find(function(x){return x.id===id;});if(!e)return;asNovo(null,{titulo:e.nome||'Evento',prazo:e.data,dono:TEAM.find(function(t){return mesmo(t,e.responsavel);})||'',uni:{ccmq:'Lola CCMQ',mac:'Lola MAC',central:'Cozinha Central'}[e.local]||'',origem:'Evento de '+H.curta(e.data),origem_url:'https://equipelola.net/eventos/?ev='+e.id});};
window.asDeData=function(){var d=S.ed,m={Menu:'Cozinha',Divulga:'Marketing',Compras:'Compras',Escala:'RH'};asNovo(null,{titulo:d.titulo,prazo:d.data,uni:d.unidade||'',data_id:d.id,origem:'Agenda, '+H.curta(d.data),et:H.jsn(d.preparos).filter(function(p){return !p.feito&&p.t;}).map(function(p){var k=Object.keys(m).find(function(x){return p.t.indexOf(x)===0;});return {setor:m[k]||'Operacional',titulo:p.t,resp:p.resp,prazo:H.mais(d.data,-p.dias),seq:false};})});};

/* ===================== REUNIÃO GUIADA ===================== */
function doTipo(t,e){var f=ass(e.assunto_id);if(t==='Central')return arr(f.unidades).indexOf('Cozinha Central')>=0;if(t==='Líderes CCMQ')return arr(f.unidades).indexOf('Lola MAC')<0&&arr(f.unidades).indexOf('Cozinha Central')<0;return e.setor===t;}
function conferir(t){return vivas().filter(function(e){return naVez(e)&&(e.reuniao===t||(e.prazo&&e.prazo<=H.hoje()&&doTipo(t,e)));});}
window.asIniciarReuniao=async function(t){
  if(A.criando)return;A.criando=true;
  try{var c={presentes:[],conferir:conferir(t).map(function(e){return e.id;}),pautas:H.pautasDe(t).filter(function(p){return !S.fora[p.id];}).map(function(p){return p.id;}),mesa:H.naMesa(t).map(function(i){return H.curta(i.d)+' '+i.t;}),feitos:{},dec:{},novos:[],fica:{}};
    var r=await H.gravar(sb.from('lola_reunioes').insert({tipo:t,data:H.hoje(),status:'aberta',conteudo:c,criado_por:eu()||null}).select('*').single());if(r){A.re.push(r.data);S.fora={};render();}else await H.recarregar();
  }finally{A.criando=false;}
};
var tm=null;
function guarda(){clearTimeout(tm);A.salvando=true;var r=A.reu;tm=setTimeout(async function(){await H.gravar(sb.from('lola_reunioes').update({conteudo:r.conteudo,updated_at:new Date().toISOString()}).eq('id',r.id));A.salvando=false;},700);}
function emReuniao(box){
  var r=A.re.find(function(x){return x.tipo===S.reuniao&&x.status==='aberta';});if(!r){A.reu=null;return false;}A.reu=r;
  var c=r.conteudo,cf=c.conferir.map(et).filter(function(e){return e&&ass(e.assunto_id);}),pt=c.pautas.map(function(id){return S.pt.find(function(p){return p.id===id;});}).filter(Boolean);
  var h=H.topo('Reunião '+esc(r.tipo),H.comDia(r.data)+'. Tudo fica salvo enquanto vocês conversam.','<button class="btn btn-ghost btn-sm" onclick="asDescarta()">Cancelar reunião</button>');
  h+='<section class="pl-caixa as-reu"><h3>Quem está</h3><div class="pick">'+TEAM.map(function(t,i){return '<span class="opt'+(c.presentes.indexOf(t)>=0?' on':'')+'" onclick="asPres('+i+')">'+esc(t)+'</span>';}).join('')+'</div></section>';
  h+='<section class="pl-caixa as-reu"><h3>1. Combinados: foi feito?</h3>'+(cf.length?cf.map(function(e){var v=c.feitos[e.id];return '<div class="as-conf"><div class="pl-mio"><strong>'+esc(e.titulo)+'</strong><span class="as-lin">'+[esc(titulo(ass(e.assunto_id))),esc(e.resp||'Sem responsável'),prazoHTML(e.prazo),e.adiada?'adiada '+H.pl(e.adiada,'vez','vezes'):''].filter(Boolean).join('<i>·</i>')+'</span></div><div class="as-sn"><button class="'+(v==='sim'?'on sim':'')+'" onclick="asConf(\''+e.id+'\',\'sim\')">Feito</button><button class="'+(v&&v!=='sim'?'on nao':'')+'" onclick="asConf(\''+e.id+'\',\'nao\')">Ainda não</button></div>'+(v&&v!=='sim'?'<label class="as-nova">Novo prazo <input type="date" min="'+H.hoje()+'" value="'+esc(v)+'" onchange="asConf(\''+e.id+'\',this.value)"></label>'+(e.adiada>=1?'<span class="as-dica">Já foi adiado antes. Vale conversar sobre o que está travando.</span>':''):'')+'</div>';}).join(''):H.vazio('Nenhum combinado para conferir.'))+'</section>';
  h+='<section class="pl-caixa as-reu"><h3>2. Pautas</h3>'+(pt.length?pt.map(function(p){var nv=c.novos.filter(function(n){return n.pauta===p.id;});return '<div class="as-pauta'+(c.fica[p.id]?' fica':'')+'"><div class="as-pt"><strong>'+esc(p.texto)+'</strong><small>'+esc(p.autor||'')+'</small></div>'+(c.fica[p.id]?'':'<textarea rows="2" placeholder="O que foi decidido?" aria-label="Decisão" oninput="asDec(\''+p.id+'\',this.value)">'+esc(c.dec[p.id]||'')+'</textarea>'+nv.map(cartaoNovo).join(''))+'<div class="as-acoes">'+(c.fica[p.id]?'':'<button class="btn btn-ghost btn-sm" onclick="asComb(\''+p.id+'\')">'+ic('ph-plus')+' Combinado</button>')+'<button class="btn btn-ghost btn-sm" onclick="asFica(\''+p.id+'\')">'+(c.fica[p.id]?'Tratar agora':'Deixar para a próxima')+'</button></div></div>';}).join(''):H.vazio('Nenhuma pauta para hoje.'))
    +c.novos.filter(function(n){return !n.pauta;}).map(cartaoNovo).join('')+'<div class="as-acoes"><button class="btn btn-ghost btn-sm" onclick="asComb(\'\')">'+ic('ph-plus')+' Combinado fora das pautas</button></div></section>';
  if(c.mesa.length)h+='<section class="pl-caixa as-reu"><h3>3. Próximos 14 dias</h3><ul class="pl-ul">'+c.mesa.map(function(m){return '<li>'+esc(m)+'</li>';}).join('')+'</ul></section>';
  h+='<div class="pl-inicio"><button class="btn btn-primary" id="asEnc" style="width:auto" onclick="asEncerraReuniao()">Encerrar e gerar a ata</button><span>Os combinados viram etapas nos assuntos e a ata é montada sozinha.</span></div>';
  box.innerHTML=h;return true;
}
function cartaoNovo(n){return '<div class="as-comb">'+ic('ph-check-square')+'<div class="pl-mio"><strong>'+esc(n.titulo)+'</strong><span class="as-lin">'+[esc(n.nome),'<b style="color:'+catColor(n.setor)+'">'+esc(n.setor)+'</b>',esc(n.resp),n.prazo?'até '+H.curta(n.prazo):''].filter(Boolean).join('<i>·</i>')+'</span></div><button onclick="asXComb(\''+n.id+'\')" aria-label="Tirar combinado">'+ic('ph-x')+'</button></div>';}
function mexe(f){f(A.reu.conteudo);guarda();var y=window.scrollY;render();window.scrollTo(0,y);}
window.asPres=function(i){mexe(function(c){var t=TEAM[i],k=c.presentes.indexOf(t);if(k>=0)c.presentes.splice(k,1);else c.presentes.push(t);});};
window.asConf=function(id,v){mexe(function(c){c.feitos[id]=v==='nao'?H.mais(H.hoje(),7):v||H.mais(H.hoje(),7);});};
window.asDec=function(id,v){A.reu.conteudo.dec[id]=v;guarda();};window.asFica=function(id){mexe(function(c){if(c.fica[id])delete c.fica[id];else c.fica[id]=1;});};window.asXComb=function(id){mexe(function(c){c.novos=c.novos.filter(function(n){return n.id!==id;});});};
window.asComb=function(pid){
  var p=S.pt.find(function(x){return x.id===pid;}),l=abertos().slice().sort(function(a,b){return titulo(a).localeCompare(titulo(b));});A.cb=pid;
  H.abrir('Novo combinado',p?esc(p.texto):'',H.campo('Em qual assunto','<select id="cAs" onchange="document.getElementById(\'cNv\').hidden=!!this.value">'+H.opcoes([['','Criar um assunto novo']].concat(l.map(function(f){return [String(f.id),titulo(f)];})),'')+'</select>')+'<div id="cNv">'+H.campo('Nome do assunto novo','<input id="cNome" maxlength="200" value="'+esc(p?p.texto.replace(/@/g,'').slice(0,200):'')+'">')+'</div>'+H.campo('O que precisa ser feito','<input id="cTit" maxlength="300">')+H.campo('Setor','<select id="cSet">'+H.opcoes(SETORES,'')+'</select>')+'<div class="pl-2">'+H.campo('Quem (uma pessoa)','<select id="cResp">'+H.opcoes([['','Escolha']].concat(TEAM),'')+'</select>')+H.campo('Prazo','<input type="date" id="cPrazo" value="'+H.mais(H.hoje(),7)+'">')+'</div>','<button class="btn btn-primary btn-sm" style="width:auto" onclick="asSalvaComb()">Adicionar</button>');
};
window.asSalvaComb=function(){var a=val('cAs'),n={id:uid(),pauta:A.cb||null,assunto:a?+a:null,nome:a?titulo(ass(+a)):val('cNome'),titulo:val('cTit'),setor:val('cSet'),resp:val('cResp'),prazo:val('cPrazo')};if(!n.nome||!n.titulo||!n.resp||!n.prazo){toast('Preencha o assunto, o que fazer, quem e o prazo.');return;}fecharFicha();mexe(function(c){c.novos.push(n);});};
window.asDescarta=async function(){if(!confirm('Cancelar esta reunião? As pautas continuam guardadas, e o que foi anotado aqui se perde.'))return;clearTimeout(tm);A.salvando=false;if(await H.gravar(sb.from('lola_reunioes').update({status:'descartada'}).eq('id',A.reu.id),'Reunião cancelada'))H.recarregar();};
window.asEncerraReuniao=async function(){
  var r=A.reu,c=r.conteudo,b=document.getElementById('asEnc');if(b.disabled)return;
  var sem=c.pautas.filter(function(id){return !c.fica[id]&&!(c.dec[id]||'').trim()&&!c.novos.some(function(n){return n.pauta===id;});});
  if(sem.length&&!confirm(H.pl(sem.length,'pauta está','pautas estão')+' sem decisão e vão ficar para a próxima. Encerrar assim?'))return;
  b.disabled=true;clearTimeout(tm);A.salvando=false;sem.forEach(function(id){c.fica[id]=1;});
  var g=new Date().toISOString(),ok=true,cria={},L=[];
  try{
    /* fecha primeiro e só se ainda estiver aberta: dois aparelhos não encerram a mesma reunião */
    var q=await H.gravar(sb.from('lola_reunioes').update({status:'encerrada',conteudo:c,updated_at:g}).eq('id',r.id).eq('status','aberta').select('id'));
    if(!q)return;if(!q.data.length){toast('Esta reunião já foi encerrada em outro aparelho.');await atual();return;}
    if(c.presentes.length)L.push('PRESENTES\n'+c.presentes.join(', '));
    var cf=[];for(var i=0;i<c.conferir.length;i++){var e=et(c.conferir[i]),v=e&&c.feitos[e.id];if(!e)continue;
      if(v==='sim'){ok=!!await H.gravar(sb.from('lola_assunto_etapas').update({feita:true,feita_em:g,feita_por:e.resp||eu()||null}).eq('id',e.id))&&ok;await hist(e.assunto_id,'concluiu','Concluiu '+e.setor+': '+e.titulo+' (conferido na reunião '+r.tipo+')');}
      else if(v){ok=!!await H.gravar(sb.from('lola_assunto_etapas').update({prazo:v,adiada:(e.adiada||0)+1,reuniao:r.tipo}).eq('id',e.id))&&ok;await hist(e.assunto_id,'prazo','Reunião '+r.tipo+': '+e.setor+' ficou para '+H.curta(v));}
      cf.push('- '+(v==='sim'?'Feito':v?'Ainda não, até '+H.curta(v):'Não conferido')+': '+e.titulo+(e.resp?' ('+e.resp+')':''));}
    if(cf.length)L.push('COMBINADOS CONFERIDOS\n'+cf.join('\n'));
    for(var k=0;k<c.novos.length;k++){var n=c.novos[k],aid=n.assunto||cria[norm(n.nome)];
      if(!aid){aid=await criarAssunto({titulo:n.nome,dono:n.resp,env:[],uni:r.tipo==='Central'?'Cozinha Central':r.tipo==='Líderes CCMQ'?'Lola CCMQ':'',et:[{setor:n.setor,titulo:n.titulo,resp:n.resp,prazo:n.prazo}],origem:'Reunião '+r.tipo+' de '+H.curta(r.data),reuniao:r.tipo});if(aid)cria[norm(n.nome)]=aid;else ok=false;}
      else{var o=etapas(aid);ok=!!await H.gravar(sb.from('lola_assunto_etapas').insert({id:uid(),assunto_id:aid,ordem:(o.length?o[o.length-1].ordem:0)+1+k,setor:n.setor,titulo:n.titulo,resp:n.resp,prazo:n.prazo,reuniao:r.tipo}))&&ok;if(ass(aid))await envolver(aid,[n.resp]);}
      n.aid=aid;}
    var trat=c.pautas.filter(function(id){return !c.fica[id];}),pd=[];
    for(var j=0;j<trat.length;j++){var id=trat[j],p=S.pt.find(function(x){return x.id===id;});if(!p)continue;var d=(c.dec[id]||'').trim(),nn=c.novos.filter(function(x){return x.pauta===id;});
      pd.push((j+1)+'. '+p.texto+(d?'\n   Decisão: '+d:'')+nn.map(function(x){return '\n   Combinado: '+x.titulo+' ('+x.setor+', '+x.resp+', até '+H.curta(x.prazo)+')';}).join(''));
      if(d){var vis={};for(var m=0;m<nn.length;m++)if(nn[m].aid&&!vis[nn[m].aid]){vis[nn[m].aid]=1;await hist(nn[m].aid,'decisao',d);}}}
    if(pd.length)L.push('PAUTAS TRATADAS\n'+pd.join('\n'));
    var fora=c.novos.filter(function(x){return !x.pauta;});if(fora.length)L.push('OUTROS COMBINADOS\n'+fora.map(function(x){return '- '+x.titulo+' ('+x.setor+', '+x.resp+', até '+H.curta(x.prazo)+')';}).join('\n'));
    var fc=c.pautas.filter(function(id){return c.fica[id];}).map(function(id){return S.pt.find(function(x){return x.id===id;});}).filter(Boolean);if(fc.length)L.push('FICARAM PARA A PRÓXIMA\n'+fc.map(function(p){return '- '+p.texto;}).join('\n'));
    if(c.mesa.length)L.push('PRÓXIMOS 14 DIAS\n'+c.mesa.map(function(x){return '- '+x;}).join('\n'));
    /* sem @: na ata, @nome criaria tarefa solta pelo caminho antigo */
    var a=await H.gravar(sb.from('lola_assuntos').insert({titulo:'Reunião '+r.tipo+' '+H.curta(r.data),criado_por:eu()||null,tipo:'Aviso',eh_tarefa:false,unidades:r.tipo==='Central'?['Cozinha Central']:r.tipo==='Líderes CCMQ'?['Lola CCMQ']:[],categorias:['Reunião'],pessoas:[],responsaveis:[],conteudo:L.join('\n\n').replace(/@/g,''),prazo:null,tags:[],oks:{},concluido:false,relacionados:[],data:r.data,updated_at:g}).select('id').single());
    if(a){await H.gravar(sb.from('lola_reunioes').update({ata_id:a.data.id}).eq('id',r.id));if(trat.length)await H.gravar(sb.from('lola_pautas').update({status:'tratada',assunto_id:a.data.id,tratada_em:g}).in('id',trat));}
    A.reu=null;await atual();if(a)abrirFicha(a.data.id);toast(ok&&a?'Reunião encerrada e ata pronta':'A reunião foi encerrada, mas parte não salvou. Confira a ata e os assuntos.');
  }finally{b.disabled=false;}
};

/* ---------- ligação ---------- */
window.ASSUNTOS={emReuniao:emReuniao,agenda:function(){return vivas().filter(function(e){return e.prazo;}).map(function(e){return {d:e.prazo,k:'tarefa',t:e.titulo,s:[titulo(ass(e.assunto_id)),e.setor,e.resp].filter(Boolean).join(' · '),f:'asAbrir('+(+e.assunto_id)+')'};});}};
P.tela('assuntos',tela);
/* links antigos (?open=, sino, Central) continuam valendo e agora abrem o assunto */
var focarAntigo=window.focar;window.focar=function(id){var f=ass(id);if(f&&f.eh_tarefa)asAbrir(f.id);else focarAntigo(id);};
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
.as-reu{margin-bottom:12px}.as-reu h3{font-family:'Fraunces',serif;font-weight:600;font-size:1.1rem;margin-bottom:10px}
.as-conf{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:12px 0;border-top:1px solid #F3ECE4}.as-conf .pl-mio{flex:1 1 240px}.as-sn{display:flex;gap:6px}.as-sn button{font:inherit;font-size:.86rem;font-weight:700;padding:10px 14px;border-radius:10px;border:1.5px solid var(--border);background:#fff;color:var(--body);cursor:pointer}.as-sn .sim{background:#1F6B40;border-color:#1F6B40;color:#fff}.as-sn .nao{background:#8A4B00;border-color:#8A4B00;color:#fff}.as-nova{flex-basis:100%;font-size:.86rem;color:var(--body)}.as-nova input{font:inherit;border:1.5px solid var(--border);border-radius:9px;padding:7px 9px;margin-left:6px}.as-dica{font-size:.82rem;color:#8A4B00;font-weight:600}
.as-pauta{padding:14px 0;border-top:1px solid #F3ECE4}.as-pt{margin-bottom:8px}.as-pt strong{font-size:.97rem;overflow-wrap:anywhere}.as-pt small{color:var(--body);margin-left:8px}.as-pauta.fica strong{color:var(--body);font-weight:600}.as-comb{display:flex;align-items:center;gap:10px;background:#E6F3EA;border-radius:11px;padding:9px 12px;margin-top:8px}.as-comb>i{color:#1F6B40;font-size:1.2rem}
@media(max-width:899px){.as-tela{display:block}.as-dir{display:none;position:static;max-height:none}.as-tela.aberto .as-esq{display:none}.as-tela.aberto .as-dir{display:block}body.mode-plan .pl-top:has(+.as-tela.aberto){display:none}.as-tela.aberto{margin-top:10px}.as-ficha{padding:14px}.as-volta{display:inline-flex;align-items:center;gap:4px;font:inherit;font-weight:700;color:var(--vinho);background:none;border:0;padding:8px 8px 8px 0;margin-bottom:4px;cursor:pointer;min-height:44px}.as-ck{width:34px;height:34px}.as-ets li:not(:last-child)::before{left:16px;top:34px}.as-acoes .btn{min-height:42px;display:inline-flex;align-items:center}}
@media(max-width:560px){.freqbar{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;margin-inline:-14px;padding:4px 14px!important}.freqbar::-webkit-scrollbar{display:none}.freqbar .freq{flex:none}.as-sn{flex-basis:100%}.as-sn button{flex:1}}
`;document.head.appendChild(css);
P.pronto();
/* no celular o menu é uma faixa só: mostra o botão da tela aberta */
var barra=renderFreqBar;window.renderFreqBar=function(){barra();var b=document.getElementById('freqbar'),o=b&&b.querySelector('.on');if(o&&b.scrollWidth>b.clientWidth)b.scrollLeft=o.offsetLeft-b.offsetLeft-14;};
/* sem link específico, a ferramenta abre nos assuntos */
if(VIEW==='lista'&&!location.search)setView('assuntos');
})();
