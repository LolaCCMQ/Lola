/* =====================================================================
   Reuniões & Tarefas · PLANEJAMENTO (dez/2026)
   Quatro telas: Eventos · Agenda · Pautas · Apoiadores.
   Carregado no fim do reunioes/index*.html. Usa do app: sb, esc, arr, toast,
   meuNome, REG, load, editar, setView, VIEW, _fpId, UNIDADES, TEAM.
   Tabelas novas: ver reunioes/sql/2026-12-27-planejamento.sql
   Eventos são SÓ LIDOS daqui (quem edita é o /eventos/). Contato do cliente
   e valores não aparecem, de propósito: esta tela é da equipe inteira.
   ===================================================================== */
(function(){
'use strict';
var FN_AGENDA=SB_URL+'/functions/v1/agenda-lola';
var MES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
var DIA=['dom','seg','ter','qua','qui','sex','sáb'];
var LOCAL={central:'Central',ccmq:'CCMQ',mac:'MAC',catering:'Catering'};
var ESPACO={jardim_mac:'Jardim do MAC',plataforma_mac:'Plataforma do MAC',cupula_ccmq:'Cúpula',externo:'Área externa',interno_ccmq:'Salão interno',todo_ccmq:'Todo o CCMQ',sim:'Cúpula'};
var STATUS={pre:['Pré-reserva','#8A6A2B','#FBF0DD'],orcamento:['Orçamento enviado','#2C5AA0','#E6EEF8'],aprovado:['Aprovado','#1F6B40','#E6F3EA'],realizado:['Realizado','#5A463E','#F1EAE3'],cancelado:['Cancelado','#A82A2A','#F6E7E5']};
var REUNIOES=['Líderes CCMQ','Eventos','Marketing','Financeiro','Central'];
var TIPOS={evento:['Eventos','ph-confetti','#A82A2A'],comemorativa:['Datas comemorativas','ph-star','#9A6B1E'],preparo:['Preparos','ph-hourglass-medium','#6B4FA8'],prazo:['Prazos','ph-flag','#B24A8A'],reuniao:['Reuniões','ph-users-three','#2C5AA0'],tarefa:['Tarefas','ph-check-square','#1F6B40'],google:['Google Agenda','ph-calendar-blank','#5A463E']};
var PREPAROS=[['Menu especial definido',30],['Divulgação no ar',15],['Compras e insumos',7],['Escala da equipe',7]];
var REGS={post:['Post nas redes','ph-instagram-logo','post'],acao:['Ação de marca','ph-megaphone','ação'],vendas:['Vendas do mês','ph-beer-stein','registro de vendas'],midia:['Matéria ou mídia','ph-newspaper','matéria'],feedback:['Avaliação de cliente','ph-chat-circle-text','avaliação']};
/* sugestões de datas: aparecem só como atalho no formulário, nada é gravado sozinho */
var SUGESTOES=[['2027-02-09','Carnaval'],['2027-03-08','Dia Internacional da Mulher'],['2027-03-26','Aniversário de Porto Alegre'],['2027-03-28','Páscoa'],['2027-05-09','Dia das Mães'],['2027-06-12','Dia dos Namorados'],['2027-08-06','Dia Internacional da Cerveja'],['2027-08-08','Dia dos Pais'],['2027-09-20','Revolução Farroupilha'],['2027-10-12','Dia das Crianças'],['2027-12-24','Véspera de Natal'],['2027-12-31','Réveillon']];

var S={ev:[],dt:[],pt:[],ap:[],rg:[],goog:null,falta:false,ok:false,fEv:{uni:'',st:'',per:'90'},fAg:{},reuniao:REUNIOES[0],fora:{},apoio:null,mes:null,lendo:false};
window.__PLAN=S;

/* ---------- datas (sempre no horário local; toISOString vira o dia às 21h) ---------- */
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dt(s){var p=String(s).slice(0,10).split('-');return new Date(+p[0],+p[1]-1,+p[2],12);}
function hoje(){return iso(new Date());}
function mais(s,n){var d=dt(s);d.setDate(d.getDate()+n);return iso(d);}
function maisMes(s,n){var p=s.split('-');return iso(new Date(+p[0],+p[1]-1+n,+(p[2]||1),12));}
function falta(s){return Math.round((dt(s)-dt(hoje()))/864e5);}
function curta(s){return s.slice(8,10)+'/'+s.slice(5,7);}
function comDia(s){return DIA[dt(s).getDay()]+', '+curta(s)+(s.slice(0,4)!==hoje().slice(0,4)?'/'+s.slice(0,4):'');}
function quando(s){var n=falta(s);return n===0?'hoje':n===1?'amanhã':n>1?'em '+n+' dias':n===-1?'ontem':'há '+(-n)+' dias';}
function mesNome(m){return MES[+m.slice(5,7)-1]+' de '+m.slice(0,4);}
function link(u){u=String(u||'').trim();return /^https?:\/\//i.test(u)?u:'';}
function ic(n){return '<i class="ph-duotone '+n+'"></i>';}
function val(id){var e=document.getElementById(id);return e?String(e.value||'').trim():'';}
function jsn(v){if(typeof v==='string'){try{v=JSON.parse(v);}catch(e){v=null;}}return Array.isArray(v)?v:[];}
function autor(){return meuNome()||(typeof quemSou==='function'?quemSou():'')||null;}
function pl(n,s,p){return n+' '+(n===1?s:p);}

/* ---------- leitura ---------- */
async function ler(q){try{var r=await q;if(r.error){if(/PGRST205|42P01/.test(r.error.code||''))S.falta=true;else S.erro=r.error.message;return null;}return r.data||[];}catch(e){S.erro=e.message||String(e);return null;}}
async function carregar(){
  if(S.lendo)return S.lendo;
  S.falta=false;S.erro=null;
  S.lendo=(async function(){
    var r=await Promise.all([
      ler(sb.from('lola_eventos').select('id,nome,tipo,local,status,data,horario,duracao,ocasiao,servico,exclusividade,cupula,pax,pax_in,pax_out,responsavel,obs,menu,equipe,fluxo,materiais').eq('arquivado',false).order('data',{ascending:true})),
      ler(sb.from('lola_datas').select('*').eq('arquivado',false).order('data',{ascending:true})),
      ler(sb.from('lola_pautas').select('*').neq('status','arquivada').order('created_at',{ascending:true})),
      ler(sb.from('lola_apoiadores').select('*').eq('ativo',true).order('nome')),
      ler(sb.from('lola_apoio_registros').select('*').eq('arquivado',false).order('data',{ascending:false}))]);
    if(r[0])S.ev=r[0].filter(function(e){return e.data;});
    if(r[1])S.dt=r[1]; if(r[2])S.pt=r[2]; if(r[3])S.ap=r[3]; if(r[4])S.rg=r[4];
    await Promise.all(PLANEJAMENTO.h.extras.map(function(f){return f();}));
    S.ok=true;
  })();
  try{await S.lendo;}finally{S.lendo=false;}
}
async function gravar(q,msg){
  try{var r=await q;if(r.error)throw r.error;if(msg)toast(msg);return r;}
  catch(e){toast(/PGRST20[45]|42P01|42703/.test(e.code||'')?'Falta criar as tabelas novas no banco':'Não salvou: '+(e.message||e));return null;}
}
async function recarregar(){await carregar();render();}

/* ---------- Google Agenda (função agenda-lola; sem ela a tela segue funcionando) ---------- */
async function google(acao){
  var r=await fetch(FN_AGENDA,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({acao:acao})});
  if(!r.ok)throw new Error('http '+r.status);var j=await r.json();if(j.erro)throw new Error(j.erro);return j;
}
async function lerGoogle(forcar){
  if(S.goog&&!forcar&&Date.now()-S.googEm<6e5)return;
  S.googEm=Date.now();
  try{await google('sincronizar');S.goog=await google('listar');}catch(e){S.goog={off:true};}
  if(VIEW==='agenda')render();
}
function avisarGoogle(){if(S.goog&&!S.goog.off)google('sincronizar').catch(function(){});}
function urlGoogle(titulo,data,fim,det){
  var f=mais(fim||data,1);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent(titulo)+'&dates='+data.replace(/-/g,'')+'/'+f.replace(/-/g,'')+'&details='+encodeURIComponent(det||'');
}

/* ---------- blocos de tela ---------- */
function topo(tit,sub,bt){return '<div class="pl-top"><div><h2>'+tit+'</h2>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+(bt||'')+'</div>';}
function vazio(t){return '<div class="pl-vazio">'+t+'</div>';}
function chips(lista,atual,fn){return '<div class="pl-chips">'+lista.map(function(o){return '<button class="pl-chip'+(o[0]===atual?' on':'')+'" onclick="'+fn+'(\''+o[0]+'\')">'+o[1]+'</button>';}).join('')+'</div>';}
function selo(st){var s=STATUS[st]||[st||'—','#5A463E','#F1EAE3'];return '<span class="pl-selo" style="color:'+s[1]+';background:'+s[2]+'">'+esc(s[0])+'</span>';}
function abrir(tit,sub,corpo,pe){
  _fpId=null;
  document.getElementById('fp').innerHTML='<div class="fp-head"><div><div style="font-family:\'Fraunces\',serif;font-weight:600;font-size:1.18rem;line-height:1.2">'+tit+'</div>'+(sub?'<div style="font-size:.82rem;margin-top:4px">'+sub+'</div>':'')+'</div><button class="fp-x" onclick="fecharFicha()" aria-label="Fechar"><i class="ph-duotone ph-x"></i></button></div><div class="fp-body pl-form">'+corpo+'</div>'+(pe?'<div class="fp-foot">'+pe+'</div>':'');
  document.getElementById('fpov').classList.add('show');
}
function campo(l,h){return '<label class="pl-campo"><span>'+l+'</span>'+h+'</label>';}
function opcoes(l,v){return l.map(function(o){var a=Array.isArray(o)?o:[o,o];return '<option value="'+esc(a[0])+'"'+(a[0]===v?' selected':'')+'>'+esc(a[1])+'</option>';}).join('');}

/* ===================== EVENTOS ===================== */
function paxDe(e){return e.pax_in!=null||e.pax_out!=null?(+e.pax_in||0)+(+e.pax_out||0):(e.pax||null);}
function alertasEv(e){
  var a=[],n=falta(e.data);
  if(n>=0&&n<=21&&(e.status==='pre'||e.status==='orcamento'))a.push('Falta confirmar');
  if(n>=0&&n<=21&&!jsn(e.menu).length)a.push('Sem menu');
  if(n>=0&&n<=10&&!jsn(e.equipe).length)a.push('Sem equipe');
  if(!e.horario)a.push('Sem horário');
  return a;
}
function verEventos(box){
  var f=S.fEv,h=hoje(),lim=f.per?mais(h,+f.per):'9999';
  var fut=S.ev.filter(function(e){return e.data>=h&&e.status!=='cancelado';});
  var l=fut.filter(function(e){return e.data<=lim&&(!f.uni||e.local===f.uni)&&(!f.st||e.status===f.st);});
  var velhos=S.ev.filter(function(e){return e.data<h&&['pre','orcamento','aprovado'].indexOf(e.status)>=0;}).length;
  var H=topo('Próximos eventos',pl(l.length,'evento','eventos')+(f.per?' nos próximos '+f.per+' dias':' marcados'),'<a class="btn btn-ghost btn-sm" href="/eventos/" target="_blank" rel="noopener">'+ic('ph-pencil-simple')+' Abrir Eventos</a>');
  H+='<div class="pl-filtros">'+chips([['30','30 dias'],['90','90 dias'],['','Todos']],f.per,'plEvPer')
    +'<select onchange="plEvUni(this.value)" aria-label="Unidade">'+opcoes([['','Todas as unidades'],['ccmq','CCMQ'],['mac','MAC'],['central','Central'],['catering','Catering']],f.uni)+'</select>'
    +'<select onchange="plEvSt(this.value)" aria-label="Situação">'+opcoes([['','Todas as situações'],['pre','Pré-reserva'],['orcamento','Orçamento enviado'],['aprovado','Aprovado']],f.st)+'</select></div>';
  if(velhos)H+='<div class="pl-aviso">'+ic('ph-warning-circle')+'<span>'+(velhos===1?'1 evento já passou e ainda não foi marcado':velhos+' eventos já passaram e ainda não foram marcados')+' como realizado ou cancelado.</span><a href="/eventos/" target="_blank" rel="noopener">Resolver em Eventos</a></div>';
  if(!l.length)H+=vazio('Nenhum evento com esse filtro.');
  var m='';
  l.forEach(function(e){
    if(e.data.slice(0,7)!==m){if(m)H+='</div>';m=e.data.slice(0,7);H+='<h3 class="pl-mes">'+mesNome(m)+'</h3><div class="pl-lista">';}
    var p=paxDe(e),al=alertasEv(e);
    H+='<button class="pl-ev" onclick="plEvento(\''+esc(e.id)+'\')"><span class="pl-data"><b>'+e.data.slice(8,10)+'</b>'+DIA[dt(e.data).getDay()]+'</span><span class="pl-mio"><strong>'+esc(e.nome||'(sem nome)')+'</strong><span class="pl-det">'
      +[LOCAL[e.local]||'Local a definir',ESPACO[e.cupula],e.horario,p?pl(p,'pessoa','pessoas'):'',e.responsavel?'com '+e.responsavel:''].filter(Boolean).map(esc).join(' · ')+'</span>'
      +(al.length?'<span class="pl-alertas">'+al.map(function(a){return '<em>'+a+'</em>';}).join('')+'</span>':'')+'</span><span class="pl-fim">'+selo(e.status)+'<small>'+quando(e.data)+'</small></span></button>';
  });
  if(m)H+='</div>';
  box.innerHTML=H;
}
window.plEvPer=function(v){S.fEv.per=v;render();};window.plEvUni=function(v){S.fEv.uni=v;render();};window.plEvSt=function(v){S.fEv.st=v;render();};
window.plEvento=function(id){
  var e=S.ev.find(function(x){return x.id===id;});if(!e)return;
  var menu=jsn(e.menu),eq=jsn(e.equipe),fl=jsn(e.fluxo).filter(function(x){return x&&(x.o||x.h);}),mat=jsn(e.materiais),p=paxDe(e);
  function sec(t,h){return '<div class="fp-sec"><h4>'+t+'</h4>'+h+'</div>';}
  var linhas=[['Quando',comDia(e.data)+(e.horario?', '+e.horario:'')+(e.duracao?' ('+e.duracao+')':'')],['Onde',[LOCAL[e.local],ESPACO[e.cupula]].filter(Boolean).join(', ')],['Pessoas',p?String(p)+(e.pax_in!=null&&e.pax_out!=null?' ('+e.pax_in+' dentro, '+e.pax_out+' fora)':''):''],['Ocasião',e.ocasiao],['Serviço',e.servico],['Espaço',e.exclusividade],['Responsável',e.responsavel]].filter(function(x){return x[1];});
  var H=sec('Resumo','<dl class="pl-dl">'+linhas.map(function(x){return '<dt>'+x[0]+'</dt><dd>'+esc(x[1])+'</dd>';}).join('')+'</dl>');
  var al=alertasEv(e);if(al.length)H+='<div class="pl-alertas" style="margin:0 0 16px">'+al.map(function(a){return '<em>'+a+'</em>';}).join('')+'</div>';
  var g={};menu.forEach(function(i){var k=i.secao||'Itens';(g[k]=g[k]||[]).push(i);});
  H+=sec('Menu',menu.length?Object.keys(g).map(function(k){return '<div class="pl-sub">'+esc(k)+'</div><ul class="pl-ul">'+g[k].map(function(i){return '<li>'+esc(i.nome||'')+(+i.qtd?' <span>'+esc(i.qtd)+' '+esc(i.un||'')+'</span>':'')+'</li>';}).join('')+'</ul>';}).join(''):'<div class="fp-meta">Ainda não montado.</div>');
  H+=sec('Equipe',eq.length?'<ul class="pl-ul">'+eq.map(function(i){return '<li>'+esc(i.nome||'A definir')+' <span>'+esc([i.cargo,i.entrada&&i.saida?i.entrada+' às '+i.saida:i.entrada].filter(Boolean).join(', '))+'</span></li>';}).join('')+'</ul>':'<div class="fp-meta">Ainda não definida.</div>');
  if(fl.length)H+=sec('Programação do dia','<ul class="pl-ul">'+fl.map(function(i){return '<li>'+(i.h?'<b>'+esc(i.h)+'</b> ':'')+esc(i.o||'')+'</li>';}).join('')+'</ul>');
  if(mat.length)H+=sec('Materiais','<ul class="pl-ul">'+mat.map(function(i){return '<li>'+esc(i.item||'')+(i.qtdSaida?' <span>'+esc(i.qtdSaida)+'</span>':'')+'</li>';}).join('')+'</ul>');
  if(e.obs)H+=sec('Observações','<div class="fp-meta" style="white-space:pre-wrap">'+esc(e.obs)+'</div>');
  abrir(esc(e.nome||'(sem nome)'),(STATUS[e.status]||[''])[0]+', '+quando(e.data),H,'<a class="btn btn-primary btn-sm" style="width:auto;text-decoration:none" href="/eventos/?ev='+encodeURIComponent(e.id)+'" target="_blank" rel="noopener">Abrir ficha completa</a><button class="btn btn-ghost btn-sm" onclick="plPautaEvento(\''+esc(e.id)+'\')">Levar para a pauta</button><button class="btn btn-ghost btn-sm" onclick="asDeEvento(\''+esc(e.id)+'\')">Criar assunto</button>');
};
window.plPautaEvento=function(id){var e=S.ev.find(function(x){return x.id===id;});if(!e)return;S.reuniao='Eventos';S.rasc=(e.nome||'Evento')+' ('+curta(e.data)+'): ';fecharFicha();setView('pautas');setTimeout(function(){var i=document.getElementById('plNova');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}},60);};

/* ===================== AGENDA ===================== */
function periodoApoio(a,ref){ /* período de avaliação que contém a data ref */
  var n=a.meses_periodo||6,i=a.inicio_periodo||hoje();while(maisMes(i,n)<=ref)i=maisMes(i,n);
  var f=mais(maisMes(i,n),-1);return {ini:i,fim:f,prazo:mais(f,a.prazo_relatorio_dias||15)};
}
function relatorioFeito(a,p){return S.rg.some(function(r){return r.apoiador_id===a.id&&r.tipo==='relatorio'&&r.data>=p.ini&&r.data<=mais(p.fim,120)&&r.mes===p.fim.slice(0,7);});}
function prazosApoio(a){ /* último período fechado sem relatório + o atual */
  var at=periodoApoio(a,hoje()),l=[at];if(at.ini>(a.inicio_periodo||''))l.unshift(periodoApoio(a,mais(at.ini,-1)));
  return l.filter(function(p){return !relatorioFeito(a,p);});
}
function itensAgenda(){
  var L=[];
  S.ev.forEach(function(e){if(e.status!=='cancelado'&&e.status!=='realizado')L.push({d:e.data,k:'evento',t:e.nome,s:[LOCAL[e.local],e.horario,(STATUS[e.status]||[''])[0]].filter(Boolean).join(' · '),f:"plEvento('"+e.id+"')"});});
  S.dt.forEach(function(d){
    var f="plData('"+d.id+"')";
    L.push({d:d.data,ate:d.data_fim,k:TIPOS[d.tipo]?d.tipo:'prazo',t:d.tipo==='reuniao'?'Reunião '+d.titulo:d.titulo,s:[d.hora,d.unidade,arr(d.responsaveis).join(', ')].filter(Boolean).join(' · '),f:f});
    if(!d.assunto_id)jsn(d.preparos).forEach(function(p){if(!p.feito)L.push({d:mais(d.data,-(+p.dias||0)),k:'preparo',t:d.titulo+': '+p.t,s:'Para '+comDia(d.data)+(p.resp?' · '+p.resp:''),f:f});});
  });
  S.ap.forEach(function(a){prazosApoio(a).forEach(function(p){L.push({d:p.prazo,k:'prazo',t:'Relatório '+a.nome,s:'Período de '+curta(p.ini)+' a '+curta(p.fim),f:"plVerApoio('"+a.id+"')"});});});
  REG.forEach(function(t){if(t.eh_tarefa&&!t.concluido&&t.prazo)L.push({d:String(t.prazo).slice(0,10),k:'tarefa',t:t.titulo,s:arr(t.responsaveis).join(', '),f:'asAbrir('+(+t.id)+')'});});
  if(window.ASSUNTOS)ASSUNTOS.agenda().forEach(function(i){L.push(i);});
  if(S.goog&&S.goog.eventos)S.goog.eventos.forEach(function(g){L.push({d:g.data,ate:g.ate,k:'google',t:g.titulo,s:g.hora||'',f:''});});
  return L.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0;});
}
function verAgenda(box){
  lerGoogle();
  var h=hoje(),L=itensAgenda(),vis=L.filter(function(i){return !S.fAg[i.k];});
  var atras=vis.filter(function(i){return (i.ate||i.d)<h&&['preparo','prazo','tarefa'].indexOf(i.k)>=0;}),fut=vis.filter(function(i){return (i.ate||i.d)>=h&&i.d<=mais(h,S.agTudo?800:75);});
  var g=S.goog,H=topo('Agenda','Eventos, datas comemorativas, prazos e reuniões numa linha do tempo só','<button class="btn btn-primary btn-sm" style="width:auto" onclick="plData()">'+ic('ph-plus')+' Nova data</button>');
  H+='<div class="pl-goog'+(g&&!g.off?' on':'')+'">'+ic('ph-calendar-check')+'<span>'+(!g?'Verificando a Google Agenda…':g.off?'Google Agenda ainda não conectada. Dá para enviar cada data pelo botão dentro dela.':'Google Agenda conectada: '+esc(g.agenda||'Lola'))+'</span>'+(g&&!g.off?'<button onclick="plGoogle()">Atualizar</button>':'')+'</div>';
  H+='<div class="pl-chips">'+Object.keys(TIPOS).filter(function(k){return k!=='google'||(g&&!g.off);}).map(function(k){return '<button class="pl-chip'+(S.fAg[k]?'':' on')+'" style="--c:'+TIPOS[k][2]+'" aria-pressed="'+!S.fAg[k]+'" onclick="plAgF(\''+k+'\')">'+ic(TIPOS[k][1])+' '+TIPOS[k][0]+'</button>';}).join('')+'</div>';
  function linha(i,tarde){var T=TIPOS[i.k],tag=i.f?'button':'div';return '<'+tag+' class="pl-ag'+(tarde?' tarde':'')+'" style="--c:'+T[2]+'"'+(i.f?' onclick="'+i.f+'"':'')+'><span class="pl-agd">'+comDia(i.d)+(i.ate&&i.ate>i.d?' a '+curta(i.ate):'')+'</span>'+ic(T[1])+'<span class="pl-mio"><strong>'+esc(i.t||'')+'</strong>'+(i.s?'<span class="pl-det">'+esc(i.s)+'</span>':'')+'</span><small>'+quando(i.d)+'</small></'+tag+'>';}
  if(atras.length)H+='<h3 class="pl-mes tarde">Atrasados</h3><div class="pl-lista">'+atras.map(function(i){return linha(i,true);}).join('')+'</div>';
  var m='',res=(g&&g.reservas)||{};
  fut.forEach(function(i){var k=(i.d<h?h:i.d).slice(0,7);if(k!==m){if(m)H+='</div>';m=k;H+='<h3 class="pl-mes">'+mesNome(m)+'</h3><div class="pl-lista">';}H+=linha(i);});
  if(m)H+='</div>';else H+=vazio('Nada marcado neste período.');
  var dias=Object.keys(res).filter(function(d){return d>=h&&d<=mais(h,14)&&res[d]>=(g.limite_reservas||8);}).sort();
  if(dias.length)H+='<h3 class="pl-mes">Dias com muitas reservas (próximas 2 semanas)</h3><div class="pl-alertas">'+dias.map(function(d){return '<em>'+comDia(d)+': '+res[d]+' reservas</em>';}).join('')+'</div>';
  if(!S.agTudo&&vis.some(function(i){return i.d>mais(h,75);}))H+='<button class="btn btn-ghost btn-sm pl-mais" onclick="plAgTudo()">Ver as datas depois de '+curta(mais(h,75))+'</button>';
  box.innerHTML=H;
}
window.plAgF=function(k){S.fAg[k]=!S.fAg[k];render();};window.plAgTudo=function(){S.agTudo=true;render();};window.plGoogle=function(){lerGoogle(true);toast('Atualizando a agenda…');};

