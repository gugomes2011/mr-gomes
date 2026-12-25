/*
 * Sincronização por um repositório privado do GitHub. Um único dono, vários aparelhos.
 * O aparelho sempre trabalha com a própria cópia; aqui as diferenças são juntadas registro a registro.
 *
 * dados/dados.json    todos os registros { "orcamentos/abc": {...} }
 * dados/precos.json   último resultado da pesquisa de preços
 * dados/links.json    links curtos do Maps já abertos pelo robô
 * pedidos/atualizar.json   gravar este arquivo aciona o robô
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./nuvem.js'));
  else raiz.GitHub = fabrica(raiz.Nuvem);
})(typeof self !== 'undefined' ? self : this, function (Nuvem) {
  'use strict';
  const { achatar, aplicar, canon } = Nuvem;
  const API = 'https://api.github.com/repos/';

  function resumo(s) { // cyrb53: só para saber se mudou
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  // Partes do orçamento que podem mudar em aparelhos diferentes sem atrapalhar o cálculo.
  const SOLTOS = new Set(['pagamentos', 'sinal', 'sinalAte', 'saldoAte', 'checklist', 'compras', 'os', 'coluna', 'lembretes', 'etiquetas', 'end', 'local']);
  /** Divide um registro em partes independentes, para juntar mudanças feitas em lugares diferentes dele. */
  function partes(caminho, o) {
    const r = {};
    for (const [k, v] of Object.entries(o)) {
      const g = caminho.startsWith('orcamentos/') && !SOLTOS.has(k) ? '*' : k;
      (r[g] = r[g] || {})[k] = v;
    }
    return r;
  }
  function marca(caminho, texto) {
    const p = partes(caminho, JSON.parse(texto)), f = {};
    for (const k of Object.keys(p)) f[k] = resumo(canon(p[k]));
    return { h: resumo(texto), f };
  }

  /**
   * Junta a cópia daqui com a do GitHub a partir do último ponto em comum.
   * Devolve o que aplicar aqui, o que deve ficar lá e os casos que só a pessoa pode decidir.
   */
  function juntar(local, remoto, base) {
    const aqui = new Map(), la = new Map(remoto), conflitos = [];
    for (const c of new Set([...local.keys(), ...remoto.keys()])) {
      const l = local.get(c), r = remoto.get(c), b = base[c];
      if (l === r) continue;
      const mudouL = l === undefined ? !!b : !b || resumo(l) !== b.h, mudouR = r === undefined ? !!b : !b || resumo(r) !== b.h;
      if (!mudouL) { aqui.set(c, r); continue; }
      if (!mudouR) { if (l === undefined) la.delete(c); else la.set(c, l); continue; }
      // Apagado de um lado e alterado do outro: fica o alterado.
      if (l === undefined) { aqui.set(c, r); continue; }
      if (r === undefined) { la.set(c, l); continue; }
      const L = JSON.parse(l), R = JSON.parse(r);
      if (c === 'geral/estado') {
        const seq = { ...R.sequencia }; for (const [a, n] of Object.entries(L.sequencia || {})) seq[a] = Math.max(n, seq[a] || 0);
        const t = canon({ ...R, ...L, sequencia: seq, ultimoBackup: Math.max(L.ultimoBackup || 0, R.ultimoBackup || 0) });
        if (t !== l) aqui.set(c, t); la.set(c, t); continue;
      }
      const pl = partes(c, L), pr = partes(c, R), junto = {}; let briga = !b;
      if (b) for (const k of new Set([...Object.keys(pl), ...Object.keys(pr)])) {
        const hl = pl[k] && resumo(canon(pl[k])), hr = pr[k] && resumo(canon(pr[k]));
        if (hl === hr || hr === b.f[k]) Object.assign(junto, pl[k]); else if (hl === b.f[k]) Object.assign(junto, pr[k]); else { briga = true; break; }
      }
      if (briga) { conflitos.push({ caminho: c, local: L, remoto: R }); continue; }
      const t = canon(junto); if (t !== l) aqui.set(c, t); la.set(c, t);
    }
    return { aqui, la, conflitos };
  }

  /** Dois aparelhos sem internet podem ter criado o mesmo número: o daqui, ainda não enviado, ganha outro. */
  function renumerar(db, remoto, base) {
    const usados = new Map(), trocas = [];
    for (const [c, t] of remoto) if (c.startsWith('orcamentos/')) usados.set(JSON.parse(t).numero, c.slice(11));
    for (const o of db.orcamentos) {
      if (!o.numero || base[`orcamentos/${o.id}`] || !usados.has(o.numero) || usados.get(o.numero) === o.id) continue;
      const ano = o.numero.slice(0, 4), livres = [...usados.keys(), ...db.orcamentos.map((x) => x.numero)].filter((n) => n && n.startsWith(ano)).map((n) => +n.slice(5) || 0);
      const n = Math.max(db.sequencia[ano] || 0, ...livres) + 1, antes = o.numero;
      db.sequencia[ano] = n; o.numero = `${ano}-${String(n).padStart(3, '0')}`; trocas.push([antes, o.numero, o.cliente]);
    }
    return trocas;
  }

  const paraB64 = (s) => { const u = new TextEncoder().encode(s); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); };
  /** Um registro por linha, para o histórico do GitHub mostrar o que mudou. */
  const escrever = (m) => `{"versao":1,"registros":{\n${[...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([c, t]) => `${JSON.stringify(c)}:${t}`).join(',\n')}\n}}\n`;
  function ler(texto) {
    const j = JSON.parse(texto); if (!j || !j.registros) throw new Error('arquivo de dados inválido');
    return new Map(Object.entries(j.registros).map(([c, d]) => [c, canon(d)]));
  }

  class Falha extends Error { constructor(tipo, status) { super(tipo); this.tipo = tipo; this.status = status; } }
  /** Acesso ao repositório. A chave só vai para api.github.com. */
  function cliente({ token, repo, fetch: f = (...a) => fetch(...a) }) {
    async function pedir(caminho, { metodo = 'GET', corpo, bruto } = {}) {
      let r;
      try {
        r = await f(API + repo + caminho, { method: metodo, cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: `Bearer ${token}`, Accept: bruto ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
      } catch (e) { throw new Falha('offline'); }
      if (r.ok) return bruto ? r.text() : r.json();
      if (r.status === 401) throw new Falha('chave', 401);
      if (r.status === 404) throw new Falha('ausente', 404);
      if (r.status === 409 || r.status === 422) throw new Falha('corrida', r.status);
      if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) throw new Falha('limite', r.status);
      if (r.status === 403) throw new Falha('permissao', 403);
      throw new Falha('servidor', r.status);
    }
    return {
      /** Confere a chave antes de guardar. */
      async conferir() {
        const x = await pedir('');
        if (!x.private) throw new Falha('publico');
        if (x.permissions && !x.permissions.push) throw new Falha('permissao', 403);
        return x;
      },
      async listar(pasta) {
        try { return new Map((await pedir(`/contents/${pasta}`)).map((x) => [x.name, x.sha])); }
        catch (e) { if (e.tipo === 'ausente') { await pedir(''); return new Map(); } throw e; } // pasta ainda vazia
      },
      baixar: (sha) => pedir(`/git/blobs/${sha}`, { bruto: true }),
      async gravar(caminho, texto, sha, recado) { return (await pedir(`/contents/${caminho}`, { metodo: 'PUT', corpo: { message: recado, content: paraB64(texto), ...(sha ? { sha } : {}) } })).content.sha; }
    };
  }

  /**
   * Mantém o aparelho em dia. pegar(): dados atuais. guardar(memoria): persiste o ponto em comum.
   * aoReceber(caminhos): mudou algo aqui. aoArquivo(nome, json): preços ou links novos. aoConflito(lista).
   */
  function ligar({ api, pegar, memoria, guardar, aoReceber, aoArquivo, aoConflito, aoRenumerar, aoStatus, aparelho = 'Aparelho', primeira = '', espera = 4000, intervalo = 60000 }) {
    const mem = { base: {}, sha: '', outros: {}, ...memoria };
    let rodando = null, denovo = false, timer = null, morto = false, falhas = 0, ultimo = 0, nConf = 0;
    const agendar = (ms) => { if (morto) return; clearTimeout(timer); timer = setTimeout(() => sincronizar(), ms); };
    async function volta() {
      const lista = await api.listar('dados'), sha = lista.get('dados.json') || '';
      let remoto = null;
      if (sha !== mem.sha || !mem.conhecido) remoto = sha ? ler(await api.baixar(sha)) : new Map();
      if (morto) return;
      const db = pegar();
      // Primeira ligação: a pessoa escolheu qual cópia vale. Arquivo sumido do GitHub nunca apaga o que está aqui.
      if (remoto && !remoto.size) mem.base = {};
      else if (remoto && primeira) { mem.base = {}; const aqui = achatar(db); for (const [c, t] of primeira === 'trazer' ? aqui : remoto) if (primeira !== 'juntar' || aqui.has(c)) mem.base[c] = marca(c, t); }
      primeira = '';
      if (remoto) { const t = renumerar(db, remoto, mem.base); if (t.length && aoRenumerar) aoRenumerar(t); }
      // Sem novidade lá, o que está lá é a própria base: basta ver se algo mudou aqui.
      const local = achatar(db);
      if (!remoto) {
        if ([...local].every(([c, t]) => mem.base[c] && mem.base[c].h === resumo(t)) && Object.keys(mem.base).every((c) => local.has(c))) { await outros(lista); return; }
        remoto = ler(await api.baixar(sha));
      }
      const j = juntar(local, remoto, mem.base), presos = new Set(j.conflitos.map((x) => x.caminho));
      for (const [c, t] of j.aqui) aplicar(db, c, t === undefined ? null : JSON.parse(t));
      const base = {};
      for (const [c, t] of remoto) if (!presos.has(c)) base[c] = marca(c, t);
      for (const c of presos) if (mem.base[c]) base[c] = mem.base[c];
      Object.assign(mem, { base, sha, conhecido: true }); guardar(mem);
      if (j.aqui.size) aoReceber([...j.aqui.keys()]);
      if (j.conflitos.length || nConf) aoConflito(j.conflitos); nConf = j.conflitos.length;
      const vai = new Map(j.la), novo = escrever(vai);
      if (novo !== escrever(remoto)) {
        aoStatus('salvando');
        const mudou = [...new Set([...vai.keys(), ...remoto.keys()])].filter((c) => vai.get(c) !== remoto.get(c));
        const s = await api.gravar('dados/dados.json', novo, sha, `${aparelho}: ${mudou.length === 1 ? mudou[0] : `${mudou.length} registros`}`);
        for (const c of mudou) if (!presos.has(c)) { if (vai.has(c)) mem.base[c] = marca(c, vai.get(c)); else delete mem.base[c]; }
        mem.sha = s; guardar(mem);
      }
      await outros(lista);
    }
    async function outros(lista) {
      for (const n of ['precos.json', 'links.json']) {
        const s = lista.get(n); if (!s || mem.outros[n] === s) continue;
        let j = null; try { j = JSON.parse(await api.baixar(s)); } catch (e) { if (e.tipo) throw e; }
        mem.outros[n] = s; guardar(mem); if (j) aoArquivo(n, j);
      }
    }
    function sincronizar() {
      if (morto) return Promise.resolve();
      if (rodando) { denovo = true; return rodando; }
      clearTimeout(timer);
      rodando = (async () => {
        for (let t = 0; t < 4; t++) {
          try { await volta(); falhas = 0; ultimo = Date.now(); aoStatus(nConf ? 'conflito' : 'salvo'); break; }
          catch (e) {
            if (e.tipo === 'corrida' && t < 3) { mem.conhecido = false; await new Promise((r) => setTimeout(r, 300 + Math.random() * 900)); continue; }
            falhas++;
            if (e.tipo === 'chave' || e.tipo === 'permissao' || e.tipo === 'ausente') { morto = true; aoStatus('chave'); }
            else aoStatus(e.tipo === 'offline' ? 'offline' : 'falha');
            break;
          }
        }
        rodando = null;
        if (!morto) agendar(denovo ? espera : falhas ? Math.min(600000, 15000 * 2 ** (falhas - 1)) : intervalo);
        denovo = false;
      })();
      return rodando;
    }
    sincronizar();
    return {
      sujar() { if (morto) return; aoStatus('salvando'); if (rodando) denovo = true; else agendar(espera); },
      agora: () => sincronizar(),
      acordar() { if (!rodando && Date.now() - ultimo > 5000) sincronizar(); },
      /** Escolha da pessoa num conflito: a versão deste aparelho ou a do outro. */
      resolver(x, ficaLocal) {
        mem.base[x.caminho] = marca(x.caminho, canon(x.remoto)); guardar(mem);
        if (!ficaLocal) aplicar(pegar(), x.caminho, x.remoto);
        mem.conhecido = false; return sincronizar();
      },
      async gravarArquivo(caminho, json, recado) {
        for (let t = 0; ; t++) {
          const [pasta, nome] = caminho.split('/');
          try {
            const s = await api.gravar(caminho, `${JSON.stringify(json)}\n`, (await api.listar(pasta)).get(nome), recado);
            if (pasta === 'dados') { mem.outros[nome] = s; guardar(mem); }
            return;
          } catch (e) { if (e.tipo !== 'corrida' || t > 3) throw e; await new Promise((r) => setTimeout(r, 400 * (t + 1))); }
        }
      },
      desligar() { morto = true; clearTimeout(timer); },
      get ultimo() { return ultimo; }
    };
  }
  return { cliente, ligar, juntar, renumerar, escrever, ler, marca, resumo, Falha };
});
