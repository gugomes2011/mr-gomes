/*
 * Motor de cálculo do Mr Gomes Bartender.
 * Só contas: não conhece tela nem armazenamento, por isso pode ser testado com Node.
 *
 * doses do evento = convidados × doses por pessoa (curva por hora)
 *                   × fator de tamanho × fator de variedade × perfil do público
 * As doses são divididas entre os drinks pela preferência de cada um, e cada
 * receita vira insumos. Insumos iguais são somados numa linha só.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Motor = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FRUTAS_DO_EVENTO = '*frutas*';

  const CATEGORIAS = [
    { id: 'alcoolicas', nome: 'Bebidas alcoólicas', grupo: 'bebidas' },
    { id: 'nao_alcoolicas', nome: 'Bebidas não alcoólicas', grupo: 'bebidas' },
    { id: 'frutas', nome: 'Frutas', grupo: 'frutas' },
    { id: 'acucar', nome: 'Açúcar e xaropes', grupo: 'materiais' },
    { id: 'gelo', nome: 'Gelo', grupo: 'materiais' },
    { id: 'copos', nome: 'Copos', grupo: 'descartaveis' },
    { id: 'canudos', nome: 'Canudos', grupo: 'descartaveis' },
    { id: 'decoracao', nome: 'Decorações e guarnições', grupo: 'materiais' },
    { id: 'outros', nome: 'Outros materiais', grupo: 'materiais' }
  ];

  const GRUPOS = [
    { id: 'bebidas', nome: 'Bebidas' },
    { id: 'frutas', nome: 'Frutas' },
    { id: 'materiais', nome: 'Materiais' },
    { id: 'descartaveis', nome: 'Descartáveis' }
  ];

  const GRUPOS_DRINK = [
    { id: 'caipi', nome: 'Caipirinhas e batidas' },
    { id: 'refrescantes', nome: 'Refrescantes' },
    { id: 'classicos', nome: 'Clássicos fortes' },
    { id: 'citricos', nome: 'Cítricos' },
    { id: 'espumantes', nome: 'Spritz, espumantes e vinho' },
    { id: 'cremosos', nome: 'Cremosos e com café' },
    { id: 'shots', nome: 'Shots' },
    { id: 'sem_alcool', nome: 'Sem álcool' },
    { id: '', nome: 'Meus drinks' }
  ];

  const num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);
  const pesoDe = (v) => (v === undefined || v === null || v === '' ? 1 : num(v));

  /** Soma o consumo de cada hora; horas além da tabela repetem a última taxa. */
  function dosesPorPessoa(horas, taxas) {
    let resta = num(horas), total = 0;
    for (let i = 0; resta > 0 && taxas.length; i++) {
      if (i >= taxas.length) { total += resta * num(taxas[taxas.length - 1]); break; }
      total += Math.min(1, resta) * num(taxas[i]);
      resta -= 1;
    }
    return total;
  }

  /** Fator entre dois pontos da tabela, sem saltos bruscos de uma faixa para outra. */
  function interpolar(pontos, x) {
    const p = pontos.slice().sort((a, b) => a.convidados - b.convidados);
    if (!p.length) return 1;
    if (x <= p[0].convidados) return p[0].fator;
    for (let i = 1; i < p.length; i++) {
      if (x <= p[i].convidados) {
        const a = p[i - 1], b = p[i];
        if (b.convidados === a.convidados) return b.fator;
        return a.fator + (b.fator - a.fator) * (x - a.convidados) / (b.convidados - a.convidados);
      }
    }
    return p[p.length - 1].fator;
  }

  function fatorVariedade(qtdDrinks, tabela) {
    if (!qtdDrinks || !tabela.length) return 1;
    return tabela[Math.min(qtdDrinks, tabela.length) - 1];
  }

  /** Arredonda para cima na embalagem, tolerando ruído de ponto flutuante. */
  function arredondarCompra(qtd, passo) {
    const p = num(passo) || 1;
    return +(Math.ceil(qtd / p - 1e-4) * p).toFixed(4);
  }

  /** Horas contratadas mais as extras. */
  const horasTotais = (e) => num(e.horas) + num(e.horasExtra);

  const semelhanca = (a, b) => (num(a) && num(b) ? Math.min(a, b) / Math.max(a, b) : 0);

  /**
   * Fator aprendido para um produto: média das referências (real ÷ previsto),
   * em que eventos de tamanho e duração parecidos pesam mais.
   * Produto sem referência própria usa o desvio geral (mediana) de cada evento.
   */
  function fatorAprendido(produtoId, evento, referencias) {
    let soma = 0, pesos = 0, proprias = 0;
    let somaGeral = 0, pesosGeral = 0;
    for (const r of referencias || []) {
      if (r.ativa === false) continue;
      const peso = semelhanca(r.convidados, evento.convidados) * semelhanca(r.horas, evento.horas);
      if (!peso) continue;
      const validos = (r.itens || []).filter((i) => i.previsto > 0 && i.real >= 0);
      const proprio = validos.find((i) => i.produtoId === produtoId);
      if (proprio) {
        soma += peso * (proprio.real / proprio.previsto); pesos += peso; proprias++;
      } else if (validos.length) {
        const razoes = validos.map((i) => i.real / i.previsto).sort((a, b) => a - b);
        const m = razoes.length >> 1;
        const mediana = razoes.length % 2 ? razoes[m] : (razoes[m - 1] + razoes[m]) / 2;
        somaGeral += peso * mediana; pesosGeral += peso;
      }
    }
    if (pesos) return { fator: soma / pesos, referencias: proprias };
    if (pesosGeral) return { fator: somaGeral / pesosGeral, referencias: 0 };
    return { fator: 1, referencias: 0 };
  }

  /**
   * evento: { convidados, horas, perfil, cardapio:[{drinkId,peso}], frutas:[{produtoId,peso}] }
   * opcoes.puro: ignora aprendizado e ajuste manual (usado para gravar referências)
   */
  function calcular(db, evento, opcoes) {
    evento = { ...evento, horas: horasTotais(evento) }; // a hora extra também gasta bebida, gelo e fruta
    const puro = !!(opcoes && opcoes.puro);
    const vidro = ehVidro(evento);
    const cfg = db.config;
    const avisos = [];
    const produtos = new Map(db.produtos.map((p) => [p.id, p]));
    const drinks = new Map(db.drinks.map((d) => [d.id, d]));

    const cardapio = [];
    for (const c of evento.cardapio || []) {
      const drink = drinks.get(c.drinkId);
      if (!drink) avisos.push(`O drink "${c.nome || 'removido'}" não existe mais no cadastro e ficou fora do cálculo.`);
      else cardapio.push({ drink, peso: pesoDe(c.peso) });
    }
    const frutas = (evento.frutas || [])
      .map((f) => ({ produto: produtos.get(f.produtoId), peso: pesoDe(f.peso) }))
      .filter((f) => f.produto && f.peso > 0);

    const perfil = (cfg.perfis || []).find((p) => p.id === evento.perfil);
    const fatores = {
      porPessoa: dosesPorPessoa(evento.horas, cfg.taxasPorHora),
      tamanho: interpolar(cfg.tamanho, num(evento.convidados)),
      variedade: fatorVariedade(cardapio.length, cfg.variedade),
      perfil: perfil ? perfil.fator : 1
    };
    const somaPesos = cardapio.reduce((s, c) => s + c.peso, 0);
    const doses = somaPesos
      ? num(evento.convidados) * fatores.porPessoa * fatores.tamanho * fatores.variedade * fatores.perfil
      : 0;

    const itens = new Map();
    const somar = (produto, qtd, origem) => {
      if (!(qtd > 0) || (vidro && produto.categoria === 'copos')) return; // copo de vidro dispensa o descartável
      let it = itens.get(produto.id);
      if (!it) itens.set(produto.id, (it = { produtoId: produto.id, previsto: 0, origens: [] }));
      it.previsto += qtd;
      const o = it.origens.find((x) => x.nome === origem);
      if (o) o.qtd += qtd; else it.origens.push({ nome: origem, qtd });
    };

    const somaFrutas = frutas.reduce((s, f) => s + f.peso, 0);
    let faltamFrutas = false;
    const semPorcao = new Set();
    let dosesPadrao = 0;

    const porDrink = cardapio.map(({ drink, peso }) => {
      const d = somaPesos ? doses * peso / somaPesos : 0;
      for (const linha of drink.receita || []) {
        if (linha.produtoId === FRUTAS_DO_EVENTO) {
          if (!somaFrutas) { faltamFrutas = true; continue; }
          for (const f of frutas) {
            if (!num(f.produto.porcao)) { semPorcao.add(f.produto.nome); continue; }
            somar(f.produto, d * (f.peso / somaFrutas) * f.produto.porcao * num(linha.qtd), drink.nome);
          }
        } else {
          const p = produtos.get(linha.produtoId);
          if (p) somar(p, d * num(linha.qtd), drink.nome);
          else avisos.push(`A receita de ${drink.nome} usa um produto que foi excluído.`);
        }
      }
      if (drink.usaPadrao !== false) dosesPadrao += d;
      return { drinkId: drink.id, nome: drink.nome, doses: d };
    });

    for (const m of cfg.materiaisPadrao || []) {
      const p = produtos.get(m.produtoId);
      if (!p || !doses) continue;
      const base = m.por === 'convidado' ? num(evento.convidados) : m.por === 'evento' ? 1 : dosesPadrao;
      somar(p, base * num(m.qtd), 'Material padrão');
    }

    if (faltamFrutas) avisos.push('Há drinks com fruta à escolha, mas nenhuma fruta foi selecionada.');
    for (const n of semPorcao) avisos.push(`Cadastre a quantidade por dose de ${n} para que essa fruta entre no cálculo.`);

    const lista = [...itens.values()].map((it) => {
      const p = produtos.get(it.produtoId);
      const ap = puro || !cfg.aprender ? { fator: 1, referencias: 0 } : fatorAprendido(p.id, evento, db.referencias);
      const manual = puro ? 1 : pesoDe(p.ajuste);
      const margem = puro ? 1 : 1 + num(cfg.margem) / 100;
      const necessario = it.previsto * ap.fator * manual * margem;
      return {
        ...it, necessario, aprendido: ap.fator, referencias: ap.referencias,
        compra: arredondarCompra(necessario / (num(p.porEmbalagem) || 1), p.passo)
      };
    });

    return { doses, fatores, porDrink, itens: lista, avisos };
  }

  const ehVidro = (o) => o.copos === 'vidro' || o.copos === 'vidro_sem_lavar';

  /**
   * Copos de vidro por tipo. Lavando e reutilizando, a base é a regra do dono
   * (40 copos para 30 convidados), dividida conforme as doses de cada tipo de copo.
   * Com mais de um tipo entra uma reserva, porque a procura varia. Nunca passa das doses.
   */
  function copos(db, evento, porDrink) {
    if (!ehVidro(evento)) return [];
    const cfg = db.config.copos, tipos = new Map();
    let total = 0;
    for (const x of porDrink || []) {
      const d = db.drinks.find((y) => y.id === x.drinkId);
      if (!d || !(x.doses > 0)) continue;
      const tipo = db.config.tiposCopo.find((c) => c.id === d.copo) || db.config.tiposCopo[0];
      if (!tipo) continue;
      if (!tipos.has(tipo.id)) tipos.set(tipo.id, { id: tipo.id, nome: tipo.nome, drinks: [], doses: 0 });
      const c = tipos.get(tipo.id);
      c.drinks.push(d.nome); c.doses += x.doses; total += x.doses;
    }
    const sobe = (v) => Math.ceil(v - 1e-6);
    const reserva = tipos.size > 1 ? 1 + num(cfg.reserva) / 100 : 1;
    return [...tipos.values()].map((c) => ({
      ...c, compra: evento.copos === 'vidro_sem_lavar' ? sobe(c.doses)
        : Math.min(sobe(c.doses), sobe(num(evento.convidados) * num(cfg.para30) / 30 * c.doses / total * reserva))
    }));
  }

  /** Custo dos ingredientes de uma dose, sem arredondar embalagem. Fruta à escolha usa a média. */
  function custoDose(db, drink) {
    const porBase = (p) => precoReferencia(p) / (num(p.porEmbalagem) || 1);
    return (drink.receita || []).reduce((s, l) => {
      if (l.produtoId === FRUTAS_DO_EVENTO) {
        const f = db.produtos.filter((p) => p.categoria === 'frutas' && num(p.porcao));
        return s + (f.length ? f.reduce((a, p) => a + porBase(p) * p.porcao, 0) / f.length * num(l.qtd) : 0);
      }
      const p = db.produtos.find((x) => x.id === l.produtoId);
      return s + (p ? porBase(p) * num(l.qtd) : 0);
    }, 0);
  }

  /** Vale o maior valor entre os fornecedores e o preço máximo do proprietário. */
  function precoReferencia(p) {
    return Math.max(num(p.precoMaximo), ...(p.fornecedores || []).map((f) => num(f.preco)), 0);
  }

  const centavos = (v) => Math.round(v * 100) / 100;
  const qtdItem = (i) => (i.qtdManual === null || i.qtdManual === undefined ? i.compra : i.qtdManual);
  const custoItem = (i) => (i.removido ? 0 : Math.round(qtdItem(i) * i.preco * 100) / 100);

  function resumo(orc) {
    const grupos = Object.fromEntries(GRUPOS.map((g) => [g.id, 0]));
    for (const i of orc.itens || []) {
      const cat = CATEGORIAS.find((c) => c.id === i.categoria);
      grupos[cat ? cat.grupo : 'materiais'] += custoItem(i);
    }
    const outros = (orc.outros || []).reduce((s, o) => s + num(o.valor), 0);
    const maoDeObra = num(orc.maoDeObra);
    const produtos = GRUPOS.reduce((s, g) => s + grupos[g.id], 0);
    const copos = ehVidro(orc) ? centavos((orc.tacas || []).reduce((s, c) => s + qtdItem(c) * num(c.valor), 0)) : 0;
    const custo = centavos(produtos + outros + copos + maoDeObra);
    const l = orc.lucro || {};
    const lucro = centavos(l.tipo === 'valor' ? num(l.valor) : custo * num(l.valor) / 100);
    // O valor da hora extra é do dono, por hora de serviço; as bebidas dela já estão nos produtos.
    const horaExtra = centavos(num(orc.horasExtra) * num(orc.valorHoraExtra));
    return { grupos, produtos, outros, copos, maoDeObra, custo, lucro, horaExtra, total: centavos(custo + lucro + horaExtra) };
  }

  const vendido = (o) => o.status === 'aprovado' || o.status === 'realizado';

  /** Quanto entrou, quanto falta e o que passou do prazo (só cobra evento vendido). */
  function financeiro(o, hoje) {
    const total = resumo(o).total;
    const recebido = centavos((o.pagamentos || []).reduce((s, p) => s + num(p.valor), 0));
    const falta = Math.max(0, centavos(total - recebido));
    const atrasos = [];
    if (vendido(o)) {
      if (num(o.sinal) && recebido < num(o.sinal) && o.sinalAte && o.sinalAte < hoje) atrasos.push('sinal');
      if (falta && o.saldoAte && o.saldoAte < hoje) atrasos.push('saldo');
    }
    return { total, recebido, falta, atrasos };
  }

  /** Outros eventos na mesma data. Recusado não ocupa a agenda. */
  const conflitos = (orcamentos, o) => (o.data && o.status !== 'recusado'
    ? orcamentos.filter((x) => x !== o && x.data === o.data && x.status !== 'recusado') : []);

  /**
   * Estoque livre para este evento. Festas vendidas que acontecem antes
   * e ainda não foram fechadas têm prioridade sobre o que está guardado.
   */
  function estoqueLivre(db, o, produtoId, hoje) {
    if (o.fechado) return num((o.estoqueUsado || {})[produtoId]);
    const p = db.produtos.find((x) => x.id === produtoId);
    let resta = p ? num(p.estoque) : 0;
    if (!resta) return 0;
    for (const x of db.orcamentos) {
      if (x === o || !vendido(x) || x.fechado || !x.data || x.data < hoje) continue;
      if (o.data && (x.data > o.data || (x.data === o.data && x.id > o.id))) continue;
      const i = (x.itens || []).find((y) => y.produtoId === produtoId && !y.removido);
      if (i) resta -= qtdItem(i);
    }
    return Math.max(0, +resta.toFixed(4));
  }
  function comprar(db, o, item, hoje) {
    const precisa = qtdItem(item), usa = Math.min(precisa, estoqueLivre(db, o, item.produtoId, hoje));
    const p = db.produtos.find((x) => x.id === item.produtoId);
    return { precisa, usa, compra: usa ? arredondarCompra(precisa - usa, p && p.passo) : precisa };
  }

  /** Resultado do mês pela data de aprovação, e o que falta receber de tudo que foi vendido. */
  function painel(orcamentos, mes, hoje) {
    const r = { vendidos: 0, total: 0, lucro: 0, aReceber: 0, atrasados: [] };
    for (const o of orcamentos) {
      if (!vendido(o)) continue;
      const f = financeiro(o, hoje);
      r.aReceber += f.falta;
      if (f.atrasos.length) r.atrasados.push(o);
      if ((o.aprovadoEm || '').slice(0, 7) === mes) { r.vendidos++; r.total += f.total; r.lucro += resumo(o).lucro; }
    }
    return r;
  }

  /* ---------- atendimento ---------- */
  const semAcento = (s) => String(s === undefined || s === null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  /** Busca do sistema inteiro: todas as palavras precisam aparecer, sem ligar para acento ou ordem. */
  function combina(texto, termo) {
    const t = semAcento(texto);
    return semAcento(termo).split(/\s+/).every((p) => t.includes(p));
  }
  /** Aceita 25/12/2026, 25/12/26, 25-12 e 2026-12-25. Sem ano, vale a próxima vez que a data acontece. */
  function lerData(texto, hoje) {
    let m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(texto), a, mes, d;
    if (m) [, a, mes, d] = m.map(Number);
    else {
      m = /(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}|\d{2}))?/.exec(texto);
      if (!m) return '';
      d = +m[1]; mes = +m[2]; a = m[3] ? +m[3] + (m[3].length === 2 ? 2000 : 0) : +hoje.slice(0, 4);
    }
    const iso = () => `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!m[3] && iso() < hoje) a++;
    const x = new Date(a, mes - 1, d);
    return x.getFullYear() === a && x.getMonth() === mes - 1 && x.getDate() === d ? iso() : '';
  }
  const PERGUNTAS = [
    ['nome', 'Nome', /^(seu )?nome/], ['data', 'Data da festa', /^data/], ['tipo', 'Tipo de festa', /^tipo/], ['local', 'Local (bairro e cidade)', /^(local|endereco|cidade)/],
    ['convidados', 'Quantos convidados', /^(quantos |numero de |n[ºo°]? de )?(convidados|pessoas)/], ['horas', 'Duração em horas', /^(duracao|horas|quantas horas)/],
    ['drinks', 'Drinks que você quer', /^(drinks?|bebidas?)/], ['obs', 'Alguma observação', /^(alguma )?(obs|observac)/]
  ];
  /** Lê a resposta do cliente às perguntas acima. O que não for reconhecido vai para as observações. */
  function lerPedido(texto, hoje) {
    const p = {}, sobra = []; let atual = null;
    for (const bruta of String(texto).split(/\r?\n/)) {
      const linha = bruta.replace(/[*_]/g, '').replace(/^[\s•\-–\d.)]*(?=[A-Za-zÀ-ú])/, '').trim();
      if (!linha) continue;
      const m = /^([^:?]{2,40})[:?]+\s*(.*)$/.exec(linha), q = m && PERGUNTAS.find(([, , re]) => re.test(semAcento(m[1])));
      if (q) { atual = q[0]; if (m[2]) p[atual] = m[2].trim(); }
      else if (atual) p[atual] = p[atual] ? `${p[atual]}${atual === 'drinks' ? ', ' : ' '}${bruta.trim()}` : bruta.trim();
      else sobra.push(bruta.trim());
    }
    const n = (t) => { const m = /\d+(?:[.,]\d+)?/.exec(t || ''); return m ? +m[0].replace(',', '.') : null; };
    if (p.data) { const d = lerData(p.data, hoje); if (!d) sobra.push(`Data: ${p.data}`); p.data = d; }
    if (p.convidados) p.convidados = Math.round(+(p.convidados.replace(/(\d)\.(?=\d{3})/g, '$1').match(/\d+/) || [0])[0]) || null;
    if (p.horas) p.horas = n(p.horas);
    const link = /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps|(?:www\.)?waze\.com)[^\s]*/i.exec(texto);
    if (link) { p.link = link[0]; for (const k of ['local', 'obs', 'drinks']) if (p[k]) p[k] = p[k].replace(link[0], '').trim(); for (let i = sobra.length; i--;) { sobra[i] = sobra[i].replace(link[0], '').trim(); if (!sobra[i]) sobra.splice(i, 1); } }
    if (sobra.length) p.obs = [p.obs, ...sobra].filter(Boolean).join('\n');
    return p;
  }
  /** Drinks do cadastro citados num texto. O nome mais comprido ganha: "mojito sem álcool" não vira "mojito". */
  function acharDrinks(texto, drinks) {
    let t = ` ${semAcento(texto).replace(/[^a-z0-9]+/g, ' ')} `;
    const nome = (d) => semAcento(d.nome).replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    return drinks.map((d) => [d, nome(d)]).filter(([, n]) => n).sort((a, b) => b[1].length - a[1].length).filter(([, n]) => {
      const i = [n, n + 's'].find((x) => t.includes(` ${x} `));
      if (i) t = t.replace(` ${i} `, ' | ');
      return i;
    }).map(([d]) => d).sort((a, b) => drinks.indexOf(a) - drinks.indexOf(b));
  }

  /* ---------- ordem de serviço, agenda e avisos ---------- */
  const SITUACAO_OS = { prevista: 'Prevista', confirmada: 'Confirmada', execucao: 'Em execução', concluida: 'Concluída', cancelada: 'Cancelada' };
  /** A OS acompanha o orçamento; só "em execução" e "concluída" são marcadas nela. */
  function situacaoOS(o) {
    if (o.status === 'recusado') return 'cancelada';
    if (o.status === 'realizado') return 'concluida';
    if (o.status !== 'aprovado') return 'prevista';
    return ['execucao', 'concluida'].includes((o.os || {}).status) ? o.os.status : 'confirmada';
  }
  /** Hora em que a festa termina, somando as horas extras. '' sem horário de início. */
  function fimDaFesta(o) {
    const h = /^(\d{2}):(\d{2})$/.exec((o.os || {}).inicio || ''), n = horasTotais(o);
    if (!h || !n) return '';
    const m = (+h[1] * 60 + +h[2] + Math.round(n * 60)) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  const COLUNA_OS = { prevista: 'aguardando', confirmada: 'fazer', execucao: 'andamento', concluida: 'feito' };
  /** Tudo que aparece na agenda: festas, cartões, retornos de pedidos e pagamentos combinados. */
  function eventos(db) {
    const cols = db.config.colunas, ok = (c) => (cols.some((x) => x.id === c) ? c : cols[0].id), r = [];
    for (const o of db.orcamentos) {
      const s = situacaoOS(o); if (s === 'cancelada') continue;
      const nome = o.cliente || o.numero || 'Sem nome';
      r.push({ tipo: 'festa', id: o.id, titulo: nome, data: o.data || '', hora: (o.os || {}).inicio || '', coluna: ok(o.coluna || COLUNA_OS[s]), situacao: s, item: o });
      if (vendido(o)) {
        const f = financeiro(o, ''), falta = num(o.sinal) && f.recebido < num(o.sinal);
        if (falta && o.sinalAte) r.push({ tipo: 'pagar', id: o.id, titulo: `Receber sinal: ${nome}`, data: o.sinalAte, hora: '', campo: 'sinalAte', item: o });
        if (f.falta && o.saldoAte) r.push({ tipo: 'pagar', id: o.id, titulo: `Receber restante: ${nome}`, data: o.saldoAte, hora: '', campo: 'saldoAte', item: o });
      }
    }
    for (const k of db.agenda || []) r.push({ tipo: 'cartao', id: k.id, titulo: k.titulo, data: k.data || '', hora: k.hora || '', coluna: ok(k.coluna), item: k });
    for (const p of db.pedidos || []) if (p.status === 'conversa' && p.retorno) r.push({ tipo: 'retorno', id: p.id, titulo: `Retornar: ${p.nome}`, data: p.retorno, hora: '', campo: 'retorno', item: p });
    return r.sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || (a.hora || '99').localeCompare(b.hora || '99') || a.titulo.localeCompare(b.titulo, 'pt-BR'));
  }
  const tempoAntes = (m) => (!m ? 'agora' : m % 1440 === 0 ? (m === 1440 ? 'amanhã' : `em ${m / 1440} dias`) : m % 60 === 0 ? `em ${m / 60} h` : `em ${m} min`);
  /** Notificações que ainda vão tocar. Sem horário marcado, valem só os avisos por dia, na hora padrão. */
  function avisos(db, agora) {
    const c = db.config, r = [], ultima = c.colunas[c.colunas.length - 1].id;
    for (const e of eventos(db)) {
      if (!e.data || (e.tipo === 'cartao' && e.coluna === ultima)) continue;
      if (e.tipo === 'festa' && (!vendido(e.item) || e.item.fechado || e.situacao === 'concluida')) continue;
      const antes = e.tipo === 'festa' ? e.item.lembretes || c.lembretesFesta : e.tipo === 'cartao' ? e.item.lembretes || c.lembretesCartao : [0];
      const base = new Date(`${e.data}T${e.hora || c.horaAviso || '09:00'}:00`).getTime();
      if (!Number.isFinite(base)) continue;
      const br = e.data.split('-').reverse().slice(0, 2).join('/');
      for (const m of antes) {
        if (!e.hora && m % 1440) continue;
        const t = base - m * 60000; if (t <= agora) continue;
        const quando = `${br}${e.hora ? ` às ${e.hora}` : ''}`;
        r.push({ t, titulo: e.tipo === 'festa' ? `Festa ${m ? tempoAntes(m) : 'hoje'}: ${e.titulo}` : e.titulo, texto: [quando, e.tipo === 'festa' ? [e.item.convidados ? `${e.item.convidados} convidados` : '', e.item.local].filter(Boolean).join(', ') : e.tipo === 'pagar' ? 'Pagamento combinado para hoje' : e.tipo === 'retorno' ? 'Retorno combinado com o cliente' : e.item.responsavel].filter(Boolean).join(' · '), tela: e.tipo === 'festa' ? `os-${e.id}` : e.tipo === 'pagar' ? `orcamento-${e.id}` : e.tipo === 'retorno' ? 'pedidos' : 'agenda' });
      }
    }
    return r.sort((a, b) => a.t - b.t);
  }
  /** Lucro com o que foi pago de verdade nas compras. null enquanto nenhum preço pago foi anotado. */
  function lucroReal(o) {
    const pagos = o.compras || {}; let anotou = false, gasto = 0;
    for (const i of o.itens || []) {
      if (i.removido) continue;
      const f = pagos[i.produtoId], v = f && f.ok && num(f.pago) ? num(f.pago) : 0; if (v) anotou = true;
      gasto += qtdItem(i) * (v || num(i.preco));
    }
    if (!anotou) return null;
    const r = resumo(o); return centavos(r.total - gasto - r.outros - r.maoDeObra - r.copos);
  }

  const somaDias = (iso, n) => { const d = new Date(`${iso}T12:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
  /** O que pede atenção hoje, do mais urgente para o menos. */
  function tarefas(db, hoje) {
    const r = [], poe = (ordem, tipo, item, texto) => r.push({ ordem, tipo, item, texto });
    const br = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
    for (const p of db.pedidos || []) {
      if (p.status === 'novo') poe(1, 'pedido', p, 'pedido novo, sem resposta');
      else if (p.status === 'conversa' && p.retorno && p.retorno <= hoje) poe(2, 'pedido', p, `retornar contato${p.retorno < hoje ? ` (era ${br(p.retorno)})` : ' hoje'}`);
    }
    for (const o of db.orcamentos) {
      const envio = o.enviadoEm || o.emitidoEm;
      if (o.status === 'enviado' && envio && somaDias(envio, 3) <= hoje && (!o.data || o.data >= hoje)) poe(3, 'orcamento', o, `sem resposta desde ${br(envio)}`);
      if (!vendido(o)) continue;
      const f = financeiro(o, hoje);
      for (const a of f.atrasos) poe(0, 'orcamento', o, `${a} atrasado`);
      if (o.fechado || !o.data) continue;
      if (o.data < hoje) poe(5, 'orcamento', o, `festa de ${br(o.data)} ainda não foi fechada`);
      else if (o.data <= somaDias(hoje, 7)) poe(o.data <= somaDias(hoje, 1) ? 0 : 4, 'compras', o, `festa ${o.data === hoje ? 'hoje' : `em ${br(o.data)}`}: confira compras e checklist`);
    }
    const cols = (db.config || {}).colunas || [], ultima = cols.length ? cols[cols.length - 1].id : '';
    for (const k of db.agenda || []) if (k.data && k.data <= hoje && k.coluna !== ultima) poe(k.data < hoje ? 2 : 3, 'agenda', { ...k, nome: k.titulo }, k.data < hoje ? `era para ${br(k.data)}` : `para hoje${k.hora ? ` às ${k.hora}` : ''}`);
    return r.sort((a, b) => a.ordem - b.ordem);
  }

  return {
    horasTotais, semAcento, combina, lerData, PERGUNTAS, lerPedido, acharDrinks, tarefas, somaDias, SITUACAO_OS, situacaoOS, fimDaFesta, eventos, avisos, lucroReal,
    FRUTAS_DO_EVENTO, CATEGORIAS, GRUPOS, GRUPOS_DRINK, ehVidro, copos, custoDose, dosesPorPessoa, interpolar, fatorVariedade,
    arredondarCompra, fatorAprendido, calcular, precoReferencia, qtdItem, custoItem, resumo,
    vendido, financeiro, conflitos, estoqueLivre, comprar, painel
  };
});