window.plData=function(id,pre){
  var d=id?S.dt.find(function(x){return x.id===id;}):Object.assign({titulo:'',data:'',tipo:'comemorativa',preparos:PREPAROS.map(function(p){return {t:p[0],dias:p[1],resp:'',feito:false};})},pre||{});
  if(!d)return;S.ed=JSON.parse(JSON.stringify(d));S.ed.preparos=jsn(S.ed.preparos);formData();
};
function formData(){
  var d=S.ed,H='';
  if(!d.id){var ja=S.dt.map(function(x){return x.data;}),sg=SUGESTOES.filter(function(s){return s[0]>=hoje()&&ja.indexOf(s[0])<0;}).slice(0,8);
    if(sg.length&&d.tipo==='comemorativa')H+='<div class="pl-sub">Atalhos</div><div class="pl-chips" style="margin-bottom:14px">'+sg.map(function(s){return '<button class="pl-chip" onclick="plSug(\''+s[0]+'\')">'+esc(s[1])+' <small>'+curta(s[0])+'</small></button>';}).join('')+'</div>';}
  H+=campo('O que é','<select id="pdTipo" onchange="plTipo(this.value)">'+opcoes([['comemorativa','Data comemorativa'],['prazo','Prazo'],['reuniao','Reunião']],d.tipo)+'</select>');
  H+=d.tipo==='reuniao'?campo('Qual reunião','<select id="pdTit">'+opcoes(REUNIOES,d.titulo)+'</select>'):campo('Nome','<input id="pdTit" value="'+esc(d.titulo)+'" placeholder="Ex.: Dia dos Namorados">');
  H+='<div class="pl-2">'+campo('Data','<input type="date" id="pdData" value="'+esc(d.data||'')+'">')+(d.tipo==='reuniao'?campo('Horário','<input type="time" id="pdHora" value="'+esc(d.hora||'')+'">'):campo('Até (opcional)','<input type="date" id="pdFim" value="'+esc(d.data_fim||'')+'">'))+'</div>';
  H+=campo('Unidade','<select id="pdUni">'+opcoes([['','Todas']].concat(UNIDADES),d.unidade||'')+'</select>');
  H+=campo('Observações','<textarea id="pdObs" rows="2">'+esc(d.obs||'')+'</textarea>');
  if(d.assunto_id)H+='<div class="pl-aviso calmo"><span>Os preparos desta data são acompanhados no assunto.</span><button onclick="fecharFicha();asAbrir('+(+d.assunto_id)+')">Abrir assunto</button></div>';
  else if(d.tipo==='comemorativa'){
    H+='<div class="pl-sub">Preparar com antecedência</div><div id="pdPrep">'+d.preparos.map(function(p,i){return '<div class="pl-prep"><input type="checkbox" '+(p.feito?'checked':'')+' id="pf'+i+'" aria-label="Feito"><input id="pt'+i+'" value="'+esc(p.t)+'" aria-label="O que preparar"><input type="number" min="0" id="pn'+i+'" value="'+(+p.dias||0)+'" aria-label="Dias antes"><span>dias antes</span><select id="pr'+i+'" aria-label="Responsável">'+opcoes([['','Quem?']].concat(TEAM),p.resp||'')+'</select><button onclick="plPrepX('+i+')" aria-label="Tirar">'+ic('ph-x')+'</button></div>';}).join('')+'</div><button class="btn btn-ghost btn-sm" onclick="plPrepMais()">'+ic('ph-plus')+' Preparo</button>'+(d.id?' <button class="btn btn-ghost btn-sm" onclick="asDeData()">'+ic('ph-path')+' Acompanhar como assunto</button>':'');
  }
  var pe='<button class="btn btn-primary btn-sm" style="width:auto" onclick="plSalvaData()">Salvar</button>';
  if(d.id)pe+='<a class="btn btn-ghost btn-sm" style="text-decoration:none" target="_blank" rel="noopener" href="'+esc(urlGoogle((d.tipo==='reuniao'?'Reunião ':'')+d.titulo,d.data,d.data_fim,d.obs))+'">Enviar para a Google Agenda</a><button class="btn btn-ghost btn-sm" onclick="plArqData()">Excluir</button>';
  abrir(d.id?esc(d.titulo):'Nova data',d.id?comDia(d.data)+', '+quando(d.data):'',H,pe);
}
function colherData(){var d=S.ed;d.titulo=val('pdTit');d.data=val('pdData');d.data_fim=val('pdFim')||null;d.hora=val('pdHora')||null;d.unidade=val('pdUni')||null;d.obs=val('pdObs')||null;
  if(document.getElementById('pdPrep'))d.preparos=d.preparos.map(function(p,i){return {t:val('pt'+i),dias:Math.max(0,parseInt(val('pn'+i),10)||0),resp:val('pr'+i),feito:document.getElementById('pf'+i).checked};});}
