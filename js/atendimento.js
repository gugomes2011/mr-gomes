/*
 * Atendimento: busca em qualquer tela, imagens dos drinks e produtos, janela de escolha,
 * cardápio visual para o cliente, pedidos, lembretes e checklist da festa.
 */
(function (raiz) {
  'use strict';
  const IM = () => raiz.IMAGENS || { d: {}, p: {} };

  /* ---------- imagens ---------- */
  const urls = new Map();
  /** Endereço curto para a tela: a mesma imagem aparece em várias listas sem repetir o arquivo no HTML. */
  function curto(dados) {
    if (!urls.has(dados)) {
      const b = atob(dados.split(',')[1]), u = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      urls.set(dados, URL.createObjectURL(new Blob([u], { type: 'image/jpeg' })));
    }
    return urls.get(dados);
  }
  // Se o aparelho recusar o endereço curto, usa a imagem inteira.
  document.addEventListener('error', (e) => {
    const el = e.target; if (el.tagName !== 'IMG' || !el.src.startsWith('blob:')) return;
    for (const [d, u] of urls) if (u === el.src) { el.src = d; return; }
  }, true);
  const Fotos = {
    /** Foto do dono, imagem escolhida ou a imagem 3D do próprio drink. '' = sem imagem. */
    drink(d) { return !d ? '' : Documento.ehFoto(d.foto) ? d.foto : IM().d[d.imagem === undefined ? d.id : d.imagem] || ''; },
    produto(p) { return !p ? '' : IM().p[p.imagem === undefined ? p.id : p.imagem] || ''; },
    img(dados, classe = 'mini', alt = '') {
      return dados ? `<img class="${classe}" src="${curto(dados)}" alt="${Documento.esc(alt)}" loading="lazy" decoding="async">` : `<span class="${classe} sem-img" aria-hidden="true"></span>`;
    }
  };

  raiz.Atendimento = { instalar, Fotos };

  function instalar(c) {
    const { $, $$, esc, novoId, hoje, n2, paraCampo, data, numero, nomeItem, moeda, avisar, janela, confirmar, acoes, entradas, telas, salvar, redesenhar } = c;
    const M = Motor;

    /* ---------- busca em qualquer lista ---------- */
    const filtros = {};
    /** Campo que filtra as linhas de `alvo`. O texto digitado continua valendo quando a lista é redesenhada. */
    const busca = (alvo, rotulo, dica = '') => `<label class="busca">${rotulo}<input type="search" id="f-${alvo}" data-campo="filtrar" data-vivo data-alvo="${alvo}" value="${esc(filtros[alvo] || '')}" placeholder="${esc(dica)}" autocomplete="off"></label>`;
    const LINHAS = '.lista tbody > tr:not(.grupo), .cartaz, .ev, .oferta, .escolha, .compra, .bloco, .carta, .opcao, .item-f, section.cartao', TITULOS = 'tr.grupo, .corredor';
    function filtrar(alvo) {
      const el = document.getElementById(alvo); if (!el) return;
      const t = filtros[alvo] || ''; let titulo = null, n = 0, achou = 0;
      for (const x of $$(`${LINHAS}, ${TITULOS}`, el)) {
        if (x.matches(TITULOS)) { if (titulo) titulo.hidden = !n; titulo = x; n = 0; continue; }
        const q = x.dataset.q, ok = !t || M.combina(q === undefined ? x.textContent : q, t);
        x.hidden = !ok; if (ok) { n++; achou++; }
      }
      if (titulo) titulo.hidden = !n;
      let v = document.getElementById(`v-${alvo}`);
      if (!achou && t) { if (!v) { v = document.createElement('p'); v.id = `v-${alvo}`; v.className = 'dica'; el.after(v); } v.textContent = `Nada encontrado para "${t}".`; } else if (v) v.remove();
    }
    entradas.filtrar = (el, { alvo }) => { filtros[alvo] = el.value; filtrar(alvo); };
    const reaplicar = (raizEl) => { for (const e of $$('[data-campo=filtrar]', raizEl)) if (filtros[e.dataset.alvo]) filtrar(e.dataset.alvo); };
    const limparFiltros = () => { for (const k of Object.keys(filtros)) delete filtros[k]; };

    /* ---------- janela de escolha com busca e imagem ---------- */
    /** grupos: [{ nome, itens: [{ id, nome, texto, foto, q }] }]. Um toque escolhe e fecha. */
    function escolher({ titulo, grupos, aoEscolher, extra = '', aoMontar }) {
      delete filtros.escolha;
      return janela({
        titulo, corpo: `${busca('escolha', 'Procurar', 'Digite parte do nome')}<div id="escolha" class="opcoes">${grupos.filter((g) => g.itens.length).map((g) => `<h3 class="corredor">${esc(g.nome)}</h3>${g.itens.map((i) => `<button type="button" class="opcao" data-escolha="${esc(i.id)}" data-q="${esc(`${i.nome} ${i.q || i.texto || ''} ${g.nome}`)}">${Fotos.img(i.foto)}<span><b>${esc(i.nome)}</b>${i.texto ? `<small>${esc(i.texto)}</small>` : ''}</span></button>`).join('')}`).join('')}</div>${extra}`,
        aoMontar: (d) => {
          d.addEventListener('click', (e) => { const b = e.target.closest('[data-escolha]'); if (b) { d.close(); d.remove(); aoEscolher(b.dataset.escolha); } });
          if (aoMontar) aoMontar(d);
        }
      });
    }
    const gruposDeProdutos = () => M.CATEGORIAS.map((k) => ({ nome: k.nome, itens: c.db.produtos.filter((p) => c.cat(p.categoria) === k).map((p) => ({ id: p.id, nome: nomeItem(p), texto: p.unidade, foto: Fotos.produto(p) })) }));
    const escolherProduto = (o) => escolher({
      titulo: o.titulo || 'Escolher produto', aoEscolher: o.aoEscolher, grupos: [...(o.frutas ? [{ nome: 'Fruta à escolha do cliente', itens: [{ id: M.FRUTAS_DO_EVENTO, nome: 'Frutas do evento', texto: 'Usa as frutas escolhidas em cada orçamento' }] }] : []), ...gruposDeProdutos()],
      extra: o.aoCriar ? '<p style="margin-top:14px"><button type="button" data-criar>Cadastrar outro produto</button></p>' : '',
      aoMontar: (d) => { const b = $('[data-criar]', d); if (b) b.addEventListener('click', () => { d.close(); d.remove(); o.aoCriar(); }); }
    });
    const CORES = { gen_vermelho: 'Vermelho', gen_laranja: 'Laranja', gen_amarelo: 'Amarelo', gen_verde: 'Verde', gen_azul: 'Azul', gen_rosa: 'Rosa', gen_roxo: 'Roxo', gen_claro: 'Transparente', gen_escuro: 'Escuro' };
    /** Galeria de imagens 3D, para drinks e produtos cadastrados pelo dono. */
    function escolherImagem(tipo, aoEscolher) {
      const lista = tipo === 'd' ? c.db.drinks : c.db.produtos, im = IM()[tipo], base = DadosIniciais.criar(); DadosIniciais.migrar(base);
      const nomes = new Map([...base[tipo === 'd' ? 'drinks' : 'produtos'], ...lista].map((x) => [x.id, x.nome]));
      const itens = Object.keys(im).map((id) => ({ id, nome: CORES[id] || nomes.get(id) || '', foto: im[id] })).filter((x) => x.nome);
      escolher({ titulo: 'Escolher imagem', aoEscolher, grupos: tipo === 'd' ? [{ nome: 'Por cor da bebida', itens: itens.filter((i) => CORES[i.id]) }, { nome: 'Drinks', itens: itens.filter((i) => !CORES[i.id]) }] : [{ nome: 'Produtos', itens }] });
    }

    /* ---------- ficha do drink ---------- */
    const ingredientes = (d) => d.receita.filter((l) => l.produtoId !== 'copo300').map((l) => (l.produtoId === M.FRUTAS_DO_EVENTO ? 'fruta à escolha' : (c.db.produtos.find((p) => p.id === l.produtoId) || {}).nome || '')).filter(Boolean);
    acoes.verDrink = ({ id }) => {
      const d = c.db.drinks.find((x) => x.id === id); if (!d) return;
      const copo = c.db.config.tiposCopo.find((x) => x.id === d.copo);
      janela({ titulo: d.nome, corpo: `${Fotos.img(Fotos.drink(d), 'grande', d.nome)}<p style="margin:14px 0 8px">${esc(d.descricao)}</p><p class="dica">Leva ${esc(ingredientes(d).join(', ').toLowerCase())}.${copo ? ` Servido em ${esc(copo.nome.toLowerCase())}.` : ''}</p>` });
    };

    /* ---------- cardápio visual, para mostrar ao cliente ---------- */
    let marcados = [], destino = null, grupoVisto = '*'; // destino: orçamento ou pedido que recebe a escolha
    acoes.abrirCardapio = ({ id, tipo }) => {
      destino = id ? { id, tipo } : null;
      const x = destino && alvoDaEscolha();
      marcados = !x ? [] : tipo === 'pedido' ? (x.cardapio || []).slice() : x.cardapio.map((k) => k.drinkId);
      location.hash = '#cardapio';
    };
    const alvoDaEscolha = () => (destino.tipo === 'pedido' ? c.db.pedidos.find((p) => p.id === destino.id) : c.acharOrc(destino.id));
    telas.cardapio = () => {
      if (destino && !alvoDaEscolha()) destino = null;
      marcados = marcados.filter((i) => c.db.drinks.some((d) => d.id === i));
      const grupos = M.GRUPOS_DRINK.map((g) => [g, c.db.drinks.filter((d) => c.grupoDe(d) === g)]).filter(([, l]) => l.length);
      if (grupoVisto !== '*' && !grupos.some(([g]) => g.id === grupoVisto)) grupoVisto = '*';
      const x = destino && alvoDaEscolha(), quem = x && (x.cliente || x.nome);
      $('#tela').innerHTML = `<div class="cab"><div><h1>Cardápio</h1><p>${quem ? `Escolha dos drinks de ${esc(quem)}.` : 'Mostre ao cliente: toque nos drinks que ele quer na festa.'}</p></div><button data-acao="modoCliente">${document.body.classList.contains('cliente') ? 'Sair do modo cliente' : 'Esconder o menu'}</button></div>
        ${busca('cartas', 'Procurar drink', 'Nome, fruta ou bebida')}
        <div class="fichas" role="group" aria-label="Tipos de drink">${[['*', 'Todos'], ...grupos.map(([g]) => [g.id, g.nome])].map(([id, nome]) => `<button data-acao="verGrupo" data-id="${id}" aria-pressed="${id === grupoVisto}">${nome}</button>`).join('')}</div>
        <div id="cartas" class="cartas">${grupos.filter(([g]) => grupoVisto === '*' || g.id === grupoVisto).map(([g, l]) => `<h2 class="corredor">${g.nome}</h2>${l.map((d) => { const sim = marcados.includes(d.id); return `<article class="carta${sim ? ' sim' : ''}" data-q="${esc(`${d.nome} ${d.descricao} ${ingredientes(d).join(' ')} ${g.nome}`)}">
          <button class="foto" data-acao="verDrink" data-id="${esc(d.id)}" aria-label="Ver ${esc(d.nome)} maior">${Fotos.img(Fotos.drink(d), 'capa-drink')}</button><b>${esc(d.nome)}</b><small>${esc(d.descricao)}</small>
          <button class="querer" data-acao="querer" data-id="${esc(d.id)}" aria-pressed="${sim}">${sim ? 'Escolhido' : 'Quero este'}</button></article>`; }).join('')}`).join('')}</div>
        <div class="barra"><div><span id="quantos"></span><div class="acoes"><button data-acao="limparEscolha">Limpar</button><button class="principal" data-acao="usarEscolha">${destino ? 'Usar estes drinks' : 'Criar orçamento'}</button></div></div></div>`;
      quantos();
    };
    const quantos = () => { $('#quantos').innerHTML = marcados.length ? `<strong>${marcados.length}</strong> ${marcados.length === 1 ? 'drink escolhido' : 'drinks escolhidos'}` : 'Nenhum drink escolhido'; };
    acoes.verGrupo = ({ id }) => { grupoVisto = id; redesenhar(); };
    acoes.modoCliente = () => { document.body.classList.toggle('cliente'); redesenhar(); };
    acoes.querer = ({ id }, b) => {
      const sim = !marcados.includes(id); marcados = sim ? [...marcados, id] : marcados.filter((x) => x !== id);
      b.textContent = sim ? 'Escolhido' : 'Quero este'; b.setAttribute('aria-pressed', sim); b.closest('.carta').classList.toggle('sim', sim); quantos();
    };
    acoes.limparEscolha = () => { marcados = []; redesenhar(); };
    acoes.usarEscolha = () => {
      if (!marcados.length) { avisar('Escolha pelo menos um drink.'); return; }
      document.body.classList.remove('cliente');
      if (!destino) { c.criarOrc({}, marcados); marcados = []; return; }
      const x = alvoDaEscolha(), { id, tipo } = destino;
      if (tipo === 'pedido') { x.cardapio = marcados.slice(); salvar(); location.hash = '#pedidos'; avisar(`Drinks guardados no pedido de ${x.nome}.`); }
      else if (x.status !== 'rascunho') { avisar('Reabra o orçamento para trocar os drinks.'); location.hash = `#orcamento-${id}`; }
      else { c.trocarCardapio(x, marcados); location.hash = `#orcamento-${id}`; }
      marcados = []; destino = null;
    };

    /* ---------- pedidos dos clientes ---------- */
    const SITP = { novo: 'Novo', conversa: 'Em conversa', orcado: 'Orçamento feito', fechado: 'Fechado', perdido: 'Não fechou' };
    const ORIGENS = ['WhatsApp', 'Instagram', 'Indicação', 'Festa anterior', 'Site', 'Facebook'];
    const zap = (fone, texto) => { let f = String(fone || '').replace(/\D/g, ''); if (f.length === 10 || f.length === 11) f = '55' + f; return `https://wa.me/${f.length >= 12 ? f : ''}?text=${encodeURIComponent(texto)}`; };
    const perguntas = (p) => [`Olá${p && p.nome ? `, ${p.nome}` : ''}! Aqui é da ${c.db.empresa.nome}. Para montar seu orçamento, copie as linhas abaixo e responda:`, '', ...M.PERGUNTAS.map(([k, r]) => `${r}: ${k === 'horas' ? `(o padrão é ${n2(c.db.config.horasPadrao)} horas)` : ''}`.trim())].join('\n');
    const nomesDrinks = (ids) => (ids || []).map((i) => (c.db.drinks.find((d) => d.id === i) || {}).nome).filter(Boolean).join(', ');
    telas.pedidos = () => {
      const l = c.db.pedidos.slice().sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || b.criadoEm.localeCompare(a.criadoEm));
      const bloco = (p) => {
        const id = esc(p.id), o = p.orcamentoId && c.acharOrc(p.orcamentoId), atrasado = p.status === 'conversa' && p.retorno && p.retorno <= hoje();
        const linha = [data(p.data), p.tipo, p.local, p.convidados ? `${n2(p.convidados)} convidados` : '', p.horas ? `${n2(p.horas)} h` : ''].filter(Boolean).join(' · ');
        return `<article class="bloco" data-q="${esc([p.nome, p.telefone, linha, p.drinks, nomesDrinks(p.cardapio), p.obs, p.origem, SITP[p.status]].join(' '))}"><div class="topo-bloco"><b>${esc(p.nome)}</b><small>${esc([p.origem, `recebido em ${data(p.criadoEm)}`].filter(Boolean).join(', '))}</small>
          <select data-campo="sitPedido" data-id="${id}" id="sp-${id}" aria-label="Situação do pedido de ${esc(p.nome)}">${Object.entries(SITP).map(([k, n]) => `<option value="${k}"${k === p.status ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
          <p>${esc(linha) || 'Faltam os dados da festa.'}</p>${p.cardapio && p.cardapio.length ? `<p class="dica">Drinks: ${esc(nomesDrinks(p.cardapio))}</p>` : p.drinks ? `<p class="dica">Pediu: ${esc(p.drinks)}</p>` : ''}${p.obs ? `<p class="dica">${esc(p.obs)}</p>` : ''}
          ${p.status === 'conversa' && p.retorno ? `<p class="dica">${atrasado ? '<span class="selo atencao">retornar</span> ' : ''}Retorno em ${data(p.retorno)}</p>` : ''}
          ${p.link && Local.lerLink(p.link) ? `<p class="dica"><a target="_blank" rel="noopener" href="${esc(Local.lerLink(p.link).link)}">Ver local no mapa</a>${Local.lerLink(p.link).vivo ? ' (localização em tempo real: peça o endereço fixo)' : ''}</p>` : ''}
          <div class="acoes">${o ? `<a class="botao principal" href="#orcamento-${esc(o.id)}">Ver orçamento</a>${c.G.selo(o)}` : `<button class="principal" data-acao="orcarPedido" data-id="${id}">Criar orçamento</button>`}
            <a class="botao" target="_blank" rel="noopener" href="${esc(zap(p.telefone, p.status === 'novo' ? perguntas(p) : `Olá, ${p.nome}!`))}">WhatsApp</a>${o ? '' : `<button data-acao="abrirCardapio" data-tipo="pedido" data-id="${id}">Escolher drinks</button>`}<button data-acao="editarPedido" data-id="${id}">Editar</button><button class="leve perigo" data-acao="excluirPedido" data-id="${id}">Excluir</button></div></article>`;
      };
      $('#tela').innerHTML = `<div class="cab"><div><h1>Pedidos</h1><p>Anote cada cliente que chama. Quando ele responder, o pedido vira orçamento com um toque.</p></div><div class="acoes"><button data-acao="colarPedido">Colar resposta do cliente</button><button class="principal" data-acao="editarPedido">Novo pedido</button></div></div>
        <section class="cartao">${l.length ? `${busca('lista-pedidos', 'Procurar pedido', 'Nome, telefone, data, local ou drink')}<div id="lista-pedidos">${Object.entries(SITP).map(([k, n]) => { const s = l.filter((p) => p.status === k); return s.length ? `<h2 class="corredor">${n} (${s.length})</h2>${s.map(bloco).join('')}` : ''; }).join('')}</div>` : `<div class="vazio" style="padding:20px"><h2>Nenhum pedido ainda</h2><p>Mande as perguntas para o cliente. Quando ele responder, use "Colar resposta do cliente" e o sistema preenche os dados.</p></div>`}
        <p style="margin-top:14px"><a class="botao" target="_blank" rel="noopener" href="${esc(zap('', perguntas()))}">Enviar perguntas pelo WhatsApp</a></p></section>`;
    };
    const achar = (id) => c.db.pedidos.find((p) => p.id === id);
    entradas.sitPedido = (el, { id }) => { const p = achar(id); p.status = el.value; salvar(); redesenhar(); if (p.status === 'conversa' && !p.retorno) avisar('Edite o pedido para marcar o dia do retorno.'); };
    acoes.excluirPedido = ({ id }) => { const p = achar(id); confirmar(`Excluir pedido de ${p.nome}`, 'O pedido some da lista. Se já existe orçamento, ele continua salvo.', 'Excluir', () => { c.db.pedidos = c.db.pedidos.filter((x) => x !== p); salvar(); redesenhar(); }); };
    acoes.editarPedido = ({ id }, b, lido) => {
      const p = id ? achar(id) : null, v = p || { status: 'novo', horas: c.db.config.horasPadrao, ...lido };
      const campo = (k, r, extra = '', dupla) => `<label${dupla ? ' class="dupla"' : ''}>${r}<input name="${k}" value="${esc(typeof v[k] === 'number' ? paraCampo(v[k]) : v[k])}" autocomplete="off" ${extra}></label>`;
      janela({
        titulo: p ? `Pedido de ${p.nome}` : 'Novo pedido',
        corpo: `<div class="grade">${campo('nome', 'Nome do cliente', 'list="clientes"', 1)}${campo('telefone', 'WhatsApp', 'type="tel"')}${campo('origem', 'Como chegou', 'list="origens"')}${campo('data', 'Data da festa', 'type="date"')}${campo('tipo', 'Tipo de festa')}${campo('convidados', 'Convidados', 'inputmode="numeric"')}${campo('horas', 'Duração em horas', 'inputmode="decimal"')}${campo('local', 'Local', '', 1)}${campo('link', 'Link do Google Maps', 'placeholder="Se o cliente mandou"', 1)}
          <label>Situação<select name="status">${Object.entries(SITP).map(([k, n]) => `<option value="${k}"${k === v.status ? ' selected' : ''}>${n}</option>`).join('')}</select></label>${campo('retorno', 'Retornar em', 'type="date"')}</div>
          <label style="margin-bottom:12px">Drinks que o cliente citou<textarea name="drinks" rows="2">${esc(v.drinks)}</textarea></label><label>Observações<textarea name="obs" rows="2">${esc(v.obs)}</textarea></label>${c.G.listaClientes()}<datalist id="origens">${ORIGENS.map((o) => `<option value="${o}">`).join('')}</datalist>`,
        aoSalvar: (f) => {
          const n = Object.fromEntries(['nome', 'telefone', 'origem', 'data', 'tipo', 'local', 'link', 'status', 'retorno', 'drinks', 'obs'].map((k) => [k, f[k].value.trim()]));
          if (!n.nome) return 'Informe o nome do cliente.';
          if (n.link && !Local.lerLink(n.link)) return 'O link não parece ser do Google Maps ou do Waze.';
          n.convidados = numero(f.convidados.value) ? Math.round(numero(f.convidados.value)) : null; n.horas = numero(f.horas.value);
          if (n.retorno && n.status === 'novo') n.status = 'conversa';
          if (!p || n.drinks !== (p.drinks || '')) n.cardapio = M.acharDrinks(n.drinks, c.db.drinks).map((d) => d.id);
          if (p) Object.assign(p, n); else c.db.pedidos.push({ id: novoId(), criadoEm: hoje(), orcamentoId: '', ...n });
          salvar(); if (location.hash.startsWith('#pedidos')) redesenhar(); else location.hash = '#pedidos';
        }
      });
    };
    acoes.colarPedido = () => janela({
      titulo: 'Colar resposta do cliente', botao: 'Ler resposta',
      corpo: '<p class="dica" style="margin-bottom:10px">Copie a mensagem no WhatsApp e cole aqui. O sistema lê nome, data, convidados, horas e drinks. Você confere antes de salvar.</p><label>Mensagem<textarea name="msg" rows="10"></textarea></label>',
      aoSalvar: (f) => {
        const lido = M.lerPedido(f.msg.value, hoje());
        if (!Object.values(lido).some(Boolean)) return 'Cole a mensagem do cliente.';
        if (!lido.horas) delete lido.horas;
        setTimeout(() => acoes.editarPedido({}, null, { origem: 'WhatsApp', ...lido }), 0);
      }
    });
    acoes.orcarPedido = ({ id }) => {
      const p = achar(id), padrao = c.db.config.horasPadrao || 5, h = p.horas || padrao, end = Local.vazio(), lido = p.link && Local.lerLink(p.link);
      if (lido && !lido.vivo) c.O.usarLink(end, lido);
      const o = c.criarOrc({ cliente: p.nome, telefone: p.telefone || '', data: p.data || '', tipo: p.tipo || '', local: p.local || '', end, convidados: p.convidados || null, horas: Math.min(h, padrao), horasExtra: h > padrao ? h - padrao : null }, p.cardapio || []);
      p.orcamentoId = o.id; p.status = 'orcado'; salvar();
    };
    /** A venda do orçamento atualiza o pedido que deu origem a ele. */
    const situacaoMudou = (o) => { const p = c.db.pedidos.find((x) => x.orcamentoId === o.id); if (p) p.status = M.vendido(o) ? 'fechado' : o.status === 'recusado' ? 'perdido' : 'orcado'; };

    /* ---------- lembretes ---------- */
    function lembretes() {
      const l = M.tarefas(c.db, hoje());
      if (!l.length) return '';
      const item = (t) => `<li><a href="#${t.tipo === 'pedido' ? 'pedidos' : t.tipo === 'agenda' ? 'agenda' : `${t.tipo}-${esc(t.item.id)}`}"><b>${esc(t.item.nome || t.item.cliente || t.item.numero)}</b></a> ${esc(t.texto)}${t.tipo === 'orcamento' && t.texto.startsWith('sem resposta') ? ` <a target="_blank" rel="noopener" href="${esc(zap(t.item.telefone, `Olá, ${t.item.cliente}! Conseguiu ver o orçamento ${t.item.numero}? Posso reservar a data ${data(t.item.data)} para você?`))}">Lembrar no WhatsApp</a>` : ''}</li>`;
      return `<section class="cartao"><h2>Para fazer</h2><ul class="tarefas">${l.slice(0, 5).map(item).join('')}</ul>${l.length > 5 ? `<details><summary>Mais ${l.length - 5}</summary><ul class="tarefas">${l.slice(5).map(item).join('')}</ul></details>` : ''}</section>`;
    }

    /* ---------- checklist da festa ---------- */
    function htmlChecklist(o) {
      const linhas = String(c.db.config.checklist || '').split('\n').map((x) => x.trim()).filter(Boolean), feito = o.checklist || {}, itens = linhas.filter((x) => !x.startsWith('##'));
      return `<section class="cartao" id="checklist"><h2>Checklist da festa</h2><p class="dica"><b id="ck-n">${itens.filter((x) => feito[x]).length} de ${itens.length}</b> prontos. Mude a lista em <a href="#ajustes">Ajustes</a>.</p>
        ${linhas.map((x, n) => (x.startsWith('##') ? `<h3 class="corredor">${esc(x.slice(2).trim())}</h3>` : `<div class="compra ${feito[x] ? 'ok' : ''}"><label class="marcar"><input type="checkbox" id="ck-${n}" data-campo="ck" value="${esc(x)}" ${feito[x] ? 'checked' : ''}><b>${esc(x)}</b></label></div>`)).join('') || '<p class="dica">Lista vazia.</p>'}</section>`;
    }
    entradas.ck = (el) => {
      const o = c.orc; o.checklist = o.checklist || {}; if (el.checked) o.checklist[el.value] = true; else delete o.checklist[el.value];
      salvar(); el.closest('.compra').classList.toggle('ok', el.checked); const t = $$('[data-campo=ck]'); $('#ck-n').textContent = `${t.filter((x) => x.checked).length} de ${t.length}`;
    };

    /* ---------- busca geral ---------- */
    const TELAS = [['orcamentos', 'Orçamentos', 'lista vendas mes total situacao'], ['pedidos', 'Pedidos', 'clientes interessados contato retorno'], ['cardapio', 'Cardápio visual', 'mostrar cliente fotos drinks'], ['agenda', 'Agenda', 'calendario festas datas quadro tarefas cartoes lembretes'], ['ordens', 'Ordens de serviço', 'os equipe montagem local endereco mapa'], ['clientes', 'Clientes', 'telefone cpf endereco'], ['drinks', 'Drinks', 'receitas pacotes'], ['produtos', 'Produtos e preços', 'estoque fornecedor bebidas frutas'], ['referencias', 'Referências', 'consumo real'], ['ajustes', 'Ajustes', 'hora extra duracao copos contrato logo cores backup copia checklist lucro margem avisos lembretes github sincronizar chave computador mercado']];
    acoes.buscaGeral = () => janela({
      titulo: 'Buscar em tudo', corpo: '<label>O que você procura<input type="search" id="tudo" autocomplete="off" placeholder="Cliente, drink, produto, data ou tela"></label><div id="achados" class="opcoes" style="margin-top:12px"></div>',
      aoMontar: (d) => {
        const ver = () => {
          const t = $('#tudo', d).value.trim(), ok = (...x) => M.combina(x.join(' '), t);
          const link = (href, nome, texto, foto, acao = '') => `<a class="opcao" href="${href}" ${acao}>${foto === undefined ? '' : Fotos.img(foto)}<span><b>${esc(nome)}</b>${texto ? `<small>${esc(texto)}</small>` : ''}</span></a>`;
          const g = !t ? [['Telas', TELAS.map(([h, n]) => link(`#${h}`, n))]] : [
            ['Orçamentos', c.db.orcamentos.filter((o) => ok(o.cliente, c.O.localTexto(o), o.tipo, o.numero, data(o.data), c.G.SIT[o.status])).map((o) => link(`#orcamento-${esc(o.id)}`, o.cliente || o.numero, [o.numero, data(o.data), o.tipo, moeda(M.resumo(o).total)].filter(Boolean).join(', ')))],
            ['Agenda', c.db.agenda.filter((k) => ok(k.titulo, k.obs, k.responsavel, data(k.data), ...(k.etiquetas || []))).map((k) => link('#agenda', k.titulo, [data(k.data), k.hora].filter(Boolean).join(' às '), undefined, `data-filtro="agenda" data-termo="${esc(k.titulo)}"`))],
            ['Pedidos', c.db.pedidos.filter((p) => ok(p.nome, p.telefone, p.local, p.tipo, data(p.data), p.drinks)).map((p) => link('#pedidos', p.nome, [SITP[p.status], data(p.data), p.tipo].filter(Boolean).join(', '), undefined, `data-filtro="lista-pedidos" data-termo="${esc(p.nome)}"`))],
            ['Clientes', c.db.clientes.filter((x) => ok(x.nome, x.telefone, x.endereco)).map((x) => link('#clientes', x.nome, x.telefone, undefined, `data-filtro="lista-clientes" data-termo="${esc(x.nome)}"`))],
            ['Drinks', c.db.drinks.filter((x) => ok(x.nome, x.descricao, ingredientes(x).join(' '))).map((x) => link('#drinks', x.nome, x.descricao, Fotos.drink(x), `data-filtro="lista-drinks" data-termo="${esc(x.nome)}"`))],
            ['Produtos', c.db.produtos.filter((x) => ok(x.nome, x.marca)).map((x) => link('#produtos', nomeItem(x), `${x.unidade}, ${moeda(M.precoReferencia(x))}`, Fotos.produto(x), `data-filtro="lista-produtos" data-termo="${esc(x.nome)}"`))],
            ['Telas', TELAS.filter((x) => ok(...x)).map(([h, n]) => link(`#${h}`, n))]];
          const com = g.filter(([, l]) => l.length);
          $('#achados', d).innerHTML = com.map(([n, l]) => `<h3 class="corredor">${n} (${l.length})</h3>${l.slice(0, 12).join('')}${l.length > 12 ? '<p class="dica">Digite mais para refinar.</p>' : ''}`).join('') || `<p class="dica">Nada encontrado para "${esc(t)}".</p>`;
        };
        ver(); $('#tudo', d).addEventListener('input', ver);
        d.addEventListener('click', (e) => {
          const a = e.target.closest('a.opcao'); if (!a) return;
          e.preventDefault(); d.close(); d.remove(); document.body.classList.remove('cliente');
          const { filtro, termo } = a.dataset, h = a.getAttribute('href');
          c.irPara(h, () => { if (filtro) filtros[filtro] = termo; });
        });
        setTimeout(() => $('#tudo', d).focus(), 0);
      }
    });

    return { Fotos, busca, reaplicar, limparFiltros, escolher, escolherProduto, escolherImagem, lembretes, htmlChecklist, situacaoMudou, ingredientes };
  }
})(self);
