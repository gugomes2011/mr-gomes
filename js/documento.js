/*
 * Documento do orçamento: um modelo de blocos com duas saídas (tela e PDF).
 * O PDF é escrito aqui mesmo, sem biblioteca externa, para funcionar sem internet.
 *
 * Blocos: secao{texto} dados{pares} lista{itens:[{titulo,texto,foto}]} texto{texto}
 *         tabela{colunas:[{nome,larg,dir}], linhas:[[...]|{grupo}]} soma{pares} total{rotulo,valor}
 *         assinaturas{nomes:[..]}
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Documento = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const esc = (s) => String(s === undefined || s === null ? '' : s)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Tamanho das fotos do dono, cortadas por recortarFoto (gestao.js). As imagens 3D são 4:3 também, em outro tamanho.
  const FOTO = { w: 400, h: 300 };
  const ehFoto = (f) => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f || '');

  /** Largura e altura escritas no próprio JPEG. */
  function tamanhoJpeg(b) {
    for (let i = 2; i < b.length - 9;) {
      const m = b.charCodeAt(i + 1), n = b.charCodeAt(i + 2) * 256 + b.charCodeAt(i + 3);
      if (m >= 0xc0 && m <= 0xc3) return { h: b.charCodeAt(i + 5) * 256 + b.charCodeAt(i + 6), w: b.charCodeAt(i + 7) * 256 + b.charCodeAt(i + 8) };
      i += 2 + n;
    }
    return FOTO;
  }

  /* ---------- tela ---------- */

  function html(doc) {
    const e = doc.empresa;
    const marca = e.logo
      ? `<img src="${esc(e.logo)}" alt="${e.logoComNome ? '' : esc(e.nome)}">${e.logoComNome ? `<div><strong>${esc(e.nome)}</strong><span>${esc(e.slogan)}</span></div>` : ''}`
      : `<strong>${esc(e.nome)}</strong><span>${esc(e.slogan)}</span>`;
    const bloco = (b) => {
      switch (b.t) {
        case 'secao': return `<h3>${esc(b.texto)}</h3>`;
        case 'dados': return `<dl>${b.pares.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
        case 'lista': return `<ul>${b.itens.map((i) => `<li${ehFoto(i.foto) ? ' class="com-foto"' : ''}>${ehFoto(i.foto) ? `<img src="${esc(i.foto)}" alt="">` : ''}<b>${esc(i.titulo)}</b>${i.texto ? `<span>${esc(i.texto)}</span>` : ''}</li>`).join('')}</ul>`;
        case 'assinaturas': return `<div class="assinaturas">${b.nomes.map((n) => `<span>${esc(n)}</span>`).join('')}</div>`;
        case 'texto': return `<p>${esc(b.texto).replace(/\n/g, '<br>')}</p>`;
        case 'soma': return `<table class="soma">${b.pares.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`;
        case 'total': return `<div class="total"><span>${esc(b.rotulo)}</span><b>${esc(b.valor)}</b></div>`;
        case 'tabela': return `<div class="rola"><table><thead><tr>${b.colunas.map((c) => `<th${c.dir ? ' class="dir"' : ''}>${esc(c.nome)}</th>`).join('')}</tr></thead><tbody>${
          b.linhas.map((l) => (l.grupo
            ? `<tr class="grupo"><td colspan="${b.colunas.length}">${esc(l.grupo)}</td></tr>`
            : `<tr>${l.map((v, i) => `<td${b.colunas[i].dir ? ' class="dir"' : ''}>${esc(v)}</td>`).join('')}</tr>`)).join('')}</tbody></table></div>`;
        default: return '';
      }
    };
    return `<article class="papel"><header>${marca}</header><div class="corpo">
      <h2>${esc(doc.titulo)}</h2><p class="sub">${esc(doc.subtitulo)}</p>
      ${doc.blocos.map(bloco).join('')}</div>${doc.rodape ? `<footer>${esc(doc.rodape)}</footer>` : ''}</article>`;
  }

  /* ---------- PDF ---------- */

  const NORMAL = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const NEGRITO = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const CP1252 = { '–': 150, '—': 151, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '…': 133, '€': 128, '™': 153 };

  /** Converte para os caracteres da fonte padrão do PDF; o que não existe nela (emoji) sai. */
  function limpar(s) {
    let r = '';
    for (const c of String(s === undefined || s === null ? '' : s).normalize('NFC')) {
      const n = c.codePointAt(0);
      if (CP1252[c]) r += String.fromCharCode(CP1252[c]);
      else if ((n >= 32 && n < 127) || (n >= 160 && n < 256)) r += c;
      else if (/\s/.test(c)) r += ' ';
    }
    return r;
  }
  function largura(limpo, tam, negrito) {
    const t = negrito ? NEGRITO : NORMAL;
    let s = 0;
    for (const c of limpo) {
      let n = c.charCodeAt(0);
      if (n >= 192) n = c.normalize('NFD').charCodeAt(0);
      s += n >= 32 && n < 127 ? t[n - 32] : 556;
    }
    return s * tam / 1000;
  }
  function quebrar(texto, tam, negrito, max) {
    const linhas = [];
    for (const par of String(texto === undefined || texto === null ? '' : texto).split('\n')) {
      let atual = '';
      for (let palavra of limpar(par).split(' ')) {
        const teste = atual ? atual + ' ' + palavra : palavra;
        if (largura(teste, tam, negrito) <= max) { atual = teste; continue; }
        if (atual) linhas.push(atual);
        while (largura(palavra, tam, negrito) > max && palavra.length > 1) {
          let n = palavra.length - 1;
          while (n > 1 && largura(palavra.slice(0, n), tam, negrito) > max) n--;
          linhas.push(palavra.slice(0, n)); palavra = palavra.slice(n);
        }
        atual = palavra;
      }
      linhas.push(atual);
    }
    return linhas;
  }
  const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  function clara(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return (r * 299 + g * 587 + b * 114) / 1000 > 150;
  }

  /** logo opcional: { dados: string binária JPEG, w, h }. Devolve string binária. */
  function pdf(doc, logo) {
    const L = 595.28, A = 841.89, M = 44, UTIL = L - 2 * M, FIM = A - 54;
    const COR = doc.empresa.cor, DEST = doc.empresa.destaque;
    const TINTA = '#1d2521', CINZA = '#5f5a54', FIO = '#ddd7ce', FUNDO = '#f5f2ed';
    const paginas = [], imagens = logo ? [logo] : [], porFoto = new Map();
    const nomeFoto = (f) => {
      if (!porFoto.has(f)) { const dados = atob(f.split(',')[1]); imagens.push({ dados, ...tamanhoJpeg(dados) }); porFoto.set(f, `Im${imagens.length}`); }
      return porFoto.get(f);
    };
    let ops, y;

    const ret = (x, topo, w, h, cor) => ops.push(`${rgb(cor)} rg ${x.toFixed(2)} ${(A - topo - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    const txt = (limpo, x, base, tam, o = {}) => {
      if (o.dir) x -= largura(limpo, tam, o.b);
      ops.push(`BT /${o.fonte || (o.b ? 'F2' : 'F1')} ${tam} Tf ${rgb(o.cor || TINTA)} rg ${x.toFixed(2)} ${(A - base).toFixed(2)} Td (${limpo.replace(/([\\()])/g, '\\$1')}) Tj ET`);
    };
    const nova = () => {
      ops = []; paginas.push(ops);
      if (paginas.length === 1) {
        ret(0, 0, L, 92, COR); ret(0, 92, L, 4, DEST);
        const claro = clara(COR) ? TINTA : '#ffffff';
        if (logo) {
          const comNome = doc.empresa.logoComNome, alto = comNome ? 84 : 64;
          const k = Math.min(240 / logo.w, alto / logo.h);
          ops.push(`q ${(logo.w * k).toFixed(2)} 0 0 ${(logo.h * k).toFixed(2)} ${M} ${(A - 14 - 32 - logo.h * k / 2).toFixed(2)} cm /Im1 Do Q`);
          if (comNome) {
            const x = M + logo.w * k + 14;
            txt(limpar(doc.empresa.nome), x, 48, 23, { fonte: 'F3', cor: claro });
            txt(limpar(doc.empresa.slogan), x, 67, 10, { cor: claro });
          }
        } else {
          txt(limpar(doc.empresa.nome), M, 48, 25, { fonte: 'F3', cor: claro });
          txt(limpar(doc.empresa.slogan), M, 68, 10, { cor: claro });
        }
        y = 134;
      } else { ret(0, 0, L, 8, COR); y = 44; }
    };
    const cabe = (h) => { if (y + h > FIM) { nova(); return false; } return true; };

    nova();
    for (const l of quebrar(doc.titulo, 19, true, UTIL)) { txt(l, M, y, 19, { b: true }); y += 23; }
    txt(limpar(doc.subtitulo), M, y - 5, 9.5, { cor: CINZA }); y += 16;

    for (const b of doc.blocos) {
      if (b.t === 'secao') {
        cabe(62); y += 12;
        txt(limpar(b.texto), M, y, 12.5, { b: true, cor: clara(COR) ? TINTA : COR });
        y += 14;
      } else if (b.t === 'dados') {
        const col = UTIL / 2;
        for (let i = 0; i < b.pares.length; i += 2) {
          const cels = b.pares.slice(i, i + 2).map(([k, v]) => [limpar(k), quebrar(v, 10.5, false, col - 14)]);
          const h = 16 + Math.max(...cels.map((c) => c[1].length)) * 13;
          cabe(h + 4);
          cels.forEach(([k, ls], j) => {
            txt(k, M + j * col, y + 5, 8.5, { cor: CINZA });
            ls.forEach((l, n) => txt(l, M + j * col, y + 18 + n * 13, 10.5));
          });
          y += h + 5;
        }
      } else if (b.t === 'lista') {
        for (const i of b.itens) {
          const foto = ehFoto(i.foto), dx = foto ? 86 : 0;
          const ls = i.texto ? quebrar(i.texto, 9.5, false, UTIL - dx) : [];
          const h = Math.max(17 + ls.length * 12, foto ? 62 : 0);
          cabe(h + 1);
          if (foto) ops.push(`q 72 0 0 54 ${M} ${(A - y - 52).toFixed(2)} cm /${nomeFoto(i.foto)} Do Q`);
          const topo = foto ? y + 14 : y;
          txt(limpar(i.titulo), M + dx, topo + 6, 10.5, { b: true });
          ls.forEach((l, n) => txt(l, M + dx, topo + 18 + n * 12, 9.5, { cor: CINZA }));
          y += h;
        }
      } else if (b.t === 'texto') {
        for (const l of quebrar(b.texto, 9.5, false, UTIL)) { cabe(13); txt(l, M, y + 6, 9.5); y += 13; }
        y += 4;
      } else if (b.t === 'assinaturas') {
        cabe(80); y += 52;
        const w = (UTIL - 30) / 2;
        b.nomes.forEach((n, i) => {
          const x = M + i * (w + 30);
          ret(x, y, w, 0.8, TINTA);
          quebrar(n, 9.5, false, w).forEach((l, k) => txt(l, x, y + 14 + k * 12, 9.5));
        });
        y += 34;
      } else if (b.t === 'tabela') {
        const xs = []; let x = M;
        for (const c of b.colunas) { xs.push(x); x += c.larg * UTIL; }
        const celula = (l, i, base, tam, o) => {
          const c = b.colunas[i];
          txt(l, c.dir ? xs[i] + c.larg * UTIL - 6 : xs[i] + 6, base, tam, { ...o, dir: c.dir });
        };
        const cab = () => {
          ret(M, y - 4, UTIL, 19, COR);
          b.colunas.forEach((c, i) => celula(limpar(c.nome), i, y + 9, 9, { b: true, cor: clara(COR) ? TINTA : '#ffffff' }));
          y += 19;
        };
        cabe(60); cab();
        for (const l of b.linhas) {
          if (l.grupo) {
            if (!cabe(42)) cab();
            ret(M, y - 4, UTIL, 17, FUNDO);
            txt(limpar(l.grupo), M + 6, y + 8, 9, { b: true }); y += 18;
            continue;
          }
          const cels = l.map((v, i) => quebrar(v, 9.5, false, b.colunas[i].larg * UTIL - 12));
          const h = Math.max(...cels.map((c) => c.length)) * 12 + 6;
          if (!cabe(h)) cab();
          cels.forEach((ls, i) => ls.forEach((t, n) => celula(t, i, y + 8 + n * 12, 9.5, {})));
          y += h;
          ret(M, y - 4, UTIL, 0.6, FIO);
        }
        y += 8;
      } else if (b.t === 'soma') {
        for (const [k, v] of b.pares) {
          cabe(17);
          txt(limpar(k), M + 6, y + 8, 10); txt(limpar(v), L - M - 6, y + 8, 10, { dir: true });
          y += 17; ret(M, y - 4, UTIL, 0.6, FIO);
        }
        y += 4;
      } else if (b.t === 'total') {
        cabe(48); y += 4;
        const claro = clara(COR) ? TINTA : '#ffffff';
        ret(M, y, UTIL, 38, COR); ret(M, y, 5, 38, DEST);
        txt(limpar(b.rotulo), M + 18, y + 24, 12, { b: true, cor: claro });
        txt(limpar(b.valor), L - M - 14, y + 25, 17, { b: true, dir: true, cor: claro });
        y += 50;
      }
    }

    paginas.forEach((p, i) => {
      ops = p;
      ret(M, A - 40, UTIL, 0.6, FIO);
      txt(limpar(doc.rodape || doc.empresa.nome), M, A - 26, 8.5, { cor: CINZA });
      txt(`${i + 1}/${paginas.length}`, L - M, A - 26, 8.5, { cor: CINZA, dir: true });
    });

    const objs = [];
    const add = (s) => objs.push(s);
    const nPag = paginas.length, primeira = 6 + imagens.length;
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add(`<< /Type /Pages /Count ${nPag} /Kids [${paginas.map((_, i) => `${primeira + i * 2} 0 R`).join(' ')}] >>`);
    for (const f of ['Helvetica', 'Helvetica-Bold', 'Times-Bold']) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
    for (const g of imagens) add(`<< /Type /XObject /Subtype /Image /Width ${g.w} /Height ${g.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${g.dados.length} >>\nstream\n${g.dados}\nendstream`);
    paginas.forEach((p, i) => {
      const s = p.join('\n');
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${A}] /Contents ${primeira + i * 2 + 1} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>${imagens.length ? ` /XObject << ${imagens.map((_, k) => `/Im${k + 1} ${6 + k} 0 R`).join(' ')} >>` : ''} >> >>`);
      add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
    });
    let saida = '%PDF-1.4\n';
    const pos = objs.map((o, i) => { const p = saida.length; saida += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
    const xref = saida.length;
    saida += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}`;
    return saida + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  }

  return { esc, html, pdf, clara, ehFoto, tamanhoJpeg, FOTO };
});