window.plTipo=function(v){colherData();S.ed.tipo=v;if(v==='reuniao'&&REUNIOES.indexOf(S.ed.titulo)<0)S.ed.titulo=S.reuniao;formData();};
window.plSug=function(q){colherData();var s=SUGESTOES.find(function(x){return x[0]===q;});S.ed.titulo=s[1];S.ed.data=s[0];formData();};
window.plPrepMais=function(){colherData();S.ed.preparos.push({t:'',dias:7,resp:'',feito:false});formData();};
window.plPrepX=function(i){colherData();S.ed.preparos.splice(i,1);formData();};
window.plSalvaData=async function(){
  colherData();var d=S.ed;if(!d.titulo||!d.data){toast('Preencha o nome e a data.');return;}
  if(d.data_fim&&d.data_fim<d.data){toast('A data final vem antes da inicial.');return;}
  var p={titulo:d.titulo,tipo:d.tipo,data:d.data,data_fim:d.data_fim,hora:d.hora,unidade:d.unidade,obs:d.obs,preparos:d.tipo==='comemorativa'?d.preparos.filter(function(x){return x.t;}):[],updated_at:new Date().toISOString()};
  if(!d.id)p.criado_por=autor();
  var r=await gravar(d.id?sb.from('lola_datas').update(p).eq('id',d.id):sb.from('lola_datas').insert(p),'Data salva');
  if(r){fecharFicha();avisarGoogle();recarregar();}
};
window.plArqData=async function(){if(!confirm('Excluir esta data da agenda?'))return;if(await gravar(sb.from('lola_datas').update({arquivado:true,updated_at:new Date().toISOString()}).eq('id',S.ed.id),'Data excluída')){fecharFicha();avisarGoogle();recarregar();}};

