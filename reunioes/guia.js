/* Reuniões e Tarefas · guia "Como funciona" (botão no topo). Abre sozinho uma vez por aparelho. */
(function(){
'use strict';
var CSS='.vs-ov{position:fixed;inset:0;background:#2a1a1780;z-index:9998;display:flex;justify-content:flex-end}.vs-g{background:#FBF7F1;color:#2A1A17;width:min(560px,100%);height:100%;overflow:auto;padding:20px 20px 40px;font:400 15px/1.55 Manrope,system-ui,sans-serif}.vs-g h2{font:600 24px/1.2 Fraunces,Georgia,serif;color:#7E1E1F;margin:0 0 6px}.vs-g h3{font:700 15.5px/1.4 Manrope,system-ui,sans-serif;margin:0 0 4px;color:#2A1A17}.vs-g p{margin:0 0 8px;color:#5A463E}.vs-g .c{background:#fff;border:1px solid #ECE3D9;border-radius:14px;padding:14px;margin-top:12px}.vs-g .c p:last-child{margin:0}.vs-g .t{color:#2A1A17}.vs-g button{font:700 14px/1.4 Manrope,system-ui,sans-serif;border:0;border-radius:11px;min-height:44px;padding:0 16px;cursor:pointer;background:#A82A2A;color:#fff;width:auto}.vs-g button.s{background:#fff;color:#7E1E1F;border:1px solid #ECE3D9}.vs-g .a{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.vs-g button:focus-visible{outline:2px solid #E0A81E;outline-offset:2px}.hdr-ajuda{display:inline-flex;align-items:center;gap:6px;font:700 13px/1 Manrope,system-ui,sans-serif;color:#7E1E1F;background:#fff;border:1px solid #ECE3D9;border-radius:12px;min-height:40px;padding:0 13px;cursor:pointer;width:auto;flex:none}.hdr-ajuda i{font-size:1.15rem}@media(max-width:560px){.hdr-ajuda{padding:0 11px}.hdr-ajuda span{display:none}}';
var PASSOS=[
 ['pautas','1. Antes da reunião','Em Reuniões e atas, qualquer pessoa deixa um assunto a qualquer dia. Ele fica guardado para a próxima reunião.','Cada líder deixa um assunto em Líderes CCMQ.'],
 ['pautas','2. Na reunião','Uma pessoa toca em "Começar a reunião" e escreve a ata. Primeiro vêm as fichas que ficaram abertas da última, depois os assuntos de hoje. Em cada um: do que se trata, o que foi decidido, o que fazer, quem e até quando. Digite @ e o nome: o primeiro citado vira o responsável, os outros participam.','Abra um assunto, preencha e toque em "Próximo assunto". Surgiu outro na hora? Escreva no fim da lista.'],
 ['pautas','3. Ao encerrar','A ata fica pronta com tudo, para imprimir ou mandar no WhatsApp. Cada assunto ganha a sua própria ficha.','Toque em "Encerrar e gerar a ata" e abra uma das fichas a partir dela.'],
 ['assuntos','4. Durante a semana','Cada pessoa abre a sua fila em Fichas, marca o que fez, comenta e põe foto. Se precisar de outro setor, pede dali mesmo.','Marque algo como feito e veja a vez passar para o próximo setor.'],
 ['pautas','5. Na reunião seguinte','As fichas abertas voltam sozinhas no começo da ata. O assunto só some quando for resolvido.','Toque em "Começar a reunião" e veja as fichas da anterior no topo.']];
function fecha(){var o=document.querySelector('.vs-ov');if(o)o.remove();var b=document.getElementById('vsGuia');if(b)b.focus();}
function tela(v){fecha();try{setView(v);scrollTo(0,0);}catch(e){}}
function sugerir(){tela('pautas');setTimeout(function(){var c=document.getElementById('plNova');if(!c)return;c.value='Sugestão para o portal: ';c.dispatchEvent(new Event('input',{bubbles:true}));c.focus();c.scrollIntoView({block:'center'});},350);}
function guia(){
  if(document.querySelector('.vs-ov'))return;
  var o=document.createElement('div');o.className='vs-ov';
  o.innerHTML='<div class="vs-g" role="dialog" aria-modal="true" aria-label="Como funciona"><h2>Como funciona</h2><p>A <b>ata</b> é a reunião inteira. A <b>ficha</b> é um assunto só, com a história dele do começo ao fim.</p>'
    +PASSOS.map(function(p){return '<div class="c"><h3>'+p[1]+'</h3><p>'+p[2]+'</p><p class="t"><b>Na prática:</b> '+p[3]+'</p><div class="a" style="margin-top:10px"><button class="s" data-t="'+p[0]+'">Abrir</button></div></div>';}).join('')
    +'<div class="c"><h3>Achou algo estranho ou teve uma ideia?</h3><p>Deixe como assunto. Assim tudo chega junto na próxima reunião.</p></div><div class="a"><button data-s="1">Deixar sugestão</button><button class="s" data-f="1">Fechar</button></div></div>';
  o.onclick=function(e){var b=e.target.closest('button');if(e.target===o||(b&&b.dataset.f))fecha();else if(b&&b.dataset.t)tela(b.dataset.t);else if(b&&b.dataset.s){sugerir();}};
  o.onkeydown=function(e){if(e.key==='Escape')fecha();};
  document.body.appendChild(o);o.querySelector('button').focus({preventScroll:true});
}
var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
document.addEventListener('DOMContentLoaded',function(){
  document.getElementById('vsGuia').onclick=guia;
  var p=new URLSearchParams(location.search);['v','t'].forEach(function(k){p.delete(k);});
  try{var K='lola_reunioes_versao_guia2';if(!localStorage.getItem(K)&&!p.toString()){localStorage.setItem(K,'1');setTimeout(guia,600);}}catch(e){}
});
})();
