/* =====================================================================
   Lola · paginação automática do Supabase  (15/12/2026)
   ---------------------------------------------------------------------
   O Supabase devolve no MÁXIMO 1000 linhas por pedido e corta o resto
   SEM AVISAR (foi assim que sumiu o VT do relatório e que as notas
   voltavam pra Entrada de Notas). Este arquivo intercepta toda leitura
   feita pelo navegador (GET em /rest/v1/ e as RPCs de leitura da lista
   abaixo) e, quando a resposta vem cheia, busca as páginas seguintes
   sozinho e devolve tudo junto — a página nem percebe.

   REGRA: toda página do portal que fala com o Supabase tem que carregar
   este arquivo como PRIMEIRO script do <head>, antes do supabase-js:
     <script src="/_comum/supa-paginacao.js"></script>
   (fora do equipelola.net: https://equipelola.net/_comum/supa-paginacao.js)

   - Respeita limit= explícito (limit=20000 traz até 20000, em páginas).
   - Não mexe em escrita (POST/PATCH/DELETE), em .single(), em Range nem
     em RPC que não esteja na lista RPC_LEITURA (RPC que grava não pode
     rodar duas vezes).
   - Se a paginação falhar, devolve a resposta original (nunca quebra).
   ===================================================================== */
(function () {
  if (window.__lolaPag) return;
  var orig = window.fetch;
  if (!orig) return;
  window.__lolaPag = '2026-12-15';

  var MAX_PAGINAS = 100; // teto de segurança: 100 mil linhas por consulta
  // RPCs que só LEEM (pode repetir com offset sem efeito colateral)
  var RPC_LEITURA = {
    ccmq_notas_estoque: 1, compras_cmv: 1, compras_cmv_detalhe: 1, compras_cat_lista: 1,
    central_compras_insumo: 1, central_fechamento: 1, central_receita_itens: 1,
    central_insumos_usados: 1, central_ultimo_fornecedor: 1, central_sugere_insumo: 1,
    ccmq_sugere_item: 1, insumo_cozinha_uso: 1, en_pendencias_notas: 1,
    lola_bitbar_produtos_status: 1, lola_bitbar_consumo_insumo: 1,
    lola_sugestao_pedido: 1, lola_tabela_calc: 1,
    fin_lancamentos_list: 1, fin_notas_list: 1, fin_import_list: 1, fin_plano_list: 1,
    rh_func_list: 1, rh_semana_list: 1, rh_semana_itens: 1,
    notas_sem_itens: 1, notas_para_resgatar: 1, notas_para_manifestar: 1,
    portal_admin_list_users: 1
  };

  function hget(h, name) {
    if (!h) return null;
    if (typeof h.get === 'function') return h.get(name);
    name = name.toLowerCase();
    for (var k in h) if (Object.prototype.hasOwnProperty.call(h, k) && k.toLowerCase() === name) return h[k];
    return null;
  }

  function plano(input, init) {
    var url = typeof input === 'string' ? input : (input && input.href && !input.method ? input.href : null);
    if (!url || url.indexOf('/rest/v1/') < 0) return null;
    var method = String((init && init.method) || 'GET').toUpperCase();
    var m = url.match(/\/rest\/v1\/rpc\/([^?\/#]+)/);
    if (method === 'POST') { if (!m || !RPC_LEITURA[m[1]]) return null; }
    else if (method !== 'GET') return null;
    var h = init && init.headers;
    if (hget(h, 'Range')) return null;
    var acc = String(hget(h, 'Accept') || '');
    if (/vnd\.pgrst\.object|text\/csv|geo\+json|vnd\.pgrst\.plan/i.test(acc)) return null;
    var q = url.indexOf('?') >= 0 ? url.slice(url.indexOf('?') + 1) : '';
    var lim = (q.match(/(?:^|&)limit=(\d+)/) || [])[1];
    var off = (q.match(/(?:^|&)offset=(\d+)/) || [])[1];
    return {
      url: url,
      base: url.split('?')[0],
      params: q ? q.split('&').filter(function (p) { return p && !/^(limit|offset)=/.test(p); }) : [],
      L: lim ? parseInt(lim, 10) : Infinity,
      O: off ? parseInt(off, 10) : 0,
      temOrdem: !!m || /(?:^|&)order=/.test(q)
    };
  }

  function urlPagina(p, off, lim, ordemId) {
    var ps = p.params.slice();
    if (ordemId) ps.push('order=id.asc');
    ps.push('limit=' + lim, 'offset=' + off);
    return p.base + '?' + ps.join('&');
  }

  async function juntar(p, init, inicio, jaTem, PG, ordemId) {
    var out = jaTem.slice(), off = inicio;
    for (var i = 0; i < MAX_PAGINAS; i++) {
      var quer = Math.min(PG, p.L - out.length);
      if (quer <= 0) break;
      var r = await orig.call(window, urlPagina(p, off, quer, ordemId), init);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var pg = await r.json();
      if (!Array.isArray(pg)) throw new Error('resposta não é lista');
      out = out.concat(pg); off += pg.length;
      if (pg.length < quer) break;
    }
    return out;
  }

  async function paginar(p, input, init) {
    var res = await orig.call(window, input, init);
    try {
      if (!res.ok) return res;
      var ct = res.headers.get('content-type') || '';
      if (ct.indexOf('json') < 0) return res;
      var arr = await res.clone().json();
      if (!Array.isArray(arr) || arr.length < 1000 || arr.length >= p.L) return res;
      var PG = arr.length, tudo;
      if (p.temOrdem) {
        tudo = await juntar(p, init, p.O + arr.length, arr, PG, false);
      } else {
        // sem order= a paginação pode repetir/pular linhas: tenta ordenar por id
        try { tudo = await juntar(p, init, p.O, [], PG, true); }
        catch (e) { tudo = await juntar(p, init, p.O + arr.length, arr, PG, false); }
      }
      var h = new Headers(res.headers);
      h.delete('content-length'); h.delete('content-encoding');
      var cr = h.get('content-range');
      if (cr) {
        var tot = cr.split('/')[1] || '*';
        h.set('content-range', tudo.length ? (p.O + '-' + (p.O + tudo.length - 1) + '/' + tot) : ('*/' + tot));
      }
      if (tudo.length > arr.length) console.info('[Lola] paginação: ' + p.base.split('/rest/v1/')[1] + ' → ' + tudo.length + ' linhas');
      return new Response(JSON.stringify(tudo), { status: res.status, statusText: res.statusText, headers: h });
    } catch (e) {
      console.warn('[Lola] paginação falhou, usando resposta original', e);
      return res;
    }
  }

  window.fetch = function (input, init) {
    var p = null;
    try { p = plano(input, init); } catch (e) { p = null; }
    if (!p) return orig.apply(window, arguments);
    return paginar(p, input, init);
  };
})();
