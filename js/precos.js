/*
 * Preços de mercado. Usado pelo aplicativo Android (consulta direta) e pelo robô do GitHub.
 * Não conhece tela: recebe uma função buscar(url) => Promise<{ status, json }>.
 *
 * mercado = { em, completo, cep, cidade, falhas, itens: { [produtoId]: { t, of: [oferta], base } } }
 * oferta  = { m: mercado, s: sku, n: nome, e: código de barras, p: preço, l: preço normal, c: conteúdo, k: link, a: 1 se casa sozinha, x: 1 se indisponível }
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Precos = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MERCADOS = [
    { id: 'sams', nome: "Sam's Club", host: 'www.samsclub.com.br' },
    { id: 'savegnago', nome: 'Savegnago', host: 'www.savegnago.com.br' },
    { id: 'paguemenos', nome: 'Pague Menos', host: 'www.superpaguemenos.com.br' },
    { id: 'atacadao', nome: 'Atacadão', host: 'www.atacadao.com.br' },
    { id: 'covabra', nome: 'Covabra', host: 'www.covabra.com.br' }
  ];
  const DIA = 864e5;
  const norm = (s) => String(s === undefined || s === null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'`´]/g, '').trim();
  const centavos = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

  /* ---------- como reconhecer cada produto ----------
   * q: texto da busca. sim: palavras que o nome precisa ter (| separa sinônimos). nao: palavras que descartam.
   * emb: cada unidade da loja vale uma embalagem inteira do cadastro. fixo: vale esta quantidade. */
  const REGRAS = {
    cachaca: { q: 'cachaça {m}', sim: ['cachaca'], nao: ['mel', 'ouro', 'limao', 'gold', 'compo', 'cafe', 'umburana', 'canela', 'edicao'] }, vodka: { q: 'vodka {m}', sim: ['vodka|vodca'], nao: ['ice', 'sabor', 'raspberry', 'green apple', 'maca', 'melancia', 'morango', 'frutas'] },
    saque: { q: 'saquê 750ml', sim: ['saque|sake'], nao: ['culinario', 'sabor', 'morango', 'kiwi', 'lichia'] }, rum: { q: 'rum {m}', sim: ['rum'], nao: ['ouro', 'gold', 'sabor', 'limon', 'coco'] },
    gin: { q: 'gin {m}', sim: ['gin'], nao: ['pink', 'tonica', 'tonic', 'sabor', 'morango', 'sicilian', 'lemon', 'orange'] }, tonica: { q: 'água tônica 350ml', sim: ['tonica'], nao: ['zero', 'sem acucar', 'pink', 'gin', 'light'] },
    agua_gas: { q: 'água mineral com gás 1,5l', sim: ['agua', 'com gas'], nao: ['sabor', 'saborizada'] }, limao: { q: 'limão taiti', sim: ['limao', 'taiti|tahiti|tahity'] },
    morango: { q: 'morango bandeja', sim: ['morango'], nao: ['congelad', 'desidratad'], fixo: 1 }, maracuja: { q: 'maracujá azedo kg', sim: ['maracuja'], nao: ['doce', 'polpa', 'congelad'] },
    acucar: { q: 'açúcar refinado 1kg', sim: ['acucar', 'refinado'], nao: ['light', 'fit'] }, xarope: { q: 'xarope monin 700ml', sim: ['xarope', 'monin'] },
    gelo: { q: 'gelo em cubos 5kg', sim: ['gelo'], nao: ['coco', 'forma', 'balde', 'drink', 'saborizado', 'seco', 'adega'] }, copo300: { q: 'copo descartável 300ml', sim: ['copo', '300ml|300 ml'], nao: ['tampa', 'termico', 'isopor'] },
    canudo: { q: 'canudo descartável', sim: ['canudo'], nao: ['chocolate', 'wafer', 'inox', 'vidro', 'frito', 'biscoito'] }, hortela: { q: 'hortelã maço', sim: ['hortela'], nao: ['cha', 'bala', 'pastilha', 'desidratad', 'geleia', 'dental', 'bucal', 'suplemento', 'suco', 'pasta', 'gel', 'antisseptico'], emb: 1 },
    campari: { q: 'campari bitter', sim: ['campari'], nao: ['tonic', 'soda', 'negroni'] }, aperol: { q: 'aperol 750ml', sim: ['aperol'], nao: ['pronto', 'spritz pronto'] },
    vermute_rosso: { q: 'vermouth martini rosso', sim: ['martini', 'rosso|tinto'] }, vermute_seco: { q: 'vermouth martini seco', sim: ['martini', 'seco|dry|extra'] },
    espumante: { q: 'espumante brut {m}', sim: ['espumante|prosecco', 'brut|prosecco'], nao: ['rose', 'zero', 'sem alcool'] }, vinho_tinto: { q: 'vinho tinto seco 750ml', sim: ['vinho', 'tinto'], nao: ['suave', 'bordo', 'zero', 'sem alcool'] },
    vinho_branco: { q: 'vinho branco seco 750ml', sim: ['vinho', 'branco'], nao: ['suave', 'zero', 'sem alcool'] }, tequila: { q: 'tequila {m}', sim: ['tequila'], nao: ['mix'] },
    bourbon: { q: 'whiskey jack daniels 1l', sim: ['jack daniel|j.daniel|jim beam|bourbon'], nao: ['apple', 'honey', 'fire', 'cola', 'single', 'blackberry', 'gentleman', 'sinatra', 'mclaren', 'bonde'] }, whisky: { q: 'whisky johnnie walker red label', sim: ['red label'] },
    conhaque: { q: 'conhaque {m}', sim: ['conhaque|brandy'] }, pisco: { q: 'pisco {m}', sim: ['pisco'], nao: ['sour'] }, triple_sec: { q: 'licor triple sec {m}', sim: ['triple sec|curacau|laranja|cointreau'], nao: ['blue', 'azul'] },
    curacau_blue: { q: 'licor curaçau blue {m}', sim: ['blue|azul', 'licor|curacau'], nao: ['whisky', 'label'] }, licor_pessego: { q: 'licor de pêssego {m}', sim: ['licor', 'pessego|peach'] }, licor_cafe: { q: 'licor de café {m}', sim: ['licor|kahlua', 'cafe|kahlua|coffee'] },
    licor_creme: { q: 'licor {m}', sim: ['baileys|irish'], nao: ['chocolate', 'strawberry'] }, amaretto: { q: 'amaretto {m}', sim: ['amaretto|disaronno'] }, cassis: { q: 'licor de cassis {m}', sim: ['licor|creme', 'cassis'] },
    licor_cacau: { q: 'licor de cacau {m}', sim: ['licor', 'cacau'] }, licor_menta: { q: 'licor de menta {m}', sim: ['licor', 'menta|peppermint'] }, licor_43: { q: 'licor 43', sim: ['licor', '43'], nao: ['chocolate', 'baristo', 'horchata', 'orochata', 'brulee'] },
    jager: { q: 'jagermeister', sim: ['jagermeister'], nao: ['cold brew', 'manifest'] }, cynar: { q: 'cynar', sim: ['cynar'] }, angostura: { q: 'angostura bitter', sim: ['angostura'], nao: ['orange', 'cocoa'] },
    cerveja: { q: 'cerveja {m} long neck 330ml', sim: ['corona'], nao: ['cero', 'zero'] }, cola: { q: 'refrigerante coca cola 2l', sim: ['coca'], nao: ['zero', 'sem acucar', 'menos', 'pack'] }, refri_limao: { q: 'refrigerante sprite 2l', sim: ['sprite'], nao: ['zero', 'sem acucar'] },
    refri_citrus: { q: 'refrigerante schweppes citrus 350ml', sim: ['schweppes', 'citrus'], nao: ['zero', 'sem acucar', 'light'] }, ginger_ale: { q: 'schweppes ginger ale', sim: ['ginger ale'], nao: ['zero'] }, ginger_beer: { q: 'ginger beer', sim: ['ginger beer'] },
    energetico: { q: 'energético red bull 250ml', sim: ['red bull'], nao: ['zero', 'sem acucar', 'sugar', 'tropical', 'melancia', 'morango', 'pessego', 'acai', 'amora', 'pomelo', 'coco', 'maca', 'summer', 'winter', 'edition', 'cereja', 'melao', 'maracuja', 'frutas', 'figo', 'uva'] },
    suco_cranberry: { q: 'suco cranberry 1l', sim: ['cranberry'], nao: ['zero', 'light', 'desidratad'] }, suco_tomate: { q: 'suco de tomate', sim: ['suco', 'tomate'] }, suco_pessego: { q: 'néctar pêssego del valle 1l', sim: ['pessego'], nao: ['zero', 'light', 'calda'] },
    cafe: { q: 'café torrado e moído 500g', sim: ['cafe'], nao: ['soluvel', 'capsula', 'grao', 'descafeinado', 'filtro'] }, leite_coco: { q: 'leite de coco 500ml', sim: ['leite de coco'], nao: ['light'] }, creme_leite: { q: 'creme de leite 200g', sim: ['creme de leite'], nao: ['light', 'zero', 'fresco', 'nolac', 'levissimo'] },
    leite_condensado: { q: 'leite condensado 395g', sim: ['leite condensado'], nao: ['pudim', 'zero', 'desnatado', 'sabor', 'light', 'nolac'] },
    abacaxi: { q: 'abacaxi pérola', sim: ['abacaxi'], nao: ['polpa', 'descascad', 'congelad', 'rodela', 'cubos', 'picad', 'calda', 'bolo', 'doce'], emb: 1 }, laranja: { q: 'laranja pera', sim: ['laranja', 'pera'], nao: ['suco'] }, limao_siciliano: { q: 'limão siciliano', sim: ['limao', 'siciliano'], nao: ['suco'] },
    kiwi: { q: 'kiwi', sim: ['kiwi'], nao: ['gold', 'polpa'] }, manga: { q: 'manga tommy', sim: ['manga'], nao: ['polpa', 'espada', 'congelad'] }, uva: { q: 'uva sem semente', sim: ['uva', 'sem semente|thompson|crimson|vitoria'], nao: ['passa', 'suco'] }, melancia: { q: 'melancia', sim: ['melancia'], nao: ['baby', 'polpa', 'pedaco'] },
    frutas_vermelhas: { q: 'frutas vermelhas congeladas', sim: ['vermelhas|berries|mix'], nao: ['polpa', 'geleia', 'pizza', 'torta', 'sorvete', 'cha'] }, groselha: { q: 'groselha xarope', sim: ['groselha'], nao: ['zero'] }, mel: { q: 'mel puro 500g', sim: ['mel'], nao: ['pao', 'biscoito', 'cereal', 'melado', 'sache'] },
    manjericao: { q: 'manjericão maço', sim: ['manjericao'], nao: ['molho', 'desidratad', 'pesto', 'biscoito', 'queijo', 'tomate'], emb: 1 }, alecrim: { q: 'alecrim fresco', sim: ['alecrim'], nao: ['desidratad', 'sal'], emb: 1 }, gengibre: { q: 'gengibre kg', sim: ['gengibre'], nao: ['cha', 'po', 'bala'] },
    pepino: { q: 'pepino japonês', sim: ['pepino'], nao: ['conserva', 'agridoce'] }, azeitona: { q: 'azeitona verde sem caroço', sim: ['azeitona', 'verde'], nao: ['pasta', 'recheada'], emb: 1 }, cereja: { q: 'cereja em calda', sim: ['cereja'], nao: ['cha', 'bala', 'refrigerante'], emb: 1 },
    sal: { q: 'sal refinado 1kg', sim: ['sal', 'refinado|marinho|iodado'], nao: ['grosso', 'light', 'rosa'] }, molho_ingles: { q: 'molho inglês 150ml', sim: ['molho ingles'] }, pimenta: { q: 'molho de pimenta tabasco 60ml', sim: ['tabasco'], nao: ['chipotle', 'verde', 'green', 'habanero', 'jalapeno', 'garlic'] }
  };
  const SECOES = {
    alcoolicas: /bebida|destilad|vinho|cerveja|adega|licor|whisk|alco/, nao_alcoolicas: /bebida|mercearia|matinal|matinais|leite|laticin|cafe|enlatad|doce|alimento/, frutas: /horti|frut|flv|feira|congelad/,
    acucar: /mercearia|bebida|doce|acucar|matinal|matinais|alimento/, gelo: /gelo|bebida|congelad/, copos: /descart|utilid|casa|festa|bazar|limpeza/, canudos: /descart|utilid|casa|festa|bazar|limpeza/,
    decoracao: /horti|frut|flv|feira|mercearia|conserva|tempero|enlatad|alimento/, outros: /./
  };
  const VETO = ['kit ', 'miniatura', 'cesta', 'chocolate com', 'bombom'];
  const semMedida = (s) => s.replace(/\(.*?\)/g, ' ').replace(/\b\d+[.,]?\d*\s*(ml|l|g|kg)\b/g, ' ').replace(/\s+/g, ' ').trim();
  /** Regra do produto. Os cadastrados pelo dono usam o próprio nome e a marca. */
  function regra(p) {
    const r = REGRAS[p.id], marca = p.marca || '';
    const q = (p.termoMercado || (r ? r.q.replace('{m}', marca) : `${semMedida(p.nome)} ${marca}`)).replace(/\s+/g, ' ').trim();
    if (r && !p.termoMercado) return { ...r, q };
    return { q, sim: semMedida(norm(p.termoMercado || p.nome)).split(/\s+/).filter((w) => w.length > 2), nao: [] };
  }

  /** Quanto vem em cada unidade vendida, na medida do cadastro (ml, g, un…). 0 = não deu para saber. */
  function conteudo(nome, p, r, porPeso) {
    if (porPeso) return p.base === 'g' ? 1000 : 0;
    if (r.fixo) return r.fixo;
    if (r.emb) return p.porEmbalagem;
    const t = norm(nome).replace(/,/g, '.');
    let varios = 1, m = /\b(\d{1,2})\s*x\s*\d/.exec(t) || /\bc\/\s*(\d{1,2})\b(?!\s*(?:ml|l|g|kg)\b)/.exec(t) || /\b(\d{1,2})\s*(?:latas|garrafas|unidades|unids?|un|caixinhas)\b/.exec(t) || /\b(?:pack|fardo|caixa|embalagem)\s+(?:com|de|c)?\s*(\d{1,2})\b(?!\s*(?:ml|l|g|kg)\b)/.exec(t);
    if (p.base === 'un') {
      m = /\b(\d{1,4})\s*(?:unidades|unids?|un|und|copos|canudos|pecas|pcs)\b/.exec(t) || /\b(?:c\/|com|contem)\s*(\d{1,4})\b(?!\s*(?:ml|l|g|kg)\b)/.exec(t);
      return m ? +m[1] : 0;
    }
    if (m) varios = +m[1] || 1;
    m = /(\d+(?:\.\d+)?)\s*(ml|litros?|lts?|l|kg|quilos?|gr?|gramas)\b/.exec(t);
    if (!m) return /\bquilo\b|\bkg\b/.test(t) && p.base === 'g' ? 1000 : 0;
    const v = +m[1], liquido = /^(ml|l)/.test(m[2]);
    if (liquido !== (p.base === 'ml')) return 0;
    if (!['ml', 'g'].includes(p.base)) return 0;
    return v * (/^(ml|g)/.test(m[2]) ? 1 : 1000) * varios;
  }

  const tem = (t, alternativas) => alternativas.split('|').some((a) => (a.length <= 4 ? new RegExp(`(^|[^a-z0-9])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(t) : t.includes(a)));
  /** Transforma a resposta da loja em ofertas, dizendo quais casam sozinhas com o produto. */
  function ler(json, m, p) {
    const r = regra(p), secao = SECOES[p.categoria] || SECOES.outros, marca = norm(p.marca).split(/\s+/).filter((w) => w.length > 2);
    return ((json && json.products) || []).map((x) => {
      const i = (x.items || [])[0]; if (!i) return null;
      const o = (i.sellers || []).map((s) => s.commertialOffer).find((c) => c && c.AvailableQuantity > 0 && c.Price > 0);
      const t = norm(`${x.productName} ${i.name && i.name !== x.productName ? i.name : ''}`), dono = norm(x.brand);
      const c = conteudo(x.productName, p, r, i.measurementUnit === 'kg');
      const of = { m: m.id, s: String(i.itemId), n: x.productName, e: codigo(i.ean), p: o ? o.Price : 0, l: o ? Math.max(o.ListPrice || 0, o.Price) : 0, c, k: String(x.link || '').replace(/^https?:\/\/[^/]+/, '') };
      const nome = r.sim.every((s) => tem(t, s)) && !(r.nao || []).some((s) => tem(t, s)) && !VETO.some((s) => t.includes(s));
      const certo = nome && secao.test(norm((x.categories || []).join(' '))), mesmaMarca = !marca.length || marca.some((w) => t.includes(w) || dono.includes(w));
      const razao = c / p.porEmbalagem;
      // Fruta vale por peso e descartável por unidade em qualquer tamanho; garrafa e lata só no tamanho do cadastro.
      const [menor, maior] = p.categoria === 'frutas' ? [0, 99] : ['copos', 'canudos'].includes(p.categoria) ? [0.25, 4] : [0.89, 1.12];
      if (certo && mesmaMarca && c && (r.fixo || (razao >= menor && razao <= maior))) of.a = 1;
      of.nota = (of.a ? 8 : 0) + (certo ? 4 : 0) + (mesmaMarca ? 1 : 0) + (c && Math.abs(razao - 1) < 0.12 ? 1 : 0) + (o ? 1 : 0);
      if (!o) of.x = 1;
      return certo || nome ? of : null;
    }).filter(Boolean).sort((a, b) => b.nota - a.nota).slice(0, 5).map(({ nota, ...of }) => of);
  }
  /** Só códigos de barras de verdade; os que começam com 2 são internos de cada loja. */
  const codigo = (e) => (/^\d{12,14}$/.test(String(e || '')) && !/^0*2/.test(e) && +e ? String(e).replace(/^0+/, '') : '');
  const chave = (o) => o.e || `${o.m}:${o.s}`;

  const mediana = (l) => { const s = l.slice().sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : s[k - 1]; };
  const mediaDe = (l) => l.reduce((s, v) => s + v, 0) / l.length;
  /** Preço médio entre os mercados: cada mercado pesa igual, mesmo com várias ofertas. null = sem preço. */
  function media(p, item) {
    if (!item || !item.of) return null;
    const v = p.mercado, conferido = !!(v && v.conferido), equivale = (o) => (v && v.conteudo && v.conteudo[chave(o)]) || o.c;
    let l = item.of.filter((o) => !o.x && o.p > 0 && equivale(o) > 0 && (conferido ? v.chaves.includes(chave(o)) : o.a)).map((o) => ({ ...o, valor: o.p * p.porEmbalagem / equivale(o) }));
    if (!l.length) return null;
    if (!conferido) { const meio = mediana(l.map((o) => o.valor)); l = l.filter((o) => o.valor <= meio * 1.6 && o.valor >= meio * 0.6); } // versões especiais custam bem mais
    const lojas = MERCADOS.map((m) => ({ m: m.id, nome: m.nome, ofertas: l.filter((o) => o.m === m.id) })).filter((x) => x.ofertas.length).map((x) => ({ ...x, valor: centavos(mediaDe(x.ofertas.map((o) => o.valor))) }));
    return { valor: centavos(mediaDe(lojas.map((x) => x.valor))), lojas, conferido };
  }
  /** Média muito longe do valor cadastrado, sem conferência: provavelmente é outro produto. */
  const estranho = (m, referencia) => !!m && !m.conferido && referencia > 0 && (m.valor > referencia * 2.2 || m.valor < referencia * 0.4);
  /** Quanto subiu em relação ao preço guardado de até 30 dias atrás. */
  function subiu(p, item) { const a = media(p, item), b = item && item.base; return a && b && b.v ? a.valor / b.v - 1 : 0; }

  /* ---------- consulta ---------- */
  const emLotes = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
  async function comLimite(tarefas, n) {
    const fila = tarefas.slice();
    await Promise.all(Array.from({ length: n }, async () => { while (fila.length) await fila.shift()(); }));
  }
  /**
   * Atualiza os preços. Quem já tem ofertas é consultado em lote pelo código da loja (rápido);
   * produto novo, cidade trocada ou busca com mais de 7 dias passa pela pesquisa por nome.
   */
  async function atualizar({ produtos, antigo, cep = '', cidade = '', buscar, agora = Date.now(), tudo = false, aoAvancar, pausa = 120 }) {
    const novo = { em: agora, completo: agora, cep, cidade, falhas: {}, itens: {} };
    const mesma = antigo && antigo.cep === cep && !tudo && agora - (antigo.completo || 0) < 7 * DIA;
    if (mesma) novo.completo = antigo.completo;
    const velho = (p) => (antigo && antigo.itens && antigo.itens[p.id]) || null, busca = (p) => `${regra(p).q}|${p.porEmbalagem}${p.base}`;
    const rapido = produtos.filter((p) => mesma && velho(p) && velho(p).t === busca(p) && velho(p).of.length), lento = produtos.filter((p) => !rapido.includes(p));
    for (const p of produtos) {
      const v = velho(p), m = v && media(p, v), base = v && v.base && agora - v.base.em < 30 * DIA ? v.base : m ? { v: m.valor, em: antigo.em } : null;
      novo.itens[p.id] = { t: busca(p), of: [], ...(base ? { base } : {}) };
    }
    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
    let feitos = 0; const passos = MERCADOS.length * (lento.length + 1), andar = (n = 1) => { feitos += n; if (aoAvancar) aoAvancar(Math.min(1, feitos / passos), novo); };
    await Promise.all(MERCADOS.map(async (m) => {
      const api = `https://${m.host}/api/io/_v/api/intelligent-search/product_search`; let regiao = '', erros = 0, certos = 0;
      /** Sem resposta de um mercado, ficam os últimos preços dele. */
      const manter = (p) => { const v = velho(p); if (v && antigo.cep === cep) novo.itens[p.id].of.push(...v.of.filter((o) => o.m === m.id)); };
      const pedir = async (q, n) => {
        const r = await buscar(`${api}${regiao ? `/region-id/${encodeURIComponent(regiao)}` : ''}?query=${encodeURIComponent(q)}&count=${n}&locale=pt-BR`);
        if (!r || r.status < 200 || r.status > 299 || !r.json) { erros++; novo.falhas[m.id] = r ? r.status : 0; return null; }
        certos++; return r.json;
      };
      if (cep) {
        const r = await buscar(`https://${m.host}/api/checkout/pub/regions?country=BRA&postalCode=${cep}`);
        if (r && Array.isArray(r.json) && r.json[0]) { if (!(r.json[0].sellers || []).length) { novo.falhas[m.id] = 'fora'; andar(lento.length + 1); return; } regiao = r.json[0].id; }
      }
      const doMercado = new Map(); // sku -> [produto, oferta antiga]
      for (const p of rapido) for (const o of velho(p).of) if (o.m === m.id) doMercado.set(o.s, [...(doMercado.get(o.s) || []), [p, o]]);
      for (const lote of emLotes([...doMercado.keys()], 40)) {
        const j = erros < 3 ? await pedir(`sku.id:${lote.join(';')}`, lote.length) : null, achou = new Map();
        for (const x of (j && j.products) || []) for (const i of x.items || []) achou.set(String(i.itemId), (i.sellers || []).map((s) => s.commertialOffer).find((c) => c && c.AvailableQuantity > 0 && c.Price > 0) || null);
        for (const s of lote) for (const [p, o] of doMercado.get(s)) {
          const c = achou.get(s), { x, ...limpa } = o;
          novo.itens[p.id].of.push(!j ? o : c ? { ...limpa, p: c.Price, l: Math.max(c.ListPrice || 0, c.Price) } : { ...limpa, x: 1 });
        }
        await esperar(pausa);
      }
      andar();
      await comLimite(lento.map((p) => async () => {
        const j = erros < 3 ? await pedir(regra(p).q, 15) : null;
        if (j) novo.itens[p.id].of.push(...ler(j, m, p)); else manter(p);
        andar(); await esperar(pausa);
      }), 2);
      if (certos && erros < 3) delete novo.falhas[m.id];
    }));
    // Nenhum mercado respondeu: continua valendo o que já existia.
    if (MERCADOS.every((m) => novo.falhas[m.id] !== undefined)) return { ...(antigo || novo), falhas: novo.falhas, falhou: agora };
    for (const it of Object.values(novo.itens)) it.of.sort((a, b) => (b.a || 0) - (a.a || 0));
    return novo;
  }
  return { MERCADOS, REGRAS, norm, regra, conteudo, ler, codigo, chave, media, estranho, subiu, atualizar };
});
