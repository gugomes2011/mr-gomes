/* Telas e armazenamento. As contas ficam em motor.js; o documento/PDF em documento.js. */
(function () {
  'use strict';
  const M = Motor, D = Documento, esc = D.esc;
  const CHAVE = 'mr-gomes-orcamentos';
  const APP = window.AppAndroid || null; // ponte do aplicativo Android: grava em arquivo e abre o menu de compartilhar
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const copiar = (o) => JSON.parse(JSON.stringify(o));
  const hoje = () => new Date().toLocaleDateString('sv');
  const cat = (id) => M.CATEGORIAS.find((c) => c.id === id) || M.CATEGORIAS[M.CATEGORIAS.length - 1];

  /* ---------- formatos ---------- */
  const moeda = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
  const n2 = (v, casas = 2) => (v || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas });
  const paraCampo = (v, casas = 4) => (v === null || v === undefined ? '' : v.toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: casas }));
  const data = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  /** Aceita 1.234,50 / 12,5 / 12.5. Vazio, negativo ou inválido devolve null. */
  function numero(t) {
    let s = String(t === undefined || t === null ? '' : t).replace(/[R$\s]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  function plural(u, n) {
    if (n === 1 || /^(kg|g|ml|l|un)$/i.test(u)) return u;
    if (/[rz]$/.test(u)) return u + 'es';
    if (/m$/.test(u)) return u.slice(0, -1) + 'ns';
    if (/il$/.test(u)) return u.slice(0, -1) + 's';
    if (/[aeou]l$/.test(u)) return u.slice(0, -1) + 'is';
    return /s$/.test(u) ? u : u + 's';
  }
  function emBase(q, base) {
    if (q >= 1000 && base === 'ml') return n2(q / 1000) + ' L';
    if (q >= 1000 && base === 'g') return n2(q / 1000) + ' kg';
    return `${n2(q, q < 10 ? 2 : 0)} ${plural(base, q)}`;
  }
  const embalagem = (i) => (i.porEmbalagem === 1 && i.base === i.unidade) || emBase(i.porEmbalagem, i.base) === '1 ' + i.unidade
    ? '' : emBase(i.porEmbalagem, i.base);
  function qtdTexto(i) {
    const q = M.qtdItem(i), e = embalagem(i);
    return `${n2(q)} ${plural(i.unidade, q)}${e ? ` (${e}${q > 1 ? ' cada' : ''})` : ''}`;
  }
  const nomeItem = (i) => i.nome + (i.marca ? ` ${i.marca}` : '');

  /* ---------- armazenamento ---------- */
  const valido = (d) => d && typeof d === 'object' && ['produtos', 'drinks', 'referencias', 'orcamentos'].every((k) => Array.isArray(d[k])) && d.config && d.empresa;
  let db, naoSalvo = null; // naoSalvo: orçamento aberto em branco, ainda sem nenhum dado
  /** Cópias e dados antigos ganham os campos criados depois. */
  function completar(d) {
    const b = DadosIniciais.criar();
    return { ...b, ...d, config: { ...b.config, ...d.config }, empresa: { ...b.empresa, ...d.empresa } };
  }
  function carregar() {
    let texto = null;
    try { texto = APP ? APP.ler() : localStorage.getItem(CHAVE); } catch (e) { /* navegador sem armazenamento: começa do zero */ }
    if (!texto) return DadosIniciais.criar();
    try {
      const d = JSON.parse(texto);
      if (valido(d)) return completar(d);
    } catch (e) { /* cai na cópia abaixo */ }
    try { if (APP) APP.guardarDanificado(texto); else localStorage.setItem(`${CHAVE}-danificado-${Date.now()}`, texto); } catch (e) { /* segue com o cadastro inicial */ }
    return DadosIniciais.criar();
  }
  /* Na versão publicada os dados ficam na nuvem; aberto do disco, ficam no navegador. */
  const QUADRO = !!(window.claude && window.claude.use); // página dentro do Claude, onde o navegador não baixa arquivos sozinho
  const NUVEM = !window.MODO_LOCAL && !window.MODO_WEB && (!!(window.claude && window.claude.use) || location.protocol === 'https:');
  let nuvem = null, downloads = null;
  /** Guarda neste aparelho e avisa a sincronização e os lembretes. */
  function salvar() {
    if (NUVEM) return !!nuvem && nuvem.sujar();
    const ok = gravarLocal(); S.sujar(); Ag.agendar(); return ok;
  }
  function gravarLocal() {
    if (NUVEM) return true;
    if (APP) { if (APP.gravar(JSON.stringify(db))) return true; avisar('Não foi possível salvar. Confira o espaço livre no celular.'); return false; }
    try { localStorage.setItem(CHAVE, JSON.stringify(db)); return true; }
    catch (e) { avisar('Não foi possível salvar: o armazenamento do navegador está cheio ou bloqueado.'); return false; }
  }
  function avisar(texto) {
    const d = document.createElement('div');
    d.textContent = texto; $('#avisos').append(d);
    while ($('#avisos').children.length > 2) $('#avisos').firstChild.remove();
    setTimeout(() => d.remove(), 4500);
  }

  /* ---------- janelas ---------- */
  function janela({ titulo, corpo, botao = 'Salvar', perigo, aoMontar, aoSalvar }) {
    const d = document.createElement('dialog');
    d.innerHTML = `<form novalidate><h2>${esc(titulo)}</h2>${corpo}<p class="falha" role="alert"></p>
      <div class="rodape"><button type="button" data-fechar>${aoSalvar ? 'Cancelar' : 'Fechar'}</button>
      ${aoSalvar ? `<button class="${perigo ? 'perigo' : 'principal'}">${esc(botao)}</button>` : ''}</div></form>`;
    document.body.append(d);
    const fechar = () => { d.close(); d.remove(); };
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => { if (e.target.closest('[data-fechar]')) fechar(); });
    $('form', d).addEventListener('submit', (e) => {
      e.preventDefault();
      if (!aoSalvar) { document.activeElement.blur(); return; } // Enter na busca só recolhe o teclado
      const erro = aoSalvar(e.target);
      if (typeof erro === 'string') $('.falha', d).textContent = erro; else fechar();
    });
    if (aoMontar) aoMontar(d);
    d.showModal();
    return d;
  }
  const confirmar = (titulo, texto, botao, fazer, perigo = true) =>
    janela({ titulo, corpo: `<p>${esc(texto)}</p>`, botao, perigo, aoSalvar: () => { fazer(); } });

  /* ---------- desenho e eventos ---------- */
  const acoes = {}, entradas = {}, telas = {};
  let apertado = false, pendente = false;
  addEventListener('pointerdown', () => { apertado = true; }, true);
  for (const ev of ['pointerup', 'pointercancel']) {
    addEventListener(ev, () => setTimeout(() => { apertado = false; if (pendente) { pendente = false; atualizar(); } }, 30), true);
  }
  /** Redesenha as partes vivas sem perder o foco nem engolir o clique em andamento. */
  let atualizar = () => {};
  function pedirAtualizacao() {
    if (apertado) { pendente = true; return; }
    setTimeout(() => atualizar(), 0);
  }
  function trocar(el, html) {
    if (!el) return;
    const foco = document.activeElement, id = el.contains(foco) ? foco.id : '';
    const abertos = $$('details[open]', el).map((d) => d.id);
    el.innerHTML = html;
    abertos.forEach((i) => { const d = i && document.getElementById(i); if (d) d.open = true; });
    A.reaplicar(el);
    if (id) { const novo = document.getElementById(id); if (novo) { novo.focus({ preventScroll: true }); if (novo.select && novo.type === 'text') novo.select(); } }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acao]');
    if (b && acoes[b.dataset.acao]) acoes[b.dataset.acao](b.dataset, b);
  });
  for (const tipo of ['input', 'change']) {
    document.addEventListener(tipo, (e) => {
      const el = e.target;
      if (!el.dataset || !el.dataset.campo) return;
      if ((el.dataset.vivo !== undefined ? 'input' : 'change') !== tipo) return;
      entradas[el.dataset.campo](el, el.dataset);
    });
  }

  const MENU = [['orcamentos', 'Orçamentos'], ['pedidos', 'Pedidos'], ['agenda', 'Agenda'], ['ordens', 'Ordens'], ['cardapio', 'Cardápio'], ['clientes', 'Clientes'], ['drinks', 'Drinks'], ['produtos', 'Produtos'], ['referencias', 'Referências'], ['ajustes', 'Ajustes']];
  function identidade() {
    const e = db.empresa, r = document.documentElement.style;
    r.setProperty('--cor', e.cor); r.setProperty('--destaque', e.destaque);
    r.setProperty('--sobre-cor', D.clara(e.cor) ? '#1d2521' : '#fff');
    r.setProperty('--sobre-destaque', D.clara(e.destaque) ? '#1d2521' : '#fff');
    $('#marca').innerHTML = e.logo ? `<img src="${esc(e.logo)}" alt="${e.logoComNome ? '' : esc(e.nome)}">${e.logoComNome ? `<span>${esc(e.nome)}</span>` : ''}` : esc(e.nome);
  }
  let telaAberta = null, aoAbrir = null;
  /** Abre uma tela já com alguma coisa preparada, como a busca preenchida. */
  function irPara(h, preparar) { aoAbrir = preparar; if (location.hash === h) { telaAberta = null; navegar(); } else location.hash = h; }
  function navegar() {
    if (telaAberta !== location.hash) { A.limparFiltros(); telaAberta = location.hash; }
    if (aoAbrir) { aoAbrir(); aoAbrir = null; }
    const [rota, id] = location.hash.slice(1).split('-');
    const tela = telas[rota] ? rota : 'orcamentos';
    const ativa = ['orcamento', 'previa', 'compras'].includes(tela) ? 'orcamentos' : tela === 'os' ? 'ordens' : tela;
    $('#menu').innerHTML = MENU.map(([k, n]) => `<a href="#${k}"${k === ativa ? ' aria-current="page"' : ''}>${n}</a>`).join('');
    identidade(); atualizar = () => {};
    if (tela !== 'cardapio') document.body.classList.remove('cliente');
    telas[tela](id); A.reaplicar($('#tela')); scrollTo(0, 0);
  }
  const redesenhar = () => { const y = scrollY; navegar(); scrollTo(0, y); };
  addEventListener('storage', (e) => { if (!NUVEM && e.key === CHAVE) { db = carregar(); redesenhar(); avisar('Dados atualizados por outra aba.'); } });

  /* ---------- orçamentos: regras ---------- */
  function novoOrcamento() {
    return {
      id: novoId(), numero: '', status: 'rascunho', criadoEm: hoje(), emitidoEm: '',
      cliente: '', telefone: '', data: '', tipo: '', local: '', end: Local.vazio(), os: { status: '', inicio: '', montagem: '', contato: '', equipe: [], obs: '' }, convidados: null, horas: db.config.horasPadrao || null, horasExtra: null, valorHoraExtra: db.config.valorHoraExtra || null, perfil: 'normal',
      copos: db.config.copoPadrao || 'descartavel', tacas: [],
      cardapio: [], frutas: [], itens: [], outros: [], maoDeObra: null, obs: '',
      lucro: { tipo: 'pct', valor: db.config.lucroPadrao === undefined ? null : db.config.lucroPadrao },
      sinal: null, sinalAte: '', saldoAte: '', pagamentos: [],
      condicoes: db.empresa.condicoes || '', validadeDias: db.empresa.validadeDias,
      opcoes: { fotos: true, materiais: true, precos: false, maoDeObra: false, horaExtra: true }
    };
  }
  const acharOrc = (id) => db.orcamentos.find((o) => o.id === id) || (naoSalvo && naoSalvo.id === id ? naoSalvo : null);
  function gravarOrc(o) {
    if (!db.orcamentos.includes(o)) {
      const ano = hoje().slice(0, 4);
      db.sequencia[ano] = (db.sequencia[ano] || 0) + 1;
      o.numero = `${ano}-${String(db.sequencia[ano]).padStart(3, '0')}`;
      db.orcamentos.unshift(o);
      if (naoSalvo === o) naoSalvo = null;
    }
    return salvar();
  }
  function itemDe(p, compra, antigo, novosPrecos) {
    return C.precificar({
      produtoId: p.id, nome: p.nome, marca: p.marca, categoria: p.categoria,
      unidade: p.unidade, porEmbalagem: p.porEmbalagem, base: p.base,
      compra, qtdManual: antigo ? antigo.qtdManual : null,
      precoManual: !!(antigo && antigo.precoManual),
      removido: !!(antigo && antigo.removido), avulso: !!(antigo && antigo.avulso), detalhe: null
    }, p, antigo, novosPrecos);
  }
  /** Refaz as quantidades preservando edições. Preços só mudam quando novosPrecos é pedido. */
  function recalcular(o, novosPrecos) {
    const r = M.calcular(db, o);
    const antigos = new Map(o.itens.map((i) => [i.produtoId, i]));
    const itens = r.itens.map((it) => {
      const p = db.produtos.find((x) => x.id === it.produtoId);
      const item = itemDe(p, it.compra, antigos.get(p.id), novosPrecos);
      item.detalhe = { necessario: it.necessario, aprendido: it.aprendido, origens: it.origens };
      antigos.delete(p.id);
      return item;
    });
    for (const a of antigos.values()) {
      if (!a.avulso) continue;
      const p = db.produtos.find((x) => x.id === a.produtoId);
      itens.push(p ? itemDe(p, 0, a, novosPrecos) : { ...a, compra: 0, detalhe: null });
    }
    o.itens = itens;
    o.doses = r.doses;
    o.porDrink = r.porDrink;
    o.avisos = r.avisos;
    const tacas = new Map((o.tacas || []).map((c) => [c.id, c]));
    o.tacas = M.copos(db, o, r.porDrink).map((c) => {
      const a = tacas.get(c.id), tipo = db.config.tiposCopo.find((t) => t.id === c.id);
      return { ...c, qtdManual: a ? a.qtdManual : null, valorManual: !!(a && a.valorManual), valor: a && a.valorManual ? a.valor : tipo.valor };
    });
  }
  function pendencias(o) {
    const faltam = [], conferir = [];
    if (!o.cliente.trim()) faltam.push('nome do cliente');
    if (!o.data) faltam.push('data do evento');
    if (!o.convidados) faltam.push('quantidade de convidados');
    if (!o.horas) faltam.push('duração do evento');
    if (!o.cardapio.length) faltam.push('cardápio de drinks');
    if (o.maoDeObra === null) faltam.push('valor da mão de obra');
    if (!o.lucro || o.lucro.valor === null) conferir.push('Lucro não informado: o total só cobre os custos.');
    const vivos = o.itens.filter((i) => !i.removido && M.qtdItem(i) > 0);
    const zero = vivos.filter((i) => !i.preco), est = vivos.filter((i) => i.preco && i.estimado);
    if (o.horasExtra && !o.valorHoraExtra) conferir.push('Hora extra sem valor: só as bebidas dela entraram no total.');
    if (zero.length) conferir.push(`Sem preço: ${zero.map((i) => i.nome).join(', ')}.`);
    const duvida = vivos.filter((i) => i.fonte === 'mercado' && i.mer && !i.mer.ok);
    if (duvida.length) conferir.push(`Preço de mercado ainda não conferido: ${duvida.slice(0, 6).map((i) => i.nome).join(', ')}${duvida.length > 6 ? ` e mais ${duvida.length - 6}` : ''}.`);
    if (est.length) conferir.push(`Preço ainda estimado pelo sistema: ${est.map((i) => i.nome).join(', ')}.`);
    return { faltam, conferir };
  }

  let G, A, O, Ag, C, S; // gestão, atendimento, ordens e endereço, agenda, mercado e sincronização
  const fotoDe = Atendimento.Fotos.drink, img = Atendimento.Fotos.img, fotoProduto = Atendimento.Fotos.produto;
  let orc = null, vista = 'cliente'; // orçamento aberto e documento mostrado na prévia

  /* ---------- tela: lista de orçamentos ---------- */
  telas.orcamentos = () => {
    vista = 'cliente';
    const semBackup = !NUVEM && !S.ligada() && db.orcamentos.length && (!db.ultimoBackup || Date.now() - db.ultimoBackup > 30 * 864e5);
    $('#tela').innerHTML = `<div class="cab"><h1>Orçamentos</h1><button class="principal" data-acao="novo">Novo orçamento</button></div>
      ${semBackup ? `<p class="alerta">Os dados ficam só ${APP ? 'neste celular' : 'neste navegador'}. Guarde uma cópia de segurança ou ligue a sincronização em <a href="#ajustes">Ajustes</a>.</p>` : ''}
      ${A.lembretes()}${db.orcamentos.length ? G.painel() : ''}
      ${db.orcamentos.length ? `<section class="cartao"><div class="grade"><label class="dupla">Buscar por cliente, local, tipo ou número<input type="search" id="busca" data-campo="busca" data-vivo value="${esc(filtro.termo)}"></label>
      <label>Situação<select id="filtro" data-campo="filtro"><option value="">Todas</option>${Object.entries(G.SIT).map(([k, n]) => `<option value="${k}"${k === filtro.sit ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <table class="lista"><thead><tr><th>Cliente</th><th>Evento</th><th>Situação</th><th class="dir">Total</th><th></th></tr></thead><tbody id="linhas"></tbody></table></section>`
      : `<section class="cartao vazio">${db.empresa.logo ? `<img class="capa-logo" src="${esc(db.empresa.logo)}" alt="">` : ''}<h2>Nenhum orçamento ainda</h2><p>Informe os dados do evento, escolha os drinks e o sistema monta a lista de compras e o valor total.</p><button class="principal" data-acao="novo">Criar o primeiro orçamento</button></section>`}`;
    linhasOrc();
  };
  const filtro = { termo: '', sit: '' };
  function linhasOrc() {
    const el = $('#linhas'); if (!el) return;
    const achados = db.orcamentos.filter((o) => M.combina([o.cliente, O.localTexto(o), o.tipo, o.numero, data(o.data)].join(' '), filtro.termo) && (!filtro.sit || o.status === filtro.sit));
    el.innerHTML = achados.map((o) => `<tr>
      <td><a href="#orcamento-${esc(o.id)}"><b>${esc(o.cliente || 'Sem nome')}</b></a> <small>${esc(o.numero)}</small></td>
      <td data-r="Evento">${esc(data(o.data) || 'Sem data')}<small>${esc(o.tipo)}${o.tipo && o.convidados ? ', ' : ''}${o.convidados ? `${n2(o.convidados)} convidados` : ''}</small></td>
      <td data-r="Situação">${o.status === 'rascunho' ? G.selo(o) : G.seletor(o)}</td>
      <td data-r="Total" class="dir"><b>${moeda(M.resumo(o).total)}</b></td>
      <td><div class="acoes"><a class="botao" href="#previa-${esc(o.id)}">Visualizar</a><a class="botao" href="#compras-${esc(o.id)}">Compras</a><button data-acao="duplicar" data-id="${esc(o.id)}">Duplicar</button><button class="leve perigo" data-acao="excluirOrc" data-id="${esc(o.id)}">Excluir</button></div></td></tr>`).join('')
      || '<tr><td colspan="5">Nenhum orçamento encontrado.</td></tr>';
  }
  entradas.busca = (el) => { filtro.termo = el.value; linhasOrc(); };
  entradas.filtro = (el) => { filtro.sit = el.value; linhasOrc(); };
  function novo(dados) { naoSalvo = { ...novoOrcamento(), ...dados }; location.hash = `#orcamento-${naoSalvo.id}`; }
  acoes.novo = () => novo();
  const escolhido = (id) => { const d = db.drinks.find((x) => x.id === id); return { drinkId: id, nome: d.nome, descricao: d.descricao, peso: d.peso }; };
  /** Orçamento já salvo e calculado, vindo de um pedido ou do cardápio visual. */
  function criarOrc(dados, ids) {
    const o = { ...novoOrcamento(), ...dados, cardapio: ids.filter((i) => db.drinks.some((d) => d.id === i)).map(escolhido) };
    recalcular(o); gravarOrc(o); location.hash = `#orcamento-${o.id}`;
    avisar(`Orçamento ${o.numero} criado.`); return o;
  }
  function trocarCardapio(o, ids) {
    o.cardapio = ids.map((i) => o.cardapio.find((c) => c.drinkId === i) || escolhido(i)); o.pacote = ''; recalcular(o); gravarOrc(o);
  }
  acoes.duplicar = ({ id }) => {
    const o = { ...copiar(acharOrc(id)), id: novoId(), numero: '', status: 'rascunho', criadoEm: hoje(), emitidoEm: '', cliente: '', telefone: '', data: '', maoDeObra: null,
      pagamentos: [], sinal: null, sinalAte: '', saldoAte: '', aprovadoEm: '', enviadoEm: '', checklist: {}, compras: {}, estoqueUsado: {}, fechado: false, coluna: '', etiquetas: [], lembretes: null, end: Local.vazio(), os: { status: '', inicio: '', montagem: '', contato: '', equipe: [], obs: '' } };
    recalcular(o, true); gravarOrc(o);
    location.hash = `#orcamento-${o.id}`;
    avisar('Cópia criada com os preços atuais. Informe cliente, data e mão de obra.');
  };
  acoes.excluirOrc = ({ id }) => {
    const o = acharOrc(id);
    confirmar('Excluir orçamento', `O orçamento ${o.numero} de ${o.cliente || 'cliente sem nome'} será apagado. Não dá para desfazer.`, 'Excluir', () => {
      db.orcamentos = db.orcamentos.filter((x) => x !== o); salvar(); navegar();
    });
  };

  /* ---------- tela: edição do orçamento ---------- */
  const TIPOS = ['Casamento', 'Aniversário', 'Formatura', 'Festa de 15 anos', 'Corporativo', 'Confraternização'];
  telas.orcamento = (id) => {
    vista = 'cliente';
    orc = acharOrc(id);
    if (!orc) { location.hash = 'orcamentos'; return; }
    const o = orc, fim = o.status !== 'rascunho';
    if (C.renovar(o) && o.numero) salvar();
    const campo = (nome, rotulo, extra = '', classe = '') => `<label class="${classe}">${rotulo}<input id="ev-${nome}" data-campo="evento" data-nome="${nome}" data-vivo value="${esc(typeof o[nome] === 'number' ? paraCampo(o[nome]) : o[nome])}" ${extra}></label>`;
    $('#tela').innerHTML = `<div class="cab"><div><h1>${o.numero ? `Orçamento ${esc(o.numero)}` : 'Novo orçamento'}</h1><p>${o.fechado ? 'Festa fechada, com sobras e consumo registrados.' : fim ? 'Para alterar o evento ou os materiais, reabra o orçamento.' : 'As alterações são salvas automaticamente.'}</p></div>
      <div class="acoes">${fim ? G.seletor(o) : ''}${o.numero ? `<a class="botao" href="#os-${esc(o.id)}">Ordem de serviço</a>` : ''}<a class="botao" href="#compras-${esc(o.id)}">Lista de compras</a>${fim && !o.fechado ? '<button data-acao="reabrir">Reabrir para editar</button>' : ''}</div></div>
    <fieldset ${fim ? 'disabled' : ''} style="border:0;padding:0;margin:0;min-width:0">
      <section class="cartao"><h2>Evento</h2><div class="grade">
        ${campo('cliente', 'Nome do cliente', 'list="clientes" autocomplete="off"', 'dupla')}
        ${campo('telefone', 'WhatsApp do cliente', 'type="tel" placeholder="(00) 00000-0000" autocomplete="off"')}
        ${campo('data', 'Data do evento', 'type="date"')}
        <label>Horário de início<input type="time" id="os-inicio" data-campo="os" data-nome="inicio" value="${esc((o.os || {}).inicio)}"></label>
        ${campo('tipo', 'Tipo de evento', 'list="tipos" autocomplete="off"')}
        ${campo('convidados', 'Convidados', 'inputmode="numeric"')}
        ${campo('horas', `Horas contratadas (padrão ${n2(db.config.horasPadrao)})`, 'inputmode="decimal"')}
        ${campo('horasExtra', 'Horas extras', 'inputmode="decimal" placeholder="0"')}
        ${campo('valorHoraExtra', 'Valor de cada hora extra (R$)', 'inputmode="decimal" placeholder="Informe o valor"')}
        <label>Consumo do público<select data-campo="evento" data-nome="perfil">${db.config.perfis.map((p) => `<option value="${p.id}"${p.id === o.perfil ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>
        ${campo('local', 'Nome do lugar (salão, chácara…)', 'autocomplete="off"', 'dupla')}
      </div><datalist id="tipos">${TIPOS.map((t) => `<option value="${t}">`).join('')}</datalist>${G.listaClientes()}<div id="p-hora"></div><div id="p-conflito"></div></section>
      <section class="cartao"><h2>Endereço da festa</h2>${O.botaoCliente(o)}${O.htmlEndereco('orc')}</section>
      <section class="cartao"><h2>Cardápio</h2><p class="dica">A preferência divide as doses entre os drinks: 2 sai o dobro de 1.</p><div id="p-cardapio"></div></section>
      <section class="cartao"><h2>Copos</h2><div id="p-copos"></div></section>
      <section class="cartao"><h2>Lista de materiais</h2><div id="p-materiais"></div></section>
      <section class="cartao"><h2>Mão de obra, outros custos e lucro</h2>
        <div style="max-width:300px"><label>Mão de obra deste evento (R$)<input id="mao" class="num" inputmode="decimal" data-campo="maoDeObra" data-vivo value="${esc(paraCampo(o.maoDeObra, 2))}" placeholder="Informe o valor"></label></div>
        <p class="dica" style="margin:6px 0 18px">O sistema nunca calcula este valor. Considere convidados, horas, equipe, deslocamento e complexidade.</p>
        <div id="p-outros"></div><button data-acao="addOutro">Adicionar outro custo</button>${G.htmlLucro(o)}</section>
      <section class="cartao"><h2>Resumo financeiro</h2><div id="p-resumo"></div></section>
      <section class="cartao"><h2>Textos do orçamento</h2><div class="grade">
        <label>Condições de pagamento e reserva<textarea rows="3" data-campo="evento" data-nome="condicoes" data-vivo>${esc(o.condicoes)}</textarea></label>
        <label>Observações para o cliente<textarea rows="3" data-campo="evento" data-nome="obs" data-vivo>${esc(o.obs)}</textarea></label></div></section>
    </fieldset>
    <section class="cartao"><h2>Pagamentos</h2><div id="p-pagamentos"></div></section>
    <div class="barra"><div><span>Total <strong id="p-total"></strong></span><div class="acoes">${fim ? '' : '<button data-acao="salvarOrc">Salvar</button>'}<a class="botao principal" href="#previa-${esc(o.id)}">Visualizar orçamento</a></div></div></div>`;
    atualizar = () => { $('#p-hora').innerHTML = htmlHora(o); trocar($('#p-cardapio'), htmlCardapio(o)); filtrarDrinks(); trocar($('#p-copos'), htmlCopos(o)); trocar($('#p-materiais'), htmlMateriais(o)); trocar($('#p-outros'), htmlOutros(o)); trocar($('#p-conflito'), G.htmlConflito(o)); trocar($('#p-pagamentos'), G.htmlPagamentos(o)); htmlTotais(o); };
    atualizar(); if (!fim) C.atualizar();
  };
  const horasTexto = (h) => `${n2(h)} ${h === 1 ? 'hora' : 'horas'}`;
  /** Explica a duração e simula quanto o total subiria com mais uma hora. */
  function htmlHora(o) {
    if (!o.horas || !o.convidados || !o.cardapio.length) return '';
    const mais = copiar(o); mais.horasExtra = (o.horasExtra || 0) + 1; recalcular(mais);
    const sobe = Math.max(0, M.resumo(mais).total - M.resumo(o).total), servico = o.valorHoraExtra || 0;
    return `<p class="dica" style="margin-top:12px">${o.horasExtra ? `Festa de ${horasTexto(o.horas)} mais ${horasTexto(o.horasExtra)} extra${o.horasExtra === 1 ? '' : 's'}: bebidas calculadas para ${horasTexto(M.horasTotais(o))}. ` : ''}Com ${o.horasExtra ? 'mais uma' : 'uma'} hora extra, o total sobe <b>${moeda(sobe)}</b>: ${moeda(servico)} de serviço e ${moeda(sobe - servico)} de bebidas, materiais e lucro.${servico ? '' : ' Informe quanto você cobra pelo serviço de cada hora extra.'}</p>`;
  }
  const grupoDe = (d) => M.GRUPOS_DRINK.find((g) => g.id === (d.grupo || '')) || M.GRUPOS_DRINK[M.GRUPOS_DRINK.length - 1];
  let buscaDrink = '';
  /** Com texto na busca, abre os grupos que têm resultado; sem texto, volta ao normal. */
  function filtrarDrinks() {
    const t = buscaDrink.trim(); let achou = 0;
    for (const g of $$('#grupos details')) {
      let n = 0;
      for (const e of $$('.escolha', g)) { const ok = !t || M.combina(e.dataset.q, t); e.hidden = !ok; if (ok) n++; }
      g.hidden = !n; achou += n;
      if (t) g.open = true;
    }
    if ($('#sem-drink')) $('#sem-drink').hidden = !!achou;
  }
  entradas.buscaDrink = (el) => { const antes = buscaDrink; buscaDrink = el.value; filtrarDrinks(); if (antes && !buscaDrink) $$('#grupos details').forEach((g) => { g.open = false; }); };

  const COPOS = [['descartavel', 'Descartáveis'], ['vidro', 'Vidro, lavando e reutilizando'], ['vidro_sem_lavar', 'Vidro, sem lavar (um por dose)']];
  function htmlCopos(o) {
    const c = db.config.copos, tipo = (id) => db.config.tiposCopo.find((t) => t.id === id) || {};
    const escolha = `<label style="max-width:360px">Servir em<select id="copos" data-campo="evento" data-nome="copos">${COPOS.map(([k, n]) => `<option value="${k}"${k === (o.copos || 'descartavel') ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
    if (!M.ehVidro(o)) return `${escolha}<p class="dica" style="margin-top:8px">Um copo descartável por dose, já na lista de materiais.</p>`;
    if (!(o.tacas || []).length) return `${escolha}<p class="dica" style="margin-top:8px">Informe convidados, duração e drinks para calcular os copos.</p>`;
    const total = o.tacas.reduce((s, x) => s + M.qtdItem(x), 0);
    return `${escolha}<p class="dica" style="margin:8px 0 12px">${o.copos === 'vidro' ? `Regra: ${n2(c.para30)} copos para cada 30 convidados, divididos pelas doses de cada tipo${o.tacas.length > 1 ? `, com ${n2(c.reserva)}% de reserva` : ''}.` : 'Um copo para cada dose prevista.'} Mude a regra em <a href="#ajustes">Ajustes</a>.</p>
      <div class="numeros"><span><b>${n2(total)}</b> copos para levar</span></div>
      <table class="lista"><thead><tr><th>Copo</th><th class="dir">Doses</th><th class="dir">Levar</th><th class="dir">Cobrar por copo (R$)</th><th class="dir">Valor</th></tr></thead><tbody>${o.tacas.map((x) => { const id = esc(x.id), q = M.qtdItem(x), tem = tipo(x.id).tenho; return `<tr>
        <td><b>${esc(x.nome)}</b><small>${esc(x.drinks.join(', '))}</small>${tem !== null && tem !== undefined && tem < q ? `<span class="selo atencao">você tem ${n2(tem)}, faltam ${n2(q - tem)}</span>` : ''}</td><td data-r="Doses" class="dir">${n2(x.doses, 0)}</td>
        <td data-r="Levar" class="c-qtd"><input class="num" inputmode="numeric" id="cq-${id}" aria-label="Quantidade de ${esc(x.nome)}" data-campo="taca" data-id="${id}" data-nome="qtd" value="${paraCampo(q)}">${x.qtdManual !== null ? `<small>calculado: ${n2(x.compra)} <button data-acao="voltarTaca" data-id="${id}">usar</button></small>` : ''}</td>
        <td data-r="Cobrar por copo (R$)" class="c-preco"><input class="num" inputmode="decimal" id="cv-${id}" aria-label="Valor cobrado por ${esc(x.nome)}" data-campo="taca" data-id="${id}" data-nome="valor" value="${x.valor ? paraCampo(x.valor, 2) : ''}" placeholder="0,00"></td><td data-r="Valor" class="dir">${moeda(q * (x.valor || 0))}</td></tr>`; }).join('')}</tbody></table>
      <p class="dica" style="margin-top:8px">Os copos são seus e voltam da festa. Preencha o valor só se quiser cobrar aluguel, desgaste ou quebra.</p>`;
  }
  entradas.taca = (el, { id, nome }) => {
    const x = orc.tacas.find((c) => c.id === id), v = numero(el.value);
    if (nome === 'qtd') x.qtdManual = v === null || Math.ceil(v) === x.compra ? null : Math.ceil(v); else { x.valor = v || 0; x.valorManual = true; }
    mudou();
  };
  acoes.voltarTaca = ({ id }) => { orc.tacas.find((c) => c.id === id).qtdManual = null; mudou(); };

  function htmlCardapio(o) {
    const usaFruta = o.cardapio.some((c) => { const d = db.drinks.find((x) => x.id === c.drinkId); return d && d.receita.some((l) => l.produtoId === M.FRUTAS_DO_EVENTO); });
    const caixa = (tipo, id, nome, texto, sel, doses, foto = '', q = '') => `<div class="escolha ${sel ? 'sim' : ''}" data-q="${esc(`${nome} ${texto || ''} ${q}`)}">${tipo === 'drink' && foto ? `<button class="foto" data-acao="verDrink" data-id="${esc(id)}" aria-label="Ver ${esc(nome)} maior">${img(foto)}</button>` : img(foto)}<div><label class="marcar"><input type="checkbox" id="${tipo}-${esc(id)}" data-campo="${tipo}" data-id="${esc(id)}" ${sel ? 'checked' : ''}><b>${esc(nome)}</b></label>
      ${texto ? `<small>${esc(texto)}</small>` : ''}${sel ? `<label class="peso">Preferência <input class="num" inputmode="decimal" id="peso-${tipo}-${esc(id)}" data-campo="peso" data-tipo="${tipo}" data-id="${esc(id)}" value="${paraCampo(sel.peso, 2)}">${doses ? `≈ ${n2(doses, 0)} doses` : ''}</label>` : ''}</div></div>`;
    const orfaos = o.cardapio.filter((c) => !db.drinks.some((d) => d.id === c.drinkId));
    const escolhidos = o.cardapio.map((sel) => [sel, db.drinks.find((d) => d.id === sel.drinkId)]).filter(([, d]) => d);
    const livres = db.drinks.filter((d) => !o.cardapio.some((c) => c.drinkId === d.id));
    return `${G.htmlPacotes(o)}<p style="margin-bottom:14px"><button data-acao="abrirCardapio" data-tipo="orcamento" data-id="${esc(o.id)}">Escolher pelo cardápio com fotos</button></p>${o.cardapio.length ? `<p class="rotulo" style="margin-bottom:6px">Escolhidos (${o.cardapio.length})</p>` : ''}<div class="escolhas">${escolhidos.map(([sel, d]) => {
      const pd = (o.porDrink || []).find((x) => x.drinkId === d.id);
      return caixa('drink', d.id, d.nome, d.descricao, sel, pd && pd.doses, fotoDe(d));
    }).join('')}${orfaos.map((c) => caixa('drink', c.drinkId, c.nome, 'Excluído do cadastro', c)).join('')}</div>
      <label style="margin:16px 0 10px;max-width:420px">Procurar drink<input type="search" id="b-drink" data-campo="buscaDrink" data-vivo value="${esc(buscaDrink)}" placeholder="Nome ou ingrediente" autocomplete="off"></label>
      <div id="grupos">${M.GRUPOS_DRINK.map((g) => { const l = livres.filter((d) => grupoDe(d) === g); return l.length ? `<details class="grupo-drink" id="gr-${g.id || 'meus'}"><summary>${g.nome} <small>${l.length}</small></summary><div class="escolhas">${l.map((d) => caixa('drink', d.id, d.nome, d.descricao, null, 0, fotoDe(d), A.ingredientes(d).join(' '))).join('')}</div></details>` : ''; }).join('')}<p id="sem-drink" class="dica" hidden>Nenhum drink encontrado.</p></div>
      <p style="margin:12px 0"><button data-acao="editarDrink">Cadastrar novo drink</button></p>
      ${usaFruta ? `<h2 style="margin:18px 0 10px">Frutas do evento</h2>${A.busca('frutas-evento', 'Procurar fruta')}<div class="escolhas" id="frutas-evento">${db.produtos.filter((p) => p.categoria === 'frutas').map((p) =>
        caixa('fruta', p.id, p.nome, p.porcao ? `${emBase(p.porcao, p.base)} por dose` : 'Sem quantidade por dose cadastrada', o.frutas.find((f) => f.produtoId === p.id), 0, fotoProduto(p))).join('')}</div>` : ''}`;
  }
  function htmlMateriais(o) {
    const avisos = (o.avisos || []).slice();
    const editadas = o.itens.filter((i) => i.qtdManual !== null && !i.avulso && !i.removido).length;
    if (editadas) avisos.push(`${editadas === 1 ? 'Uma quantidade editada à mão não acompanha' : `${editadas} quantidades editadas à mão não acompanham`} o cálculo automático.`);
    const topo = `${o.doses ? `<div class="numeros"><span><b>${n2(o.doses, 0)}</b> doses no evento</span><span><b>${n2(o.doses / o.convidados, 1)}</b> por convidado</span></div>` : ''}
      ${avisos.length ? `<div class="alerta"><ul>${avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>` : ''}`;
    const botoes = `<div class="acoes" style="margin-top:14px"><button data-acao="addItem">Adicionar material</button>${o.itens.length ? '<button data-acao="refazer">Atualizar receitas e meus valores</button>' : ''}</div>`;
    if (!o.itens.length) return `${topo}<p class="dica">Informe convidados, duração e drinks para gerar a lista.</p>${botoes}`;
    const linha = (i) => {
      const id = esc(i.produtoId), d = i.detalhe;
      return `<tr data-q="${esc(`${nomeItem(i)} ${cat(i.categoria).nome} ${d ? d.origens.map((x) => x.nome).join(' ') : ''}`)}"><td><b>${esc(nomeItem(i))}</b> ${i.preco && i.estimado ? '<span class="selo atencao">preço a confirmar</span>' : ''}${!i.preco ? '<span class="selo atencao">sem preço</span>' : ''}
        ${d ? `<details id="det-${id}"><summary>${emBase(d.necessario, i.base)} no evento</summary><small>${d.origens.map((x) => `${esc(x.nome)}: ${emBase(x.qtd, i.base)}`).join('<br>')}${Math.abs(d.aprendido - 1) > 0.005 ? `<br>Ajuste pelas referências: × ${n2(d.aprendido)}` : ''}</small></details>` : '<small>Adicionado à mão</small>'}</td>
        <td data-r="Quantidade" class="c-qtd"><input class="num" inputmode="decimal" aria-label="Quantidade de ${esc(i.nome)}" id="q-${id}" data-campo="qtd" data-id="${id}" value="${paraCampo(M.qtdItem(i))}">
          ${i.qtdManual !== null && !i.avulso ? `<small>calculado: ${n2(i.compra)} <button data-acao="voltarQtd" data-id="${id}">usar</button></small>` : ''}</td>
        <td data-r="Embalagem">${esc(i.unidade)}<small>${esc(embalagem(i))}</small></td>
        <td data-r="Preço unitário (R$)" class="c-preco"><input class="num" inputmode="decimal" aria-label="Preço de ${esc(i.nome)}" id="v-${id}" data-campo="preco" data-id="${id}" value="${i.preco.toLocaleString('pt-BR', { minimumFractionDigits: 2, useGrouping: false })}">
          ${o.status === 'rascunho' ? C.htmlFonte(i) : ''}${i.precoManual && i.fonte !== 'mercado' ? `<small><button data-acao="precoCadastro" data-id="${id}">salvar no cadastro</button></small>` : ''}</td>
        <td data-r="Custo" class="dir c-total">${moeda(M.custoItem(i))}</td>
        <td class="c-acao"><button class="leve" data-acao="tirarItem" data-id="${id}" aria-label="Remover ${esc(i.nome)}">Tirar</button></td></tr>`;
    };
    const vivos = o.itens.filter((i) => !i.removido), fora = o.itens.filter((i) => i.removido);
    return `${topo}${o.status === 'rascunho' ? C.htmlFaixa(o) : ''}${A.busca('tab-materiais', 'Procurar material', 'Nome do material, categoria ou drink')}<table class="lista" id="tab-materiais"><thead><tr><th>Material</th><th class="dir">Quantidade</th><th>Embalagem</th><th class="dir">Preço unit. (R$)</th><th class="dir">Custo</th><th></th></tr></thead><tbody>
      ${M.CATEGORIAS.map((c) => { const l = vivos.filter((i) => cat(i.categoria) === c); return l.length ? `<tr class="grupo"><td colspan="6">${c.nome}</td></tr>${l.map(linha).join('')}` : ''; }).join('')}</tbody></table>
      ${fora.length ? `<p class="dica" style="margin-top:12px">Fora deste orçamento: ${fora.map((i) => `${esc(i.nome)} <button class="leve" data-acao="voltarItem" data-id="${esc(i.produtoId)}">Recolocar</button>`).join(' ')}</p>` : ''}${botoes}`;
  }
  const htmlOutros = (o) => o.outros.map((x, n) => `<div class="linha"><input id="od-${n}" aria-label="Descrição do custo" placeholder="Ex.: aluguel de balcão" data-campo="outro" data-n="${n}" data-nome="descricao" value="${esc(x.descricao)}">
    <input id="ov-${n}" class="num" inputmode="decimal" aria-label="Valor do custo em reais" placeholder="Valor" data-campo="outro" data-n="${n}" data-nome="valor" value="${paraCampo(x.valor, 2)}"><button class="leve" data-acao="tirarOutro" data-n="${n}">Tirar</button></div>`).join('');
  function paresResumo(o) {
    const r = M.resumo(o);
    return [...M.GRUPOS.map((g) => [g.nome, moeda(r.grupos[g.id])]), ['Outros custos', moeda(r.outros)], ...(M.ehVidro(o) ? [['Copos de vidro', moeda(r.copos)]] : []), ['Mão de obra', o.maoDeObra === null ? 'Não informada' : moeda(r.maoDeObra)], ...(o.horasExtra ? [[`Hora extra (${n2(o.horasExtra)} h)`, o.valorHoraExtra ? moeda(r.horaExtra) : 'Sem valor']] : []), ['Lucro', o.lucro && o.lucro.valor !== null ? moeda(r.lucro) : 'Não informado']];
  }
  function htmlTotais(o) {
    const total = moeda(M.resumo(o).total);
    $('#p-resumo').innerHTML = `<table class="somas"><tbody>${paresResumo(o).map(([k, v]) => `<tr><td>${k}</td><td class="dir">${v}</td></tr>`).join('')}<tr><td><b>Total do orçamento</b></td><td class="dir"><b>${total}</b></td></tr></tbody></table>`;
    $('#p-total').textContent = total;
  }
  function mudou(calcular) { if (calcular) recalcular(orc); gravarOrc(orc); pedirAtualizacao(); }
  entradas.evento = (el, { nome }) => {
    const numerico = ['convidados', 'horas', 'horasExtra', 'valorHoraExtra'].includes(nome);
    let v = numerico ? numero(el.value) : el.value;
    if (nome === 'convidados' && v !== null) v = Math.round(v);
    orc[nome] = v;
    if (numerico || nome === 'perfil' || nome === 'copos') mudou(true); else gravarOrc(orc);
    if (nome === 'data') pedirAtualizacao();
  };
  entradas.drink = (el, { id }) => {
    orc.pacote = '';
    const d = db.drinks.find((x) => x.id === id);
    if (el.checked && d) orc.cardapio.push(escolhido(id));
    else orc.cardapio = orc.cardapio.filter((c) => c.drinkId !== id);
    mudou(true);
  };
  entradas.fruta = (el, { id }) => {
    if (el.checked) orc.frutas.push({ produtoId: id, nome: db.produtos.find((p) => p.id === id).nome, peso: 1 });
    else orc.frutas = orc.frutas.filter((f) => f.produtoId !== id);
    mudou(true);
  };
  entradas.peso = (el, { tipo, id }) => {
    const x = tipo === 'drink' ? orc.cardapio.find((c) => c.drinkId === id) : orc.frutas.find((f) => f.produtoId === id);
    const v = numero(el.value); if (v !== null) x.peso = v;
    mudou(true);
  };
  const itemOrc = (id) => orc.itens.find((i) => i.produtoId === id);
  entradas.qtd = (el, { id }) => {
    const i = itemOrc(id), v = numero(el.value);
    if (i.avulso) { if (v !== null) i.qtdManual = v; } else i.qtdManual = v === i.compra ? null : v;
    mudou();
  };
  entradas.preco = (el, { id }) => {
    const i = itemOrc(id), v = numero(el.value);
    if (v !== null && v !== i.preco) C.digitou(i, v);
    mudou();
  };
  entradas.maoDeObra = (el) => { orc.maoDeObra = numero(el.value); gravarOrc(orc); htmlTotais(orc); };
  entradas.outro = (el, { n, nome }) => { orc.outros[n][nome] = nome === 'valor' ? numero(el.value) : el.value; mudou(); };
  acoes.voltarQtd = ({ id }) => { itemOrc(id).qtdManual = null; mudou(); };
  acoes.tirarItem = ({ id }) => {
    const i = itemOrc(id);
    if (i.avulso && !i.detalhe) orc.itens = orc.itens.filter((x) => x !== i); else i.removido = true;
    mudou();
  };
  acoes.voltarItem = ({ id }) => { itemOrc(id).removido = false; mudou(); };
  acoes.precoCadastro = ({ id }) => {
    const i = itemOrc(id), p = db.produtos.find((x) => x.id === id);
    if (!p) { avisar('Este produto não existe mais no cadastro.'); return; }
    const aplicar = () => { p.precoMaximo = i.preco; p.estimado = false; p.pesquisado = false; i.meu = i.preco; i.precoManual = false; mudou(); avisar(`Preço de ${p.nome} atualizado no cadastro.`); };
    if (p.fornecedores.some((f) => f.preco > i.preco)) {
      confirmar('Fornecedor com preço maior', `Há fornecedor de ${p.nome} com preço acima de ${moeda(i.preco)}. O maior preço é o que vale, então os preços dos fornecedores precisam ser limitados a esse valor.`, 'Limitar e salvar', () => { p.fornecedores.forEach((f) => { f.preco = Math.min(f.preco, i.preco); }); aplicar(); }, false);
    } else aplicar();
  };
  acoes.addOutro = () => { orc.outros.push({ descricao: '', valor: null }); mudou(); setTimeout(() => { const e = $(`#od-${orc.outros.length - 1}`); if (e) e.focus(); }, 60); };
  acoes.tirarOutro = ({ n }) => { orc.outros.splice(+n, 1); mudou(); };
  acoes.refazer = () => { recalcular(orc, true); gravarOrc(orc); pedirAtualizacao(); avisar('Lista refeita com as receitas e os valores atuais do cadastro. Suas edições foram mantidas.'); };
  acoes.salvarOrc = () => { if (gravarOrc(orc)) avisar(`Orçamento ${orc.numero} salvo.`); };
  acoes.reabrir = () => { orc.status = 'rascunho'; salvar(); redesenhar(); };
  acoes.addItem = () => {
    const quantidade = (p) => janela({
      titulo: `Adicionar ${p.nome}`, botao: 'Adicionar',
      corpo: `<div class="com-img">${img(fotoProduto(p), 'media')}<label>Quantidade (${esc(p.unidade)}${embalagem(p) ? ` de ${esc(embalagem(p))}` : ''})<input name="qtd" class="num" inputmode="decimal" value="1"></label></div>`,
      aoMontar: (d) => setTimeout(() => $('[name=qtd]', d).select(), 0),
      aoSalvar: (f) => {
        const q = numero(f.qtd.value);
        if (!q) return 'Informe uma quantidade maior que zero.';
        const i = itemOrc(p.id);
        if (i) { i.qtdManual = (i.removido ? 0 : M.qtdItem(i)) + q; i.removido = false; avisar(`${p.nome} já estava na lista: a quantidade foi somada.`); }
        else orc.itens.push({ ...itemDe(p, 0), qtdManual: q, avulso: true });
        mudou();
      }
    });
    A.escolherProduto({ titulo: 'Adicionar material', aoEscolher: (id) => quantidade(db.produtos.find((p) => p.id === id)), aoCriar: () => editarProduto(null, quantidade) });
  };

  /* ---------- prévia, PDF e WhatsApp ---------- */
  const vencimento = (o) => { const d = new Date(`${o.emitidoEm || hoje()}T12:00`); d.setDate(d.getDate() + (o.validadeDias || 0)); return d.toLocaleDateString('pt-BR'); };
  const vivosPorCategoria = (o) => M.CATEGORIAS.map((c) => [c, o.itens.filter((i) => !i.removido && M.qtdItem(i) > 0 && cat(i.categoria) === c)]).filter(([, l]) => l.length);
  function dadosEvento(o) {
    return [['Cliente', o.cliente || '—'], ['Data', data(o.data) || '—'], ['Evento', o.tipo || '—'], ['Local', O.localTexto(o) || '—'], ['Convidados', n2(o.convidados)], ['Duração', horasTexto(o.horas || 0) + (o.horasExtra ? ` + ${horasTexto(o.horasExtra)} extra${o.horasExtra === 1 ? '' : 's'}` : '')]];
  }
  const rodape = () => [db.empresa.nome, db.empresa.telefone, db.empresa.instagram].filter(Boolean).join('  •  ');
  function docCliente(o) {
    const op = o.opcoes, r = M.resumo(o), blocos = [{ t: 'dados', pares: dadosEvento(o) }];
    blocos.push({ t: 'secao', texto: o.pacote ? `Cardápio de drinks: pacote ${o.pacote}` : 'Cardápio de drinks' }, { t: 'lista', itens: o.cardapio.map((c) => ({ titulo: c.nome, texto: c.descricao, foto: op.fotos === false ? '' : fotoDe(db.drinks.find((d) => d.id === c.drinkId)) })) });
    const usaFruta = o.itens.some((i) => i.categoria === 'frutas' && !i.removido);
    if (usaFruta && o.frutas.length) blocos.push({ t: 'texto', texto: `Frutas: ${o.frutas.map((f) => f.nome).join(', ')}.` });
    if (M.ehVidro(o) && (o.tacas || []).length) blocos.push({ t: 'texto', texto: op.materiais ? `Serviço em copos de vidro: ${o.tacas.map((c) => `${n2(M.qtdItem(c))} × ${c.nome.toLowerCase()}`).join(', ')}.` : 'Serviço em copos de vidro.' });
    if (op.materiais && vivosPorCategoria(o).length) {
      const colunas = op.precos
        ? [{ nome: 'Item', larg: 0.4 }, { nome: 'Quantidade', larg: 0.36 }, { nome: 'Valor', larg: 0.24, dir: true }]
        : [{ nome: 'Item', larg: 0.55 }, { nome: 'Quantidade', larg: 0.45 }];
      blocos.push({ t: 'secao', texto: 'Materiais incluídos' }, {
        t: 'tabela', colunas, linhas: vivosPorCategoria(o).flatMap(([c, l]) => [{ grupo: c.nome }, ...l.map((i) => [i.nome, qtdTexto(i), ...(op.precos ? [moeda(M.custoItem(i))] : [])])])
      });
    }
    blocos.push({ t: 'secao', texto: 'Valor' });
    const extra = r.horaExtra ? [[`Serviço de ${horasTexto(o.horasExtra)} extra${o.horasExtra === 1 ? '' : 's'}`, moeda(r.horaExtra)]] : [];
    if (op.precos) {
      // O lucro nunca aparece sozinho: entra em "Serviço" para a conta fechar.
      const pares = M.GRUPOS.filter((g) => r.grupos[g.id]).map((g) => [g.nome, moeda(r.grupos[g.id])]);
      if (r.copos) pares.push(['Copos de vidro', moeda(r.copos)]);
      const servico = r.outros + r.lucro + (op.maoDeObra ? 0 : r.maoDeObra);
      if (servico) pares.push(['Serviço', moeda(servico)]);
      if (op.maoDeObra && r.maoDeObra) pares.push(['Mão de obra', moeda(r.maoDeObra)]);
      pares.push(...extra);
      blocos.push({ t: 'soma', pares });
    } else if (op.maoDeObra) {
      blocos.push({ t: 'soma', pares: [['Bebidas, frutas, materiais e serviço', moeda(r.total - r.maoDeObra - r.horaExtra)], ['Mão de obra', moeda(r.maoDeObra)], ...extra] });
    } else if (extra.length) {
      blocos.push({ t: 'soma', pares: [['Bebidas, frutas, materiais e serviço', moeda(r.total - r.horaExtra)], ...extra] });
    }
    blocos.push({ t: 'total', rotulo: 'Valor total', valor: moeda(r.total) });
    if (o.valorHoraExtra && op.horaExtra !== false) blocos.push({ t: 'texto', texto: `Se quiser estender a festa além do combinado, o serviço de cada hora extra custa ${moeda(o.valorHoraExtra)}. Bebidas a mais são combinadas à parte.` });
    const pg = [];
    if (o.sinal) pg.push(`Sinal de ${moeda(o.sinal)} para reservar a data${o.sinalAte ? `, até ${data(o.sinalAte)}` : ''}.`);
    if (o.saldoAte) pg.push(`${o.sinal ? 'Restante' : 'Pagamento'} de ${moeda(Math.max(0, r.total - (o.sinal || 0)))} até ${data(o.saldoAte)}.`);
    if (pg.length) blocos.push({ t: 'secao', texto: 'Pagamento' }, { t: 'texto', texto: pg.join('\n') });
    if (o.condicoes.trim()) blocos.push({ t: 'secao', texto: 'Condições' }, { t: 'texto', texto: o.condicoes });
    if (o.obs.trim()) blocos.push({ t: 'secao', texto: 'Observações' }, { t: 'texto', texto: o.obs });
    return { empresa: db.empresa, titulo: `Orçamento ${o.numero}`, subtitulo: `Emitido em ${data(o.emitidoEm || hoje())}. Válido até ${vencimento(o)}.`, blocos, rodape: rodape() };
  }
  const docAtual = () => (vista === 'os' ? O.docOS(orc) : vista === 'compras' ? G.docCompras(orc) : vista === 'contrato' ? G.docContrato(orc) : docCliente(orc));
  telas.previa = (id) => {
    orc = acharOrc(id);
    if (!orc) { location.hash = 'orcamentos'; return; }
    if (!orc.numero) gravarOrc(orc);
    const o = orc, fim = o.status !== 'rascunho', p = pendencias(o);
    const op = (nome, texto) => `<label class="marcar"><input type="checkbox" id="op-${nome}" data-campo="opcao" data-nome="${nome}" ${o.opcoes[nome] || (['fotos', 'horaExtra'].includes(nome) && o.opcoes[nome] !== false) ? 'checked' : ''}>${texto}</label>`;
    const podeEnviar = !!APP || !NUVEM && !QUADRO && !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }));
    $('#tela').innerHTML = `<div class="cab"><h1>${{ compras: 'Lista de compras', contrato: 'Contrato', os: 'Ordem de serviço' }[vista] || 'Orçamento do cliente'} ${fim ? '' : G.selo(o)}</h1><a class="botao" href="#orcamento-${esc(o.id)}">${fim ? 'Ver cálculo' : 'Editar quantidades e preços'}</a></div>
      <div class="previa"><div id="folha"></div><aside class="cartao">
      ${!fim && p.faltam.length ? `<div class="alerta"><b>Falta informar:</b> ${esc(p.faltam.join(', '))}.</div>` : ''}
      ${fim ? `<label style="margin-bottom:14px">Situação${G.seletor(o)}</label>` : ''}
      ${!fim && p.conferir.length ? `<div class="alerta">${p.conferir.map(esc).join('<br>')}</div>` : ''}
      <label style="margin-bottom:14px">Documento<select id="vista" data-campo="vista"><option value="cliente">Orçamento do cliente</option><option value="compras"${vista === 'compras' ? ' selected' : ''}>Lista de compras (interna)</option><option value="contrato"${vista === 'contrato' ? ' selected' : ''}>Contrato</option><option value="os"${vista === 'os' ? ' selected' : ''}>Ordem de serviço (equipe)</option></select></label>
      ${vista === 'contrato' ? G.avisoContrato(o) : ''}
      ${vista === 'cliente' ? `<p class="rotulo" style="margin-bottom:8px">Mostrar ao cliente</p>${op('fotos', 'Fotos dos drinks')}${op('materiais', 'Lista de materiais')}${op('precos', 'Preço de cada item')}${op('maoDeObra', 'Mão de obra separada')}${o.valorHoraExtra ? op('horaExtra', 'Valor para estender a festa') : ''}` : ''}
      <div class="acoes">${fim ? '' : '<button class="principal" data-acao="finalizar">Finalizar orçamento</button>'}
        <button data-acao="baixarPdf">Gerar PDF</button>
        ${vista === 'cliente' ? `<a class="botao" target="_blank" rel="noopener" href="${esc(linkWhatsapp(o))}">Enviar texto pelo WhatsApp</a>${podeEnviar ? '<button data-acao="enviarPdf">Compartilhar PDF</button>' : ''}` : ''}${vista === 'os' ? `<a class="botao" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(O.textoOS(o))}">Enviar texto pelo WhatsApp</a>${podeEnviar ? '<button data-acao="enviarPdf">Compartilhar PDF</button>' : ''}<a class="botao" href="#os-${esc(o.id)}">Editar ordem de serviço</a>` : ''}
        <button data-acao="duplicar" data-id="${esc(o.id)}">Duplicar orçamento</button>
        <a class="botao" href="#compras-${esc(o.id)}">Marcar compras</a>
        ${M.vendido(o) && !o.fechado ? `<button data-acao="fecharFesta" data-id="${esc(o.id)}">Fechar festa e registrar sobras</button>` : ''}</div>
      ${vista === 'cliente' && !podeEnviar ? '<p class="dica" style="margin-top:12px">Para mandar o PDF, gere o arquivo e anexe na conversa do WhatsApp.</p>' : ''}</aside></div>`;
    $('#folha').innerHTML = D.html(docAtual());
  };
  entradas.vista = (el) => { vista = el.value; redesenhar(); };
  entradas.opcao = (el, { nome }) => { orc.opcoes[nome] = el.checked; salvar(); $('#folha').innerHTML = D.html(docAtual()); };
  acoes.finalizar = () => {
    const p = pendencias(orc);
    if (p.faltam.length) { janela({ titulo: 'Ainda não dá para finalizar', corpo: `<p>Falta informar: ${esc(p.faltam.join(', '))}.</p>` }); return; }
    const fazer = () => { orc.status = 'finalizado'; orc.emitidoEm = hoje(); G.guardarCliente(orc); salvar(); redesenhar(); avisar('Orçamento finalizado.'); };
    if (p.conferir.length) confirmar('Confira os preços', `${p.conferir.join(' ')} O total pode não refletir o custo real.`, 'Finalizar assim mesmo', fazer, false);
    else fazer();
  };
  function logoPdf() {
    if (!db.empresa.logo) return Promise.resolve(null);
    return new Promise((ok) => {
      const img = new Image();
      img.onerror = () => ok(null);
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const g = c.getContext('2d'); g.fillStyle = db.empresa.cor; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
        ok({ dados: atob(c.toDataURL('image/jpeg', 0.93).split(',')[1]), w: c.width, h: c.height });
      };
      img.src = db.empresa.logo;
    });
  }
  const emPdf = async (doc, nome) => new File([Uint8Array.from(D.pdf(doc, await logoPdf()), (c) => c.charCodeAt(0))], nome, { type: 'application/pdf' });
  function arquivoPdf() {
    const cliente = (orc.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
    return emPdf(docAtual(), `${{ compras: 'compras', contrato: 'contrato', os: 'ordem-de-servico' }[vista] || 'orcamento'}-${orc.numero}-${cliente}.pdf`);
  }
  /** Devolve true quando o arquivo foi entregue. */
  const emBase64 = (f) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = falha; r.readAsDataURL(f); });
  async function baixar(arquivo) {
    if (APP) {
      const b = await emBase64(arquivo);
      return new Promise((ok) => { window.aoSalvarArquivo = (r) => { if (r === 'erro') avisar('Não foi possível salvar o arquivo.'); ok(r === 'ok'); }; APP.salvarArquivo(arquivo.name, arquivo.type, b); });
    }
    if (NUVEM || QUADRO) {
      if (!downloads) { avisar(window.MODO_LOCAL ? 'Este link de teste não baixa arquivos. Na versão completa o arquivo é salvo no aparelho.' : 'Este aplicativo não permite baixar arquivos. Abra o sistema pelo navegador.'); return false; }
      try { await downloads.save({ filename: arquivo.name, data: arquivo }); return true; }
      catch (e) {
        if (e.code === 'host_unavailable') avisar('Este aplicativo não salva arquivos. Abra o sistema pelo navegador.');
        else if (e.code !== 'declined') avisar('Não foi possível salvar o arquivo. Tente de novo em instantes.');
        return false;
      }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(arquivo); a.download = arquivo.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return true;
  }
  acoes.baixarPdf = async () => { const f = await arquivoPdf(); if (await baixar(f)) avisar(`PDF gerado: ${f.name}`); };
  async function compartilhar(f, titulo) {
    try {
      if (APP) APP.compartilhar(f.name, f.type, await emBase64(f)); else await navigator.share({ files: [f], title: titulo });
    }
    catch (e) { if (e.name !== 'AbortError') avisar('Não foi possível compartilhar. Gere o PDF e anexe na conversa.'); }
  }
  acoes.enviarPdf = async () => compartilhar(await arquivoPdf(), `${vista === 'os' ? 'Ordem de serviço' : 'Orçamento'} ${orc.numero}`);
  function textoWhatsapp(o) {
    return [`*${db.empresa.nome}*`, `Orçamento ${o.numero}`, '', o.cliente ? `Olá, ${o.cliente}! Segue o orçamento do seu evento.` : 'Segue o orçamento do seu evento.', '',
      [o.tipo, data(o.data)].filter(Boolean).join(', '), O.localTexto(o) || undefined, `${n2(o.convidados)} convidados, ${horasTexto(M.horasTotais(o))}${o.horasExtra ? ` (${n2(o.horasExtra)} extra${o.horasExtra === 1 ? '' : 's'})` : ''}`, '',
      '*Drinks*', ...o.cardapio.map((c) => `• ${c.nome}`), '', `*Valor total: ${moeda(M.resumo(o).total)}*`, `Válido até ${vencimento(o)}.`, ...(o.valorHoraExtra && o.opcoes.horaExtra !== false ? [`Serviço de hora extra, se precisar: ${moeda(o.valorHoraExtra)} por hora.`] : []),
      ...(o.condicoes.trim() ? ['', o.condicoes.trim()] : [])].filter((l, i, a) => l !== undefined && !(l === '' && a[i - 1] === '')).join('\n');
  }
  function linkWhatsapp(o) {
    let fone = o.telefone.replace(/\D/g, '');
    if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
    return `https://wa.me/${fone.length >= 12 ? fone : ''}?text=${encodeURIComponent(textoWhatsapp(o))}`;
  }

  /* ---------- tela: drinks ---------- */
  const nomeLinha = (l) => (l.produtoId === M.FRUTAS_DO_EVENTO ? 'frutas do evento' : (db.produtos.find((p) => p.id === l.produtoId) || { nome: 'produto excluído' }).nome.toLowerCase());
  function qtdLinha(l) {
    const p = db.produtos.find((x) => x.id === l.produtoId);
    return p && p.base !== 'un' ? `${emBase(l.qtd, p.base)} de ${nomeLinha(l)}` : p ? `${n2(l.qtd)} ${nomeLinha(l)}` : nomeLinha(l);
  }
  const receitaTexto = (d) => d.receita.filter((l) => l.produtoId !== 'copo300').map(qtdLinha).join(', ');
  /** Cardápio sem preços, para o cliente escolher os drinks. */
  acoes.cardapioPdf = () => {
    const grupos = M.GRUPOS_DRINK.map((g) => [g, db.drinks.filter((d) => grupoDe(d) === g)]).filter(([, l]) => l.length);
    const podeEnviar = APP || (!NUVEM && !QUADRO && navigator.canShare);
    janela({
      titulo: 'Cardápio para o cliente', botao: podeEnviar ? 'Enviar PDF' : 'Gerar PDF',
      corpo: `<p class="dica" style="margin-bottom:12px">Lista os drinks sem preço, para o cliente marcar o que quer na festa.</p><label class="marcar" style="margin-bottom:16px"><input type="checkbox" name="fotos" checked>Com as fotos dos drinks</label>${grupos.map(([g, l]) => `<label class="marcar" style="margin-bottom:10px"><input type="checkbox" name="g" value="${g.id}" checked>${g.nome} (${l.length})</label>`).join('')}`,
      aoSalvar: (f) => {
        const sel = [...f.querySelectorAll('[name=g]:checked')].map((e) => e.value);
        if (!sel.length) return 'Escolha pelo menos um grupo.';
        const blocos = grupos.filter(([g]) => sel.includes(g.id)).flatMap(([g, l]) => [{ t: 'secao', texto: g.nome }, { t: 'lista', itens: l.map((d) => ({ titulo: d.nome, texto: d.descricao, foto: f.fotos.checked ? fotoDe(d) : '' })) }]);
        const frutas = db.produtos.filter((p) => p.categoria === 'frutas').map((p) => p.nome.toLowerCase());
        if (frutas.length) blocos.push({ t: 'secao', texto: 'Frutas para escolher' }, { t: 'texto', texto: `${frutas.join(', ').replace(/^./, (c) => c.toUpperCase())}.` });
        emPdf({ empresa: db.empresa, titulo: 'Cardápio de drinks', subtitulo: 'Escolha os seus preferidos para a festa.', blocos, rodape: rodape() }, 'cardapio-de-drinks.pdf')
          .then((a) => (podeEnviar ? compartilhar(a, 'Cardápio de drinks') : baixar(a)));
      }
    });
  };
  telas.drinks = () => {
    $('#tela').innerHTML = `<div class="cab"><div><h1>Drinks</h1><p>Cada receita usa quantidades por dose. O custo soma os ingredientes de uma dose, sem mão de obra nem lucro.</p></div><div class="acoes"><button data-acao="cardapioPdf">Cardápio para o cliente</button><button class="principal" data-acao="editarDrink">Novo drink</button></div></div>
    <section class="cartao">${db.drinks.length ? `${A.busca('lista-drinks', 'Procurar drink', 'Nome, ingrediente ou grupo')}<table class="lista" id="lista-drinks"><thead><tr><th>Drink</th><th>Receita por dose</th><th class="dir">Custo por dose</th><th></th></tr></thead><tbody>${M.GRUPOS_DRINK.map((g) => [g, db.drinks.filter((d) => grupoDe(d) === g)]).filter(([, l]) => l.length).map(([g, l]) => `<tr class="grupo"><td colspan="4">${g.nome}</td></tr>${l.map((d) => `<tr data-q="${esc(`${d.nome} ${d.descricao} ${A.ingredientes(d).join(' ')} ${g.nome}`)}"><td><div class="com-img"><button class="foto" data-acao="verDrink" data-id="${esc(d.id)}" aria-label="Ver ${esc(d.nome)} maior">${img(fotoDe(d))}</button><div><b>${esc(d.nome)}</b><small>${esc(d.descricao)}</small></div></div></td>
      <td>${esc(receitaTexto(d))}<small>${esc((db.config.tiposCopo.find((c) => c.id === d.copo) || { nome: '' }).nome)}${d.fonte ? `. Receita ${esc(d.fonte)}` : ''}</small></td><td data-r="Custo por dose" class="dir">${moeda(M.custoDose(db, d))}</td><td><div class="acoes"><button data-acao="editarDrink" data-id="${esc(d.id)}">Editar</button><button data-acao="copiarDrink" data-id="${esc(d.id)}">Duplicar</button><button class="leve perigo" data-acao="excluirDrink" data-id="${esc(d.id)}">Excluir</button></div></td></tr>`).join('')}`).join('')}</tbody></table>` : '<p>Nenhum drink cadastrado.</p>'}</section>${G.secaoPacotes()}`;
  };
  function aposCadastro() { salvar(); if (location.hash.startsWith('#orcamento-')) { recalcular(orc); if (orc.numero) salvar(); atualizar(); } else redesenhar(); }
  acoes.editarDrink = ({ id }) => {
    const d = db.drinks.find((x) => x.id === id);
    const linhas = d ? copiar(d.receita) : [{ produtoId: '', qtd: null }];
    let foto = (d && d.foto) || '', imagem = d ? (d.imagem === undefined ? d.id : d.imagem) : '';
    const verFoto = (el) => { const f = fotoDe({ foto, imagem }); $('#foto', el).innerHTML = `${img(f, 'media')}<div class="acoes"><button type="button" data-galeria>Escolher imagem 3D</button><label class="botao">Usar foto minha<input type="file" accept="image/*" data-foto hidden></label>${f ? '<button type="button" class="leve" data-semfoto>Sem imagem</button>' : ''}</div>`; };
    const desenhar = (el) => {
      $('#receita', el).innerHTML = linhas.map((l, n) => {
        const p = db.produtos.find((x) => x.id === l.produtoId), fruta = l.produtoId === M.FRUTAS_DO_EVENTO;
        return `<div class="linha"><button type="button" class="seletor" data-ing="${n}" aria-label="Trocar ingrediente">${p ? img(fotoProduto(p)) : ''}<span>${fruta ? 'Frutas do evento (à escolha)' : p ? esc(nomeItem(p)) : 'Escolher ingrediente…'}</span></button>
          <label class="marcar"><input class="num" inputmode="decimal" aria-label="Quantidade por dose" data-n="${n}" data-k="qtd" value="${paraCampo(l.qtd)}">${fruta ? 'porção' : esc(p ? p.base : '')}</label><button type="button" class="leve" data-tirar="${n}">Tirar</button></div>`;
      }).join('');
    };
    janela({
      titulo: d ? `Editar ${d.nome}` : 'Novo drink',
      corpo: `<div class="grade"><label>Nome<input name="nome" value="${esc(d ? d.nome : '')}"></label><label>Preferência padrão<input name="peso" class="num" inputmode="decimal" value="${paraCampo(d ? d.peso : 1, 2)}"></label>
        <label class="dupla">Descrição para o cliente<input name="descricao" value="${esc(d ? d.descricao : '')}"></label>
        <label>Grupo<select name="grupo">${M.GRUPOS_DRINK.map((g) => `<option value="${g.id}"${g.id === ((d && d.grupo) || '') ? ' selected' : ''}>${g.nome}</option>`).join('')}</select></label>
        <label>Copo de vidro<select name="copo">${db.config.tiposCopo.map((c) => `<option value="${esc(c.id)}"${d && d.copo === c.id ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label></div>
        <p class="rotulo">Imagem para o cliente</p><div id="foto" class="com-img" style="margin:8px 0 14px"></div>
        <p class="rotulo">Ingredientes por dose</p><p class="dica" style="margin-bottom:8px">"Frutas do evento" usa as frutas escolhidas em cada orçamento. 1 é a porção normal; 0,5 é meia porção.</p>
        <div id="receita"></div><div class="acoes"><button type="button" data-mais>Adicionar ingrediente</button><button type="button" data-prod>Cadastrar produto</button></div>
        <label class="marcar" style="margin-top:16px"><input type="checkbox" name="padrao" ${!d || d.usaPadrao !== false ? 'checked' : ''}>Usa copo, canudo e demais materiais padrão</label>`,
      aoMontar: (el) => {
        desenhar(el); verFoto(el);
        el.addEventListener('change', async (e) => { const f = e.target.dataset.foto !== undefined && e.target.files[0]; if (!f) return; try { foto = await G.recortarFoto(f); verFoto(el); } catch (x) { avisar('Não foi possível ler essa imagem.'); } });
        const ler = (e) => { const { n, k } = e.target.dataset; if (k) linhas[n][k] = numero(e.target.value); };
        const criarProd = (n) => editarProduto(null, (p) => { if (n === undefined) { const v = linhas.find((l) => !l.produtoId); if (v) v.produtoId = p.id; else linhas.push({ produtoId: p.id, qtd: null }); } else linhas[n].produtoId = p.id; desenhar(el); });
        const trocarIng = (n) => A.escolherProduto({ titulo: 'Escolher ingrediente', frutas: true, aoCriar: () => criarProd(n), aoEscolher: (id) => { linhas[n].produtoId = id; if (id === M.FRUTAS_DO_EVENTO && !linhas[n].qtd) linhas[n].qtd = 1; desenhar(el); const q = $(`[data-k=qtd][data-n="${n}"]`, el); if (q) q.focus(); } });
        el.addEventListener('change', ler);
        el.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          if (b.dataset.tirar) { linhas.splice(+b.dataset.tirar, 1); desenhar(el); }
          if (b.dataset.semfoto !== undefined) { foto = ''; imagem = ''; verFoto(el); }
          if (b.dataset.galeria !== undefined) A.escolherImagem('d', (id) => { foto = ''; imagem = id; verFoto(el); });
          if (b.dataset.ing !== undefined) trocarIng(+b.dataset.ing);
          if (b.dataset.mais !== undefined) { linhas.push({ produtoId: '', qtd: null }); desenhar(el); trocarIng(linhas.length - 1); }
          if (b.dataset.prod !== undefined) criarProd();
        });
      },
      aoSalvar: (f) => {
        const nome = f.nome.value.trim(), receita = linhas.filter((l) => l.produtoId), peso = numero(f.peso.value);
        if (!nome) return 'Informe o nome do drink.';
        if (db.drinks.some((x) => x !== d && x.nome.toLowerCase() === nome.toLowerCase())) return 'Já existe um drink com esse nome.';
        if (!receita.length) return 'Adicione pelo menos um ingrediente.';
        if (receita.some((l) => !l.qtd)) return 'Informe a quantidade por dose de cada ingrediente.';
        const novo = { nome, descricao: f.descricao.value.trim(), peso: d && f.peso.value === paraCampo(d.peso, 2) ? d.peso : peso || 1, usaPadrao: f.padrao.checked, receita, foto, imagem, grupo: f.grupo.value, copo: f.copo.value };
        if (d && d.fonte && JSON.stringify(receita) !== JSON.stringify(d.receita)) novo.fonte = '';
        if (d) Object.assign(d, novo); else db.drinks.push({ id: novoId(), ...novo });
        aposCadastro();
      }
    });
  };
  acoes.copiarDrink = ({ id }) => {
    const d = copiar(db.drinks.find((x) => x.id === id)); let n = 2;
    const raiz = d.nome; while (db.drinks.some((x) => x.nome === `${raiz} ${n}`)) n++;
    if (d.imagem === undefined) d.imagem = d.id;
    d.id = novoId(); d.nome = `${raiz} ${n}`; db.drinks.push(d); salvar(); redesenhar(); acoes.editarDrink({ id: d.id });
  };
  acoes.excluirDrink = ({ id }) => {
    const d = db.drinks.find((x) => x.id === id);
    confirmar(`Excluir ${d.nome}`, 'O drink sai do cadastro. Orçamentos já salvos não mudam.', 'Excluir', () => { db.drinks = db.drinks.filter((x) => x !== d); salvar(); redesenhar(); });
  };

  /* ---------- tela: produtos ---------- */
  telas.produtos = () => {
    const est = db.produtos.filter((p) => p.estimado).length;
    $('#tela').innerHTML = `<div class="cab"><div><h1>Produtos e preços</h1><p>O seu valor é o maior entre o preço de referência e os fornecedores. Em cada orçamento você escolhe entre ele e o preço médio do mercado. Orçamentos já feitos guardam o preço da época. O estoque é contado em embalagens e desconta da lista de compras.</p></div><button class="principal" data-acao="editarProduto">Novo produto</button></div>
    ${est ? `<p class="alerta">${est === 1 ? 'Um produto está' : `${est} produtos estão`} com preço estimado pelo sistema. Corrija o valor na coluna de preço para confirmar.</p>` : ''}
    <section class="cartao"><h2>Preços de mercado</h2><div id="p-faixa">${C.htmlFaixa()}</div></section>
    <section class="cartao">${A.busca('lista-produtos', 'Procurar produto', 'Nome, marca, categoria ou fornecedor')}<table class="lista" id="lista-produtos"><thead><tr><th>Produto</th><th>Embalagem</th><th class="dir">Preço de referência (R$)</th><th class="dir">Meu valor</th><th class="dir">Estoque</th><th></th></tr></thead><tbody>
    ${M.CATEGORIAS.map((c) => { const l = db.produtos.filter((p) => cat(p.categoria) === c); return l.length ? `<tr class="grupo"><td colspan="6">${c.nome}</td></tr>${l.map((p) => `<tr data-q="${esc(`${nomeItem(p)} ${c.nome} ${p.fornecedores.map((f) => f.nome).join(' ')}${p.estimado ? ' a confirmar' : ''}`)}"><td><div class="com-img">${img(fotoProduto(p))}<div><b>${esc(nomeItem(p))}</b> ${p.estimado ? '<span class="selo atencao">a confirmar</span>' : ''}${p.pesquisado ? '<small>Preço médio-alto pesquisado em dez/2026</small>' : ''}${p.fornecedores.length ? `<small>${p.fornecedores.map((f) => `${esc(f.nome)}: ${moeda(f.preco)}`).join(', ')}</small>` : ''}</div></div></td>
      <td data-r="Embalagem">${esc(p.unidade)}<small>${esc(embalagem(p))}</small></td>
      <td data-r="Preço de referência (R$)" class="c-preco"><input class="num" inputmode="decimal" id="pp-${esc(p.id)}" aria-label="Preço de referência de ${esc(p.nome)}" data-campo="precoProduto" data-id="${esc(p.id)}" value="${p.precoMaximo ? p.precoMaximo.toLocaleString('pt-BR', { minimumFractionDigits: 2, useGrouping: false }) : ''}"></td>
      <td data-r="Meu valor" class="dir">${moeda(M.precoReferencia(p))}${C.textoProduto(p)}</td>
      <td data-r="Estoque" class="c-est"><input class="num" inputmode="decimal" id="es-${esc(p.id)}" aria-label="Estoque de ${esc(p.nome)} em embalagens" data-campo="estoque" data-id="${esc(p.id)}" value="${p.estoque ? paraCampo(p.estoque) : ''}" placeholder="0"></td>
      <td><div class="acoes">${p.estimado ? `<button data-acao="confirmarPreco" data-id="${esc(p.id)}">Confirmar</button>` : ''}<button data-acao="editarProduto" data-id="${esc(p.id)}">Editar</button><button class="leve perigo" data-acao="excluirProduto" data-id="${esc(p.id)}">Excluir</button></div></td></tr>`).join('')}` : ''; }).join('')}</tbody></table></section>`;
    atualizar = () => { const id = document.activeElement.id; redesenhar(); const e = id && document.getElementById(id); if (e) { e.focus({ preventScroll: true }); if (e.select) e.select(); } };
  };
  entradas.precoProduto = (el, { id }) => { const p = db.produtos.find((x) => x.id === id); p.precoMaximo = numero(el.value) || 0; p.estimado = false; p.pesquisado = false; salvar(); pedirAtualizacao(); };
  acoes.confirmarPreco = ({ id }) => { db.produtos.find((x) => x.id === id).estimado = false; salvar(); pedirAtualizacao(); };
  const BASES = [['ml', 'mililitro (ml)'], ['g', 'grama (g)'], ['un', 'unidade (un)'], ['bandeja', 'bandeja'], ['folha', 'folha']];
  function editarProduto(p, depois) {
    const forn = p ? copiar(p.fornecedores) : [];
    const desenhar = (el) => { $('#forn', el).innerHTML = forn.map((f, n) => `<div class="linha"><input aria-label="Fornecedor" placeholder="Fornecedor" data-n="${n}" data-k="nome" value="${esc(f.nome)}"><input class="num" inputmode="decimal" aria-label="Preço do fornecedor em reais" placeholder="Preço" data-n="${n}" data-k="preco" value="${paraCampo(f.preco, 2)}"><button type="button" class="leve" data-tirar="${n}">Tirar</button></div>`).join(''); };
    const v = p || { nome: '', marca: '', categoria: 'alcoolicas', unidade: 'garrafa', porEmbalagem: null, base: 'ml', precoMaximo: null, passo: 1, ajuste: 1, porcao: 0 };
    const antes = p ? JSON.stringify([p.precoMaximo, p.fornecedores]) : '';
    let imagem = p ? (p.imagem === undefined ? p.id : p.imagem) : '';
    const verImg = (el) => { $('#foto-p', el).innerHTML = `${img(fotoProduto({ imagem }), 'media')}<button type="button" data-galeria>Escolher imagem 3D</button>`; };
    janela({
      titulo: p ? `Editar ${p.nome}` : 'Novo produto',
      corpo: `<div id="foto-p" class="com-img" style="margin-bottom:14px"></div><div class="grade"><label>Nome<input name="nome" value="${esc(v.nome)}"></label><label>Marca<input name="marca" value="${esc(v.marca)}"></label>
        <label>Categoria<select name="categoria">${M.CATEGORIAS.map((c) => `<option value="${c.id}"${c.id === v.categoria ? ' selected' : ''}>${c.nome}</option>`).join('')}</select></label>
        <label>Unidade de compra<input name="unidade" list="unidades" value="${esc(v.unidade)}"></label>
        <label>Quantidade por embalagem<input name="porEmbalagem" class="num" inputmode="decimal" value="${paraCampo(v.porEmbalagem)}"></label>
        <label>Medida usada na receita<select name="base">${BASES.map(([b, n]) => `<option value="${b}"${b === v.base ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Preço de referência (R$)<input name="precoMaximo" class="num" inputmode="decimal" value="${paraCampo(v.precoMaximo, 2)}"></label>
        <label id="porcao">Quantidade por dose (fruta)<input name="porcao" class="num" inputmode="decimal" value="${v.porcao ? paraCampo(v.porcao) : ''}"></label></div>
        <datalist id="unidades">${['garrafa', 'lata', 'pacote', 'caixa', 'saco', 'kg', 'maço', 'un'].map((u) => `<option value="${u}">`).join('')}</datalist>
        <p class="dica" style="margin-bottom:14px">Exemplo: garrafa de 1 litro tem 1000 ml por embalagem; pacote de copos tem 50 un.</p>
        <p class="rotulo" style="margin-bottom:6px">Preços por fornecedor</p><div id="forn"></div><button type="button" data-mais>Adicionar fornecedor</button>
        <div class="grade" style="margin-top:18px"><label>Comprar em múltiplos de<input name="passo" class="num" inputmode="decimal" value="${paraCampo(v.passo)}"></label><label>Ajuste de consumo (1 = sem ajuste)<input name="ajuste" class="num" inputmode="decimal" value="${paraCampo(v.ajuste)}"></label></div>`,
      aoMontar: (el) => {
        const f = $('form', el), ver = () => { $('#porcao', el).hidden = f.categoria.value !== 'frutas'; };
        ver(); f.categoria.addEventListener('change', ver); desenhar(el); verImg(el);
        el.addEventListener('change', (e) => { const { n, k } = e.target.dataset; if (k) forn[n][k] = k === 'preco' ? numero(e.target.value) : e.target.value.trim(); });
        el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tirar) { forn.splice(+b.dataset.tirar, 1); desenhar(el); } if (b.dataset.galeria !== undefined) A.escolherImagem('p', (id) => { imagem = id; verImg(el); }); if (b.dataset.mais !== undefined) { forn.push({ nome: '', preco: null }); desenhar(el); } });
      },
      aoSalvar: (f) => {
        const t = (n) => f[n].value.trim(), por = numero(t('porEmbalagem'));
        const n = { imagem, nome: t('nome'), marca: t('marca'), categoria: t('categoria'), unidade: t('unidade'), porEmbalagem: por, base: t('base'), precoMaximo: numero(t('precoMaximo')) || 0, passo: numero(t('passo')) || 1, ajuste: numero(t('ajuste')) || 1, porcao: numero(t('porcao')) || 0, fornecedores: forn.filter((x) => x.nome || x.preco).map((x) => ({ nome: x.nome || 'Fornecedor', preco: x.preco || 0 })) };
        if (!n.nome) return 'Informe o nome do produto.';
        if (!n.unidade) return 'Informe a unidade de compra.';
        if (!por) return 'Informe a quantidade por embalagem.';
        if (db.produtos.some((x) => x !== p && x.nome.toLowerCase() === n.nome.toLowerCase() && x.marca.toLowerCase() === n.marca.toLowerCase())) return 'Já existe um produto com esse nome e marca.';
        if (n.categoria === 'frutas' && !n.porcao) return 'Informe quanto dessa fruta vai em cada dose.';
        if (p) { const igual = antes === JSON.stringify([n.precoMaximo, n.fornecedores]); n.estimado = p.estimado && igual; n.pesquisado = !!p.pesquisado && igual; Object.assign(p, n); }
        else { p = { id: novoId(), estimado: false, ...n }; db.produtos.push(p); }
        if (depois) { salvar(); depois(p); } else aposCadastro();
      }
    });
  }
  acoes.editarProduto = ({ id }) => editarProduto(db.produtos.find((p) => p.id === id));
  acoes.excluirProduto = ({ id }) => {
    const p = db.produtos.find((x) => x.id === id);
    const usos = db.drinks.filter((d) => d.receita.some((l) => l.produtoId === id)).map((d) => d.nome);
    if (db.config.materiaisPadrao.some((m) => m.produtoId === id)) usos.push('materiais padrão (em Ajustes)');
    if (usos.length) { janela({ titulo: `${p.nome} está em uso`, corpo: `<p>Tire o produto destes lugares antes de excluir: ${esc(usos.join(', '))}.</p>` }); return; }
    confirmar(`Excluir ${p.nome}`, 'O produto sai do cadastro. Orçamentos já salvos não mudam.', 'Excluir', () => { db.produtos = db.produtos.filter((x) => x !== p); salvar(); redesenhar(); });
  };

  /* ---------- tela: referências ---------- */
  telas.referencias = () => {
    $('#tela').innerHTML = `<div class="cab"><div><h1>Referências</h1><p>Depois de cada festa, registre o que foi realmente consumido. O sistema compara com a previsão e corrige os próximos cálculos, dando mais peso a eventos de tamanho e duração parecidos.</p></div><button class="principal" data-acao="editarRef">Nova referência</button></div>
    <section class="cartao">${db.referencias.length ? `${A.busca('lista-refs', 'Procurar referência', 'Evento ou drink')}<table class="lista" id="lista-refs"><thead><tr><th>Evento</th><th>Convidados</th><th>Duração</th><th>Usar no cálculo</th><th></th></tr></thead><tbody>${db.referencias.map((r) => `<tr><td><b>${esc(r.nome)}</b><small>${esc(r.cardapio.map((c) => (db.drinks.find((d) => d.id === c.drinkId) || { nome: c.nome || 'drink excluído' }).nome).join(', '))}</small></td>
      <td data-r="Convidados">${n2(r.convidados)}</td><td data-r="Duração">${n2(r.horas)} h</td><td data-r="Usar no cálculo"><input type="checkbox" aria-label="Usar ${esc(r.nome)} no cálculo" data-campo="refAtiva" data-id="${esc(r.id)}" ${r.ativa !== false ? 'checked' : ''}></td>
      <td><div class="acoes"><button data-acao="editarRef" data-id="${esc(r.id)}">Editar</button><button class="leve perigo" data-acao="excluirRef" data-id="${esc(r.id)}">Excluir</button></div></td></tr>`).join('')}</tbody></table>` : '<p>Nenhuma referência. O cálculo usa só as receitas e os fatores de Ajustes.</p>'}</section>`;
  };
  entradas.refAtiva = (el, { id }) => { db.referencias.find((r) => r.id === id).ativa = el.checked; salvar(); };
  acoes.excluirRef = ({ id }) => { const r = db.referencias.find((x) => x.id === id); confirmar('Excluir referência', `"${r.nome}" deixa de influenciar os cálculos.`, 'Excluir', () => { db.referencias = db.referencias.filter((x) => x !== r); salvar(); redesenhar(); }); };
  acoes.editarRef = ({ id }) => editarRef(db.referencias.find((r) => r.id === id));
  function editarRef(orig) {
    const r = orig ? copiar(orig) : { nome: '', convidados: null, horas: null, perfil: 'normal', cardapio: [], frutas: [], itens: [] };
    const reais = new Map(r.itens.map((i) => [i.produtoId, i.real]));
    let previstos = [];
    const caixas = (lista, campo, sel) => lista.map((x) => `<label class="marcar item-f"><input type="checkbox" data-lista="${campo}" value="${esc(x.id)}" ${sel(x.id) ? 'checked' : ''}>${esc(x.nome)}</label>`).join('');
    const desenhar = (el) => {
      previstos = M.calcular(db, r, { puro: true }).itens;
      $('#consumo', el).innerHTML = previstos.length ? `<table class="lista"><thead><tr><th>Material</th><th>Previsto pela receita</th><th class="dir">Consumido</th></tr></thead><tbody>${previstos.map((i) => {
        const p = db.produtos.find((x) => x.id === i.produtoId), e = embalagem(p);
        return `<tr><td><b>${esc(nomeItem(p))}</b><small>${esc(p.unidade)}${e ? ` de ${esc(e)}` : ''}</small></td><td data-r="Previsto pela receita">${n2(i.previsto / p.porEmbalagem)}</td><td data-r="Consumido" class="c-qtd"><input class="num" inputmode="decimal" aria-label="Consumido de ${esc(p.nome)}" data-real="${esc(p.id)}" value="${reais.has(p.id) ? paraCampo(reais.get(p.id) / p.porEmbalagem) : ''}"></td></tr>`;
      }).join('')}</tbody></table>` : '<p class="dica">Informe convidados, horas e drinks para listar os materiais.</p>';
    };
    janela({
      titulo: orig && orig.id ? 'Editar referência' : 'Nova referência',
      corpo: `<div class="grade"><label class="dupla">Nome do evento<input name="nome" value="${esc(r.nome)}"></label><label>Convidados<input name="convidados" data-ev inputmode="numeric" value="${paraCampo(r.convidados)}"></label><label>Duração em horas<input name="horas" data-ev inputmode="decimal" value="${paraCampo(r.horas)}"></label>
        <label>Consumo do público<select name="perfil" data-ev>${db.config.perfis.map((p) => `<option value="${p.id}"${p.id === r.perfil ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label></div>
        ${A.busca('ref-drinks', 'Drinks', 'Procurar drink')}<div class="escolhas rolavel" id="ref-drinks" style="margin:6px 0 14px">${caixas(db.drinks, 'cardapio', (i) => r.cardapio.some((c) => c.drinkId === i))}</div>
        <p class="rotulo">Frutas</p><div class="escolhas" style="margin:6px 0 14px">${caixas(db.produtos.filter((p) => p.categoria === 'frutas'), 'frutas', (i) => r.frutas.some((c) => c.produtoId === i))}</div>
        <p class="rotulo">Consumo real</p><p class="dica">Informe em embalagens e desconte o que sobrou; frações como 4,5 valem. Deixe em branco o que não souber.</p><div id="consumo"></div>`,
      aoMontar: (el) => {
        desenhar(el);
        el.addEventListener('change', ({ target: t }) => {
          if (t.dataset.real) { const v = numero(t.value), p = db.produtos.find((x) => x.id === t.dataset.real); if (v === null) reais.delete(p.id); else reais.set(p.id, v * p.porEmbalagem); return; }
          if (t.dataset.ev !== undefined) r[t.name] = t.name === 'perfil' ? t.value : numero(t.value);
          else if (t.dataset.lista) {
            const k = t.dataset.lista === 'cardapio' ? 'drinkId' : 'produtoId';
            r[t.dataset.lista] = r[t.dataset.lista].filter((x) => x[k] !== t.value);
            if (t.checked) { const d = db.drinks.find((x) => x.id === t.value); r[t.dataset.lista].push({ [k]: t.value, nome: d ? d.nome : '', peso: d ? d.peso : 1 }); }
          } else return;
          desenhar(el);
        });
      },
      aoSalvar: (f) => {
        r.nome = f.nome.value.trim();
        if (!r.nome) return 'Dê um nome ao evento.';
        if (!r.convidados || !r.horas || !r.cardapio.length) return 'Informe convidados, horas e drinks.';
        r.itens = previstos.filter((i) => reais.has(i.produtoId)).map((i) => ({ produtoId: i.produtoId, previsto: i.previsto, real: reais.get(i.produtoId) }));
        if (!r.itens.length) return 'Informe o consumo de pelo menos um material.';
        const pos = db.referencias.findIndex((x) => x.id === r.id && r.id);
        if (pos >= 0) db.referencias[pos] = r; else db.referencias.push({ ...r, id: novoId(), ativa: true });
        salvar(); avisar('Referência salva. Os próximos cálculos já consideram este consumo.');
        if (location.hash.startsWith('#referencias')) redesenhar();
      }
    });
  }

  /* ---------- tela: ajustes ---------- */
  telas.ajustes = () => {
    const c = db.config, e = db.empresa;
    const nc = (campo, extra, v, rot) => `<label>${rot}<input class="num" inputmode="decimal" data-campo="${campo}" ${extra} value="${paraCampo(v)}"></label>`;
    const emp = (nome, rot, extra = '') => `<label>${rot}<input data-campo="empresa" data-nome="${nome}" value="${esc(e[nome])}" ${extra}></label>`;
    $('#tela').innerHTML = `<div class="cab"><div><h1>Ajustes</h1><p>Os fatores valem para os próximos cálculos. Orçamentos salvos só mudam se forem recalculados.</p></div></div>
    <div style="margin-bottom:16px">${A.busca('secoes', 'Procurar ajuste', 'Ex.: hora extra, copos, contrato')}</div><div id="secoes">${S.secao()}${Ag.secaoAvisos()}
    <section class="cartao"><h2>Preços de mercado</h2><div class="grade"><label>Orçamentos novos começam com<select data-campo="fontePreco"><option value="mercado">Preço médio do mercado</option><option value="meu"${c.fontePreco === 'meu' ? ' selected' : ''}>Meus valores</option></select></label>${nc('alertaAlta', '', c.alertaAlta, 'Avisar quando subir mais que (%)')}</div><p class="dica" style="margin-top:10px">A cidade usada na pesquisa é escolhida na lista de materiais do orçamento ou em <a href="#produtos">Produtos</a>.</p></section>
    <section class="cartao"><h2>Duração da festa e hora extra</h2><p class="dica">Valem para orçamentos novos. O valor da hora extra é o serviço (equipe e bar); as bebidas são calculadas à parte.</p><div class="grade">${nc('horasPadrao', '', c.horasPadrao, 'Duração padrão (horas)')}<label>Valor de cada hora extra (R$)<input class="num" inputmode="decimal" data-campo="valorHoraExtra" value="${paraCampo(c.valorHoraExtra, 2)}" placeholder="Informe o valor"></label></div></section>
    <section class="cartao"><h2>Doses por pessoa em cada hora</h2><p class="dica">O consumo é maior no começo e diminui. Horas além da sexta repetem o último valor.</p><div class="grade">${c.taxasPorHora.map((v, n) => nc('taxa', `data-n="${n}"`, v, `${n + 1}ª hora`)).join('')}</div></section>
    <section class="cartao"><h2>Tamanho do evento</h2><p class="dica">Multiplica as doses. Entre duas faixas o sistema usa um valor intermediário.</p><div class="grade">${c.tamanho.map((v, n) => nc('tamanho', `data-n="${n}"`, v.fator, `${v.convidados} convidados`)).join('')}</div></section>
    <section class="cartao"><h2>Variedade do cardápio</h2><p class="dica">Mais opções costumam aumentar um pouco o consumo.</p><div class="grade">${c.variedade.map((v, n) => nc('variedade', `data-n="${n}"`, v, n + 1 === c.variedade.length ? `${n + 1} ou mais drinks` : `${n + 1} ${n ? 'drinks' : 'drink'}`)).join('')}</div></section>
    <section class="cartao"><h2>Consumo do público e margem</h2><div class="grade">${c.perfis.map((v, n) => nc('perfilFator', `data-n="${n}"`, v.fator, esc(v.nome))).join('')}${nc('margem', '', c.margem, 'Margem de segurança (%)')}</div>
      <label class="marcar" style="margin-top:14px"><input type="checkbox" data-campo="aprender" ${c.aprender ? 'checked' : ''}>Corrigir o cálculo com as referências cadastradas</label></section>
    <section class="cartao"><h2>Materiais padrão</h2><p class="dica">Entram em todo evento, além das receitas.</p>${c.materiaisPadrao.map((m, n) => `<div class="linha" style="grid-template-columns:1fr 90px 150px auto"><select aria-label="Material" data-campo="padrao" data-n="${n}" data-nome="produtoId">${db.produtos.map((p) => `<option value="${esc(p.id)}"${p.id === m.produtoId ? ' selected' : ''}>${esc(nomeItem(p))} (${esc(p.base)})</option>`).join('')}</select>
      <input class="num" inputmode="decimal" aria-label="Quantidade" data-campo="padrao" data-n="${n}" data-nome="qtd" value="${paraCampo(m.qtd)}"><select aria-label="Por" data-campo="padrao" data-n="${n}" data-nome="por">${[['dose', 'por dose'], ['convidado', 'por convidado'], ['evento', 'por evento']].map(([k, t]) => `<option value="${k}"${k === m.por ? ' selected' : ''}>${t}</option>`).join('')}</select><button class="leve" data-acao="tirarPadrao" data-n="${n}">Tirar</button></div>`).join('')}<button data-acao="addPadrao">Adicionar material padrão</button></section>
    <section class="cartao"><h2>Copos de vidro</h2><p class="dica">Vale para eventos com copos de vidro lavados e reutilizados. "Tenho" serve para avisar quando faltar copo.</p>
      <div class="grade" style="margin-bottom:16px">${nc('copoRegra', 'data-n="para30"', c.copos.para30, 'Copos para cada 30 convidados')}${nc('copoRegra', 'data-n="reserva"', c.copos.reserva, 'Reserva com mais de um tipo (%)')}
        <label>Novos orçamentos começam com<select data-campo="copoPadrao">${COPOS.map(([k, n]) => `<option value="${k}"${k === c.copoPadrao ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="linha copo rotulo"><span>Tipo</span><span>Tenho</span><span>Cobrar (R$)</span><span></span></div>
      ${c.tiposCopo.map((x, n) => `<div class="linha copo"><input aria-label="Tipo de copo" data-campo="tipoCopo" data-n="${n}" data-nome="nome" value="${esc(x.nome)}"><input class="num" inputmode="numeric" aria-label="Quantos ${esc(x.nome)} você tem" data-campo="tipoCopo" data-n="${n}" data-nome="tenho" value="${paraCampo(x.tenho)}"><input class="num" inputmode="decimal" aria-label="Valor cobrado por ${esc(x.nome)}" data-campo="tipoCopo" data-n="${n}" data-nome="valor" value="${x.valor ? paraCampo(x.valor, 2) : ''}"><button class="leve" data-acao="tirarCopo" data-n="${n}">Tirar</button></div>`).join('')}<button data-acao="addCopo">Adicionar tipo de copo</button></section>
    <section class="cartao"><h2>Identidade do orçamento</h2><div class="grade">${emp('nome', 'Nome')}${emp('slogan', 'Frase')}${emp('telefone', 'Telefone')}${emp('instagram', 'Instagram')}${emp('cor', 'Cor principal', 'type="color"')}${emp('destaque', 'Cor de destaque', 'type="color"')}
      <label>Logotipo (PNG ou JPG)<input type="file" accept="image/png,image/jpeg,image/webp" data-campo="logo"></label>${nc('validade', '', e.validadeDias, 'Validade do orçamento (dias)')}</div>${e.logo ? '<p style="margin-top:10px"><button data-acao="tirarLogo">Remover logotipo</button></p>' : ''}
      <label style="margin-top:14px">Condições padrão<textarea rows="3" data-campo="empresa" data-nome="condicoes" placeholder="Ex.: sinal para reservar a data e restante no dia do evento">${esc(e.condicoes)}</textarea></label></section>
    ${G.secaoContrato()}
    <section class="cartao"><h2>Checklist da festa</h2><p class="dica">Uma tarefa por linha. Linhas com ## viram títulos. Aparece na tela de compras de cada festa.</p><label>Tarefas<textarea rows="12" data-campo="textoChecklist">${esc(c.checklist)}</textarea></label></section>
    <section class="cartao"><h2>Cópia de segurança</h2><p class="dica">${NUVEM ? 'Os dados ficam na nuvem, na sua conta, e são os mesmos no celular e no computador. Uma cópia guardada protege contra exclusões por engano.' : S.ligada() ? 'Os dados estão sincronizados pelo GitHub, que guarda também as versões anteriores. Uma cópia guardada é uma proteção a mais.' : APP ? 'Os dados ficam só neste celular. Desinstalar o aplicativo ou perder o aparelho apaga tudo, então guarde uma cópia fora dele, como no Google Drive.' : 'Os dados ficam só neste navegador. Limpar os dados do navegador apaga tudo, então guarde cópias.'} ${db.ultimoBackup ? `Última cópia: ${new Date(db.ultimoBackup).toLocaleDateString('pt-BR')}.` : 'Nenhuma cópia feita ainda.'}</p>
      <div class="acoes"><button class="principal" data-acao="backup">Baixar cópia</button><button data-acao="restaurar">Restaurar cópia</button><input type="file" id="arq" accept=".json,application/json" data-campo="arquivo" hidden></div></section></div>`;
  };
  const fator = (alvo, chave) => (el, { n }) => { const v = numero(el.value); if (v === null) { avisar('Informe um número válido.'); redesenhar(); return; } const o = alvo(n); o[chave === undefined ? n : chave] = v; salvar(); };
  entradas.taxa = fator(() => db.config.taxasPorHora);
  entradas.variedade = fator(() => db.config.variedade);
  entradas.tamanho = fator((n) => db.config.tamanho[n], 'fator');
  entradas.perfilFator = fator((n) => db.config.perfis[n], 'fator');
  entradas.horasPadrao = fator(() => db.config, 'horasPadrao');
  entradas.valorHoraExtra = (el) => { db.config.valorHoraExtra = numero(el.value); salvar(); };
  entradas.textoChecklist = (el) => { db.config.checklist = el.value; salvar(); };
  entradas.fontePreco = (el) => { db.config.fontePreco = el.value; salvar(); };
  entradas.alertaAlta = fator(() => db.config, 'alertaAlta');
  entradas.margem = fator(() => db.config, 'margem');
  entradas.validade = fator(() => db.empresa, 'validadeDias');
  entradas.aprender = (el) => { db.config.aprender = el.checked; salvar(); };
  entradas.padrao = (el, { n, nome }) => { const v = nome === 'qtd' ? numero(el.value) : el.value; if (v !== null) db.config.materiaisPadrao[n][nome] = v; salvar(); };
  acoes.addPadrao = () => { if (!db.produtos.length) return; db.config.materiaisPadrao.push({ produtoId: db.produtos[db.produtos.length - 1].id, qtd: 1, por: 'dose' }); salvar(); redesenhar(); };
  entradas.copoRegra = fator(() => db.config.copos);
  entradas.copoPadrao = (el) => { db.config.copoPadrao = el.value; salvar(); };
  entradas.tipoCopo = (el, { n, nome }) => { const x = db.config.tiposCopo[n]; if (nome === 'nome') { if (el.value.trim()) x.nome = el.value.trim(); } else x[nome] = nome === 'valor' ? numero(el.value) || 0 : numero(el.value); salvar(); };
  acoes.addCopo = () => { db.config.tiposCopo.push({ id: novoId(), nome: 'Novo copo', tenho: null, valor: 0 }); salvar(); redesenhar(); };
  acoes.tirarCopo = ({ n }) => {
    const x = db.config.tiposCopo[n], usos = db.drinks.filter((d) => d.copo === x.id).map((d) => d.nome);
    if (usos.length || db.config.tiposCopo.length === 1) { janela({ titulo: `${x.nome} está em uso`, corpo: `<p>Troque o copo destes drinks antes de tirar: ${esc(usos.join(', '))}.</p>` }); return; }
    db.config.tiposCopo.splice(+n, 1); salvar(); redesenhar();
  };
  acoes.tirarPadrao = ({ n }) => { db.config.materiaisPadrao.splice(+n, 1); salvar(); redesenhar(); };
  entradas.empresa = (el, { nome }) => { db.empresa[nome] = el.value; salvar(); identidade(); };
  acoes.tirarLogo = () => { db.empresa.logo = ''; salvar(); redesenhar(); };
  entradas.logo = (el) => {
    const f = el.files[0]; if (!f) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); avisar('Não foi possível ler essa imagem.'); };
    img.onload = () => {
      let k = Math.min(1, 720 / img.naturalWidth, 300 / img.naturalHeight), png;
      const c = document.createElement('canvas');
      do {
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        png = c.toDataURL('image/png'); k *= 0.8;
      } while (png.length > 180000);
      URL.revokeObjectURL(url);
      db.empresa.logo = png; db.empresa.logoComNome = false; salvar(); redesenhar(); avisar('Logotipo atualizado.');
    };
    img.src = url;
  };
  acoes.backup = async () => { const ok = await baixar(new File([JSON.stringify(db, null, 1)], `mr-gomes-backup-${hoje()}.json`, { type: 'application/json' })); if (ok) { db.ultimoBackup = Date.now(); salvar(); redesenhar(); } };
  acoes.restaurar = () => $('#arq').click();
  entradas.arquivo = async (el) => {
    const f = el.files[0]; el.value = ''; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
    if (!valido(d)) { avisar('Este arquivo não é uma cópia de segurança do sistema.'); return; }
    confirmar('Restaurar cópia', `Os dados atuais (${db.orcamentos.length} orçamentos) serão trocados pelos da cópia (${d.orcamentos.length} orçamentos, ${d.drinks.length} drinks, ${d.produtos.length} produtos).`, 'Restaurar', () => { db = completar(d); DadosIniciais.migrar(db); salvar(); redesenhar(); avisar('Cópia restaurada.'); });
  };

  /* ---------- início ---------- */
  const STATUS = { salvo: 'Salvo na nuvem', salvando: 'Salvando…', erro: 'Não salvo: sem conexão. Tentando de novo…', cheio: 'Não salvo: espaço cheio', perdido: 'Conexão perdida. Recarregue a página.' };
  function mostrarStatus(tipo) {
    const el = $('#nuvem');
    if (el.dataset.tipo === tipo) return;
    el.dataset.tipo = tipo; el.textContent = STATUS[tipo];
  }
  function ordenar() {
    const inicial = DadosIniciais.criar();
    for (const l of ['produtos', 'drinks']) {
      const pos = new Map(inicial[l].map((x, i) => [x.id, i])), r = (x) => (pos.has(x.id) ? pos.get(x.id) : 999);
      db[l].sort((a, b) => r(a) - r(b) || a.nome.localeCompare(b.nome, 'pt-BR'));
    }
    db.orcamentos.sort((a, b) => b.numero.localeCompare(a.numero, 'pt-BR', { numeric: true }));
  }
  /** Mudança vinda de outro aparelho: espera a pessoa terminar de digitar antes de redesenhar. */
  let espera = null;
  function chegouMudanca() {
    clearTimeout(espera);
    const foco = document.activeElement;
    if ($('dialog') || apertado || (foco && /^(INPUT|TEXTAREA|SELECT)$/.test(foco.tagName))) { espera = setTimeout(chegouMudanca, 1000); return; }
    if (DadosIniciais.migrar(db)) salvar();
    ordenar(); redesenhar(); Ag.agendar();
  }
  async function iniciarNuvem() {
    const recado = (t) => { $('#tela').innerHTML = `<section class="cartao vazio"><h2>${t}</h2></section>`; };
    db = DadosIniciais.criar(); identidade(); recado('Carregando seus orçamentos…');
    const lento = setTimeout(() => recado('Ainda sem resposta. Confira a internet; a página continua tentando.'), 10000);
    const usar = window.claude && window.claude.use;
    if (usar) usar('downloads').then((d) => { downloads = d; }, () => {});
    const base = usar ? await usar('db') : null;
    if (!base) { clearTimeout(lento); recado('Não foi possível abrir seus dados. Entre na sua conta do Claude e recarregue a página.'); return; }
    let aberto = false;
    nuvem = Nuvem.ligar({
      base, pegar: () => db, aoMudar: chegouMudanca,
      aoPronto: () => { aberto = true; clearTimeout(lento); if (DadosIniciais.migrar(db)) setTimeout(salvar, 0); ordenar(); addEventListener('hashchange', navegar); navegar(); },
      aoStatus: (s) => { mostrarStatus(s); if (s === 'perdido' && !aberto) { clearTimeout(lento); recado('Não foi possível abrir seus dados. Recarregue a página.'); } }
    });
    addEventListener('pagehide', () => nuvem.gravarJa());
    document.addEventListener('visibilitychange', () => { if (document.hidden) nuvem.gravarJa(); });
  }
  const contexto = {
    get db() { return db; }, get orc() { return orc; }, set orc(o) { orc = o; }, set atualizar(f) { atualizar = f; },
    get G() { return G; }, get A() { return A; }, $$, grupoDe, criarOrc, trocarCardapio, irPara, horasTexto, APP, NUVEM, gravarLocal, receitaTexto, chegouMudanca: (...x) => chegouMudanca(...x),
    get O() { return O; }, get C() { return C; }, get Ag() { return Ag; }, localTexto: (o) => O.localTexto(o),
    rede: (u) => S.rede(u), buscarJson: (u) => S.buscarJson(u), abrirLink: (l) => S.abrirLink(l), pedirRobo: (x) => S.pedirRobo(x), publicarPrecos: (n) => S.publicarPrecos(n), sincLigada: () => S.ligada(), sincAgora: () => S.agora(),
    verDoc: (v) => { const h = `#previa-${orc.id}`; irPara(h, () => { vista = v; }); },
    $, esc, novoId, copiar, hoje, cat, moeda, n2, paraCampo, data, numero, embalagem, nomeItem, plural, avisar, janela, confirmar,
    acoes, entradas, telas, salvar, gravarOrc, acharOrc, redesenhar, pedirAtualizacao, mudou, novo, dadosEvento, rodape, totais: htmlTotais
  };
  G = Gestao.instalar(contexto); A = Atendimento.instalar(contexto); O = Ordens.instalar(contexto); Ag = Agenda.instalar(contexto); C = Mercado.instalar(contexto); S = Sincronia.instalar(contexto);
  /** Botão voltar do Android: fecha a janela aberta antes de sair da tela. */
  window.voltar = () => { const d = $$('dialog').pop(); if (!d) return false; d.close(); return true; };
  if (QUADRO && !NUVEM) window.claude.use('downloads').then((d) => { downloads = d; }, () => {});
  if (NUVEM) iniciarNuvem();
  else { db = carregar(); if (DadosIniciais.migrar(db)) salvar(); addEventListener('hashchange', navegar); S.ligar(); navegar(); Ag.agendar(true); }
  const capa = $('#capa');
  if (capa) { const some = () => { capa.classList.add('some'); setTimeout(() => capa.remove(), 400); }; capa.addEventListener('click', some); setTimeout(some, 1500); }
})();
