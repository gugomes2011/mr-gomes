/*
 * Agenda em quadro, mês e semana, com cartões que se arrastam, e os avisos.
 * Festas, retornos e pagamentos vêm dos outros cadastros (Motor.eventos); db.agenda guarda só os cartões criados aqui.
 */
(function (raiz) {
  'use strict';
  raiz.Agenda = { instalar };

  function instalar(c) {
    const { $, $$, esc, novoId, hoje, data, avisar, janela, confirmar, acoes, entradas, telas, salvar, redesenhar, APP } = c;
    const M = Motor;
    const CHAVE = 'mr-gomes-agenda-visao';
    let visao = 'quadro', dia = hoje(), antigos = false;
    try { visao = localStorage.getItem(CHAVE) || visao; } catch (e) { /* sem armazenamento: começa no quadro */ }
    const iso = (d) => d.toLocaleDateString('sv'), deIso = (s) => new Date(`${s}T12:00`);
    const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const TIPO = { festa: 'Festa', pagar: 'Pagamento', retorno: 'Retorno' };
    const ultimaCol = () => c.db.config.colunas[c.db.config.colunas.length - 1].id;
    const cor = (t) => { let h = 0; for (const x of t.toLowerCase()) h = (h * 31 + x.charCodeAt(0)) % 6; return h; };
    const chave = (e) => `${e.tipo}:${e.id}${e.campo ? `:${e.campo}` : ''}`;
    const quando = (e) => (e.data ? `${e.data === hoje() ? 'Hoje' : data(e.data).slice(0, e.data.slice(0, 4) === hoje().slice(0, 4) ? 5 : 10)}${e.hora ? ` às ${e.hora}` : ''}` : '');
    const feito = (e) => e.coluna === ultimaCol() || e.situacao === 'concluida';

    /** Cartão do quadro e da semana. */
    function cartaz(e) {
      const x = e.item, ck = e.tipo === 'cartao' ? x.checklist || [] : [], festa = e.tipo === 'festa', atrasou = e.data && e.data < hoje() && !feito(e);
      const equipe = festa ? ((x.os || {}).equipe || []).map((p) => p.nome).filter(Boolean).join(', ') : x.responsavel;
      return `<div class="cartaz t-${e.tipo}${feito(e) ? ' feito' : ''}" role="button" tabindex="0" data-acao="abrirCartao" data-chave="${esc(chave(e))}" data-q="${esc([e.titulo, data(e.data), TIPO[e.tipo], festa ? c.localTexto(x) : '', equipe, x.obs, ...(x.etiquetas || [])].join(' '))}">
        ${(x.etiquetas || []).length ? `<span class="etiquetas">${x.etiquetas.map((t) => `<i class="et${cor(t)}">${esc(t)}</i>`).join('')}</span>` : ''}
        ${TIPO[e.tipo] ? `<small class="tipo">${TIPO[e.tipo]}${festa ? ` · ${M.SITUACAO_OS[e.situacao]}` : ''}</small>` : ''}<b>${esc(e.titulo)}</b>
        ${festa && (x.convidados || x.local) ? `<small>${esc([x.convidados ? `${x.convidados} convidados` : '', x.local].filter(Boolean).join(', '))}</small>` : ''}
        <span class="pe">${e.data ? `<span class="${atrasou ? 'selo atencao' : ''}">${quando(e)}</span>` : ''}${ck.length ? `<span>${ck.filter((k) => k.ok).length}/${ck.length} feitos</span>` : ''}${equipe ? `<span>${esc(equipe)}</span>` : ''}</span></div>`;
    }
    const chip = (e) => `<span class="ev t-${e.tipo}${feito(e) ? ' feito' : ''}" role="button" tabindex="0" data-acao="abrirCartao" data-chave="${esc(chave(e))}" data-q="${esc([e.titulo, data(e.data)].join(' '))}" title="${esc(e.titulo)}">${e.hora ? `${e.hora} ` : ''}${esc(e.titulo)}</span>`;

    function quadro(ev) {
      const limite = M.somaDias(hoje(), -45), ultima = ultimaCol();
      return `<div class="quadro" id="agenda">${c.db.config.colunas.map((k) => {
        let l = ev.filter((e) => e.coluna === k.id), velhos = 0;
        if (k.id === ultima && !antigos) { const n = l.length; l = l.filter((e) => !e.data || e.data >= limite); velhos = n - l.length; }
        return `<section class="coluna" data-solta="col:${esc(k.id)}"><h2>${esc(k.nome)} <small>${l.length}</small></h2><div class="pilha">${l.map(cartaz).join('')}</div>
          ${velhos ? `<button class="leve" data-acao="verAntigos">Mostrar antigos (${velhos})</button>` : ''}
          <input class="novo-cartao" aria-label="Novo cartão em ${esc(k.nome)}" placeholder="+ Adicionar cartão" data-campo="cartaoRapido" data-coluna="${esc(k.id)}" id="nc-${esc(k.id)}" autocomplete="off"></section>`;
      }).join('')}</div>`;
    }
    function mes(ev) {
      const [a, m] = dia.split('-').map(Number), inicio = new Date(a, m - 1, 1, 12), dias = new Date(a, m, 0).getDate(), total = Math.ceil((inicio.getDay() + dias) / 7) * 7;
      const cels = Array.from({ length: total }, (_, i) => iso(new Date(a, m - 1, 1 - inicio.getDay() + i, 12)));
      const cel = (d) => { const l = ev.filter((e) => e.data === d); return `<td data-solta="dia:${d}" data-acao="tocarDia" data-dia="${d}" class="${d.slice(0, 7) !== dia.slice(0, 7) ? 'fora ' : ''}${d === hoje() ? 'hoje ' : ''}${l.filter((e) => e.tipo === 'festa').length > 1 ? 'duas' : ''}"><b>${+d.slice(8)}</b>${l.map(chip).join('')}</td>`; };
      return `<section class="cartao"><table class="calendario" id="agenda"><thead><tr>${DIAS.map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: total / 7 }, (_, s) => `<tr>${cels.slice(s * 7, s * 7 + 7).map(cel).join('')}</tr>`).join('')}</tbody></table></section>`;
    }
    const diasDaSemana = () => { const d = deIso(dia); return Array.from({ length: 7 }, (_, i) => iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay() + i, 12))); };
    const semana = (ev) => `<div class="semana" id="agenda">${diasDaSemana().map((d) => `<section class="coluna${d === hoje() ? ' hoje' : ''}" data-solta="dia:${d}"><h2>${DIAS[deIso(d).getDay()]} <small>${data(d).slice(0, 5)}</small></h2><div class="pilha">${ev.filter((e) => e.data === d).map(cartaz).join('')}</div><button class="leve" data-acao="novoCartao" data-dia="${d}">+ Adicionar</button></section>`).join('')}</div>`;

    telas.agenda = () => {
      const ev = M.eventos(c.db), [a, m] = dia.split('-').map(Number), s = diasDaSemana();
      const titulo = visao === 'quadro' ? 'Agenda' : visao === 'mes' ? new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : `${data(s[0]).slice(0, 5)} a ${data(s[6])}`;
      const duas = visao === 'mes' ? [...new Set(ev.filter((e) => e.tipo === 'festa' && e.data.startsWith(dia.slice(0, 7))).map((e) => e.data))].filter((d) => ev.filter((e) => e.tipo === 'festa' && e.data === d).length > 1) : [];
      $('#tela').innerHTML = `<div class="cab"><h1>${titulo}</h1><div class="acoes">${visao === 'quadro' ? '<button data-acao="editarColunas">Editar colunas</button>' : '<button data-acao="andarAgenda" data-n="-1">Anterior</button><button data-acao="andarAgenda" data-n="0">Hoje</button><button data-acao="andarAgenda" data-n="1">Próximo</button>'}<button class="principal" data-acao="novoCartao">Novo cartão</button></div></div>
        <div class="fichas" role="group" aria-label="Forma de ver a agenda">${[['quadro', 'Quadro'], ['mes', 'Mês'], ['semana', 'Semana']].map(([k, n]) => `<button data-acao="visaoAgenda" data-id="${k}" aria-pressed="${k === visao}">${n}</button>`).join('')}</div>
        ${htmlAvisos()}${duas.length ? `<p class="alerta">Mais de uma festa em ${duas.map(data).join(', ')}.</p>` : ''}
        ${c.A.busca('agenda', 'Procurar na agenda', 'Cliente, tarefa, etiqueta ou responsável')}
        ${visao === 'quadro' ? quadro(ev) : visao === 'mes' ? mes(ev) : semana(ev)}
        <p class="dica" style="margin-top:10px">Toque para editar. Para mover, arraste com o mouse ou segure o dedo no cartão e arraste${visao === 'quadro' ? ' para outra coluna' : ' para outro dia'}. Festas, retornos e pagamentos entram sozinhos.</p>`;
    };
    acoes.visaoAgenda = ({ id }) => { visao = id; try { localStorage.setItem(CHAVE, id); } catch (e) { /* só não lembra da próxima vez */ } redesenhar(); };
    acoes.verAntigos = () => { antigos = true; redesenhar(); };
    acoes.andarAgenda = ({ n }) => {
      const d = deIso(dia);
      dia = !+n ? hoje() : visao === 'mes' ? iso(new Date(d.getFullYear(), d.getMonth() + +n, 1, 12)) : M.somaDias(dia, 7 * n);
      redesenhar();
    };
    entradas.cartaoRapido = (el, { coluna }) => { const titulo = el.value.trim(); if (!titulo) return; const id = el.id; c.db.agenda.push(novo({ titulo, coluna })); salvar(); redesenhar(); const x = document.getElementById(id); if (x) x.focus({ preventScroll: true }); };
    document.addEventListener('keydown', (e) => {
      if (e.target.classList && e.target.classList.contains('novo-cartao') && e.key === 'Enter') { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })); }
      if (e.target.dataset && e.target.dataset.acao === 'abrirCartao' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); acoes.abrirCartao(e.target.dataset); }
    });

    /* ---------- edição ---------- */
    const novo = (x) => ({ id: novoId(), titulo: '', coluna: c.db.config.colunas[0].id, data: '', hora: '', responsavel: '', etiquetas: [], checklist: [], obs: '', lembretes: null, orcamentoId: '', criadoEm: hoje(), ...x });
    const OPCOES = [[0, 'Na hora'], [30, '30 minutos'], [60, '1 hora'], [180, '3 horas'], [1440, '1 dia'], [2880, '2 dias'], [4320, '3 dias'], [10080, '7 dias']];
    const htmlLembretes = (l, nome = 'lembrete') => `<div class="fichas-marcar">${[...OPCOES, ...l.filter((m) => !OPCOES.some(([v]) => v === m)).map((m) => [m, `${m} min`])].map(([v, n]) => `<label class="marcar"><input type="checkbox" name="${nome}" value="${v}" ${l.includes(v) ? 'checked' : ''}>${n}${v ? ' antes' : ''}</label>`).join('')}</div>`;
    const lerLembretes = (f, nome = 'lembrete') => [...f.querySelectorAll(`[name=${nome}]:checked`)].map((e) => +e.value).sort((a, b) => b - a);
    const guardaLembretes = (f, padrao) => { const l = lerLembretes(f); return JSON.stringify(l) === JSON.stringify(padrao.slice().sort((a, b) => b - a)) ? null : l; };
    const selCol = (v) => `<label>Coluna<select name="coluna">${c.db.config.colunas.map((k) => `<option value="${esc(k.id)}"${k.id === v ? ' selected' : ''}>${esc(k.nome)}</option>`).join('')}</select></label>`;
    const todasEtiquetas = () => [...new Set([...c.db.agenda, ...c.db.orcamentos].flatMap((x) => x.etiquetas || []))];
    const campoEt = (x) => `<label>Etiquetas, separadas por vírgula<input name="etiquetas" value="${esc((x.etiquetas || []).join(', '))}" placeholder="Ex.: compras, urgente" autocomplete="off"></label>${todasEtiquetas().length ? `<p class="dica etiquetas" style="margin:6px 0 0">${todasEtiquetas().slice(0, 12).map((t) => `<button type="button" class="leve" data-et="${esc(t)}">${esc(t)}</button>`).join('')}</p>` : ''}`;
    const lerEt = (f) => [...new Set(f.etiquetas.value.split(',').map((t) => t.trim()).filter(Boolean))];
    const usarEt = (d) => d.addEventListener('click', (e) => { const b = e.target.closest('[data-et]'); if (!b) return; const i = $('[name=etiquetas]', d); if (!i.value.split(',').some((t) => t.trim() === b.dataset.et)) i.value = [i.value.trim().replace(/,$/, ''), b.dataset.et].filter(Boolean).join(', '); });

    function editarCartao(x, ehNovo) {
      const itens = (x.checklist || []).map((k) => ({ ...k }));
      const linhas = (d) => { $('#ck-cartao', d).innerHTML = itens.map((k, n) => `<div class="linha passo"><input type="checkbox" aria-label="Feito" data-n="${n}" data-k="ok" ${k.ok ? 'checked' : ''}><input aria-label="Tarefa" data-n="${n}" data-k="texto" value="${esc(k.texto)}"><button type="button" class="leve" data-tirar="${n}">Tirar</button></div>`).join(''); };
      janela({
        titulo: ehNovo ? 'Novo cartão' : 'Editar cartão',
        corpo: `<label style="margin-bottom:14px">Título<input name="titulo" value="${esc(x.titulo)}" autocomplete="off"></label><div class="grade"><label>Data<input type="date" name="data" value="${esc(x.data)}"></label><label>Horário<input type="time" name="hora" value="${esc(x.hora)}"></label>${selCol(x.coluna)}<label>Responsável<input name="responsavel" value="${esc(x.responsavel)}" autocomplete="off"></label></div>
          ${campoEt(x)}<p class="rotulo" style="margin:14px 0 6px">Passos</p><div id="ck-cartao"></div><button type="button" data-mais>Adicionar passo</button>
          <label style="margin-top:14px">Anotações<textarea name="obs" rows="3">${esc(x.obs)}</textarea></label>
          <label style="margin-top:14px">Ligado à festa<select name="orc"><option value="">Nenhuma</option>${c.db.orcamentos.map((o) => `<option value="${esc(o.id)}"${o.id === x.orcamentoId ? ' selected' : ''}>${esc([o.cliente || 'Sem nome', data(o.data), o.numero].filter(Boolean).join(', '))}</option>`).join('')}</select></label>
          <p class="rotulo" style="margin:14px 0 6px">Avisar</p>${htmlLembretes(x.lembretes || c.db.config.lembretesCartao)}
          ${ehNovo ? '' : `<div class="acoes" style="margin-top:16px">${x.orcamentoId && c.acharOrc(x.orcamentoId) ? `<a class="botao" data-fechar href="#os-${esc(x.orcamentoId)}">Abrir ordem de serviço</a>` : ''}<button type="button" class="leve perigo" data-apagar>Excluir cartão</button></div>`}`,
        aoMontar: (d) => {
          linhas(d); usarEt(d);
          d.addEventListener('input', (e) => { const { n, k } = e.target.dataset; if (k) itens[n][k] = k === 'ok' ? e.target.checked : e.target.value; });
          d.addEventListener('click', (e) => {
            const b = e.target.closest('button'); if (!b) return;
            if (b.dataset.tirar) { itens.splice(+b.dataset.tirar, 1); linhas(d); }
            if (b.dataset.mais !== undefined) { itens.push({ texto: '', ok: false }); linhas(d); $$('[data-k=texto]', d).pop().focus(); }
            if (b.dataset.apagar !== undefined) { d.close(); confirmar('Excluir cartão', `"${x.titulo}" sai da agenda.`, 'Excluir', () => { c.db.agenda = c.db.agenda.filter((y) => y !== x); salvar(); redesenhar(); }); }
          });
          if (ehNovo) setTimeout(() => $('[name=titulo]', d).focus(), 0);
        },
        aoSalvar: (f) => {
          const titulo = f.titulo.value.trim(); if (!titulo) return 'Dê um título ao cartão.';
          if (f.hora.value && !f.data.value) return 'Escolha a data para usar o horário.';
          Object.assign(x, { titulo, data: f.data.value, hora: f.hora.value, coluna: f.coluna.value, responsavel: f.responsavel.value.trim(), etiquetas: lerEt(f), checklist: itens.filter((k) => k.texto.trim()).map((k) => ({ texto: k.texto.trim(), ok: !!k.ok })), obs: f.obs.value.trim(), orcamentoId: f.orc.value, lembretes: guardaLembretes(f, c.db.config.lembretesCartao) });
          if (ehNovo) c.db.agenda.push(x);
          salvar(); redesenhar(); pedirPermissao();
        }
      });
    }
    /** Troca a data da festa em todos os lugares, depois de confirmar. */
    function mudarData(o, nova, feitoDepois = () => {}) {
      const outras = nova ? M.conflitos(c.db.orcamentos, { ...o, data: nova }) : [];
      confirmar('Mudar a data da festa', `A festa de ${o.cliente || o.numero} passa de ${data(o.data) || 'sem data'} para ${data(nova)}. Muda também no orçamento, na ordem de serviço e nos avisos.${outras.length ? ` Atenção: nesse dia já tem ${outras.map((x) => x.cliente || x.numero).join(', ')}.` : ''}${o.saldoAte || o.sinalAte ? ' Os prazos de pagamento não mudam.' : ''}`, 'Mudar data', () => { o.data = nova; feitoDepois(); salvar(); redesenhar(); avisar(`Festa em ${data(nova)}.`); }, false);
    }
    function editarFesta(o, e) {
      janela({
        titulo: `Festa de ${o.cliente || o.numero}`,
        corpo: `<p class="dica" style="margin-bottom:12px">${esc([M.SITUACAO_OS[e.situacao], o.tipo, o.convidados ? `${o.convidados} convidados` : '', c.localTexto(o)].filter(Boolean).join(', '))}</p>
          <div class="grade"><label>Data<input type="date" name="data" value="${esc(o.data)}"></label><label>Início<input type="time" name="hora" value="${esc((o.os || {}).inicio)}"></label>${selCol(e.coluna)}</div>${campoEt(o)}
          <p class="rotulo" style="margin:14px 0 6px">Avisar</p>${htmlLembretes(o.lembretes || c.db.config.lembretesFesta)}${M.vendido(o) ? '' : '<p class="dica" style="margin-top:6px">Os avisos tocam depois que o orçamento for aprovado.</p>'}
          <div class="acoes" style="margin-top:16px"><a class="botao" data-fechar href="#os-${esc(o.id)}">Abrir ordem de serviço</a><a class="botao" data-fechar href="#orcamento-${esc(o.id)}">Abrir orçamento</a></div>`,
        aoMontar: usarEt,
        aoSalvar: (f) => {
          const nova = f.data.value, aplicar = () => {
            if (f.coluna.value !== e.coluna) o.coluna = f.coluna.value;
            o.etiquetas = lerEt(f); o.lembretes = guardaLembretes(f, c.db.config.lembretesFesta); o.os = { status: '', montagem: '', contato: '', equipe: [], obs: '', ...o.os, inicio: f.hora.value };
          };
          if (!nova && o.data) return 'A festa precisa de uma data.';
          if (nova !== (o.data || '')) setTimeout(() => mudarData(o, nova, aplicar), 0); else { aplicar(); salvar(); redesenhar(); }
          pedirPermissao();
        }
      });
    }
    const achar = (k) => M.eventos(c.db).find((e) => chave(e) === k);
    acoes.abrirCartao = ({ chave: k }) => {
      if (arrastou) return;
      const e = achar(k); if (!e) return;
      if (e.tipo === 'cartao') editarCartao(e.item);
      else if (e.tipo === 'festa') editarFesta(e.item, e);
      else janela({
        titulo: e.titulo, corpo: `<div class="grade"><label>Data<input type="date" name="data" value="${esc(e.data)}"></label></div><a class="botao" data-fechar href="#${e.tipo === 'pagar' ? `orcamento-${esc(e.id)}` : 'pedidos'}">${e.tipo === 'pagar' ? 'Abrir orçamento' : 'Abrir pedidos'}</a>`,
        aoSalvar: (f) => { if (!f.data.value) return 'Escolha a data.'; e.item[e.campo] = f.data.value; salvar(); redesenhar(); }
      });
    };
    acoes.novoCartao = ({ dia: d }) => editarCartao(novo({ data: d || '' }), true);
    acoes.tocarDia = ({ dia: d }) => {
      if (arrastou) return;
      const l = M.eventos(c.db).filter((e) => e.data === d);
      if (!l.length) { editarCartao(novo({ data: d }), true); return; }
      const w = janela({ titulo: deIso(d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), corpo: `<div class="pilha">${l.map(cartaz).join('')}</div><p style="margin-top:14px"><button type="button" data-novo>Adicionar neste dia</button></p>` });
      w.addEventListener('click', (e) => { if (e.target.closest('.cartaz')) w.close(); if (e.target.closest('[data-novo]')) { w.close(); editarCartao(novo({ data: d }), true); } });
    };
    acoes.editarColunas = () => {
      const l = c.db.config.colunas.map((k) => ({ ...k }));
      const ver = (d) => { $('#cols', d).innerHTML = l.map((k, n) => `<div class="linha" style="grid-template-columns:1fr auto auto"><input aria-label="Nome da coluna" data-n="${n}" value="${esc(k.nome)}"><button type="button" class="leve" data-sobe="${n}" ${n ? '' : 'disabled'}>Subir</button><button type="button" class="leve" data-tira="${n}" ${l.length < 3 ? 'disabled' : ''}>Tirar</button></div>`).join(''); };
      janela({
        titulo: 'Colunas do quadro', corpo: '<p class="dica" style="margin-bottom:12px">A última coluna é a dos concluídos: cartões nela não geram avisos. Cartões de uma coluna retirada voltam para a primeira.</p><div id="cols"></div><button type="button" data-mais>Adicionar coluna</button>',
        aoMontar: (d) => { ver(d); d.addEventListener('input', (e) => { if (e.target.dataset.n) l[e.target.dataset.n].nome = e.target.value; }); d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const { sobe, tira, mais } = b.dataset; if (sobe) l.splice(+sobe - 1, 0, l.splice(+sobe, 1)[0]); if (tira) l.splice(+tira, 1); if (mais !== undefined) l.splice(l.length - 1, 0, { id: novoId(), nome: 'Nova coluna' }); if (sobe || tira || mais !== undefined) ver(d); }); },
        aoSalvar: () => { if (l.some((k) => !k.nome.trim())) return 'Toda coluna precisa de um nome.'; c.db.config.colunas = l.map((k) => ({ ...k, nome: k.nome.trim() })); salvar(); redesenhar(); }
      });
    };

    /* ---------- arrastar ---------- */
    let arr = null, arrastou = false; // arr: cartão sob o dedo; arrastou: engole o clique que vem depois de soltar
    const alvoEm = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest('[data-solta]'); };
    function comecar() {
      const r = arr.el.getBoundingClientRect(); arr.ativo = true; arrastou = true;
      arr.fantasma = arr.el.cloneNode(true); arr.fantasma.classList.add('fantasma'); arr.fantasma.removeAttribute('data-acao');
      Object.assign(arr.fantasma.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` }); arr.dx = arr.x - r.left; arr.dy = arr.y - r.top;
      document.body.append(arr.fantasma); arr.el.classList.add('saindo'); document.body.classList.add('arrastando');
      if (arr.toque && navigator.vibrate) navigator.vibrate(25);
      arr.rolar = setInterval(() => {
        const q = $('.quadro'), m = 60, vx = arr.x < m ? -14 : arr.x > innerWidth - m ? 14 : 0, vy = arr.y < m ? -14 : arr.y > innerHeight - m ? 14 : 0;
        if (vx && q) q.scrollLeft += vx; if (vy) scrollBy(0, vy); if (vx || vy) mirar();
      }, 16);
    }
    function mirar() {
      Object.assign(arr.fantasma.style, { left: `${arr.x - arr.dx}px`, top: `${arr.y - arr.dy}px` });
      const a = alvoEm(arr.x, arr.y); if (a === arr.alvo) return;
      if (arr.alvo) arr.alvo.classList.remove('alvo'); arr.alvo = a; if (a) a.classList.add('alvo');
    }
    function terminar(soltar) {
      if (!arr) return;
      const { ativo, alvo, el, espera, rolar, fantasma } = arr; clearTimeout(espera); clearInterval(rolar); arr = null;
      if (!ativo) return;
      fantasma.remove(); el.classList.remove('saindo'); document.body.classList.remove('arrastando'); if (alvo) alvo.classList.remove('alvo');
      setTimeout(() => { arrastou = false; }, 60);
      if (soltar && alvo) mover(el.dataset.chave, alvo.dataset.solta);
    }
    function mover(k, destino) {
      const e = achar(k), i = destino.indexOf(':'), para = destino.slice(i + 1); if (!e) return;
      if (destino.startsWith('col:')) { if (e.coluna === para || !e.coluna) return; e.item.coluna = para; }
      else { if (e.data === para) return; if (e.tipo === 'festa') { mudarData(e.item, para); return; } e.item[e.campo || 'data'] = para; }
      salvar(); redesenhar();
      if (destino.startsWith('dia:')) avisar(`${e.titulo}: ${data(para)}.`);
    }
    document.addEventListener('pointerdown', (ev) => {
      const el = ev.target.closest('#agenda [data-chave]'); if (!el || ev.button || arr) return;
      const toque = ev.pointerType !== 'mouse'; arr = { el, id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, toque };
      if (toque) arr.espera = setTimeout(() => arr && !arr.ativo && comecar(), 350); else ev.preventDefault();
    });
    document.addEventListener('pointermove', (ev) => {
      if (!arr || ev.pointerId !== arr.id) return;
      const longe = Math.hypot(ev.clientX - arr.x0, ev.clientY - arr.y0);
      if (!arr.ativo) { if (arr.toque) { if (longe > 10) terminar(false); return; } if (longe < 5) return; comecar(); }
      arr.x = ev.clientX; arr.y = ev.clientY; mirar();
    });
    addEventListener('pointerup', (ev) => { if (arr && ev.pointerId === arr.id) terminar(true); });
    addEventListener('pointercancel', () => terminar(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') terminar(false); });
    document.addEventListener('touchmove', (e) => { if (arr && arr.ativo) e.preventDefault(); }, { passive: false }); // a página não rola com o cartão na mão
    document.addEventListener('contextmenu', (e) => { if (arr && arr.toque) e.preventDefault(); });

    /* ---------- avisos ---------- */
    const podeNotificar = 'Notification' in self && location.protocol === 'https:';
    /** Pede a permissão uma vez, quando a pessoa usa um aviso pela primeira vez. */
    function pedirPermissao() { if (APP && APP.avisosLigados && !APP.avisosLigados()) APP.pedirAvisos(); }
    acoes.ligarAvisos = async () => { if (APP) { APP.pedirAvisos(); return; } if (await Notification.requestPermission() !== 'granted') avisar('O navegador bloqueou. Libere as notificações deste site nas configurações.'); redesenhar(); };
    window.avisosMudaram = () => { if (location.hash === '#agenda') redesenhar(); agendar(true); };
    function htmlAvisos() {
      const desligado = APP ? APP.avisosLigados && !APP.avisosLigados() : podeNotificar && Notification.permission !== 'granted';
      return desligado ? `<p class="alerta">Os avisos estão desligados ${APP ? 'neste celular' : 'neste navegador'}. <button data-acao="ligarAvisos">Ligar avisos</button></p>` : '';
    }
    let ultimaLista = '', timer = null;
    /** Manda ao Android os próximos avisos; ele toca mesmo com o aplicativo fechado e sem internet. */
    function agendar(ja) {
      if (!APP || !APP.agendar) return;
      clearTimeout(timer);
      timer = setTimeout(() => { const t = JSON.stringify(M.avisos(c.db, Date.now() - 60000).slice(0, 200)); if (t !== ultimaLista) { APP.agendar(t); ultimaLista = t; } }, ja ? 0 : 800);
    }
    if (!APP) {
      let antes = Date.now();
      setInterval(() => {
        if (!c.db || !c.db.config) return;
        const agora = Date.now(), l = M.avisos(c.db, antes).filter((a) => a.t <= agora); antes = agora;
        for (const a of l.slice(0, 5)) {
          avisar(`${a.titulo}. ${a.texto}`);
          if (podeNotificar && Notification.permission === 'granted') { try { const n = new Notification(a.titulo, { body: a.texto, tag: `${a.tela}${a.t}` }); n.onclick = () => { focus(); location.hash = `#${a.tela}`; n.close(); }; } catch (e) { /* o recado na tela já apareceu */ } }
        }
      }, 20000);
    }
    const secaoAvisos = () => {
      const k = c.db.config;
      return `<section class="cartao"><h2>Avisos da agenda</h2><p class="dica">${APP ? 'O celular avisa mesmo com o aplicativo fechado e sem internet.' : 'No computador os avisos aparecem com a página aberta. No aplicativo do celular eles tocam sempre.'} Cada cartão e cada festa podem ter avisos próprios.</p>${htmlAvisos()}
        <p class="rotulo" style="margin-bottom:6px">Antes de cada festa</p><div data-padrao="lembretesFesta">${htmlLembretes(k.lembretesFesta, 'lf')}</div><p class="rotulo" style="margin:14px 0 6px">Antes de cada cartão com data</p><div data-padrao="lembretesCartao">${htmlLembretes(k.lembretesCartao, 'lc')}</div>
        <label style="margin-top:14px;max-width:260px">Hora dos avisos sem horário marcado<input type="time" data-campo="horaAviso" value="${esc(k.horaAviso)}"></label></section>`;
    };
    document.addEventListener('change', (e) => { const b = e.target.closest('[data-padrao]'); if (!b) return; c.db.config[b.dataset.padrao] = lerLembretes(b, e.target.name); salvar(); });
    entradas.horaAviso = (el) => { if (el.value) { c.db.config.horaAviso = el.value; salvar(); } };
    return { agendar, secaoAvisos };
  }
})(self);
