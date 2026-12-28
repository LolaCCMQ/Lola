/* Reuniões e Tarefas · período de teste da versão nova (28/12/2026).
   Carregado no <head> das duas páginas. Na atual (index.html) oferece a nova; na nova (index-teste.html) mostra o guia,
   recebe sugestões e deixa voltar. A escolha vale só para aquele aparelho. As duas usam os mesmos dados.
   Fim do teste: a nova vira index.html, este arquivo e as duas tags saem. */
(function(){
'use strict';
var K='lola_reunioes_versao',nova=/index-teste\.html$/.test(location.pathname);
function ler(){try{return localStorage.getItem(K);}catch(e){return null;}}
function por(v){try{localStorage.setItem(K,v);}catch(e){}}
/* o portal manda ?v= e &t= só contra cache; sem eles a nova abre direto nos Assuntos */
function busca(){var p=new URLSearchParams(location.search);['v','t'].forEach(function(k){p.delete(k);});var s=p.toString();return s?'?'+s:'';}
function ir(v,troca){por(v);var u=(v==='nova'?'/reunioes/index-teste.html':'/reunioes/')+busca()+location.hash;if(troca)location.replace(u);else location.href=u;}
if(!nova&&ler()==='nova'){ir('nova',true);return;}
var CSS='.vs-bar{background:#2A1A17;color:#fff;font:600 13px/1.45 Manrope,system-ui,sans-serif;padding:8px 14px;display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap}.vs-bar span{flex:1 1 220px}.vs-bar button{font:inherit;font-weight:700;border:1px solid #ffffff59;background:transparent;color:#fff;border-radius:9px;padding:0 13px;min-height:38px;cursor:pointer;width:auto}.vs-bar button.p{background:#fff;color:#7E1E1F;border-color:#fff}.vs-ov{position:fixed;inset:0;background:#2a1a1780;z-index:9998;display:flex;justify-content:flex-end}.vs-g{background:#FBF7F1;color:#2A1A17;width:min(560px,100%);height:100%;overflow:auto;padding:20px 20px 40px;font:400 15px/1.55 Manrope,system-ui,sans-serif}.vs-g h2{font:600 24px/1.2 Fraunces,Georgia,serif;color:#7E1E1F;margin:0 0 6px}.vs-g h3{font:700 15.5px/1.4 Manrope,system-ui,sans-serif;margin:0 0 4px;color:#2A1A17}.vs-g p{margin:0 0 8px;color:#5A463E}.vs-g .c{background:#fff;border:1px solid #ECE3D9;border-radius:14px;padding:14px;margin-top:12px}.vs-g .c p:last-child{margin:0}.vs-g .t{color:#2A1A17}.vs-g button{font:700 14px/1.4 Manrope,system-ui,sans-serif;border:0;border-radius:11px;min-height:44px;padding:0 16px;cursor:pointer;background:#A82A2A;color:#fff;width:auto}.vs-g button.s{background:#fff;color:#7E1E1F;border:1px solid #ECE3D9}.vs-g .a{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.vs-bar button:focus-visible,.vs-g button:focus-visible{outline:2px solid #E0A81E;outline-offset:2px}@media print{.vs-bar{display:none}}';
var PASSOS=[
 ['assuntos','1. Assuntos','Cada assunto é um só e passa pelos setores. Tem um responsável principal e os envolvidos marcados. Em cada etapa aparece de quem é a vez.','Crie um assunto real, escolha o responsável, ponha duas etapas em setores diferentes e toque em Feito na primeira. A segunda deve ficar na vez do outro setor.'],
 ['assuntos','2. Minha fila','É o que está na sua vez agora, o que já pode ser encerrado e o que está parado. Tarefas antigas aparecem aqui também.','Veja se a sua fila faz sentido. Troque a pessoa no topo para ver a de outra.'],
 ['pautas','3. Reuniões','Qualquer pessoa deixa uma pauta, a qualquer dia. No dia, "Começar a reunião" confere os combinados anteriores, passa pelas pautas e gera a ata.','Deixem três pautas de pessoas diferentes e façam uma reunião curta por ali, até gerar a ata.'],
 ['agenda','4. Agenda','Eventos, datas comemorativas, prazos, reuniões e tarefas numa linha só. A Agenda do Google ainda não está ligada.','Cadastre uma data comemorativa com os preparos e veja se os prazos aparecem nos dias certos.'],
 ['eventos','5. Eventos','Os próximos eventos com menu, equipe e horários, para todo mundo consultar. Quem edita continua sendo a tela de Eventos.','Abra um evento e veja se falta alguma informação que o seu setor precisa.'],
 ['apoio','6. Apoiadores','Registro mensal de redes sociais, ações, vendas e avaliações para a Heineken. O relatório se monta sozinho com esses registros.','Registre um post ou uma ação deste mês e toque em Montar relatório.']];
function fecha(){var o=document.querySelector('.vs-ov');if(o)o.remove();var b=document.getElementById('vsGuia');if(b)b.focus();}
function tela(v){fecha();try{setView(v);scrollTo(0,0);}catch(e){}}
function sugerir(){tela('pautas');setTimeout(function(){var c=document.getElementById('plNova');if(!c)return;c.value='Versão nova: ';c.dispatchEvent(new Event('input',{bubbles:true}));c.focus();c.scrollIntoView({block:'center'});},350);}
function guia(){
  if(document.querySelector('.vs-ov'))return;
  var o=document.createElement('div');o.className='vs-ov';
  o.innerHTML='<div class="vs-g" role="dialog" aria-modal="true" aria-label="Como funciona a versão nova"><h2>Como funciona</h2><p>Os dados são os de verdade: assuntos e tarefas criados aqui aparecem também na versão atual. Etapas, pautas, agenda e apoiadores só aparecem nesta.</p>'
    +PASSOS.map(function(p){return '<div class="c"><h3>'+p[1]+'</h3><p>'+p[2]+'</p><p class="t"><b>Para testar:</b> '+p[3]+'</p><div class="a" style="margin-top:10px"><button class="s" data-t="'+p[0]+'">Abrir</button></div></div>';}).join('')
    +'<div class="c"><h3>Achou algo estranho ou teve uma ideia?</h3><p>Deixe como pauta, começando com "Versão nova". Assim tudo chega junto na próxima reunião.</p></div><div class="a"><button data-s="1">Deixar sugestão</button><button class="s" data-f="1">Fechar</button></div></div>';
  o.onclick=function(e){var b=e.target.closest('button');if(e.target===o||(b&&b.dataset.f))fecha();else if(b&&b.dataset.t)tela(b.dataset.t);else if(b&&b.dataset.s){sugerir();}};
  o.onkeydown=function(e){if(e.key==='Escape')fecha();};
  document.body.appendChild(o);o.querySelector('button').focus({preventScroll:true});
}
document.addEventListener('DOMContentLoaded',function(){
  var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  var b=document.createElement('div');b.className='vs-bar';
  b.innerHTML=nova?'<span>Versão nova, em teste. O que você lançar aqui vale de verdade.</span><button class="p" id="vsGuia">Como funciona</button><button id="vsSug">Deixar sugestão</button><button id="vsTroca">Voltar para a atual</button>'
    :'<span>A versão nova de Reuniões e Tarefas está pronta para teste.</span><button class="p" id="vsTroca">Experimentar</button>';
  document.body.insertBefore(b,document.body.firstChild);
  document.getElementById('vsTroca').onclick=function(){ir(nova?'atual':'nova');};
  if(nova){por('nova');document.getElementById('vsGuia').onclick=guia;document.getElementById('vsSug').onclick=sugerir;
    try{if(!localStorage.getItem(K+'_guia')){localStorage.setItem(K+'_guia','1');if(!location.search)setTimeout(guia,600);}}catch(e){}}
});
})();