/* ===================== PAUTAS ===================== */
function proximaReuniao(n){return S.dt.filter(function(d){return d.tipo==='reuniao'&&d.titulo===n&&d.data>=hoje();})[0];}
function pautasDe(n){return S.pt.filter(function(p){return p.reuniao===n&&p.status==='aberta';});}
function naMesa(n){ /* o que a própria agenda leva para a reunião */
  var h=hoje(),q=itensAgenda().filter(function(i){return i.d<=mais(h,14)&&(i.ate||i.d)>=(i.k==='evento'||i.k==='comemorativa'?h:'0')&&i.k!=='reuniao'&&i.k!=='google';});
  if(n==='Financeiro'||n==='Central')return [];
  if(n==='Eventos')q=q.filter(function(i){return i.k==='evento';});
  else if(n==='Marketing')q=q.filter(function(i){return i.k!=='tarefa';});
  else q=q.filter(function(i){return i.k!=='tarefa';});
  return q;
}
function verPautas(box){
  var n=S.reuniao,pr=proximaReuniao(n),l=pautasDe(n),mesa=naMesa(n),velho=document.getElementById('plNova'),txt=S.rasc!=null?S.rasc:(velho?velho.value:'');S.rasc=null;
  if(ASSUNTOS.emReuniao(box))return;
  var H=topo('Reuniões','Qualquer pessoa pode deixar uma pauta. Ela fica guardada até ser tratada.');
  H+='<div class="pl-chips">'+REUNIOES.map(function(r,i){var c=pautasDe(r).length;return '<button class="pl-chip'+(r===n?' on':'')+'" onclick="plReu('+i+')">'+r+(c?' <b>'+c+'</b>':'')+'</button>';}).join('')+'</div>';
  H+='<div class="pl-caixa"><div class="pl-reu"><div><strong>Reunião '+esc(n)+'</strong><span class="pl-det">'+(pr?comDia(pr.data)+(pr.hora?', '+pr.hora:'')+' ('+quando(pr.data)+')':'Próxima data ainda não marcada')+'</span></div><button class="btn btn-ghost btn-sm" onclick="plMarcar()">'+(pr?'Mudar data':'Marcar data')+'</button></div>';
  H+='<div class="pl-nova"><input id="plNova" value="'+esc(txt)+'" placeholder="O que precisa entrar na próxima reunião?" maxlength="400" onkeydown="if(event.key===\'Enter\')plAddPauta()"><button class="btn btn-primary btn-sm" onclick="plAddPauta()">Deixar pauta</button></div>';
  if(l.length)H+='<div class="pl-pautas">'+l.map(function(p){return '<div class="pl-pauta"><input type="checkbox" id="pp'+p.id+'" '+(S.fora[p.id]?'':'checked')+' onchange="plFora(\''+p.id+'\',this.checked)"><label for="pp'+p.id+'">'+esc(p.texto)+'<small>'+esc(p.autor||'Sem nome')+', '+curta(iso(new Date(p.created_at)))+'</small></label><button onclick="plXPauta(\''+p.id+'\')" aria-label="Tirar da pauta">'+ic('ph-x')+'</button></div>';}).join('')+'</div>';
  else H+=vazio('Nenhuma pauta ainda. Escreva a primeira ali em cima.');
  if(mesa.length)H+='<div class="pl-sub" style="margin-top:16px">Entram sozinhos: próximos 14 dias e atrasados</div><ul class="pl-ul">'+mesa.map(function(i){return '<li>'+ic(TIPOS[i.k][1])+' '+esc(i.t)+' <span>'+comDia(i.d)+(i.d<hoje()?', atrasado':'')+'</span></li>';}).join('')+'</ul>';
  H+='<div class="pl-inicio"><button class="btn btn-primary" style="width:auto" onclick="plIniciar()">Começar a reunião</button><span>Confere os combinados e trata as pautas marcadas. As desmarcadas ficam para a próxima.</span></div>';
  H+='</div>';
  var tr=S.pt.filter(function(p){return p.reuniao===n&&p.status==='tratada';}).slice(-8).reverse();
  if(tr.length)H+='<h3 class="pl-mes">Tratadas há pouco</h3><ul class="pl-ul pl-trat">'+tr.map(function(p){return '<li>'+esc(p.texto)+(p.assunto_id?' <button onclick="abrirFicha('+(+p.assunto_id)+')">ver ata</button>':'')+' <button onclick="plVolta(\''+p.id+'\')">devolver à pauta</button></li>';}).join('')+'</ul>';
  box.innerHTML=H;
}
window.plReu=function(i){S.reuniao=REUNIOES[i];render();};
window.plFora=function(id,on){if(on)delete S.fora[id];else S.fora[id]=1;};
window.plMarcar=function(){var p=proximaReuniao(S.reuniao);if(p)plData(p.id);else plData(null,{tipo:'reuniao',titulo:S.reuniao,preparos:[]});};
window.plAddPauta=async function(){var t=val('plNova');if(!t){toast('Escreva a pauta.');return;}
  if(await gravar(sb.from('lola_pautas').insert({reuniao:S.reuniao,texto:t,autor:autor(),status:'aberta'}),'Pauta guardada')){S.rasc='';await recarregar();var i=document.getElementById('plNova');if(i)i.focus();}};
