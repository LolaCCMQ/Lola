/* Planilha METAS -> Portal Lola, sem depender do Claude nem de confirmação (28/12/2026).
   Fica em Extensões > Apps Script, DENTRO da planilha METAS do ano. Rodar "instalar" uma vez e autorizar.
   Grava em lola_config, chave metas_dias:AAAA-MM, o mesmo formato de _comum/scripts/metas_sync.py.
   Usa a chave pública do portal (a mesma das telas). Se um dia a gravação pública de lola_config for fechada,
   trocar por uma função própria no banco. */
const SB = 'https://mvjbsdpfjhywhaonvpfl.supabase.co/rest/v1/lola_config';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im12amJzZHBmamh5d2hhb252cGZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MDk2OTAsImV4cCI6MjA5NTM4NTY5MH0.i_3sqgQa6umsIYBmAwWz_NP6nYuT3GfIZid24zHXSEI';
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

function instalar() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sincronizar').timeBased().everyHours(1).create();
  sincronizar();
}
function sincronizar() {
  const ss = SpreadsheetApp.getActive(), h = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd').split('-').map(Number);
  const anoPlan = Number((ss.getName().match(/20\d\d/) || [h[0]])[0]);
  const meses = [[h[0], h[1]]];
  if (h[2] <= 5) meses.push(h[1] === 1 ? [h[0] - 1, 12] : [h[0], h[1] - 1]);
  meses.filter(m => m[0] === anoPlan).forEach(m => {
    const aba = ss.getSheetByName(MESES[m[1] - 1]);
    if (!aba) return;
    const dias = lerDias(aba.getRange('A1:L60').getDisplayValues(), m[0], m[1]);
    if (Object.keys(dias.dias).length) gravar('metas_dias:' + m[0] + '-' + String(m[1]).padStart(2, '0'), JSON.stringify(dias));
  });
}
function gravar(key, value) {
  const cab = {apikey: KEY, Authorization: 'Bearer ' + KEY, Prefer: 'return=representation'};
  const pede = (url, method, corpo) => UrlFetchApp.fetch(url, {method: method, headers: cab, contentType: 'application/json', payload: JSON.stringify(corpo)});
  const r = JSON.parse(pede(SB + '?key=eq.' + encodeURIComponent(key), 'patch', {value: value}).getContentText());
  if (!r.length) pede(SB, 'post', {key: key, value: value});
}
function soValor(s) { return /^-?\s*(R\$)?\s*-?[\d.,]*\d[\d.,]*$/.test(String(s || '').trim()); }
function dinheiro(s) {
  s = String(s || '').trim(); let t = s.replace(/[^0-9.,]/g, ''); if (!t) return null;
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const v = parseFloat(t); return isNaN(v) ? null : (/^-|-\s*R\$/.test(s) ? -v : v);
}
function lerDias(linhas, ano, mes) {
  const ini = linhas.findIndex(l => ['dia', 'executado', 'meta'].every(t => l.some(c => String(c).trim().toLowerCase() === t)));
  const res = {lidoEm: new Date().toISOString().slice(0, 19) + '+00:00', dup: [], dias: {}};
  if (ini < 0) return res;
  const cab = linhas[ini].map(c => String(c).trim().toLowerCase()), col = t => cab.indexOf(t);
  const ultimo = new Date(ano, mes, 0).getDate();
  linhas.slice(ini + 1).forEach(l => {
    const m = String(l[col('dia')] || '').trim().match(/(\d{1,2})\s*\.?$/), n = m ? Number(m[1]) : 0;
    if (n < 1 || n > ultimo) return;
    const iso = ano + '-' + String(mes).padStart(2, '0') + '-' + String(n).padStart(2, '0'), v = t => col(t) < 0 ? '' : String(l[col(t)] || '').trim();
    if (res.dias[iso] && res.dup.indexOf(n) < 0) res.dup.push(n);
    const d = {exec: dinheiro(v('executado')) || null, meta: dinheiro(v('meta')) || 0};
    let nome = v('eventos'), val = v('valor do evento');
    if (soValor(nome) && !soValor(val)) { const x = nome; nome = val; val = x; }
    if (nome) d.evento = nome;
    if (soValor(val) && dinheiro(val)) d.valor_evento = dinheiro(val);
    if (soValor(v('pax')) && dinheiro(v('pax'))) d.pax = Math.round(dinheiro(v('pax')));
    res.dias[iso] = d;
  });
  return res;
}
