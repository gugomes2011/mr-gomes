/*
 * Sincronização da versão publicada: um documento por orçamento, drink, produto,
 * cliente, pacote, pedido e referência, mais geral/config, geral/empresa e geral/estado.
 * Compara o que está na tela com o último estado confirmado e grava só a diferença.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Nuvem = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LISTAS = ['produtos', 'drinks', 'referencias', 'orcamentos', 'clientes', 'pacotes', 'pedidos', 'agenda'];
  const COLECOES = [...LISTAS, 'geral'];
  const CONFIG = 'geral/config';

  /** JSON com chaves em ordem fixa, para comparar conteúdo e não a ordem dos campos. */
  const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, x[c]])) : x));

  function achatar(db) {
    const m = new Map();
    for (const l of LISTAS) for (const x of db[l] || []) m.set(`${l}/${x.id}`, canon(x));
    m.set(CONFIG, canon(db.config));
    m.set('geral/empresa', canon(db.empresa));
    m.set('geral/estado', canon({ sequencia: db.sequencia, ultimoBackup: db.ultimoBackup || 0 }));
    return m;
  }

  /** Troca o conteúdo sem trocar o objeto, porque a tela aberta guarda referência a ele. */
  function substituir(alvo, novo) {
    for (const k of Object.keys(alvo)) if (!(k in novo)) delete alvo[k];
    Object.assign(alvo, novo);
  }
  function aplicar(db, caminho, dado) {
    const [col, id] = caminho.split('/');
    if (col !== 'geral') {
      const i = db[col].findIndex((x) => x.id === id);
      if (!dado) { if (i >= 0) db[col].splice(i, 1); }
      else if (i >= 0) substituir(db[col][i], dado);
      else db[col].push(dado);
    } else if (dado) {
      if (id === 'config') Object.assign(db.config, dado);
      if (id === 'empresa') Object.assign(db.empresa, dado);
      if (id === 'estado') { db.sequencia = dado.sequencia || {}; db.ultimoBackup = dado.ultimoBackup || 0; }
    }
  }

  /** pegar(): dados atuais. aoPronto, aoMudar, aoStatus(tipo): avisos para a tela. */
  function ligar({ base, pegar, aoPronto, aoMudar, aoStatus, espera = 400 }) {
    const enviado = new Map(), voando = new Set(), primeiros = new Map();
    let pronto = false, morto = false, timer = null;

    const agendar = (ms) => { clearTimeout(timer); timer = setTimeout(gravar, ms); };
    async function escrever(caminho, texto) {
      voando.add(caminho);
      try {
        if (texto === undefined) { await base.doc(caminho).delete(); enviado.delete(caminho); }
        else { await base.doc(caminho).set(JSON.parse(texto)); enviado.set(caminho, texto); }
        voando.delete(caminho);
        gravar();
      } catch (e) {
        voando.delete(caminho);
        const c = e && e.code;
        if (c === 'revoked' || c === 'not_granted') { morto = true; aoStatus('perdido'); }
        else if (c === 'quota_exceeded') aoStatus('cheio');
        else { aoStatus('erro'); agendar(5000); }
      }
    }
    function gravar() {
      clearTimeout(timer); timer = null;
      if (!pronto || morto) return;
      const atual = achatar(pegar());
      let faltam = [...atual].filter(([c, t]) => enviado.get(c) !== t);
      for (const c of enviado.keys()) if (!atual.has(c)) faltam.push([c, undefined]);
      if (!faltam.length) { if (!voando.size) aoStatus('salvo'); return; }
      aoStatus('salvando');
      // A config marca que o cadastro inicial chegou inteiro, então vai por último.
      if (!enviado.has(CONFIG) && faltam.length > 1) faltam = faltam.filter(([c]) => c !== CONFIG);
      for (const [c, t] of faltam) {
        if (voando.size >= 6) break;
        if (!voando.has(c)) escrever(c, t);
      }
    }
    function receber(col, snap) {
      const m = snap.metadata || {};
      if (m.fromCache || m.hasPendingWrites) return;
      const remoto = new Map(snap.docs.map((d) => [`${col}/${d.id}`, d.data()]));
      if (!pronto) {
        primeiros.set(col, remoto);
        if (primeiros.size < COLECOES.length) return;
        const db = pegar(), completo = primeiros.get('geral').has(CONFIG);
        if (completo) for (const l of LISTAS) db[l] = [];
        for (const r of primeiros.values()) for (const [c, d] of r) { aplicar(db, c, JSON.parse(JSON.stringify(d))); enviado.set(c, canon(d)); }
        pronto = true; aoStatus('salvo'); aoPronto();
        return;
      }
      const db = pegar(), atual = achatar(db);
      let mudou = false;
      const limpo = (c) => !voando.has(c) && atual.get(c) === enviado.get(c);
      for (const [c, d] of remoto) {
        const t = canon(d);
        if (enviado.get(c) === t || !limpo(c)) continue;
        aplicar(db, c, JSON.parse(JSON.stringify(d))); enviado.set(c, t); mudou = true;
      }
      for (const c of [...enviado.keys()]) {
        if (!c.startsWith(col + '/') || remoto.has(c) || !limpo(c)) continue;
        aplicar(db, c, null); enviado.delete(c); mudou = true;
      }
      if (mudou) aoMudar();
    }
    for (const col of COLECOES) {
      base.collection(col).onSnapshot((s) => receber(col, s), () => { morto = true; aoStatus('perdido'); });
    }
    return {
      sujar() { if (pronto && !morto) { aoStatus('salvando'); agendar(espera); } return pronto && !morto; },
      gravarJa() { if (timer) gravar(); }
    };
  }
  return { ligar, achatar, aplicar, canon };
});
