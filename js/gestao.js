/*
 * Gestão: situação, pagamentos, agenda, clientes, compras, estoque, pacotes,
 * fotos e contrato. Recebe de app.js os utilitários e o acesso aos dados.
 */
(function (raiz) {
  'use strict';
  raiz.Gestao = { instalar };

  function instalar(c) {
    const { $, esc, novoId, copiar, hoje, moeda, n2, paraCampo, data, numero, embalagem, nomeItem, plural,
      avisar, janela, confirmar, acoes, entradas, telas, salvar, gravarOrc, acharOrc, redesenhar } = c;
    const M = Motor, D = Documento;
    const SIT = { rascunho: 'Rascunho', finalizado: 'Finalizado', enviado: 'Enviado', aprovado: 'Aprovado', recusado: 'Recusado', realizado: 'Realizado' };
    const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const dinheiro = (v) => (v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, useGrouping: false }) : '');

    /* ---------- situação ---------- */
    const selo = (o) => `<span class="selo s-${esc(o.status)}">${SIT[o.status] || SIT.rascunho}</span>`;
    const seletor = (o) => `<select data-campo="situacao" data-id="${esc(o.id)}" id="sit-${esc(o.id)}" aria-label="Situação do orçamento">${Object.entries(SIT).filter(([k]) => k !== 'rascunho').map(([k, n]) => `<option value="${k}"${k === o.status ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    function mudarSituacao(o, s) {
      o.status = s;
      if (s === 'enviado') o.enviadoEm = hoje();
      c.A.situacaoMudou(o);
      if (M.vendido(o)) { if (!o.aprovadoEm) o.aprovadoEm = hoje(); } else o.aprovadoEm = '';
      salvar();
    }
    entradas.situacao = (el, { id }) => {
      const o = acharOrc(id); mudarSituacao(o, el.value); redesenhar();
      const outros = M.vendido(o) ? M.conflitos(c.db.orcamentos, o).filter(M.vendido) : [];
      avisar(outros.length ? `Atenção: ${data(o.data)} já tem outra festa vendida (${outros.map((x) => x.cliente || x.numero).join(', ')}).` : `Situação: ${SIT[o.status]}.`);
    };

    /* ---------- resumo do mês ---------- */
    let mes = hoje().slice(0, 7);
    function painel() {
      const r = M.painel(c.db.orcamentos, mes, hoje());
      const prox = c.db.orcamentos.filter((o) => M.vendido(o) && !o.fechado && o.data >= hoje()).sort((a, b) => a.data.localeCompare(b.data))[0];
      return `<section class="cartao"><div class="painel"><label>Mês<input type="month" id="mes" data-campo="mes" value="${mes}"></label>
        <span>Vendido no mês<b>${moeda(r.total)}</b><small>${r.vendidos} ${r.vendidos === 1 ? 'festa aprovada' : 'festas aprovadas'}</small></span>
        <span>Lucro previsto<b>${moeda(r.lucro)}</b><small>nas vendas do mês</small></span>
        <span>A receber<b>${moeda(r.aReceber)}</b><small>de todas as festas vendidas</small></span>
        <span>Próxima festa<b>${prox ? data(prox.data) : 'Nenhuma'}</b><small>${prox ? esc(prox.cliente) : 'com venda aprovada'}</small></span></div>
        ${r.atrasados.length ? `<div class="alerta" style="margin:14px 0 0"><b>Pagamento atrasado:</b> ${r.atrasados.map((o) => `<a href="#orcamento-${esc(o.id)}">${esc(o.cliente || o.numero)}</a>`).join(', ')}</div>` : ''}</section>`;
    }
    entradas.mes = (el) => { if (el.value) { mes = el.value; redesenhar(); } };

    /* ---------- lucro ---------- */
    const htmlLucro = (o) => {
      const l = o.lucro || { tipo: 'pct', valor: null };
      return `<div class="grade" style="margin-top:18px;max-width:560px"><label>Seu lucro<input id="lucro" class="num" inputmode="decimal" data-campo="lucro" data-nome="valor" data-vivo value="${paraCampo(l.valor, 2)}" placeholder="Informe"></label>
        <label>Calculado em<select id="lucro-tipo" data-campo="lucro" data-nome="tipo"><option value="pct">% sobre os custos</option><option value="valor"${l.tipo === 'valor' ? ' selected' : ''}>Valor em reais</option></select></label></div>
        <p class="dica" style="margin-top:6px">Só você vê o lucro. Para o cliente ele entra no valor total.</p>`;
    };
    entradas.lucro = (el, { nome }) => {
      const o = c.orc;
      o.lucro = { tipo: 'pct', valor: null, ...o.lucro, [nome]: nome === 'valor' ? numero(el.value) : el.value };
      gravarOrc(o); c.totais(o);
    };

    /* ---------- pagamentos ---------- */
    const htmlPagamentos = (o) => {
      const f = M.financeiro(o, hoje());
      return `<div class="grade"><label>Sinal (R$)<input id="pg-sinal" class="num" inputmode="decimal" data-campo="pg" data-nome="sinal" value="${dinheiro(o.sinal)}"></label>
        <label>Sinal até<input type="date" id="pg-sinalAte" data-campo="pg" data-nome="sinalAte" value="${esc(o.sinalAte)}"></label>
        <label>Restante até<input type="date" id="pg-saldoAte" data-campo="pg" data-nome="saldoAte" value="${esc(o.saldoAte)}"></label></div>
        <div class="numeros" style="margin:16px 0 12px"><span>Recebido <b>${moeda(f.recebido)}</b></span><span>Falta receber <b>${moeda(f.falta)}</b></span>${f.atrasos.map((a) => `<span class="selo atencao">${a === 'sinal' ? 'Sinal' : 'Saldo'} atrasado</span>`).join('')}</div>
        ${(o.pagamentos || []).map((p, n) => `<div class="linha pago"><input type="date" id="pd-${n}" aria-label="Data do pagamento" data-campo="pago" data-n="${n}" data-nome="data" value="${esc(p.data)}"><input id="pv-${n}" class="num" inputmode="decimal" aria-label="Valor recebido em reais" placeholder="Valor" data-campo="pago" data-n="${n}" data-nome="valor" value="${dinheiro(p.valor)}">
        <input id="pf-${n}" list="formas" aria-label="Forma de pagamento" placeholder="Forma" data-campo="pago" data-n="${n}" data-nome="forma" value="${esc(p.forma)}"><button class="leve" data-acao="tirarPago" data-n="${n}">Tirar</button></div>`).join('')}
        <datalist id="formas"><option value="Pix"><option value="Dinheiro"><option value="Cartão"><option value="Transferência"></datalist><button data-acao="addPago">Registrar pagamento recebido</button>`;
    };
    entradas.pg = (el, { nome }) => { c.orc[nome] = nome === 'sinal' ? numero(el.value) : el.value; c.mudou(); };
    entradas.pago = (el, { n, nome }) => { c.orc.pagamentos[n][nome] = nome === 'valor' ? numero(el.value) : el.value; c.mudou(); };
    acoes.addPago = () => { (c.orc.pagamentos = c.orc.pagamentos || []).push({ data: hoje(), valor: null, forma: '' }); c.mudou(); setTimeout(() => { const e = $(`#pv-${c.orc.pagamentos.length - 1}`); if (e) e.focus(); }, 80); };
    acoes.tirarPago = ({ n }) => { c.orc.pagamentos.splice(+n, 1); c.mudou(); };

    /* ---------- datas repetidas ---------- */
    function htmlConflito(o) {
      const l = M.conflitos(c.db.orcamentos, o);
      return l.length ? `<div class="alerta" style="margin:14px 0 0"><b>${data(o.data)} já tem:</b> ${l.map((x) => `<a href="#orcamento-${esc(x.id)}">${esc(x.cliente || x.numero)}</a> (${SIT[x.status].toLowerCase()})`).join(', ')}</div>` : '';
    }

    /* ---------- clientes ---------- */
    const clienteDe = (o) => c.db.clientes.find((x) => norm(x.nome) === norm(o.cliente)) || null;
    const orcsDe = (nome) => c.db.orcamentos.filter((o) => norm(o.cliente) === norm(nome));
    const listaClientes = () => `<datalist id="clientes">${c.db.clientes.map((x) => `<option value="${esc(x.nome)}">`).join('')}</datalist>`;
    /** Ao sair do campo de nome, completa o telefone de quem já está cadastrado. */
    document.addEventListener('change', (e) => {
      if (e.target.id !== 'ev-cliente' || !c.orc) return;
      const x = clienteDe(c.orc), f = $('#ev-telefone');
      if (x && x.telefone && !c.orc.telefone) { c.orc.telefone = x.telefone; if (f) f.value = x.telefone; gravarOrc(c.orc); avisar(`Telefone de ${x.nome} preenchido pelo cadastro.`); }
    });
    function guardarCliente(o) {
      if (!norm(o.cliente)) return;
      const x = clienteDe(o);
      if (!x) c.db.clientes.push({ id: novoId(), nome: o.cliente.trim(), telefone: o.telefone, documento: '', endereco: '', obs: '' });
      else if (!x.telefone && o.telefone) x.telefone = o.telefone;
    }
    telas.clientes = () => {
      const nomes = new Map(c.db.clientes.map((x) => [norm(x.nome), x]));
      for (const o of c.db.orcamentos) if (norm(o.cliente) && !nomes.has(norm(o.cliente))) nomes.set(norm(o.cliente), { nome: o.cliente, telefone: o.telefone });
      const l = [...nomes.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      $('#tela').innerHTML = `<div class="cab"><div><h1>Clientes</h1><p>Quem tem orçamento finalizado entra aqui sozinho. CPF ou CNPJ e endereço são usados no contrato.</p></div><button class="principal" data-acao="editarCliente">Novo cliente</button></div>
        <section class="cartao">${l.length ? `${c.A.busca('lista-clientes', 'Procurar cliente', 'Nome, telefone ou número do orçamento')}<table class="lista" id="lista-clientes"><thead><tr><th>Cliente</th><th>Histórico</th><th class="dir">Já contratou</th><th></th></tr></thead><tbody>${l.map((x) => {
          const os = orcsDe(x.nome), v = os.filter(M.vendido);
          return `<tr data-q="${esc([x.nome, x.telefone, String(x.telefone || '').replace(/\D/g, ''), x.endereco, x.documento, ...os.map((o) => o.numero)].join(' '))}"><td><b>${esc(x.nome)}</b><small>${esc(x.telefone || 'Sem telefone')}</small></td><td data-r="Histórico">${os.length ? os.map((o) => `<a href="#orcamento-${esc(o.id)}">${esc(o.numero)}</a> ${selo(o)}`).join('<br>') : 'Nenhum orçamento'}</td><td data-r="Já contratou" class="dir">${moeda(v.reduce((s, o) => s + M.resumo(o).total, 0))}</td>
          <td><div class="acoes"><button data-acao="orcCliente" data-nome="${esc(x.nome)}">Novo orçamento</button><button data-acao="editarCliente" data-nome="${esc(x.nome)}">${x.id ? 'Editar' : 'Cadastrar'}</button>${x.id ? `<button class="leve perigo" data-acao="excluirCliente" data-id="${esc(x.id)}">Excluir</button>` : ''}</div></td></tr>`;
        }).join('')}</tbody></table>` : '<p>Nenhum cliente ainda.</p>'}</section>`;
    };
    acoes.orcCliente = ({ nome }) => { const x = clienteDe({ cliente: nome }) || { nome, telefone: (orcsDe(nome)[0] || {}).telefone }; c.novo({ cliente: x.nome, telefone: x.telefone || '' }); };
    acoes.editarCliente = ({ nome }) => {
      const x = nome ? clienteDe({ cliente: nome }) : null, v = x || { nome: nome || '', telefone: nome ? (orcsDe(nome)[0] || {}).telefone : '' };
      const campo = (k, r, extra = '') => `<label ${extra}>${r}<input name="${k}" value="${esc(v[k])}" autocomplete="off"></label>`;
      const end = c.O.abrirDono(v);
      janela({
        titulo: x ? `Editar ${x.nome}` : 'Novo cliente',
        corpo: `<div class="grade">${campo('nome', 'Nome')}${campo('telefone', 'WhatsApp')}${campo('documento', 'CPF ou CNPJ')}</div><p class="rotulo" style="margin-bottom:8px">Endereço</p>${c.O.htmlEndereco('cli')}<label>Observações<textarea name="obs" rows="3">${esc(v.obs)}</textarea></label>`,
        aoSalvar: (f) => {
          const n = Object.fromEntries(['nome', 'telefone', 'documento', 'obs'].map((k) => [k, f[k].value.trim()]));
          n.end = end; n.endereco = Local.texto(end);
          if (!n.nome) return 'Informe o nome do cliente.';
          if (c.db.clientes.some((y) => y !== x && norm(y.nome) === norm(n.nome))) return 'Já existe um cliente com esse nome. Use um sobrenome para diferenciar.';
          if (nome && nome !== n.nome) orcsDe(nome).forEach((o) => { o.cliente = n.nome; });
          if (x) Object.assign(x, n); else c.db.clientes.push({ id: novoId(), ...n });
          salvar(); redesenhar();
        }
      });
    };
    acoes.excluirCliente = ({ id }) => { const x = c.db.clientes.find((y) => y.id === id); confirmar(`Excluir ${x.nome}`, 'O contato sai do cadastro. Os orçamentos continuam salvos.', 'Excluir', () => { c.db.clientes = c.db.clientes.filter((y) => y !== x); salvar(); redesenhar(); }); };

    /* ---------- lista de compras ---------- */
    const emQtd = (i, q) => { const e = embalagem(i); return `${n2(q)} ${plural(i.unidade, q)}${e ? ` (${e}${q > 1 ? ' cada' : ''})` : ''}`; };
    const itensCompra = (o) => M.CATEGORIAS.map((k) => [k, o.itens.filter((i) => !i.removido && M.qtdItem(i) > 0 && c.cat(i.categoria) === k).map((i) => ({ i, ...M.comprar(c.db, o, i, hoje()) }))]).filter(([, l]) => l.length);
    telas.compras = (id) => {
      const o = c.orc = acharOrc(id);
      if (!o) { location.hash = 'orcamentos'; return; }
      const grupos = itensCompra(o), todos = grupos.flatMap(([, l]) => l).filter((x) => x.compra), feito = o.compras || {};
      const previsto = todos.reduce((s, x) => s + x.compra * x.i.preco, 0), gasto = todos.reduce((s, x) => { const f = feito[x.i.produtoId]; return s + (f && f.ok ? x.compra * (f.pago || x.i.preco) : 0); }, 0);
      $('#tela').innerHTML = `<div class="cab"><div><h1>Compras e checklist: ${esc(o.cliente || o.numero)}</h1><p>${[data(o.data), esc(c.O.localTexto(o))].filter(Boolean).join(', ')}${o.data || c.O.localTexto(o) ? '. ' : ''}O preço pago atualiza o cadastro para os próximos orçamentos.</p></div><a class="botao" href="#orcamento-${esc(o.id)}">Ver orçamento</a></div>
        <section class="cartao"><div class="numeros"><span><b>${todos.filter((x) => (feito[x.i.produtoId] || {}).ok).length} de ${todos.length}</b> itens comprados</span><span>Previsto <b>${moeda(previsto)}</b></span><span>Gasto até agora <b>${moeda(gasto)}</b></span><span>Lucro previsto <b>${moeda(M.resumo(o).lucro)}</b></span>${M.lucroReal(o) === null ? '' : `<span>Lucro real <b>${moeda(M.lucroReal(o))}</b></span>`}</div>${M.lucroReal(o) === null ? '<p class="dica" style="margin-bottom:12px">Anote os preços pagos para ver o lucro real da festa.</p>' : ''}
        ${c.A.busca('lista-compras', 'Procurar na lista', 'Nome do item')}<div id="lista-compras">
        ${grupos.map(([k, l]) => `<h2 class="corredor">${k.nome}</h2>${l.map(({ i, precisa, usa, compra }) => {
          const f = feito[i.produtoId] || {}, pid = esc(i.produtoId);
          if (!compra) return `<div class="compra ok"><span><b>${esc(nomeItem(i))}</b><small>Já tem no estoque: ${emQtd(i, precisa)}</small></span></div>`;
          return `<div class="compra ${f.ok ? 'ok' : ''}"><label class="marcar"><input type="checkbox" id="ok-${pid}" data-campo="comprado" data-id="${pid}" ${f.ok ? 'checked' : ''}><span><b>${esc(nomeItem(i))}</b><small>${emQtd(i, compra)}${usa ? `. Precisa de ${n2(precisa)}, usa ${n2(usa)} do estoque` : ''}</small></span></label>
            <label class="pagou">Pago por ${esc(i.unidade)}<input id="pg-${pid}" class="num" inputmode="decimal" data-campo="precoPago" data-id="${pid}" value="${dinheiro(f.pago)}" placeholder="${dinheiro(i.preco)}"></label></div>`;
        }).join('')}`).join('') || '<p class="dica">Este orçamento ainda não tem materiais.</p>'}
        ${M.ehVidro(o) && (o.tacas || []).length ? `<h2 class="corredor">Copos de vidro para separar</h2>${o.tacas.map((x) => { const pid = `copo_${esc(x.id)}`, f = feito[`copo_${x.id}`] || {}; return `<div class="compra ${f.ok ? 'ok' : ''}"><label class="marcar"><input type="checkbox" id="ok-${pid}" data-campo="comprado" data-id="${pid}" ${f.ok ? 'checked' : ''}><span><b>${esc(x.nome)}</b><small>${n2(M.qtdItem(x))} para levar</small></span></label></div>`; }).join('')}` : ''}</div></section>${c.A.htmlChecklist(o)}`;
      c.atualizar = redesenharFoco;
    };
    function redesenharFoco() { const id = document.activeElement.id; redesenhar(); const e = id && document.getElementById(id); if (e) e.focus({ preventScroll: true }); }
    const marca = (id) => { const o = c.orc; o.compras = o.compras || {}; return (o.compras[id] = o.compras[id] || { ok: false, pago: null }); };
    entradas.comprado = (el, { id }) => { marca(id).ok = el.checked; salvar(); c.pedirAtualizacao(); };
    entradas.precoPago = (el, { id }) => {
      const v = numero(el.value), f = marca(id), p = c.db.produtos.find((x) => x.id === id);
      f.pago = v || null; if (v) f.ok = true;
      if (v && p) {
        p.precoMaximo = v; p.estimado = false; p.pesquisado = false;
        const maior = M.precoReferencia(p);
        avisar(maior > v ? `Preço de ${p.nome} anotado. Um fornecedor cadastrado a ${moeda(maior)} continua valendo.` : `${p.nome}: ${moeda(v)} no cadastro.`);
      }
      salvar(); c.pedirAtualizacao();
    };
    function docCompras(o) {
      const g = itensCompra(o), tem = g.flatMap(([, l]) => l).filter((x) => x.usa);
      const total = g.flatMap(([, l]) => l).reduce((s, x) => s + x.compra * x.i.preco, 0);
      return {
        empresa: c.db.empresa, titulo: 'Lista de compras', subtitulo: `Uso interno. Orçamento ${o.numero}.`, rodape: c.rodape(),
        blocos: [{ t: 'dados', pares: c.dadosEvento(o) }, { t: 'secao', texto: `Materiais para cerca de ${n2(o.doses, 0)} doses` }, {
          t: 'tabela', colunas: [{ nome: 'Item', larg: 0.32 }, { nome: 'Comprar', larg: 0.34 }, { nome: 'Preço unit.', larg: 0.16, dir: true }, { nome: 'Custo', larg: 0.18, dir: true }],
          linhas: g.map(([k, l]) => [k, l.filter((x) => x.compra)]).filter(([, l]) => l.length).flatMap(([k, l]) => [{ grupo: k.nome }, ...l.map((x) => [nomeItem(x.i), emQtd(x.i, x.compra), moeda(x.i.preco), moeda(x.compra * x.i.preco)])])
        }, { t: 'total', rotulo: 'Total das compras', valor: moeda(total) },
        ...(M.ehVidro(o) && (o.tacas || []).length ? [{ t: 'secao', texto: 'Copos de vidro para levar' }, { t: 'texto', texto: o.tacas.map((x) => `${x.nome}: ${n2(M.qtdItem(x))} (${x.drinks.join(', ')})`).join('\n') }] : []),
        ...(tem.length ? [{ t: 'secao', texto: 'Levar do estoque' }, { t: 'texto', texto: tem.map((x) => `${nomeItem(x.i)}: ${emQtd(x.i, x.usa)}`).join('\n') }] : [])]
      };
    }

    /* ---------- fechar festa: sobras, estoque e aprendizado ---------- */
    const NAO_GUARDA = ['frutas', 'gelo'];
    acoes.fecharFesta = ({ id }) => {
      const o = acharOrc(id), l = o.itens.filter((i) => !i.removido && M.qtdItem(i) > 0);
      janela({
        titulo: 'Fechar festa', botao: 'Fechar festa',
        corpo: `<p class="dica" style="margin-bottom:12px">Informe quanto sobrou de cada item, em embalagens (0 se acabou, 1,5 para uma e meia). Deixe em branco o que não souber. As sobras vão para o estoque, menos frutas e gelo, e o consumo real melhora os próximos cálculos.</p>
          <table class="lista"><thead><tr><th>Material</th><th>Levado</th><th class="dir">Sobrou</th></tr></thead><tbody>${l.map((i) => `<tr><td><b>${esc(nomeItem(i))}</b></td><td data-r="Levado">${emQtd(i, M.qtdItem(i))}</td><td data-r="Sobrou" class="c-qtd"><input class="num" inputmode="decimal" data-sobra="${esc(i.produtoId)}" aria-label="Sobrou de ${esc(i.nome)}"></td></tr>`).join('')}</tbody></table>`,
        aoSalvar: (f) => {
          const sobras = new Map();
          for (const el of f.querySelectorAll('[data-sobra]')) {
            if (!el.value.trim()) continue;
            const i = l.find((x) => x.produtoId === el.dataset.sobra), v = numero(el.value);
            if (v === null) return `Valor inválido em ${i.nome}.`;
            if (v > M.qtdItem(i)) return `A sobra de ${i.nome} é maior que o levado (${n2(M.qtdItem(i))}).`;
            sobras.set(i.produtoId, v);
          }
          o.estoqueUsado = {};
          for (const i of l) {
            const usa = M.comprar(c.db, o, i, hoje()).usa, p = c.db.produtos.find((x) => x.id === i.produtoId);
            o.estoqueUsado[i.produtoId] = usa;
            const volta = NAO_GUARDA.includes(i.categoria) ? 0 : sobras.get(i.produtoId) || 0;
            if (p && (usa || volta)) p.estoque = +Math.max(0, (p.estoque || 0) - usa + volta).toFixed(4);
          }
          const previsto = new Map(M.calcular(c.db, o, { puro: true }).itens.map((x) => [x.produtoId, x.previsto]));
          const itens = l.filter((i) => sobras.has(i.produtoId) && previsto.has(i.produtoId)).map((i) => ({ produtoId: i.produtoId, previsto: previsto.get(i.produtoId), real: (M.qtdItem(i) - sobras.get(i.produtoId)) * i.porEmbalagem }));
          if (itens.length) c.db.referencias.push({ id: novoId(), nome: `${o.cliente || 'Evento'} ${data(o.data)}`.trim(), orcamentoId: o.id, ativa: true, convidados: o.convidados, horas: M.horasTotais(o), perfil: o.perfil, cardapio: copiar(o.cardapio), frutas: copiar(o.frutas), itens });
          o.fechado = true; mudarSituacao(o, 'realizado'); redesenhar();
          avisar(itens.length ? 'Festa fechada. Estoque atualizado e consumo registrado nas referências.' : 'Festa fechada.');
        }
      });
    };
    entradas.estoque = (el, { id }) => { c.db.produtos.find((p) => p.id === id).estoque = numero(el.value) || 0; salvar(); };

    /* ---------- pacotes ---------- */
    const htmlPacotes = (o) => (c.db.pacotes.length ? `<div class="acoes" style="margin-bottom:14px"><span class="rotulo">Pacotes prontos</span>${c.db.pacotes.map((p) => `<button data-acao="usarPacote" data-id="${esc(p.id)}" ${o.pacote === p.nome ? 'class="principal"' : ''} title="${esc(p.descricao)}">${esc(p.nome)}</button>`).join('')}</div>` : '');
    acoes.usarPacote = ({ id }) => {
      const o = c.orc, p = c.db.pacotes.find((x) => x.id === id);
      const usar = () => {
        o.cardapio = p.cardapio.map((x) => ({ x, d: c.db.drinks.find((y) => y.id === x.drinkId) })).filter((y) => y.d).map(({ x, d }) => ({ drinkId: d.id, nome: d.nome, descricao: d.descricao, peso: x.peso }));
        o.frutas = p.frutas.map((x) => ({ x, f: c.db.produtos.find((y) => y.id === x.produtoId) })).filter((y) => y.f).map(({ x, f }) => ({ produtoId: f.id, nome: f.nome, peso: x.peso }));
        o.pacote = p.nome; c.mudou(true);
      };
      if (o.cardapio.length && !c.db.pacotes.some((x) => x.nome === o.pacote)) confirmar(`Usar o pacote ${p.nome}`, 'O cardápio escolhido neste orçamento será trocado pelo do pacote.', 'Trocar', usar, false); else usar();
    };
    const secaoPacotes = () => `<section class="cartao"><div class="cab" style="margin-bottom:12px"><div><h2>Pacotes prontos</h2><p>Montam o cardápio do orçamento em um toque.</p></div><button data-acao="editarPacote">Novo pacote</button></div>
      ${c.db.pacotes.length ? `${c.A.busca('lista-pacotes', 'Procurar pacote', 'Nome ou drink')}<table class="lista" id="lista-pacotes"><thead><tr><th>Pacote</th><th>Drinks</th><th></th></tr></thead><tbody>${c.db.pacotes.map((p) => `<tr><td><b>${esc(p.nome)}</b><small>${esc(p.descricao)}</small></td><td>${esc(p.cardapio.map((x) => (c.db.drinks.find((d) => d.id === x.drinkId) || {}).nome).filter(Boolean).join(', '))}</td>
      <td><div class="acoes"><button data-acao="editarPacote" data-id="${esc(p.id)}">Editar</button><button class="leve perigo" data-acao="excluirPacote" data-id="${esc(p.id)}">Excluir</button></div></td></tr>`).join('')}</tbody></table>` : '<p class="dica">Nenhum pacote.</p>'}</section>`;
    acoes.editarPacote = ({ id }) => {
      const p = c.db.pacotes.find((x) => x.id === id);
      const caixas = (l, nome, sel) => l.map((x) => `<label class="marcar item-f"><input type="checkbox" name="${nome}" value="${esc(x.id)}" ${sel(x.id) ? 'checked' : ''}>${esc(x.nome)}</label>`).join('');
      janela({
        titulo: p ? `Editar pacote ${p.nome}` : 'Novo pacote',
        corpo: `<div class="grade"><label>Nome<input name="nome" value="${esc(p ? p.nome : '')}"></label><label>Descrição<input name="descricao" value="${esc(p ? p.descricao : '')}"></label></div>
          ${c.A.busca('pac-drinks', 'Drinks', 'Procurar drink')}<div class="escolhas rolavel" id="pac-drinks" style="margin:6px 0 14px">${caixas(c.db.drinks, 'drinks', (i) => p && p.cardapio.some((x) => x.drinkId === i))}</div><p class="rotulo">Frutas</p><div class="escolhas" style="margin-top:6px">${caixas(c.db.produtos.filter((x) => x.categoria === 'frutas'), 'frutas', (i) => p && p.frutas.some((x) => x.produtoId === i))}</div>`,
        aoSalvar: (f) => {
          const sel = (n) => [...f.querySelectorAll(`[name=${n}]:checked`)].map((e) => e.value), nome = f.nome.value.trim(), ds = sel('drinks');
          if (!nome) return 'Informe o nome do pacote.';
          if (c.db.pacotes.some((x) => x !== p && norm(x.nome) === norm(nome))) return 'Já existe um pacote com esse nome.';
          if (!ds.length) return 'Escolha pelo menos um drink.';
          const n = { nome, descricao: f.descricao.value.trim(), cardapio: ds.map((d) => ((p && p.cardapio.find((x) => x.drinkId === d)) || { drinkId: d, peso: c.db.drinks.find((x) => x.id === d).peso })), frutas: sel('frutas').map((produtoId) => ({ produtoId, peso: 1 })) };
          if (p) Object.assign(p, n); else c.db.pacotes.push({ id: novoId(), ...n });
          salvar(); redesenhar();
        }
      });
    };
    acoes.excluirPacote = ({ id }) => { const p = c.db.pacotes.find((x) => x.id === id); confirmar(`Excluir pacote ${p.nome}`, 'Os drinks e os orçamentos não mudam.', 'Excluir', () => { c.db.pacotes = c.db.pacotes.filter((x) => x !== p); salvar(); redesenhar(); }); };

    /* ---------- fotos ---------- */
    /** Corta no centro em 4:3 e reduz, para a foto caber no cadastro e no PDF. */
    function recortarFoto(arquivo) {
      return new Promise((ok, falha) => {
        const url = URL.createObjectURL(arquivo), img = new Image();
        img.onerror = () => { URL.revokeObjectURL(url); falha(); };
        img.onload = () => {
          const { w, h } = D.FOTO, k = Math.max(w / img.naturalWidth, h / img.naturalHeight), cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
          g.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
          URL.revokeObjectURL(url);
          let q = 0.8, s; do { s = cv.toDataURL('image/jpeg', q); q -= 0.1; } while (s.length > 60000 && q > 0.3);
          ok(s);
        };
        img.src = url;
      });
    }

    /* ---------- contrato ---------- */
    function docContrato(o) {
      const e = c.db.empresa, x = clienteDe(o) || {}, total = M.resumo(o).total, falta = '____________________';
      const v = {
        empresa: e.nome, documento_empresa: e.documento, endereco_empresa: e.endereco, cidade: e.cidade, cancelamento: e.cancelamento,
        cliente: o.cliente, documento_cliente: x.documento, endereco_cliente: x.endereco, numero: o.numero, data: data(o.data), local: c.O.localTexto(o), tipo: o.tipo,
        convidados: o.convidados ? n2(o.convidados) : '', horas: o.horas ? c.horasTexto(M.horasTotais(o)) : '', hora_extra: o.valorHoraExtra ? moeda(o.valorHoraExtra) : '', drinks: o.cardapio.map((d) => d.nome).join(', '),
        total: moeda(total), sinal: o.sinal ? moeda(o.sinal) : '', sinal_ate: data(o.sinalAte), saldo: moeda(Math.max(0, total - (o.sinal || 0))), saldo_ate: data(o.saldoAte), hoje: data(hoje())
      };
      const vazios = new Set();
      const texto = (e.contrato || DadosIniciais.CONTRATO).replace(/\{(\w+)\}/g, (m, k) => { if (!(k in v)) return m; if (!v[k]) vazios.add(k); return v[k] || falta; });
      const blocos = [];
      for (const parte of texto.split(/\n(?=## )/)) {
        const m = /^## (.*)\n?([\s\S]*)$/.exec(parte);
        if (m) blocos.push({ t: 'secao', texto: m[1] }, { t: 'texto', texto: m[2].trim() }); else blocos.push({ t: 'texto', texto: parte.trim() });
      }
      blocos.push({ t: 'texto', texto: `\n${v.cidade || falta}, ${v.hoje}.` }, { t: 'assinaturas', nomes: [`Contratante: ${o.cliente || falta}`, `Contratado: ${e.nome}`] });
      return { empresa: e, titulo: 'Contrato de prestação de serviço', subtitulo: `Referente ao orçamento ${o.numero}.`, blocos: blocos.filter((b) => b.texto !== ''), rodape: c.rodape(), vazios: [...vazios] };
    }
    const NOMES = { documento_empresa: 'seu CPF ou CNPJ (Ajustes)', endereco_empresa: 'seu endereço (Ajustes)', cidade: 'sua cidade (Ajustes)', cancelamento: 'regra de cancelamento (Ajustes)', documento_cliente: 'CPF ou CNPJ do cliente (Clientes)', endereco_cliente: 'endereço do cliente (Clientes)', sinal: 'sinal', sinal_ate: 'data do sinal', saldo_ate: 'data do restante', cliente: 'cliente', data: 'data', local: 'local', tipo: 'tipo de evento', convidados: 'convidados', horas: 'duração', hora_extra: 'valor da hora extra', drinks: 'drinks' };
    const avisoContrato = (o) => {
      const f = docContrato(o).vazios.map((k) => NOMES[k] || k);
      return `${M.vendido(o) ? '' : '<div class="alerta">Este orçamento ainda não foi aprovado.</div>'}${f.length ? `<div class="alerta"><b>Em branco no contrato:</b> ${esc(f.join(', '))}.</div>` : ''}<p class="dica" style="margin-bottom:14px">Modelo simples. Peça a um advogado para revisar antes de usar.</p>`;
    };
    const secaoContrato = () => {
      const e = c.db.empresa, emp = (n, r) => `<label>${r}<input data-campo="empresa" data-nome="${n}" value="${esc(e[n])}"></label>`;
      return `<section class="cartao"><h2>Contrato e lucro padrão</h2><div class="grade">${emp('documento', 'Seu CPF ou CNPJ')}${emp('endereco', 'Seu endereço')}${emp('cidade', 'Cidade')}<label>Lucro padrão (% sobre os custos)<input class="num" inputmode="decimal" data-campo="lucroPadrao" value="${paraCampo(c.db.config.lucroPadrao, 2)}"></label></div>
        <label style="margin-top:14px">Regra de cancelamento<textarea rows="3" data-campo="empresa" data-nome="cancelamento">${esc(e.cancelamento)}</textarea></label>
        <label style="margin-top:14px">Texto do contrato<textarea rows="12" data-campo="empresa" data-nome="contrato">${esc(e.contrato)}</textarea></label><p class="dica" style="margin-top:6px">Palavras entre chaves, como {cliente}, são preenchidas pelo sistema. Linhas com ## viram títulos.</p></section>`;
    };
    entradas.lucroPadrao = (el) => { c.db.config.lucroPadrao = numero(el.value); salvar(); };

    return { SIT, selo, seletor, painel, htmlLucro, htmlPagamentos, htmlConflito, listaClientes, guardarCliente, docCompras, docContrato, avisoContrato, htmlPacotes, secaoPacotes, secaoContrato, recortarFoto };
  }
})(self);