window.plXPauta=async function(id){if(!confirm('Tirar esta pauta da lista?'))return;if(await gravar(sb.from('lola_pautas').update({status:'arquivada'}).eq('id',id),'Pauta retirada'))recarregar();};
window.plVolta=async function(id){if(await gravar(sb.from('lola_pautas').update({status:'aberta',assunto_id:null}).eq('id',id),'De volta à pauta'))recarregar();};
window.plIniciar=function(){asIniciarReuniao(S.reuniao);};

/* ===================== APOIADORES ===================== */
function regsMes(a,m){return S.rg.filter(function(r){return r.apoiador_id===a.id&&r.mes===m&&r.tipo!=='relatorio';});}
function metas(a){return jsn(a.metas);}
function verApoio(box){
  var H=topo('Apoiadores','O que foi feito a cada mês, guardado para o relatório');
  if(!S.ap.length){box.innerHTML=H+vazio('Nenhum apoiador cadastrado.');return;}
  var a=S.ap.find(function(x){return x.id===S.apoio;})||S.ap[0];S.apoio=a.id;var m=S.mes||(S.mes=hoje().slice(0,7));
  if(S.ap.length>1)H+=chips(S.ap.map(function(x){return [x.id,esc(x.nome)];}),a.id,'plVerApoio');
  prazosApoio(a).forEach(function(p){var n=falta(p.prazo),fech=p.fim<hoje();
    H+='<div class="pl-aviso'+(n<0?' ruim':fech||n<30?'':' calmo')+'">'+ic(n<0?'ph-warning-circle':'ph-flag')+'<span><b>Relatório de '+curta(p.ini)+'/'+p.ini.slice(0,4)+' a '+curta(p.fim)+'/'+p.fim.slice(0,4)+'</b><br>'+(n<0?'O prazo era '+curta(p.prazo)+' e ele não está marcado como enviado aqui.':'Prazo para enviar: '+comDia(p.prazo)+' ('+quando(p.prazo)+').')+'</span><button onclick="plRelatorio(\''+p.ini+'\',\''+p.fim+'\')">Montar relatório</button>'+(fech?'<button onclick="plEnviado(\''+p.fim.slice(0,7)+'\',\''+p.fim+'\')">Marcar como enviado</button>':'')+'</div>';});
  var rs=regsMes(a,m);
  H+='<div class="pl-caixa"><div class="pl-reu"><button class="pl-seta" onclick="plMes(-1)" aria-label="Mês anterior">'+ic('ph-caret-left')+'</button><strong style="flex:1;text-align:center">'+esc(a.nome)+', '+mesNome(m).toLowerCase()+'</strong><button class="pl-seta" onclick="plMes(1)" aria-label="Próximo mês">'+ic('ph-caret-right')+'</button></div><div class="pl-metas">';
  metas(a).forEach(function(k){var c=rs.filter(function(r){return r.tipo===k.tipo;}).length,min=k.min||1,ok=c>=min,R=REGS[k.tipo]||[k.tipo,'ph-circle',''];
    H+='<div class="pl-meta'+(ok?' ok':'')+'">'+ic(ok?'ph-check-circle':R[1])+'<div><strong>'+R[0]+'</strong><span>'+(ok?pl(c,'registro','registros'):'Falta: '+(k.texto||min+' '+R[2]))+'</span></div><button onclick="plReg(\''+k.tipo+'\')">Registrar</button></div>';});
  H+='</div><div class="pl-chips" style="margin:12px 0 0">'+['midia','feedback'].map(function(t){return '<button class="pl-chip" onclick="plReg(\''+t+'\')">'+ic('ph-plus')+' '+REGS[t][0]+'</button>';}).join('')+'</div>';
  if(rs.length)H+='<div class="pl-regs">'+rs.map(function(r){var R=REGS[r.tipo]||[r.tipo,'ph-circle'],f=link(r.foto_url),u=link(r.link);return '<button class="pl-reg" onclick="plReg(null,\''+r.id+'\')">'+(f?'<img src="'+esc(f)+'" alt="" loading="lazy">':'<span class="pl-semfoto">'+ic(R[1])+'</span>')+'<span class="pl-mio"><strong>'+esc(r.titulo)+'</strong><span class="pl-det">'+[R[0],curta(r.data),r.qtd?r.qtd+' un.':'',u?'com link':''].filter(Boolean).join(' · ')+'</span></span></button>';}).join('')+'</div>';
  else H+=vazio('Nada registrado neste mês.');
  H+='</div>';
  if(a.obs)H+='<details class="pl-comb"><summary>O que está combinado com '+esc(a.nome)+'</summary><div>'+esc(a.obs)+'</div></details>';
  box.innerHTML=H;
}
window.plVerApoio=function(id){S.apoio=id;if(VIEW!=='apoio')setView('apoio');else render();};
window.plMes=function(n){S.mes=maisMes(S.mes+'-01',n).slice(0,7);render();};
window.plReg=function(tipo,id){
  var r=id?S.rg.find(function(x){return x.id===id;}):{tipo:tipo,titulo:tipo==='vendas'?'':'',data:S.mes===hoje().slice(0,7)?hoje():S.mes+'-01'};if(!r)return;S.edr=JSON.parse(JSON.stringify(r));
  var v=r.tipo==='vendas';
  var H=campo(v?'Produto':'O que foi','<input id="rgTit" value="'+esc(r.titulo||'')+'" placeholder="'+(v?'Ex.: Chope Heineken':r.tipo==='acao'?'Ex.: Sunset com DJ':'Ex.: Reels do happy hour')+'">');
  H+='<div class="pl-2">'+campo(v?'Data (qualquer dia do mês)':'Data','<input type="date" id="rgData" value="'+esc(r.data)+'">')+(v?campo('Quantidade vendida','<input type="number" min="0" id="rgQtd" value="'+esc(r.qtd==null?'':r.qtd)+'">'):'')+'</div>';
  if(!v)H+=campo('Link (opcional)','<input id="rgLink" type="url" value="'+esc(r.link||'')+'" placeholder="https://">');
  H+=campo('Observações','<textarea id="rgObs" rows="3">'+esc(r.obs||'')+'</textarea>');
  if(!v)H+=(link(r.foto_url)?'<img class="pl-foto" src="'+esc(r.foto_url)+'" alt="">':'')+campo(r.foto_url?'Trocar a foto ou o print':'Foto ou print','<input type="file" accept="image/*" id="rgFoto">');
  abrir((REGS[r.tipo]||[r.tipo])[0],esc((S.ap.find(function(x){return x.id===(r.apoiador_id||S.apoio);})||{}).nome||''),H,'<button class="btn btn-primary btn-sm" id="rgSalva" style="width:auto" onclick="plSalvaReg()">Salvar</button>'+(id?'<button class="btn btn-ghost btn-sm" onclick="plXReg()">Excluir</button>':''));
};
function encolher(file){return new Promise(function(ok,no){var u=URL.createObjectURL(file),i=new Image();i.onload=function(){var k=Math.min(1,1400/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(function(b){b?ok(b):no(new Error('imagem'));},'image/jpeg',.82);};i.onerror=function(){no(new Error('não consegui abrir a imagem'));};i.src=u;});}
async function subirFoto(file,pre){var bl=await encolher(file),path=pre+'-'+Date.now()+'.jpg',up=await sb.storage.from('anexos').upload(path,bl,{contentType:'image/jpeg'});if(up.error)throw up.error;return sb.storage.from('anexos').getPublicUrl(path).data.publicUrl;}
window.plSalvaReg=async function(){
  var r=S.edr,t=val('rgTit'),d=val('rgData');if(!t||!d){toast('Preencha o nome e a data.');return;}
  if(r.tipo==='vendas'&&!val('rgQtd')){toast('Informe a quantidade vendida.');return;}
  var lk=val('rgLink');if(lk&&!link(lk)){toast('O link precisa começar com https://');return;}
  var b=document.getElementById('rgSalva');if(b.disabled)return;b.disabled=true;
  try{
    var foto=r.foto_url||null,fi=document.getElementById('rgFoto');
    if(fi&&fi.files&&fi.files[0]){try{foto=await subirFoto(fi.files[0],'apoiadores/'+d.slice(0,7));}catch(e){toast('A foto não subiu: '+(e.message||e));return;}}
    var p={apoiador_id:r.apoiador_id||S.apoio,tipo:r.tipo,titulo:t,data:d,mes:d.slice(0,7),qtd:val('rgQtd')?+val('rgQtd'):null,link:lk||null,obs:val('rgObs')||null,foto_url:foto};
    if(!r.id)p.autor=autor();
    if(await gravar(r.id?sb.from('lola_apoio_registros').update(p).eq('id',r.id):sb.from('lola_apoio_registros').insert(p),'Registro salvo')){S.mes=p.mes;fecharFicha();recarregar();}
  }finally{b.disabled=false;}
};
window.plXReg=async function(){if(!confirm('Excluir este registro?'))return;if(await gravar(sb.from('lola_apoio_registros').update({arquivado:true}).eq('id',S.edr.id),'Registro excluído')){fecharFicha();recarregar();}};
window.plEnviado=async function(m,fim){if(!confirm('Confirmar que o relatório deste período já foi enviado?'))return;if(await gravar(sb.from('lola_apoio_registros').insert({apoiador_id:S.apoio,tipo:'relatorio',titulo:'Relatório enviado',data:hoje()<mais(fim,120)?hoje():fim,mes:m,autor:autor()}),'Marcado como enviado'))recarregar();};
window.plRelatorio=function(ini,fim){
  var a=S.ap.find(function(x){return x.id===S.apoio;}),r=S.rg.filter(function(x){return x.apoiador_id===a.id&&x.data>=ini&&x.data<=fim&&x.tipo!=='relatorio';}).sort(function(x,y){return x.data<y.data?-1:1;});
  function de(t){return r.filter(function(x){return x.tipo===t;});}
  function lst(t,v){var l=de(t);return l.length?'<ul>'+l.map(function(x){var u=link(x.link);return '<li>'+curta(x.data)+': '+esc(x.titulo)+(x.obs?'. '+esc(x.obs):'')+(u?' <a href="'+esc(u)+'">'+esc(u)+'</a>':'')+'</li>';}).join('')+'</ul>':'<p class="v">'+v+'</p>';}
  var vd={};de('vendas').forEach(function(x){vd[x.titulo]=(vd[x.titulo]||0)+(+x.qtd||0);});
  var ms=[],m=ini.slice(0,7);while(m<=fim.slice(0,7)){ms.push(m);m=maisMes(m+'-01',1).slice(0,7);}
  var prox=S.ev.filter(function(e){return e.tipo==='show'&&e.data>hoje()&&e.status!=='cancelado';}).slice(0,8);
  var fotos=[['acao','Fotos das ativações'],['midia','Matérias em mídias'],['post','Posts em redes sociais'],['feedback','Avaliações e feedbacks']].map(function(k){var f=de(k[0]).filter(function(x){return link(x.foto_url);});return '<h2>'+k[1]+'</h2>'+(f.length?'<div class="g">'+f.map(function(x){return '<figure><img src="'+esc(x.foto_url)+'"><figcaption>'+curta(x.data)+', '+esc(x.titulo)+'</figcaption></figure>';}).join('')+'</div>':'<p class="v">Sem fotos registradas no período.</p>');}).join('');
  var h='<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de ações comerciais - '+esc(a.nome)+'</title><style>body{font:15px/1.55 system-ui,sans-serif;color:#2A1A17;max-width:800px;margin:0 auto;padding:32px}h1{font-size:26px;margin:0 0 4px}h2{font-size:17px;margin:26px 0 6px;color:#7E1E1F}ul{margin:4px 0;padding-left:20px}.v{color:#8a5a00}.g{display:grid;grid-template-columns:1fr 1fr;gap:14px}figure{margin:0;break-inside:avoid}img{width:100%;border-radius:6px}figcaption{font-size:13px}.b{background:#F6E7E5;padding:10px 14px;border-radius:10px;margin-bottom:22px}button{font:inherit;font-weight:700;padding:8px 14px;border:0;border-radius:8px;background:#A82A2A;color:#fff}@media print{.b{display:none}.v{color:#2A1A17}}</style></head><body><div class="b" contenteditable="false">Clique em qualquer texto para completar ou corrigir. <button onclick="print()">Imprimir ou salvar em PDF</button></div><main contenteditable="true"><h1>Relatório de ações comerciais</h1><p>Lola Bar para '+esc(a.nome)+'</p><h2>Informações gerais</h2><ul><li>Número do contrato: <span class="v">preencher</span></li><li>Período: '+curta(ini)+'/'+ini.slice(0,4)+' a '+curta(fim)+'/'+fim.slice(0,4)+'</li><li>Público atendido no período: <span class="v">preencher</span></li></ul><h2>Produtos vendidos</h2>'+(Object.keys(vd).length?'<ul>'+Object.keys(vd).map(function(k){return '<li>'+esc(k)+': '+vd[k].toLocaleString('pt-BR')+' unidades</li>';}).join('')+'</ul>':'<p class="v">Nenhuma venda registrada no período.</p>')+'<p>Divulgação no cardápio: <span class="v">preencher</span></p><h2>Ativações de marca</h2>'+lst('acao','Nenhuma ação registrada no período.')+'<h2>Matérias em mídias</h2>'+lst('midia','Nenhuma matéria registrada no período.')+'<h2>Redes sociais</h2><ul>'+ms.map(function(q){return '<li>'+mesNome(q)+': '+pl(de('post').filter(function(x){return x.mes===q;}).length,'post','posts')+'</li>';}).join('')+'</ul>'+lst('post','')+'<h2>Avaliações e feedbacks</h2>'+lst('feedback','Nenhuma avaliação registrada no período.')+'<h2>Próximos passos</h2>'+(prox.length?'<ul>'+prox.map(function(e){return '<li>'+curta(e.data)+': '+esc(e.nome)+'</li>';}).join('')+'</ul>':'<p class="v">Preencher as ações previstas.</p>')+fotos+'</main></body></html>';
  var w=window.open('','_blank');if(!w){toast('O navegador bloqueou a janela. Libere os pop-ups do portal.');return;}
  w.document.write(h);w.document.close();
};

/* ===================== LIGAÇÃO COM O APP ===================== */
var TELAS={eventos:verEventos,agenda:verAgenda,pautas:verPautas,apoio:verApoio};
window.PLANEJAMENTO={
  tem:function(v){return !!TELAS[v];},
  tela:function(v,f){TELAS[v]=f;},
  h:{S:S,iso:iso,hoje:hoje,mais:mais,falta:falta,curta:curta,comDia:comDia,quando:quando,ic:ic,val:val,jsn:jsn,pl:pl,link:link,autor:autor,campo:campo,opcoes:opcoes,abrir:abrir,gravar:gravar,ler:ler,topo:topo,vazio:vazio,chips:chips,recarregar:recarregar,carregar:carregar,pautasDe:pautasDe,naMesa:naMesa,subirFoto:subirFoto,extras:[]},
  botoes:function(){return [['assuntos','ph-path','Assuntos','#7E1E1F'],['pautas','ph-users-three','Reuniões','#2C5AA0'],['agenda','ph-calendar-dots','Agenda','#9A6B1E'],['eventos','ph-confetti','Eventos','#A82A2A'],['apoio','ph-handshake','Apoiadores','#1F6B40']].filter(function(b){return TELAS[b[0]];}).map(function(b){return {v:b[0],ic:b[1],lb:b[2],cor:b[3]};});},
  render:function(box){
    document.getElementById('count').textContent='';
    if(!S.ok){box.innerHTML='<div class="empty">Carregando…</div>';carregar().then(function(){if(TELAS[VIEW])render();});return;}
    var ant=document.getElementById('plNova'),foco=ant&&document.activeElement===ant;
    TELAS[VIEW](box);
    if(S.falta&&VIEW!=='eventos')box.insertAdjacentHTML('afterbegin','<div class="pl-aviso">'+ic('ph-warning-circle')+'<span>As tabelas novas ainda não foram criadas no banco. Dá para ver a tela, mas nada é salvo.</span></div>');
    if(S.erro)box.insertAdjacentHTML('afterbegin','<div class="pl-aviso ruim">'+ic('ph-warning-circle')+'<span>Parte das informações não carregou: '+esc(S.erro)+'</span></div>');
    if(foco){var i=document.getElementById('plNova');if(i)i.focus();}
  }
};
var css=document.createElement('style');css.textContent=`
body.mode-plan .unibar,body.mode-plan .filters,body.mode-plan #quickBox,body.mode-plan #count{display:none!important}
body.mode-plan #lista{max-width:980px;margin:0 auto}
.pl-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:10px 0 14px}
.pl-top h2{font-family:'Fraunces',serif;font-weight:600;font-size:1.45rem;color:var(--vinho-deep);line-height:1.15}
.pl-top p{color:var(--body);font-size:.88rem;margin-top:3px}.pl-top a{text-decoration:none}
.pl-filtros{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.pl-filtros select,.pl-form select,.pl-form input:not([type=checkbox]),.pl-form textarea,.pl-nova input{font:inherit;font-size:.88rem;color:var(--ink);background:#fff;border:1.5px solid var(--border);border-radius:10px;padding:9px 11px;min-width:0}
.pl-chips{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:12px}.pl-filtros .pl-chips{margin:0}
.pl-chip{font:inherit;font-size:.82rem;font-weight:600;background:#fff;color:var(--body);border:1.5px solid var(--border);border-radius:11px;padding:8px 12px;cursor:pointer}
.pl-chip.on{border-color:var(--c,var(--vinho));color:var(--c,var(--vinho));background:#fff;box-shadow:inset 0 0 0 1px var(--c,var(--vinho))}
.pl-chip i{color:inherit}.pl-chip b{background:var(--vinho);color:#fff;border-radius:9px;padding:1px 6px;font-size:.72rem;margin-left:3px}.pl-chip small{font-weight:500}
.pl-mes{font-family:'Fraunces',serif;font-weight:600;font-size:1.05rem;color:var(--ink);margin:20px 0 8px}.pl-mes.tarde{color:#A82A2A}
.pl-lista{background:#fff;border:1px solid var(--border);border-radius:16px;overflow:hidden}
.pl-ev,.pl-ag,.pl-reg{display:flex;align-items:center;gap:14px;width:100%;text-align:left;font:inherit;color:var(--ink);background:#fff;border:0;border-top:1px solid #F3ECE4;padding:12px 14px}
button.pl-ev,button.pl-ag,button.pl-reg{cursor:pointer}.pl-lista>:first-child{border-top:0}
button.pl-ev:hover,button.pl-ag:hover,button.pl-reg:hover{background:#FCF9F5}
.pl-ev:focus-visible,.pl-ag:focus-visible,.pl-reg:focus-visible,.pl-chip:focus-visible{outline:2px solid var(--vinho);outline-offset:-2px}
.pl-data{width:44px;flex-shrink:0;text-align:center;font-size:.78rem;color:var(--body)}.pl-data b{display:block;font-family:'Fraunces',serif;font-weight:600;font-size:1.5rem;line-height:1.05;color:var(--vinho)}
.pl-mio{flex:1;min-width:0}.pl-mio strong{display:block;font-size:.95rem;font-weight:700;overflow-wrap:anywhere}.pl-det{display:block;font-size:.82rem;color:var(--body);margin-top:2px}
.pl-fim{text-align:right;flex-shrink:0}.pl-fim small,.pl-ag small{display:block;font-size:.76rem;color:var(--body);margin-top:4px;white-space:nowrap}
.pl-selo{display:inline-block;font-size:.76rem;font-weight:700;border-radius:8px;padding:4px 8px;white-space:nowrap}
.pl-alertas{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.pl-alertas em{font-style:normal;font-size:.76rem;font-weight:700;color:#8A4B00;background:#FDF0DC;border-radius:7px;padding:3px 7px}
.pl-ag>i{font-size:1.25rem;color:var(--c);flex-shrink:0}.pl-agd{width:104px;flex-shrink:0;font-size:.82rem;font-weight:600;color:var(--body)}.pl-ag small{margin:0;flex-shrink:0}.pl-ag.tarde .pl-agd,.pl-ag.tarde small{color:#A82A2A}
.pl-aviso,.pl-goog{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#FDF0DC;color:#6B3D00;border-radius:12px;padding:11px 13px;font-size:.86rem;margin-bottom:12px}
.pl-aviso span,.pl-goog span{flex:1 1 220px}.pl-aviso i,.pl-goog i{font-size:1.2rem}.pl-aviso.ruim{background:#F9E1DE;color:#7E1E1F}.pl-aviso.calmo,.pl-goog{background:#F3ECE4;color:var(--body)}.pl-goog.on{background:#E6F3EA;color:#1F6B40}
.pl-aviso button,.pl-aviso a,.pl-goog button,.pl-meta button,.pl-trat button{font:inherit;font-size:.82rem;font-weight:700;color:var(--vinho-deep);background:#fff;border:0;border-radius:9px;padding:7px 11px;cursor:pointer;text-decoration:none}
.pl-vazio{padding:22px 14px;text-align:center;color:var(--body);font-size:.9rem}
.pl-caixa{background:#fff;border:1px solid var(--border);border-radius:16px;padding:16px}
.pl-reu{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}.pl-reu strong{font-size:1rem}
.pl-nova{display:flex;gap:8px;margin-bottom:12px}.pl-nova input{flex:1;font-size:1rem;background:var(--cream)}.pl-nova .btn{width:auto;white-space:nowrap}
.pl-pauta{display:flex;align-items:flex-start;gap:11px;padding:11px 0;border-top:1px solid #F3ECE4}.pl-pauta input{width:19px;height:19px;margin-top:2px;accent-color:var(--vinho);flex-shrink:0}.pl-pauta label{flex:1;min-width:0;overflow-wrap:anywhere;font-size:.93rem}.pl-pauta small{display:block;color:var(--body);font-size:.78rem;margin-top:2px}
.pl-pauta button,.pl-prep button,.pl-seta{background:none;border:0;color:var(--body);cursor:pointer;padding:6px;font-size:1rem;min-width:32px;min-height:32px}
.pl-inicio{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:18px}.pl-inicio span{font-size:.82rem;color:var(--body);flex:1 1 200px}
.pl-sub{font-size:.82rem;font-weight:700;color:var(--vinho-deep);margin:10px 0 6px}
.pl-ul{list-style:none}.pl-ul li{font-size:.88rem;padding:6px 0;border-top:1px solid #F3ECE4;overflow-wrap:anywhere}.pl-ul li:first-child{border-top:0}.pl-ul li span{color:var(--body);font-size:.82rem;margin-left:4px}.pl-ul li i{color:var(--body)}.pl-trat button{padding:3px 8px;background:var(--vinho-pale)}
.pl-dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:.88rem}.pl-dl dt{color:var(--body)}.pl-dl dd{font-weight:600;overflow-wrap:anywhere}
.pl-campo{display:block;margin-bottom:12px;min-width:0}.pl-campo>span{display:block;font-size:.82rem;font-weight:700;color:var(--body);margin-bottom:4px}.pl-campo>*:not(span){width:100%}.pl-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pl-prep{display:grid;grid-template-columns:20px 1fr 58px auto 32px;gap:6px 8px;align-items:center;font-size:.8rem;color:var(--body);padding:9px 0;border-top:1px solid #F3ECE4}.pl-prep input[type=checkbox]{width:18px;height:18px;accent-color:var(--vinho)}.pl-prep select{grid-column:2/5;grid-row:2}.pl-prep button{grid-column:5;grid-row:1}
.pl-metas{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px}.pl-meta{display:flex;align-items:center;gap:10px;background:#FDF0DC;color:#6B3D00;border-radius:12px;padding:12px}.pl-meta.ok{background:#E6F3EA;color:#1F6B40}.pl-meta>i{font-size:1.5rem}.pl-meta div{flex:1;min-width:0}.pl-meta strong{display:block;font-size:.9rem}.pl-meta span{font-size:.8rem}
.pl-regs{margin-top:12px}.pl-reg{padding:10px 0}.pl-reg img,.pl-semfoto{width:52px;height:52px;border-radius:10px;object-fit:cover;flex-shrink:0;background:#F3ECE4;display:flex;align-items:center;justify-content:center;font-size:1.4rem;color:var(--body)}
.pl-foto{width:100%;border-radius:12px;margin-bottom:12px}.pl-comb{margin-top:14px;font-size:.88rem;color:var(--body)}.pl-comb summary{cursor:pointer;font-weight:700}.pl-comb div{white-space:pre-wrap;padding:10px 0;line-height:1.55}
.pl-mais{margin-top:14px}
@media(max-width:560px){.pl-ev{flex-wrap:wrap;gap:8px 12px}.pl-fim{width:100%;padding-left:56px;text-align:left;display:flex;gap:10px;align-items:center}.pl-fim small{margin:0}.pl-ag{flex-wrap:wrap;gap:4px 10px}.pl-agd{width:auto;flex:1}.pl-ag .pl-mio{order:3;flex-basis:100%}.pl-ag>i{order:-1}.pl-filtros select{flex:1 1 140px}.pl-nova{flex-wrap:wrap}.pl-nova input{flex-basis:100%}.pl-nova .btn{width:100%}}
`;document.head.appendChild(css);
window.PLANEJAMENTO.pronto=function(){
/* o app já pode ter desenhado a barra antes deste arquivo chegar */
try{renderFreqBar();}catch(e){}
try{var pv=new URLSearchParams(location.search).get('view');if(TELAS[pv])setView(pv);}catch(e){}
};
})();
