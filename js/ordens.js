/*
 * Endereço da festa (campos, link do Maps, ponto no mapa, rotas) e ordens de serviço.
 * As contas ficam em motor.js; leitura de links e coordenadas, em local.js.
 */
(function (raiz) {
  'use strict';
  raiz.Ordens = { instalar };

  function instalar(c) {
    const { $, $$, esc, hoje, n2, data, plural, embalagem, nomeItem, avisar, janela, confirmar, acoes, entradas, telas, salvar, redesenhar } = c;
    const M = Motor, L = Local;
    const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    /* ---------- endereço ---------- */
    // Cada formulário aberto registra de onde ler e como guardar: 'orc' (festa) ou 'cli' (janela do cliente).
    const donos = { orc: { get e() { const o = c.orc; if (!o.end) o.end = L.vazio(); return o.end; }, guardar: () => c.gravarOrc(c.orc) } };
    const ROT = { cep: ['CEP', 'inputmode="numeric" placeholder="Preenche a rua sozinho"'], rua: ['Rua ou avenida', '', 'dupla'], numero: ['Número', ''], compl: ['Complemento', ''], bairro: ['Bairro', ''], cidade: ['Cidade', ''], uf: ['Estado', ''], ref: ['Ponto de referência', '', 'dupla'] };
    const campoEnd = (k, e, n) => {
      const [r, extra, cl = ''] = ROT[n], at = `data-campo="end" data-dono="${k}" data-nome="${n}" id="end-${k}-${n}"`;
      return n === 'uf' ? `<label>${r}<select ${at}><option value=""></option>${L.UFS.map((u) => `<option${u === e.uf ? ' selected' : ''}>${u}</option>`).join('')}</select></label>` : `<label class="${cl}">${r}<input ${at} value="${esc(e[n])}" autocomplete="off" ${extra}></label>`;
    };
    /** Formulário completo de endereço. */
    function htmlEndereco(k) {
      const e = donos[k].e;
      return `<div class="endereco"><label>Link do Google Maps enviado pelo cliente<input type="url" id="end-${k}-link" data-campo="endLink" data-dono="${k}" value="${esc(e.link)}" placeholder="Cole aqui o link compartilhado" autocomplete="off"></label>
        <p class="dica" style="margin:6px 0 12px">O link já basta para abrir o GPS. Sem ele, preencha o endereço.</p>
        <div class="grade">${['cep', 'rua', 'numero', 'compl', 'bairro', 'cidade', 'uf', 'ref'].map((n) => campoEnd(k, e, n)).join('')}</div><div id="end-${k}-mapa" class="mapa">${htmlMapa(k)}</div></div>`;
    }
    const mapaAberto = {};
    /** Mapa feito só de imagens, sem página de fora dentro do sistema. */
    function htmlQuadro(e) {
      const z = 16, t = 2 ** z, r = e.lat * Math.PI / 180, x = (e.lng + 180) / 360 * t, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * t; let h = '';
      for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) { const tx = Math.floor(x) + i, ty = Math.floor(y) + j; h += `<img alt="" src="https://tile.openstreetmap.org/${z}/${tx}/${ty}.png" style="left:calc(50% + ${Math.round((tx - x) * 256)}px);top:calc(50% + ${Math.round((ty - y) * 256)}px)">`; }
      return `<div class="quadro-mapa" role="img" aria-label="Mapa com o local marcado">${h}<span></span></div>`;
    }
    function htmlMapa(k) {
      const e = donos[k].e, r = L.rotas(e), ponto = L.temPonto(e), b = (a, t, x = '') => `<button type="button" data-acao="${a}" data-dono="${k}" ${x}>${t}</button>`;
      const aviso = ponto ? (e.aprox ? '<span class="selo atencao">Ponto aproximado</span> O mapa não achou o número exato. Confira antes de sair.' : `<span class="selo ok">Local marcado</span> Coordenadas ${L.ponto(e).replace(',', ', ')}`)
        : e.link ? 'Link guardado. O Google Maps abre por ele.' : e.rua && e.cidade ? 'O GPS já abre pelo endereço. Localize no mapa para guardar as coordenadas.' : '';
      const quadro = ponto && mapaAberto[k] ? `${htmlQuadro(e)}<p class="dica">Mapa: © colaboradores do <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. Se o ponto estiver errado, copie o link do lugar certo no Google Maps e cole acima.</p>` : '';
      return `${aviso ? `<p>${aviso}</p>` : ''}<div class="acoes">${r ? `<a class="botao principal" target="_blank" rel="noopener" href="${esc(r.google)}">Abrir no Google Maps</a>${r.waze ? `<a class="botao" target="_blank" rel="noopener" href="${esc(r.waze)}">Abrir no Waze</a>` : ''}` : ''}
        ${ponto ? b('verMapa', mapaAberto[k] ? 'Esconder mapa' : 'Ver no mapa') : ''}${ponto && e.aprox ? b('pontoCerto', 'O ponto está certo') : ''}${!ponto && e.rua && e.cidade ? b('localizar', 'Localizar no mapa') : ''}${!ponto && e.link ? b('lerLinkCurto', 'Buscar endereço pelo link') : ''}${ponto && !e.rua ? b('sugerirEnd', 'Preencher endereço pelo ponto') : ''}</div>${quadro}`;
    }
    function mostrarEnd(k, campos) {
      const e = donos[k].e; donos[k].guardar();
      if (campos) for (const n of L.CAMPOS) { const el = $(`#end-${k}-${n}`); if (el) el.value = e[n] || ''; }
      const l = $(`#end-${k}-link`); if (l) l.value = e.link || '';
      const m = $(`#end-${k}-mapa`); if (m) m.innerHTML = htmlMapa(k);
    }
    /** Preenche só o que estiver vazio: o que a pessoa digitou vale mais. */
    const completarEnd = (e, x) => { for (const n of L.CAMPOS) if (!e[n] && x[n]) e[n] = x[n]; };
    entradas.end = async (el, { dono, nome }) => {
      const e = donos[dono].e; e[nome] = el.value.trim();
      if (['rua', 'numero', 'cidade', 'uf'].includes(nome) && !e.link) { e.lat = null; e.lng = null; e.aprox = false; } // o ponto antigo era de outro endereço
      mostrarEnd(dono);
      if (nome !== 'cep' || e.cep.replace(/\D/g, '').length !== 8) return;
      try { const x = await L.porCep(e.cep, c.rede); if (!x) { avisar('CEP não encontrado.'); return; } completarEnd(e, x); mostrarEnd(dono, true); } catch (f) { avisar('Sem resposta da busca de CEP. Preencha o endereço à mão.'); }
    };
    /** Aplica a um endereço o que um link do Maps traz. */
    function usarLink(e, lido) {
      e.link = lido.link; e.lat = lido.lat; e.lng = lido.lng; e.aprox = false;
      if (lido.texto) { const x = L.lerEndereco(lido.texto); delete x.nome; completarEnd(e, x); }
    }
    entradas.endLink = (el, { dono }) => {
      const e = donos[dono].e, t = el.value.trim();
      if (!t) { e.link = ''; mostrarEnd(dono); return; }
      const lido = L.lerLink(t);
      if (!lido) { avisar('Este não parece um link do Google Maps ou do Waze.'); el.value = e.link || ''; return; }
      if (lido.vivo) { avisar('Este link é de localização em tempo real e para de funcionar. Peça o endereço fixo da festa.'); el.value = e.link || ''; return; }
      usarLink(e, lido); mostrarEnd(dono, true);
      if (!L.temPonto(e)) acoes.lerLinkCurto({ dono });
    };
    acoes.verMapa = ({ dono }) => { mapaAberto[dono] = !mapaAberto[dono]; mostrarEnd(dono); };
    acoes.pontoCerto = ({ dono }) => { donos[dono].e.aprox = false; mostrarEnd(dono); };
    const ocupado = async (b, texto, fazer) => { const t = b && b.textContent; if (b) { b.disabled = true; b.textContent = texto; } try { await fazer(); } finally { if (b && b.isConnected) { b.disabled = false; b.textContent = t; } } };
    acoes.localizar = ({ dono }, b) => ocupado(b, 'Localizando…', async () => {
      const e = donos[dono].e;
      try {
        const x = await L.coordenadas(e, c.rede);
        if (!x) { avisar('O mapa não conhece este endereço. O GPS ainda abre pelo texto, ou cole um link do Google Maps.'); return; }
        Object.assign(e, x); mapaAberto[dono] = true; mostrarEnd(dono);
      } catch (f) { avisar('Sem resposta do mapa. Confira a internet e tente de novo.'); }
    });
    acoes.sugerirEnd = ({ dono }, b) => ocupado(b, 'Buscando…', async () => {
      try { const e = donos[dono].e; completarEnd(e, await L.enderecoDe(e, c.rede)); mostrarEnd(dono, true); avisar('Endereço sugerido pelo mapa. Confira o número.'); } catch (f) { avisar('Sem resposta do mapa. Tente de novo em instantes.'); }
    });
    acoes.lerLinkCurto = ({ dono }, b) => ocupado(b, 'Buscando…', async () => {
      const e = donos[dono].e, link = e.link, final = await c.abrirLink(link);
      if (e.link !== link) return;
      if (!final) { mostrarEnd(dono); return; } // o robô responde depois; o link já serve para o GPS
      aplicarFinal(e, final); mostrarEnd(dono, true);
      if (!L.temPonto(e) && !e.rua) avisar('O link não traz o endereço, mas abre o lugar certo no GPS.');
    });
    function aplicarFinal(e, final) { const l = L.lerLink(final); if (l) usarLink(e, { ...l, link: e.link }); return !!l; }
    /** Links curtos abertos pelo robô do GitHub: completa quem ainda está sem ponto. */
    function chegaramLinks(mapa) {
      let n = 0;
      for (const x of [...c.db.orcamentos, ...c.db.clientes]) { const e = x.end; if (e && e.link && mapa[e.link] && !L.temPonto(e) && !e.rua && aplicarFinal(e, mapa[e.link]) && (L.temPonto(e) || e.rua)) n++; }
      if (n) { salvar(); if ($('#end-orc-mapa')) mostrarEnd('orc', true); }
    }
    /** Nome do lugar e endereço numa linha só. */
    const localTexto = (o) => [o.local, L.texto(o.end)].filter(Boolean).join(', ');
    /** Endereço do cliente, com aproveitamento do texto antigo. */
    function endCliente(x) {
      if (x.end) return { ...L.vazio(), ...x.end };
      const e = L.vazio(); if (!x.endereco) return e;
      const l = L.lerEndereco(x.endereco); delete l.nome; Object.assign(e, l); if (!e.rua) return { ...L.vazio(), rua: x.endereco };
      return e;
    }
    const clienteDe = (o) => c.db.clientes.find((x) => norm(x.nome) === norm(o.cliente));
    const temEnd = (e) => !!e && !!(e.rua || e.link || L.temPonto(e));
    const botaoCliente = (o) => { const x = clienteDe(o); return x && temEnd(endCliente(x)) && !temEnd(o.end) ? '<p style="margin-bottom:12px"><button type="button" data-acao="endDoCliente">Usar o endereço do cliente</button></p>' : ''; };
    acoes.endDoCliente = (d, b) => { c.orc.end = endCliente(clienteDe(c.orc)); mostrarEnd('orc', true); if (b) b.remove(); };
    /** Formulário dentro da janela do cliente: trabalha numa cópia até salvar. */
    const abrirDono = (x) => { const e = endCliente(x); donos.cli = { e, guardar() {} }; mapaAberto.cli = false; return e; };

    /* ---------- ordens de serviço ---------- */
    const S = M.SITUACAO_OS;
    const seloOS = (o) => { const s = M.situacaoOS(o); return `<span class="selo ${s === 'confirmada' || s === 'execucao' ? 'ok' : s === 'cancelada' ? 's-recusado' : ''}">${S[s]}</span>`; };
    const os = (o) => (o.os = o.os || { status: '', inicio: '', montagem: '', contato: '', equipe: [], obs: '' });
    telas.ordens = () => {
      const grupos = new Map();
      for (const o of c.db.orcamentos) { const k = norm(o.cliente); if (!grupos.has(k)) grupos.set(k, { nome: o.cliente || 'Sem nome', l: [] }); grupos.get(k).l.push(o); }
      const ordem = [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      $('#tela').innerHTML = `<div class="cab"><div><h1>Ordens de serviço</h1><p>Cada orçamento já tem a sua, separada por cliente. Mostra o que a equipe precisa saber, sem custos nem lucro.</p></div></div>
        <section class="cartao">${ordem.length ? `${c.A.busca('lista-os', 'Procurar ordem de serviço', 'Cliente, número, local, data ou equipe')}<table class="lista" id="lista-os"><thead><tr><th>Ordem</th><th>Festa</th><th>Local</th><th>Situação</th></tr></thead><tbody>${ordem.map((g) => `<tr class="grupo"><td colspan="4">${esc(g.nome)}</td></tr>${g.l.sort((a, b) => (b.data || '').localeCompare(a.data || '')).map((o) => `<tr data-q="${esc([g.nome, o.numero, data(o.data), o.tipo, localTexto(o), S[M.situacaoOS(o)], ...((o.os || {}).equipe || []).map((p) => p.nome)].join(' '))}"><td><a href="#os-${esc(o.id)}"><b>OS ${esc(o.numero)}</b></a></td>
          <td data-r="Festa">${esc(data(o.data) || 'Sem data')}${(o.os || {}).inicio ? ` às ${esc(o.os.inicio)}` : ''}<small>${esc([o.tipo, o.convidados ? `${n2(o.convidados)} convidados` : ''].filter(Boolean).join(', '))}</small></td><td data-r="Local">${esc(localTexto(o) || '—')}</td><td data-r="Situação">${seloOS(o)}</td></tr>`).join('')}`).join('')}</tbody></table>` : '<p>Nenhuma ordem ainda. Ela aparece aqui quando você cria um orçamento.</p>'}</section>`;
    };
    const qtd = (i) => { const q = M.qtdItem(i), e = embalagem(i); return `${n2(q)} ${plural(i.unidade, q)}${e ? ` (${e}${q > 1 ? ' cada' : ''})` : ''}`; };
    const materiais = (o) => M.CATEGORIAS.map((k) => [k, o.itens.filter((i) => !i.removido && M.qtdItem(i) > 0 && c.cat(i.categoria) === k)]).filter(([, l]) => l.length);
    telas.os = (id) => {
      const o = c.orc = c.acharOrc(id); if (!o || !o.numero) { location.hash = '#ordens'; return; }
      const x = os(o), s = M.situacaoOS(o), vendida = o.status === 'aprovado', hora = (n, r) => `<label>${r}<input type="time" id="os-${n}" data-campo="os" data-nome="${n}" value="${esc(x[n])}"></label>`;
      const nomes = [...new Set(c.db.orcamentos.flatMap((y) => ((y.os || {}).equipe || []).map((p) => p.nome)).filter(Boolean))];
      $('#tela').innerHTML = `<div class="cab"><div><h1>OS ${esc(o.numero)}: ${esc(o.cliente || 'Sem nome')}</h1><p>${esc([data(o.data) || 'Sem data', o.tipo, o.convidados ? `${n2(o.convidados)} convidados` : '', c.horasTexto(M.horasTotais(o))].filter(Boolean).join(', '))}</p></div>
        <div class="acoes">${vendida ? `<select data-campo="sitOS" id="sit-os" aria-label="Situação da ordem de serviço">${['confirmada', 'execucao', 'concluida'].map((k) => `<option value="${k}"${k === s ? ' selected' : ''}>${S[k]}</option>`).join('')}</select>` : seloOS(o)}<a class="botao" href="#orcamento-${esc(o.id)}">Ver orçamento</a></div></div>
        ${s === 'prevista' ? '<p class="alerta">O orçamento ainda não foi aprovado. A ordem vira "Confirmada" sozinha quando você marcar a venda.</p>' : ''}
        <section class="cartao"><div class="acoes"><a class="botao principal" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(textoOS(o))}" id="zap-os">Enviar para a equipe</a><button data-acao="verOS">Ver e gerar PDF</button><a class="botao" href="#compras-${esc(o.id)}">Lista de compras</a></div></section>
        <section class="cartao"><h2>Horários e contato</h2><div class="grade">${hora('montagem', 'Chegada da equipe')}${hora('inicio', 'Início da festa')}<label>Término previsto<input id="os-fim" value="${esc(M.fimDaFesta(o) || 'Informe o início')}" disabled></label>
          <label>Contato no local<input id="os-contato" data-campo="os" data-nome="contato" value="${esc(x.contato)}" placeholder="Nome e telefone" autocomplete="off"></label></div></section>
        <section class="cartao"><h2>Local</h2><label style="margin-bottom:12px">Nome do lugar<input id="os-local" data-campo="localOS" value="${esc(o.local)}" autocomplete="off"></label>${botaoCliente(o)}${htmlEndereco('orc')}</section>
        <section class="cartao"><h2>Equipe</h2>${x.equipe.map((p, n) => `<div class="linha equipe"><input id="eq-${n}-nome" list="equipe" aria-label="Nome" placeholder="Nome" data-campo="equipe" data-n="${n}" data-nome="nome" value="${esc(p.nome)}" autocomplete="off"><input id="eq-${n}-funcao" list="funcoes" aria-label="Função" placeholder="Função" data-campo="equipe" data-n="${n}" data-nome="funcao" value="${esc(p.funcao)}" autocomplete="off"><button class="leve" data-acao="tirarEquipe" data-n="${n}">Tirar</button></div>`).join('')}
          <datalist id="equipe">${nomes.map((y) => `<option value="${esc(y)}">`).join('')}</datalist><datalist id="funcoes">${['Bartender', 'Barback', 'Garçom', 'Copeiro', 'Montagem', 'Motorista'].map((y) => `<option value="${y}">`).join('')}</datalist><button data-acao="addEquipe">Adicionar pessoa</button>
          <label style="margin-top:14px">Observações para a equipe<textarea rows="3" id="os-obs" data-campo="os" data-nome="obs">${esc(x.obs)}</textarea></label></section>
        <section class="cartao"><h2>Drinks</h2><p>${esc(o.cardapio.map((d) => d.nome).join(', ')) || 'Nenhum drink escolhido.'}</p></section>
        <section class="cartao"><h2>Materiais para levar</h2><table class="lista"><tbody>${materiais(o).map(([k, l]) => `<tr class="grupo"><td colspan="2">${k.nome}</td></tr>${l.map((i) => `<tr><td><b>${esc(nomeItem(i))}</b></td><td>${esc(qtd(i))}</td></tr>`).join('')}`).join('')}${M.ehVidro(o) && (o.tacas || []).length ? `<tr class="grupo"><td colspan="2">Copos de vidro</td></tr>${o.tacas.map((t) => `<tr><td><b>${esc(t.nome)}</b></td><td>${n2(M.qtdItem(t))}</td></tr>`).join('')}` : ''}</tbody></table></section>
        ${c.A.htmlChecklist(o)}`;
    };
    const refazerLink = () => { const a = $('#zap-os'); if (a) a.href = `https://wa.me/?text=${encodeURIComponent(textoOS(c.orc))}`; };
    entradas.os = (el, { nome }) => { os(c.orc)[nome] = el.value.trim(); c.gravarOrc(c.orc); const f = $('#os-fim'); if (f) f.value = M.fimDaFesta(c.orc) || 'Informe o início'; refazerLink(); };
    entradas.localOS = (el) => { c.orc.local = el.value.trim(); salvar(); refazerLink(); };
    entradas.sitOS = (el) => { os(c.orc).status = el.value; salvar(); redesenhar(); if (el.value === 'concluida' && !c.orc.fechado) avisar('Quando puder, feche a festa no orçamento para registrar as sobras.'); };
    entradas.equipe = (el, { n, nome }) => { os(c.orc).equipe[n][nome] = el.value.trim(); salvar(); refazerLink(); };
    acoes.addEquipe = () => { const l = os(c.orc).equipe; l.push({ nome: '', funcao: 'Bartender' }); salvar(); redesenhar(); $(`#eq-${l.length - 1}-nome`).focus({ preventScroll: true }); };
    acoes.tirarEquipe = ({ n }) => { os(c.orc).equipe.splice(+n, 1); salvar(); redesenhar(); };
    acoes.verOS = () => { c.verDoc('os'); };

    const horarios = (o) => { const x = o.os || {}, f = M.fimDaFesta(o); return [x.montagem && `chegada ${x.montagem}`, x.inicio && `início ${x.inicio}`, f && `término ${f}`].filter(Boolean).join(', '); };
    const linkMapa = (o) => { const r = L.rotas(o.end); return !r ? '' : o.end.link || r.mapa; };
    function textoOS(o) {
      const x = o.os || {}, eq = (x.equipe || []).filter((p) => p.nome);
      return [`*Ordem de serviço ${o.numero}*`, `${o.cliente || 'Cliente'}${o.tipo ? `, ${o.tipo}` : ''}`, '', `*Data:* ${data(o.data) || 'a definir'}`, !!horarios(o) && `*Horários:* ${horarios(o)}`, `*Local:* ${localTexto(o) || 'a definir'}`, !!(o.end || {}).ref && `*Referência:* ${o.end.ref}`, !!linkMapa(o) && `*Mapa:* ${linkMapa(o)}`, !!x.contato && `*Contato no local:* ${x.contato}`, o.convidados && `*Convidados:* ${n2(o.convidados)}`,
        eq.length && `*Equipe:* ${eq.map((p) => p.nome + (p.funcao ? ` (${p.funcao})` : '')).join(', ')}`, '', '*Drinks*', ...o.cardapio.map((d) => `• ${d.nome}`), !!x.obs && `\n*Observações:* ${x.obs}`].filter((l) => l || l === '').join('\n');
    }
    function docOS(o) {
      const x = o.os || {}, eq = (x.equipe || []).filter((p) => p.nome), blocos = [{ t: 'dados', pares: [['Cliente', o.cliente || '—'], ['Data', data(o.data) || '—'], ['Horários', horarios(o) || '—'], ['Evento', [o.tipo, o.convidados ? `${n2(o.convidados)} convidados` : ''].filter(Boolean).join(', ') || '—'], ['Local', localTexto(o) || '—'], ['Contato no local', x.contato || '—'], ...((o.end || {}).ref ? [['Referência', o.end.ref]] : []), ...(linkMapa(o) ? [['Mapa', linkMapa(o)]] : [])] }];
      if (eq.length) blocos.push({ t: 'secao', texto: 'Equipe' }, { t: 'texto', texto: eq.map((p) => p.nome + (p.funcao ? `: ${p.funcao}` : '')).join('\n') });
      blocos.push({ t: 'secao', texto: 'Drinks' }, { t: 'lista', itens: o.cardapio.map((d) => { const y = c.db.drinks.find((z) => z.id === d.drinkId); return { titulo: d.nome, texto: y ? c.receitaTexto(y) : d.descricao }; }) });
      const linhas = materiais(o).flatMap(([k, l]) => [{ grupo: k.nome }, ...l.map((i) => [nomeItem(i), qtd(i)])]);
      if (M.ehVidro(o) && (o.tacas || []).length) linhas.push({ grupo: 'Copos de vidro' }, ...o.tacas.map((t) => [t.nome, n2(M.qtdItem(t))]));
      if (linhas.length) blocos.push({ t: 'secao', texto: 'Materiais para levar' }, { t: 'tabela', colunas: [{ nome: 'Item', larg: 0.55 }, { nome: 'Quantidade', larg: 0.45 }], linhas });
      const lista = String(c.db.config.checklist || '').split('\n').map((y) => y.trim()).filter(Boolean);
      if (lista.length) blocos.push({ t: 'secao', texto: 'Checklist' }, { t: 'texto', texto: lista.map((y) => (y.startsWith('##') ? `\n${y.slice(2).trim()}` : `[${(o.checklist || {})[y] ? 'x' : '  '}] ${y}`)).join('\n').trim() });
      if (x.obs) blocos.push({ t: 'secao', texto: 'Observações para a equipe' }, { t: 'texto', texto: x.obs });
      return { empresa: c.db.empresa, titulo: `Ordem de serviço ${o.numero}`, subtitulo: `Uso da equipe. Situação: ${S[M.situacaoOS(o)].toLowerCase()}.`, blocos, rodape: c.rodape() };
    }
    return { htmlEndereco, botaoCliente, abrirDono, endCliente, usarLink, chegaramLinks, localTexto, docOS, textoOS, seloOS, temEnd };
  }
})(self);
