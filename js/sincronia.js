/*
 * Celular e computador com os mesmos dados: telas da sincronização pelo GitHub e acesso à internet.
 * A junção dos dados fica em github.js. A chave fica só neste aparelho, fora da cópia de segurança.
 */
(function (raiz) {
  'use strict';
  raiz.Sincronia = { instalar };

  function instalar(c) {
    const { $, esc, data, hoje, avisar, janela, confirmar, acoes, entradas, redesenhar, APP } = c;
    const CHAVE = 'mr-gomes-sincronia', REPO = 'gugomes2011/mr-gomes-dados';
    const lerInterno = () => { try { return JSON.parse((APP && APP.lerInterno ? APP.lerInterno() : localStorage.getItem(CHAVE)) || 'null'); } catch (e) { return null; } };
    const guardarInterno = (x) => { const t = x ? JSON.stringify(x) : ''; try { if (APP && APP.guardarInterno) APP.guardarInterno(t); else if (t) localStorage.setItem(CHAVE, t); else localStorage.removeItem(CHAVE); } catch (e) { avisar('Não foi possível guardar a sincronização neste aparelho.'); } };

    /* ---------- internet ---------- */
    const esperando = new Map(); let seq = 0;
    window.aoBuscar = (id, status, corpo, destino) => { const f = esperando.get(id); if (f) { esperando.delete(id); f({ status, corpo, destino }); } };
    /** No aplicativo quem busca é o Android, porque os mercados não respondem a páginas. */
    const nativo = (url) => new Promise((ok) => { const id = ++seq; esperando.set(id, ok); APP.buscar(id, url); setTimeout(() => window.aoBuscar(id, 0, '', ''), 25000); });
    async function rede(url) {
      if (!APP || !APP.buscar) return fetch(url, { referrerPolicy: 'strict-origin' });
      const r = await nativo(url); if (!r.status) throw new Error('rede'); return { ok: r.status > 199 && r.status < 300, status: r.status, json: async () => JSON.parse(r.corpo) };
    }
    async function buscarJson(url) { const r = await nativo(url); let json = null; try { json = JSON.parse(r.corpo); } catch (e) { /* resposta que não é JSON conta como falha */ } return { status: r.status, json }; }
    /** Descobre para onde vai um link curto do Maps. '' = ainda não se sabe. */
    async function abrirLink(link) {
      if (APP && APP.buscar) {
        let u = link;
        for (let i = 0; i < 6; i++) { const r = await nativo(u); if (!r.status) { avisar('Sem internet para abrir o link. Ele já serve para o GPS.'); return ''; } if (!r.destino) break; u = r.destino; const l = Local.lerLink(u); if (l && !l.curto && (l.lat !== null || l.texto)) break; }
        return u === link ? '' : u;
      }
      if (links[link]) return links[link];
      if (sinc) { try { await pedirRobo({ links: [link] }); avisar('Link guardado. O endereço aparece em cerca de um minuto.'); setTimeout(() => sinc && sinc.agora(), 60000); } catch (e) { /* o link continua valendo */ } }
      return '';
    }

    /* ---------- sincronização ---------- */
    let sinc = null, estado = lerInterno(), conflitos = [], links = {}, status = '';
    const TEXTO = { salvo: 'Sincronizado', salvando: 'Sincronizando…', offline: 'Sem internet: salvo neste aparelho', falha: 'GitHub fora do ar: salvo neste aparelho', conflito: 'Escolher versão', chave: 'Chave do GitHub recusada' };
    function mostrarStatus(s) {
      status = s; const el = $('#nuvem'); if (!el) return; el.dataset.tipo = s === 'chave' || s === 'conflito' ? 'erro' : s;
      el.innerHTML = s === 'conflito' ? `<button data-acao="verConflitos">${TEXTO[s]}</button>` : s === 'chave' ? `<a href="#ajustes">${TEXTO[s]}</a>` : TEXTO[s] || '';
      const x = $('#sinc-estado'); if (x) x.textContent = textoEstado();
    }
    const textoEstado = () => `${TEXTO[status] || 'Conectando…'}.${sinc && sinc.ultimo ? ` Última troca às ${new Date(sinc.ultimo).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : ''}`;
    const aparelho = () => (APP ? 'Celular' : 'Computador');
    function ligar(primeira) {
      if (!estado || !estado.token) return;
      if (sinc) sinc.desligar();
      sinc = GitHub.ligar({
        api: GitHub.cliente({ token: estado.token, repo: estado.repo }), pegar: () => c.db, memoria: estado.mem, primeira, aparelho: aparelho(),
        guardar: (m) => { estado.mem = m; guardarInterno(estado); }, aoStatus: mostrarStatus,
        aoReceber: () => { c.gravarLocal(); c.chegouMudanca(); },
        aoArquivo: (n, j) => { if (n === 'precos.json') c.C.chegaram(j); else { links = j; c.O.chegaramLinks(j); } },
        aoConflito: (l) => { const antes = conflitos.length; conflitos = l; if (l.length > antes) avisar('O mesmo registro mudou nos dois aparelhos. Toque em "Escolher versão".'); },
        aoRenumerar: (t) => { c.gravarLocal(); t.forEach(([a, b, nome]) => avisar(`O orçamento ${a} de ${nome || 'cliente sem nome'} passou a ser ${b}: o outro aparelho já tinha usado o número.`)); }
      });
    }
    for (const ev of ['focus', 'online']) addEventListener(ev, () => sinc && sinc.acordar());
    document.addEventListener('visibilitychange', () => { if (sinc) { if (document.hidden) sinc.agora(); else sinc.acordar(); } });
    const NOMES = { orcamentos: 'Orçamento', clientes: 'Cliente', produtos: 'Produto', drinks: 'Drink', pedidos: 'Pedido', agenda: 'Cartão', pacotes: 'Pacote', referencias: 'Referência', geral: 'Ajustes' };
    const CAMPOS = { cliente: 'cliente', data: 'data', convidados: 'convidados', horas: 'horas', status: 'situação', cardapio: 'drinks', itens: 'materiais e preços', maoDeObra: 'mão de obra', lucro: 'lucro', nome: 'nome', telefone: 'telefone', precoMaximo: 'preço', estoque: 'estoque', titulo: 'título', obs: 'observações', local: 'local', end: 'endereço', pagamentos: 'pagamentos', checklist: 'checklist', compras: 'compras', os: 'ordem de serviço', coluna: 'coluna', hora: 'horário', receita: 'receita' };
    const curto = (v) => (v === undefined || v === null || v === '' ? 'vazio' : typeof v === 'object' ? (Array.isArray(v) ? `${v.length} ${v.length === 1 ? 'item' : 'itens'}` : 'alterado') : /^\d{4}-\d\d-\d\d$/.test(v) ? data(v) : String(v).slice(0, 60));
    acoes.verConflitos = () => {
      const x = conflitos[0]; if (!x) return;
      const L = x.local, R = x.remoto, dif = [...new Set([...Object.keys(L), ...Object.keys(R)])].filter((k) => JSON.stringify(L[k]) !== JSON.stringify(R[k])), nome = L.cliente || L.nome || L.titulo || L.numero || '';
      const lado = (o) => `<ul>${dif.slice(0, 8).map((k) => `<li>${esc(CAMPOS[k] || k)}: <b>${esc(curto(o[k]))}</b></li>`).join('')}${o.cardapio && o.itens ? `<li>total: <b>${c.moeda(Motor.resumo(o).total)}</b></li>` : ''}</ul>`;
      const w = janela({
        titulo: `${NOMES[x.caminho.split('/')[0]] || 'Registro'}${nome ? `: ${nome}` : ''}`,
        corpo: `<p class="dica" style="margin-bottom:12px">Mudou nos dois aparelhos antes de sincronizar. Qual versão vale? A outra continua no histórico do GitHub ou neste aviso até você escolher.${conflitos.length > 1 ? ` Faltam ${conflitos.length}.` : ''}</p>
          <div class="versoes"><div><h3>Deste aparelho</h3>${lado(L)}<button type="button" class="principal" data-lado="1">Usar esta</button></div><div><h3>Do outro aparelho</h3>${lado(R)}<button type="button" class="principal" data-lado="0">Usar esta</button></div></div>`
      });
      w.addEventListener('click', async (e) => { const b = e.target.closest('[data-lado]'); if (!b) return; w.close(); conflitos.shift(); await sinc.resolver(x, b.dataset.lado === '1'); c.gravarLocal(); c.chegouMudanca(); if (conflitos.length) acoes.verConflitos(); });
    };

    /* ---------- conexão ---------- */
    const ERROS = { offline: 'Sem internet. Tente de novo quando a conexão voltar.', chave: 'O GitHub não aceitou essa chave. Confira se copiou inteira e se ela não venceu.', ausente: 'A chave não enxerga esse repositório. Confira o nome e se ele foi escolhido na criação da chave.', permissao: 'A chave só consegue ler. Crie outra com "Contents: Read and write".', publico: 'Este repositório é público. Seus dados só podem ir para um repositório privado.', limite: 'Muitas consultas seguidas. Espere alguns minutos.' };
    acoes.conectar = async (d, b) => {
      const token = $('#gh-chave').value.trim(), repo = $('#gh-repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
      if (!token) { avisar('Cole a chave do GitHub.'); return; }
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { avisar('O repositório deve ser usuário/nome.'); return; }
      b.disabled = true; b.textContent = 'Conferindo…';
      const api = GitHub.cliente({ token, repo });
      try {
        await api.conferir(); const tem = (await api.listar('dados')).has('dados.json');
        const seguir = (primeira) => {
          if (primeira === 'trazer') copiaAntes();
          estado = { token, repo, mem: null }; guardarInterno(estado); ligar(primeira); redesenhar(); avisar('Conectado. Os dados passam a ser os mesmos nos seus aparelhos.');
        };
        const db = c.db, vazio = !db.orcamentos.length && !db.pedidos.length && !db.clientes.length && !db.agenda.length;
        if (!tem) seguir(''); else if (vazio) seguir('trazer'); else escolherPrimeira(seguir);
      } catch (e) { avisar(ERROS[e.tipo] || 'O GitHub não respondeu. Tente de novo em instantes.'); }
      if (b.isConnected) { b.disabled = false; b.textContent = 'Conectar'; }
    };
    /** Guarda o que estava neste aparelho antes de trocar pelos dados do GitHub. */
    function copiaAntes() { try { if (APP) APP.guardarDanificado(JSON.stringify(c.db)); else localStorage.setItem('mr-gomes-antes-da-sincronia', JSON.stringify({ ...c.db, mercado: null })); } catch (e) { /* sem espaço: segue */ } }
    function escolherPrimeira(seguir) {
      const op = (v, t, x, s) => `<label class="oferta marcar"><input type="radio" name="modo" value="${v}" ${s ? 'checked' : ''}><span><b>${t}</b><small>${x}</small></span></label>`;
      janela({
        titulo: 'Os dois lados já têm dados', botao: 'Continuar',
        corpo: op('juntar', 'Juntar os dois', 'Fica tudo. Se o mesmo registro existir nos dois, vale o deste aparelho.', 1) + op('trazer', 'Usar o que está no GitHub', `Os ${c.db.orcamentos.length} orçamentos deste aparelho são trocados pelos de lá.`) + op('enviar', 'Usar o deste aparelho', 'O que está no GitHub é trocado. A versão antiga continua no histórico de lá.'),
        aoSalvar: (f) => { const v = f.modo.value; seguir(v); }
      });
    }
    acoes.sincAgora = async () => { await sinc.agora(); };
    acoes.desconectar = () => confirmar('Desconectar este aparelho', 'Os dados continuam aqui e no GitHub, mas param de trocar. A chave é apagada deste aparelho.', 'Desconectar', () => { sinc.desligar(); sinc = null; estado = null; conflitos = []; guardarInterno(null); const el = $('#nuvem'); el.textContent = ''; el.dataset.tipo = ''; redesenhar(); });
    const secao = () => (c.NUVEM ? '' : sinc ? `<section class="cartao"><h2>Celular e computador com os mesmos dados</h2><p id="sinc-estado">${esc(textoEstado())}</p><p class="dica" style="margin:4px 0 14px">Guardados no repositório privado ${esc(estado.repo)}. Troca ao abrir, ao salvar e a cada minuto. Sem internet, este aparelho continua funcionando e envia depois.</p>
        <div class="acoes"><button class="principal" data-acao="sincAgora">Sincronizar agora</button><a class="botao" target="_blank" rel="noopener" href="https://github.com/${esc(estado.repo)}/commits/main/dados/dados.json">Ver histórico</a><button class="leve perigo" data-acao="desconectar">Desconectar</button></div></section>`
      : `<section class="cartao"><h2>Celular e computador com os mesmos dados</h2><p class="dica">Os dados vão para o seu repositório privado no GitHub. Faça uma vez em cada aparelho.</p>
        <ol class="passos"><li>Abra a <a target="_blank" rel="noopener" href="https://github.com/settings/personal-access-tokens/new?name=Mr+Gomes&amp;expires_in=none&amp;contents=write">criação de chave no GitHub</a> e entre na sua conta.</li><li>Em "Repository access", marque "Only select repositories" e escolha <b>${REPO.split('/')[1]}</b>.</li><li>Em "Permissions", confira se "Contents" está em "Read and write".</li><li>Toque em "Generate token", copie a chave e cole aqui. Use a mesma nos dois aparelhos.</li></ol>
        <div class="grade"><label>Chave do GitHub<input type="password" id="gh-chave" autocomplete="off" placeholder="github_pat_…"></label><label>Repositório privado<input id="gh-repo" value="${REPO}" autocomplete="off" autocapitalize="off"></label></div><p class="dica" style="margin:8px 0 14px">A chave fica só neste aparelho e não entra na cópia de segurança. Nunca use a senha da sua conta.</p><button class="principal" data-acao="conectar">Conectar</button></section>`);

    /* ---------- robô ---------- */
    async function pedirRobo(x) { await sinc.agora(); await sinc.gravarArquivo('pedidos/atualizar.json', { em: Date.now(), ...x }, `${aparelho()}: pedido ao robô`); }
    const publicarPrecos = (n) => { if (sinc) sinc.gravarArquivo('dados/precos.json', n, `${aparelho()}: preços de mercado`).catch(() => {}); };
    return { ligar, secao, rede, buscarJson, abrirLink, pedirRobo, publicarPrecos, ligada: () => !!sinc && status !== 'chave', sujar: () => { if (sinc) sinc.sujar(); }, agora: () => sinc && sinc.agora() };
  }
})(self);
