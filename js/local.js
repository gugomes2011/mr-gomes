/*
 * Endereço, coordenadas e links de mapa. Sem tela; usado também pelo robô do GitHub.
 * endereço = { rua, numero, compl, bairro, cidade, uf, cep, ref, link, lat, lng, aprox }
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Local = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
  const CAMPOS = ['rua', 'numero', 'compl', 'bairro', 'cidade', 'uf', 'cep', 'ref'];
  const vazio = () => ({ rua: '', numero: '', compl: '', bairro: '', cidade: '', uf: '', cep: '', ref: '', link: '', lat: null, lng: null });
  const temPonto = (e) => !!e && Number.isFinite(e.lat) && Number.isFinite(e.lng) && (e.lat !== 0 || e.lng !== 0);

  /** Rua, número - bairro, cidade - UF */
  function texto(e) {
    if (!e) return '';
    const rua = [e.rua, e.numero].filter(Boolean).join(', ') + (e.rua && e.compl ? `, ${e.compl}` : '');
    const cidade = [e.cidade, e.uf].filter(Boolean).join(' - ');
    return [[rua, e.bairro].filter(Boolean).join(' - '), cidade].filter(Boolean).join(', ');
  }

  const HOSTS = /^(maps\.app\.goo\.gl|goo\.gl|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+|(www\.|ul\.)?waze\.com)$/i;
  const CURTO = /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i;
  const dentro = (la, lo) => Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180;
  /** Acha um link de mapa num texto e tira dele o ponto e o endereço, quando existem. null = sem link de mapa. */
  function lerLink(bruto) {
    for (const u of String(bruto || '').match(/https?:\/\/[^\s<>"']+/gi) || []) {
      const link = u.replace(/^http:/i, 'https:').replace(/[).,;!]+$/, ''); let url;
      try { url = new URL(link); } catch (e) { continue; }
      if (!HOSTS.test(url.hostname) || (/google\.|^goo\.gl/i.test(url.hostname) && !/^maps\./i.test(url.hostname) && !url.pathname.startsWith('/maps'))) continue;
      let t = link; try { t = decodeURIComponent(link.replace(/\+/g, ' ')); } catch (e) { /* endereço com % solto */ }
      const r = { link, curto: CURTO.test(link), lat: null, lng: null, texto: '', vivo: /locationsharing|\/maps\/rt|\/live\//i.test(t) }, N = '(-?\\d{1,3}\\.\\d+)';
      const m = new RegExp(`!3d${N}!4d${N}`).exec(t) || new RegExp(`[?&](?:q|query|ll|sll|destination|daddr|center)=(?:loc:)?\\s*${N}\\s*,\\s*${N}`).exec(t) || new RegExp(`/(?:search|place|dir)/+${N}\\s*,\\s*${N}`).exec(t) || new RegExp(`/@${N},${N}`).exec(t);
      if (m && dentro(+m[1], +m[2])) { r.lat = +m[1]; r.lng = +m[2]; }
      const q = url.searchParams.get('q') || url.searchParams.get('query') || url.searchParams.get('destination') || url.searchParams.get('daddr') || '';
      const lugar = /\/maps\/place\/([^/@]+)/.exec(t);
      const nome = (lugar ? lugar[1] : q).trim();
      if (nome && !/^(loc:)?-?\d+\.\d+\s*,/.test(nome) && !/°/.test(nome)) r.texto = nome;
      return r;
    }
    return null;
  }

  /** Lê "Buffet X, R. das Flores, 120 - Centro, Campinas - SP, 13010-000". Devolve só o que reconheceu. */
  function lerEndereco(t) {
    const e = {}; let s = String(t || '').replace(/,?\s*(Brasil|Brazil)\s*$/i, '').trim();
    const cep = /\b(\d{5})-?(\d{3})\b/.exec(s); if (cep) { e.cep = `${cep[1]}-${cep[2]}`; s = s.replace(cep[0], ''); }
    s = s.replace(/[\s,–-]+$/, '');
    const uf = /\s*[-–,/]\s*([A-Z]{2})$/.exec(s); if (uf && UFS.includes(uf[1])) { e.uf = uf[1]; s = s.slice(0, uf.index); }
    const partes = s.split(',').map((x) => x.trim()).filter(Boolean);
    const RUA = /^(r\.?|rua|av\.?|avenida|al\.?|alameda|rod\.?|rodovia|estr\.?|estrada|tv\.?|travessa|p[çc]a?\.?|pra[çc]a|largo|via|viela|ch[áa]cara|s[íi]tio)\s/i;
    const i = partes.findIndex((x) => RUA.test(x));
    if (i < 0) { if (e.uf && partes.length) e.cidade = partes[partes.length - 1]; return e; }
    if (i > 0) e.nome = partes.slice(0, i).join(', ');
    const resto = partes.slice(i); e.rua = resto.shift();
    if (resto.length > 0 && (e.uf || resto.length > 1)) e.cidade = resto.pop();
    const meio = resto.join(', '), n = /^(\d+[\w/]*|s\/?n)\b\s*(?:[-–,]\s*)?(.*)$/i.exec(meio);
    if (n) { e.numero = n[1]; if (n[2]) e.bairro = n[2]; } else if (meio) e.bairro = meio;
    const junto = /^(.*?)\s+[-–]\s+(.*)$/.exec(e.rua); if (junto && !e.bairro) { e.rua = junto[1]; e.bairro = junto[2]; }
    return e;
  }

  /** Metros entre dois pontos. */
  function distancia(a, b) {
    const g = Math.PI / 180, x = (b.lng - a.lng) * g * Math.cos((a.lat + b.lat) / 2 * g), y = (b.lat - a.lat) * g;
    return Math.round(Math.hypot(x, y) * 6371000);
  }
  const ponto = (e) => `${+e.lat.toFixed(6)},${+e.lng.toFixed(6)}`;
  /** Rotas para o GPS. Com ponto usa o ponto; sem ele, o link do cliente ou o endereço escrito. */
  function rotas(e) {
    if (!e) return null;
    const t = texto(e), escrito = !!(e.rua && e.cidade);
    if (temPonto(e) && !(e.aprox && escrito && e.numero)) return { google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ponto(e))}`, waze: `https://waze.com/ul?ll=${encodeURIComponent(ponto(e))}&navigate=yes`, mapa: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ponto(e))}` };
    if (e.link) return { google: e.link, waze: escrito ? `https://waze.com/ul?q=${encodeURIComponent(t)}&navigate=yes` : '', mapa: e.link };
    if (escrito) return { google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(t)}`, waze: `https://waze.com/ul?q=${encodeURIComponent(t)}&navigate=yes`, mapa: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t)}` };
    return null;
  }

  /* ---------- consultas na internet, sempre a pedido da pessoa ---------- */
  const pegar = async (f, u) => { const r = await f(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
  /** Endereço escrito → ponto (OpenStreetMap). Sem o número no mapa, cai na rua e marca como aproximado. */
  async function coordenadas(e, f) {
    const base = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&countrycodes=br', cidade = `&city=${encodeURIComponent(e.cidade)}${e.uf ? `&state=${encodeURIComponent(e.uf)}` : ''}`;
    const rua = expandir(e.rua);
    for (const [q, exato] of [[`${base}&street=${encodeURIComponent(`${e.numero || ''} ${rua}`.trim())}${cidade}`, true], [`${base}&q=${encodeURIComponent([rua, e.bairro, e.cidade, e.uf].filter(Boolean).join(', '))}`, false]]) {
      const x = (await pegar(f, q))[0];
      if (x) return { lat: +x.lat, lng: +x.lon, aprox: !(exato && x.address && x.address.house_number) };
      await new Promise((r) => setTimeout(r, 1100)); // regra do serviço: uma consulta por segundo
    }
    return null;
  }
  const expandir = (r) => String(r || '').replace(/^r\.?\s/i, 'Rua ').replace(/^av\.?\s/i, 'Avenida ').replace(/^al\.?\s/i, 'Alameda ').replace(/^rod\.?\s/i, 'Rodovia ').replace(/^estr\.?\s/i, 'Estrada ').replace(/^tv\.?\s/i, 'Travessa ');
  const SIGLA = { 'Acre': 'AC', 'Alagoas': 'AL', 'Amapá': 'AP', 'Amazonas': 'AM', 'Bahia': 'BA', 'Ceará': 'CE', 'Distrito Federal': 'DF', 'Espírito Santo': 'ES', 'Goiás': 'GO', 'Maranhão': 'MA', 'Mato Grosso': 'MT', 'Mato Grosso do Sul': 'MS', 'Minas Gerais': 'MG', 'Pará': 'PA', 'Paraíba': 'PB', 'Paraná': 'PR', 'Pernambuco': 'PE', 'Piauí': 'PI', 'Rio de Janeiro': 'RJ', 'Rio Grande do Norte': 'RN', 'Rio Grande do Sul': 'RS', 'Rondônia': 'RO', 'Roraima': 'RR', 'Santa Catarina': 'SC', 'São Paulo': 'SP', 'Sergipe': 'SE', 'Tocantins': 'TO' };
  /** Ponto → endereço sugerido. O número costuma faltar ou vir errado, por isso é só sugestão. */
  async function enderecoDe(e, f) {
    const x = await pegar(f, `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${e.lat}&lon=${e.lng}`), a = x.address || {};
    return { rua: a.road || '', numero: a.house_number || '', bairro: a.suburb || a.neighbourhood || a.city_district || '', cidade: a.city || a.town || a.village || a.municipality || '', uf: SIGLA[a.state] || '', cep: a.postcode || '' };
  }
  async function porCep(cep, f) {
    const n = String(cep || '').replace(/\D/g, ''); if (n.length !== 8) return null;
    const x = await pegar(f, `https://viacep.com.br/ws/${n}/json/`);
    return x.erro ? null : { rua: x.logradouro || '', bairro: x.bairro || '', cidade: x.localidade || '', uf: x.uf || '', cep: x.cep || '' };
  }
  /** Um CEP qualquer da cidade, para os mercados mostrarem os preços da região. */
  async function cepDaCidade(cidade, uf, f) {
    for (const t of ['centro', 'rua', 'avenida']) {
      const l = await pegar(f, `https://viacep.com.br/ws/${uf}/${encodeURIComponent(cidade)}/${t}/json/`);
      if (Array.isArray(l) && l.length) return { cep: l[0].cep.replace(/\D/g, ''), cidade: l[0].localidade, uf: l[0].uf };
    }
    return null;
  }
  return { UFS, CAMPOS, vazio, temPonto, texto, lerLink, lerEndereco, distancia, ponto, rotas, coordenadas, enderecoDe, porCep, cepDaCidade };
});
