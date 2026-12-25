/*
 * Preços de mercado no orçamento: atualização automática, escolha entre mercado e valor próprio,
 * cidade e conferência dos produtos. A consulta e a média ficam em precos.js.
 */
(function (raiz) {
  'use strict';
  raiz.Mercado = { instalar };

  function instalar(c) {
    const { $, esc, moeda, n2, paraCampo, numero, nomeItem, embalagem, avisar, janela, acoes, entradas, salvar, APP } = c;
    const M = Motor, P = Precos;
    const VALIDADE = 15 * 60000; // dentro deste prazo a consulta anterior ainda vale
    const dados = () => c.db.mercado, itemDe = (id) => (dados() && dados().itens[id]) || null;
    /** Média do mercado para o produto. Sem oferta agora, vale o último preço guardado. */
    function valor(p) {
      const it = itemDe(p.id), m = P.media(p, it); if (m) return P.estranho(m, M.precoReferencia(p)) ? null : m;
      return it && it.base && it.base.v ? { valor: it.base.v, lojas: [], velho: true, conferido: !!(p.mercado && p.mercado.conferido) } : null;
    }

    /* ---------- preço de cada item do orçamento ---------- */
    /** i.meu = valor próprio; i.mer = { v, n, ok, velho } do mercado; i.fonte decide qual vira i.preco. */
    function aplicar(i) {
      const m = i.fonte === 'mercado' && i.mer;
      i.preco = m ? m.v : i.meu; i.estimado = m ? false : !!i.meuEstimado; return i;
    }
    function precificar(i, p, antigo, novos) {
      i.fonte = (antigo && antigo.fonte) || (antigo && antigo.precoManual ? 'meu' : c.db.config.fontePreco);
      const guardado = antigo && (antigo.precoManual || !novos);
      i.meu = guardado ? (antigo.meu === undefined ? antigo.preco : antigo.meu) : M.precoReferencia(p);
      i.meuEstimado = guardado ? !!(antigo.meuEstimado === undefined ? antigo.estimado : antigo.meuEstimado) : !!p.estimado;
      i.mer = antigo && !novos && antigo.mer !== undefined ? antigo.mer : retrato(p);
      return aplicar(i);
    }
    const retrato = (p) => { const m = valor(p); return m ? { v: m.valor, n: m.lojas.length, ok: m.conferido, ...(m.velho ? { velho: true } : {}) } : null; };
    /** Traz para o rascunho os preços mais novos do mercado. Orçamento finalizado nunca muda. */
    function renovar(o) {
      if (!o || o.status !== 'rascunho' || !dados()) return false;
      const antes = JSON.stringify(o.itens);
      for (const i of o.itens) { const p = c.db.produtos.find((x) => x.id === i.produtoId); if (!p) continue; if (!i.fonte) precificar(i, p, { ...i }, false); const m = retrato(p); if (m || !i.mer) i.mer = m; aplicar(i); }
      return JSON.stringify(o.itens) !== antes;
    }
    const itemOrc = (id) => c.orc.itens.find((i) => i.produtoId === id);
    acoes.fonte = ({ id, fonte }) => { const i = itemOrc(id); i.fonte = fonte; if (fonte === 'mercado' && !i.mer) avisar('Ainda não há preço de mercado para este produto.'); aplicar(i); c.mudou(); };
    acoes.fonteTodos = ({ fonte }) => { let n = 0; for (const i of c.orc.itens) { i.fonte = fonte; aplicar(i); if (fonte === 'mercado' && !i.mer) n++; } c.mudou(); avisar(fonte === 'meu' ? 'Todos os itens usam os seus valores.' : `Todos usam o preço de mercado${n ? `, menos ${n} sem oferta, que ficam com o seu valor` : ''}.`); };
    /** Valor digitado passa a ser o próprio. */
    const digitou = (i, v) => { i.meu = v; i.meuEstimado = false; i.fonte = 'meu'; i.precoManual = true; aplicar(i); };
    function htmlFonte(i) {
      const id = esc(i.produtoId), b = (f, t, v, extra = '') => `<button type="button" data-acao="fonte" data-id="${id}" data-fonte="${f}" aria-pressed="${(i.fonte || 'meu') === f}" ${extra}>${t}<span>${v}</span></button>`;
      const m = i.mer;
      return `<div class="fonte" role="group" aria-label="Preço de ${esc(i.nome)}">${b('mercado', 'Mercado', m ? moeda(m.v) : 'sem oferta', m ? '' : 'disabled')}${b('meu', 'Meu valor', moeda(i.meu === undefined ? i.preco : i.meu))}</div>
        ${m ? `<small><button type="button" data-acao="verMercado" data-id="${id}">${m.velho ? 'último preço guardado' : `média de ${m.n} ${m.n === 1 ? 'mercado' : 'mercados'}`}${m.ok ? '' : ', conferir'}</button></small>` : `<small><button type="button" data-acao="verMercado" data-id="${id}">${(itemDe(i.produtoId) || { of: [] }).of.some((o) => !o.x) ? 'ver opções no mercado' : 'procurar no mercado'}</button></small>`}`;
    }

    /* ---------- faixa de situação ---------- */
    let andamento = null; // { texto, parte } durante a atualização
    const cidade = () => c.db.config.precosCidade || {};
    const hora = (t) => { const d = new Date(t), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `hoje às ${h}` : `${d.toLocaleDateString('pt-BR')} às ${h}`; };
    const produtosDe = (o) => (o ? o.itens.filter((i) => !i.removido).map((i) => c.db.produtos.find((p) => p.id === i.produtoId)).filter(Boolean) : c.db.produtos);
    const porConferir = (l) => l.filter((p) => !(p.mercado && p.mercado.conferido) && P.media(p, itemDe(p.id)));
    function htmlFaixa(o) {
      const m = dados(), k = cidade(), l = produtosDe(o), conf = porConferir(l), alta = l.map((p) => [p, P.subiu(p, itemDe(p.id))]).filter(([, s]) => s * 100 >= c.db.config.alertaAlta).sort((a, b) => b[1] - a[1]);
      const fora = m ? P.MERCADOS.filter((x) => (m.falhas || {})[x.id] !== undefined) : [];
      return `<div class="faixa-precos"><div class="linha-cidade"><label>Cidade dos preços<input id="pc-cidade" data-campo="precosCidade" data-nome="cidade" value="${esc(k.cidade)}" placeholder="Ex.: Campinas" autocomplete="off"></label><label>Estado<select id="pc-uf" data-campo="precosCidade" data-nome="uf">${Local.UFS.map((u) => `<option${u === (k.uf || 'SP') ? ' selected' : ''}>${u}</option>`).join('')}</select></label><button type="button" data-acao="atualizarPrecos" ${andamento ? 'disabled' : ''}>Atualizar agora</button></div>
        <p id="pc-estado" role="status">${andamento ? esc(andamento) : m ? `Preços de mercado de ${hora(m.em)}${m.cidade ? `, ${esc(m.cidade)}` : ''}. Média do mesmo produto nos mercados que têm em estoque.` : 'Ainda sem preços de mercado neste aparelho.'}</p>
        ${fora.length ? `<p class="dica">Sem resposta: ${fora.map((x) => `${esc(x.nome)}${m.falhas[x.id] === 'fora' ? ' (não atende a cidade)' : ''}`).join(', ')}.</p>` : ''}
        ${alta.length ? `<p class="alerta" style="margin:8px 0 0"><b>Subiram de preço:</b> ${alta.slice(0, 6).map(([p, s]) => `${esc(p.nome)} (+${n2(s * 100, 0)}%)`).join(', ')}.</p>` : ''}
        ${conf.length ? `<p style="margin-top:8px"><button type="button" data-acao="conferirMercado">Conferir ${conf.length} ${conf.length === 1 ? 'produto encontrado' : 'produtos encontrados'}</button></p>` : ''}
        ${o ? '<div class="acoes" style="margin-top:10px"><button type="button" data-acao="fonteTodos" data-fonte="mercado">Usar mercado em todos</button><button type="button" data-acao="fonteTodos" data-fonte="meu">Usar meus valores em todos</button></div>' : ''}</div>`;
    }
    const mostrar = (t) => { andamento = t; const e = $('#pc-estado'); if (e && t) e.textContent = t; };
    entradas.precosCidade = async (el, { nome }) => {
      const k = c.db.config.precosCidade = { ...cidade(), [nome]: el.value.trim() };
      if (!k.cidade) { k.cep = ''; salvar(); return; }
      const pedido = `${k.cidade}|${k.uf}`; mostrar(`Procurando ${k.cidade}…`);
      try {
        const x = await Local.cepDaCidade(k.cidade, k.uf || 'SP', c.rede), agora = cidade(); if (`${agora.cidade}|${agora.uf}` !== pedido) return;
        if (!x) { mostrar(null); avisar(`Não achei ${k.cidade} em ${k.uf}. Confira o nome e o estado.`); c.pedirAtualizacao(); return; }
        c.db.config.precosCidade = { cidade: x.cidade, uf: x.uf, cep: x.cep }; salvar(); mostrar(null); atualizar(true);
      } catch (e) { mostrar(null); avisar('Sem internet para trocar a cidade.'); c.pedirAtualizacao(); }
    };

    /* ---------- atualização ---------- */
    let rodando = false, espera = null, denovo = false;
    /** Chamada ao entrar no orçamento. No celular consulta os mercados; no computador, pede ao robô do GitHub. */
    async function atualizar(forcar) {
      const m = dados(), k = cidade(), velho = !m || Date.now() - m.em > VALIDADE || (m.cep || '') !== (k.cep || '');
      if (rodando) { denovo = denovo || !!forcar; return; } // trocou a cidade no meio: refaz ao terminar
      if (!forcar && !velho) return;
      if (!APP || !APP.buscar) { pedirAoRobo(forcar); return; }
      rodando = true; mostrar('Consultando os mercados…'); c.pedirAtualizacao();
      try {
        const n = await P.atualizar({ produtos: c.db.produtos, antigo: m, cep: k.cep || '', cidade: k.cidade || '', buscar: c.buscarJson, aoAvancar: (x) => mostrar(`Consultando os mercados… ${Math.round(x * 100)}%`) });
        if (n.falhou) avisar('Sem resposta dos mercados. Continuam valendo os últimos preços.'); else { chegaram(n); c.publicarPrecos(n); }
      } catch (e) { avisar('Não foi possível atualizar os preços agora.'); }
      rodando = false; mostrar(null); c.pedirAtualizacao(); repetir();
    }
    const repetir = () => { if (denovo) { denovo = false; atualizar(true); } };
    async function pedirAoRobo(forcar) {
      if (!c.sincLigada()) { if (forcar) avisar('No computador os preços chegam pelo GitHub. Conecte em Ajustes.'); return; }
      rodando = true; mostrar('Pedindo os preços ao robô… leva cerca de um minuto.'); c.pedirAtualizacao();
      const pedido = Date.now();
      try { await c.pedirRobo({ precos: true, forcar: !!forcar }); } catch (e) { rodando = false; mostrar(null); avisar('Sem conexão com o GitHub. Valem os últimos preços.'); c.pedirAtualizacao(); return; }
      let n = 0; clearInterval(espera);
      espera = setInterval(() => {
        const ok = dados() && dados().em > pedido - 1000;
        if (ok || ++n > 20) { clearInterval(espera); rodando = false; mostrar(null); if (!ok) avisar('O robô de preços ainda não respondeu. Valem os últimos preços.'); c.pedirAtualizacao(); repetir(); } else c.sincAgora();
      }, 12000);
    }
    /** Preços novos, daqui ou de outro aparelho. O mais recente vale. */
    function chegaram(n) {
      if (!n || !n.itens || (dados() && dados().em >= n.em)) return;
      c.db.mercado = n; if (location.hash.startsWith('#orcamento-') && renovar(c.orc) && c.orc.numero) c.gravarOrc(c.orc);
      c.gravarLocal(); c.pedirAtualizacao();
    }
    acoes.atualizarPrecos = () => atualizar(true);

    /* ---------- conferência dos produtos ---------- */
    const nomeMercado = (id) => (P.MERCADOS.find((m) => m.id === id) || {}).nome || id, link = (o) => `https://${P.MERCADOS.find((m) => m.id === o.m).host}${o.k}`;
    const grupos = (l) => { const g = new Map(); for (const o of l) { const k = P.chave(o); if (!g.has(k)) g.set(k, []); g.get(k).push(o); } return [...g]; };
    /** Depois de mudar a escolha de um produto, refaz o preço onde ele aparece. */
    function aposEscolha() { if (location.hash.startsWith('#orcamento-') && c.orc) { renovar(c.orc); if (c.orc.numero) c.gravarOrc(c.orc); else salvar(); c.pedirAtualizacao(); } else { salvar(); c.redesenhar(); } }
    acoes.verMercado = ({ id }) => {
      const p = c.db.produtos.find((x) => x.id === id); if (!p) return;
      const it = itemDe(id), of = it ? it.of : [], m = P.media(p, it), v = p.mercado || {}, marcado = (k, l) => (v.conferido ? v.chaves.includes(k) : l.some((o) => o.a && !o.x)), un = embalagem(p) || p.unidade;
      janela({
        titulo: `${nomeItem(p)} no mercado`, botao: 'Confirmar escolha',
        corpo: `<p>${m ? `Média: <b>${moeda(m.valor)}</b> por ${esc(p.unidade)}${embalagem(p) ? ` de ${esc(embalagem(p))}` : ''}, em ${m.lojas.length} ${m.lojas.length === 1 ? 'mercado' : 'mercados'}.` : 'Nenhuma oferta igual em estoque agora.'}</p><p class="dica" style="margin:4px 0 12px">Marque o que é o mesmo produto. Tamanho diferente é convertido para ${esc(un)}.</p>
          ${of.length ? grupos(of).map(([k, l], n) => `<div class="oferta"><label class="marcar"><input type="checkbox" name="of" value="${esc(k)}" id="of-${n}" ${marcado(k, l) ? 'checked' : ''}><span><b>${esc(l[0].n)}</b></span></label>${l.map((o) => `<small><a target="_blank" rel="noopener" href="${esc(link(o))}">${esc(nomeMercado(o.m))}</a>: ${o.x ? 'sem estoque' : `${moeda(o.p)}${o.l > o.p * 1.005 ? ` <s>${moeda(o.l)}</s> em promoção` : ''}${o.c && Math.abs(o.c / p.porEmbalagem - 1) > 0.005 ? `, equivale a ${moeda(o.p * p.porEmbalagem / o.c)}` : ''}`}</small>`).join('')}
            ${l.every((o) => !o.c) ? `<label class="conteudo">Quantidade na embalagem (${esc(p.base)})<input class="num" inputmode="decimal" data-conteudo="${esc(k)}" value="${paraCampo((v.conteudo || {})[k])}"></label>` : ''}</div>`).join('') : '<p class="dica">Nada encontrado com o nome atual.</p>'}
          <label style="margin-top:14px">Procurar com outras palavras<input name="termo" value="${esc(p.termoMercado || '')}" placeholder="${esc(P.regra(p).q)}" autocomplete="off"></label><p class="dica" style="margin-top:4px">A nova busca roda ao confirmar.</p>`,
        aoSalvar: (f) => {
          const termo = f.termo.value.trim();
          if (termo !== (p.termoMercado || '')) { if (termo) p.termoMercado = termo; else delete p.termoMercado; delete p.mercado; salvar(); atualizar(true); avisar('Buscando de novo. O resultado aparece em instantes.'); return; }
          const chaves = [...f.querySelectorAll('[name=of]:checked')].map((e) => e.value), conteudo = {};
          for (const e of f.querySelectorAll('[data-conteudo]')) { const x = numero(e.value); if (x) conteudo[e.dataset.conteudo] = x; else if (chaves.includes(e.dataset.conteudo)) return 'Informe a quantidade na embalagem dos produtos marcados.'; }
          p.mercado = { conferido: true, chaves, ...(Object.keys(conteudo).length ? { conteudo } : {}) };
          aposEscolha();
        }
      });
    };
    acoes.conferirMercado = () => {
      const l = porConferir(produtosDe(location.hash.startsWith('#orcamento-') ? c.orc : null));
      janela({
        titulo: 'Conferir produtos encontrados', botao: 'Os marcados estão certos',
        corpo: `<p class="dica" style="margin-bottom:12px">Veja se o produto achado é o que você usa. Desmarque o que estiver errado e ajuste depois em "conferir". Só precisa fazer uma vez.</p>${l.map((p) => { const m = P.media(p, itemDe(p.id)), n = [...new Set(m.lojas.flatMap((x) => x.ofertas.map((o) => o.n)))]; return `<div class="oferta"><label class="marcar"><input type="checkbox" name="ok" value="${esc(p.id)}" ${P.estranho(m, M.precoReferencia(p)) ? '' : 'checked'}><span><b>${esc(nomeItem(p))}</b>: ${moeda(m.valor)}${P.estranho(m, M.precoReferencia(p)) ? ` <span class="selo atencao">muito diferente do seu valor (${moeda(M.precoReferencia(p))})</span>` : ''}</span></label><small>${esc(n.slice(0, 4).join('; '))}${n.length > 4 ? ` e mais ${n.length - 4}` : ''}</small></div>`; }).join('')}`,
        aoSalvar: (f) => {
          for (const e of f.querySelectorAll('[name=ok]:checked')) { const p = l.find((x) => x.id === e.value), m = P.media(p, itemDe(p.id)); p.mercado = { conferido: true, chaves: [...new Set(m.lojas.flatMap((x) => x.ofertas.map(P.chave)))] }; }
          aposEscolha();
        }
      });
    };
    const textoProduto = (p) => { const m = valor(p); return `<button type="button" class="leve" data-acao="verMercado" data-id="${esc(p.id)}">${m ? `Mercado: ${moeda(m.valor)}` : 'Procurar no mercado'}</button>`; };
    return { valor, precificar, aplicar, renovar, digitou, htmlFonte, htmlFaixa, atualizar, chegaram, textoProduto, porConferir };
  }
})(self);
