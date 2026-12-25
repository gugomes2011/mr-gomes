/*
 * Catálogo de drinks, bebidas e frutas acrescentado ao cadastro inicial.
 *
 * Receitas: "IBA" = receita oficial da International Bartenders Association
 * (iba-world.com, dezembro de 2026). As demais são versões usuais, conferidas em
 * sites de receitas quando disponíveis, e valem como ponto de partida.
 * Suco fresco vira peso de fruta: 1 ml de limão = 2,5 g; laranja e abacaxi = 2 g.
 * Clara de ovo, opcional nas receitas, ficou de fora.
 *
 * Preços: ofertas encontradas em dezembro de 2026 (Super Muffato, Savegnago, Covabra,
 * Prezunic, Bistek e lojas de bebidas), já convertidas para o tamanho da embalagem.
 * Vale a "média alta": a média das ofertas iguais ou acima da mediana.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Catalogo = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const F = '*frutas*';

  function mediaAlta(precos) {
    const p = precos.slice().sort((a, b) => a - b), m = p.length >> 1;
    const mediana = p.length % 2 ? p[m] : (p[m - 1] + p[m]) / 2;
    const alta = p.filter((x) => x >= mediana);
    return Math.round(alta.reduce((s, x) => s + x, 0) / alta.length * 10) / 10;
  }

  // Produtos que já existiam: só mudam enquanto o preço ainda for estimativa do sistema.
  const ATUALIZAR = {
    cachaca: { precos: [16.17, 17.41, 21.9, 27.39] },
    vodka: { marca: 'Smirnoff', precos: [35, 39.04, 47.9, 49.9, 54.99] },
    saque: { precos: [25.9, 37.9, 48.9] },
    rum: { marca: 'Montilla', porEmbalagem: 1000, precos: [49.9, 49.99, 55.6] },
    gin: { marca: 'Gordon\'s', precos: [87.99, 89.9, 102.9] },
    tonica: { precos: [2.64, 2.8, 2.99, 2.99, 3.09, 3.15, 3.69] },
    agua_gas: { precos: [3.09, 3.4, 3.99, 4.59, 4.6, 4.69, 4.79, 4.89, 4.9] },
    limao: { precos: [3.35, 6.5, 9.86, 10.9] },
    morango: { precos: [45.28, 47.96, 59.4] },
    maracuja: { precos: [26.9, 32.9, 33.99, 40.44] },
    acucar: { precos: [3.35, 3.45, 3.49, 3.9, 3.9, 3.99, 3.99, 4.11] },
    xarope: { precos: [41.9, 74.1, 79.9, 85.1] },
    gelo: { precos: [10, 14.9, 15.9, 19.99, 22.5] },
    canudo: { precos: [9.77, 17] }
  };

  // id, nome, marca, categoria, unidade, quantidade por embalagem, base, preços, extra
  // Preço único (número) = não achei oferta; é estimativa e fica "a confirmar".
  const PRODUTOS = [
    ['campari', 'Campari', '', 'alcoolicas', 'garrafa', 748, 'ml', [41.1, 49.9, 49.9, 50.9]],
    ['aperol', 'Aperol', '', 'alcoolicas', 'garrafa', 750, 'ml', [49.9, 49.9, 51.4, 61.7, 67.93, 71.99]],
    ['vermute_rosso', 'Vermute rosso', 'Martini', 'alcoolicas', 'garrafa', 750, 'ml', [42.4, 44.9, 57.67, 72.1]],
    ['vermute_seco', 'Vermute seco', 'Martini', 'alcoolicas', 'garrafa', 750, 'ml', 56],
    ['espumante', 'Espumante brut ou prosecco', 'Salton', 'alcoolicas', 'garrafa', 750, 'ml', [31.92, 33.89, 34.99, 36.9, 38.01, 38.01, 39.9, 39.99, 41.1]],
    ['vinho_tinto', 'Vinho tinto', '', 'alcoolicas', 'garrafa', 750, 'ml', [13, 15.4, 15.4, 16.38, 17.41, 17.9, 17.9, 18.9, 19.9, 19.9]],
    ['vinho_branco', 'Vinho branco seco', '', 'alcoolicas', 'garrafa', 750, 'ml', [16.38, 17.41, 17.9, 19.9, 19.9, 20.5, 23.1, 25.59]],
    ['tequila', 'Tequila', 'José Cuervo', 'alcoolicas', 'garrafa', 750, 'ml', [174.9, 175.99, 189.9, 189.9, 193.9]],
    ['bourbon', 'Whiskey americano (bourbon)', '', 'alcoolicas', 'garrafa', 1000, 'ml', [71.93, 99.99, 119.9, 129.9, 133.8]],
    ['whisky', 'Whisky escocês', 'Red Label', 'alcoolicas', 'garrafa', 1000, 'ml', [89.9, 92.6, 92.6]],
    ['conhaque', 'Conhaque', 'Domecq', 'alcoolicas', 'garrafa', 1000, 'ml', [56.64]],
    ['pisco', 'Pisco', 'Capel', 'alcoolicas', 'garrafa', 750, 'ml', [95.9, 109.9, 141.4, 149.9]],
    ['triple_sec', 'Licor de laranja (triple sec)', 'Stock', 'alcoolicas', 'garrafa', 720, 'ml', [40.99, 51.49, 53.9, 59.9, 69.9, 74.99]],
    ['curacau_blue', 'Curaçau blue', 'Stock', 'alcoolicas', 'garrafa', 720, 'ml', [52.38, 61.9, 77.2]],
    ['licor_pessego', 'Licor de pêssego', 'Stock', 'alcoolicas', 'garrafa', 720, 'ml', [45.9, 49.9, 53.9, 57, 67.9, 72.9]],
    ['licor_cafe', 'Licor de café', 'Kahlúa', 'alcoolicas', 'garrafa', 750, 'ml', [127.89, 129, 138.96, 149.99, 152.8, 168.95, 169.57]],
    ['licor_creme', 'Licor de creme irlandês', 'Baileys', 'alcoolicas', 'garrafa', 750, 'ml', [159.6, 199.9, 221.9, 241.99]],
    ['amaretto', 'Amaretto', 'Disaronno', 'alcoolicas', 'garrafa', 700, 'ml', [115.9, 161.41]],
    ['cassis', 'Licor de cassis', 'Stock', 'alcoolicas', 'garrafa', 720, 'ml', [61.9, 67.9]],
    ['licor_cacau', 'Licor de cacau', 'Stock', 'alcoolicas', 'garrafa', 720, 'ml', [61.9, 67.9]],
    ['licor_menta', 'Licor de menta', 'Stock', 'alcoolicas', 'garrafa', 720, 'ml', [61.9, 77.2]],
    ['licor_43', 'Licor 43', '', 'alcoolicas', 'garrafa', 700, 'ml', [199.9, 205.9, 205.9, 208.99, 226.9]],
    ['jager', 'Jägermeister', '', 'alcoolicas', 'garrafa', 700, 'ml', [138.9, 144.1, 149.9, 179.9]],
    ['cynar', 'Cynar', '', 'alcoolicas', 'garrafa', 900, 'ml', [41.17, 41.9, 43.3, 46.9]],
    ['angostura', 'Bitter aromático', 'Angostura', 'alcoolicas', 'garrafa', 200, 'ml', [111.9, 135.8, 189.9, 219.9]],
    ['cerveja', 'Cerveja long neck', 'Corona', 'alcoolicas', 'garrafa', 330, 'ml', [6.59, 6.79, 7.1, 7.99]],
    ['cola', 'Refrigerante de cola', 'Coca-Cola', 'nao_alcoolicas', 'garrafa', 2000, 'ml', [9.99, 9.99, 10.3, 10.49, 10.49]],
    ['refri_limao', 'Refrigerante de limão', 'Sprite', 'nao_alcoolicas', 'garrafa', 2000, 'ml', [7.19, 7.69, 8.01, 8.79, 8.79]],
    ['refri_citrus', 'Refrigerante citrus', 'Schweppes', 'nao_alcoolicas', 'lata', 350, 'ml', [3.29, 3.29, 3.51, 3.79, 4.26, 4.73]],
    ['ginger_ale', 'Ginger ale', 'Schweppes', 'nao_alcoolicas', 'lata', 220, 'ml', [2.98, 3.29]],
    ['ginger_beer', 'Refrigerante de gengibre (ginger beer)', 'St. Pierre', 'nao_alcoolicas', 'lata', 270, 'ml', [4.85]],
    ['energetico', 'Energético', 'Red Bull', 'nao_alcoolicas', 'lata', 250, 'ml', [7.99, 7.99, 8.2, 8.2]],
    ['suco_cranberry', 'Suco de cranberry', 'Juxx', 'nao_alcoolicas', 'caixa', 1000, 'ml', [17.99, 33]],
    ['suco_tomate', 'Suco de tomate', '', 'nao_alcoolicas', 'garrafa', 1000, 'ml', [24.95, 25.95, 32.99]],
    ['suco_pessego', 'Néctar de pêssego', 'Del Valle', 'nao_alcoolicas', 'caixa', 1000, 'ml', [7.99, 8.99, 9.3, 9.3, 13.45]],
    ['cafe', 'Café em pó', '', 'nao_alcoolicas', 'pacote', 500, 'g', [16.98, 18.5, 18.9, 18.95, 18.98]],
    ['leite_coco', 'Leite de coco', '', 'nao_alcoolicas', 'garrafa', 500, 'ml', [4.79, 12.09, 13.99, 15.99]],
    ['creme_leite', 'Creme de leite', '', 'nao_alcoolicas', 'caixa', 200, 'g', [2.79, 3.1, 3.1, 3.3, 3.99, 3.99, 4.09]],
    ['leite_condensado', 'Leite condensado', '', 'nao_alcoolicas', 'caixa', 395, 'g', [4.99, 5.1, 5.7, 5.88, 6.15, 6.2, 6.48]],
    ['abacaxi', 'Abacaxi', '', 'frutas', 'un', 1500, 'g', [8.9, 9.9, 9.99, 12.35, 18.53], { porcao: 130 }],
    ['laranja', 'Laranja', '', 'frutas', 'kg', 1000, 'g', [2.15, 2.35, 4, 4.3, 4.97, 4.99, 6.78, 7.91], { porcao: 100, passo: 0.5 }],
    ['limao_siciliano', 'Limão siciliano', '', 'frutas', 'kg', 1000, 'g', [11.9, 12.95, 14.73, 18.55], { porcao: 96, passo: 0.5 }],
    ['kiwi', 'Kiwi', '', 'frutas', 'kg', 1000, 'g', [21.6, 27.45, 27.8, 32.99, 34.9, 34.9], { porcao: 90, passo: 0.5 }],
    ['manga', 'Manga', '', 'frutas', 'kg', 1000, 'g', [5.98, 7.99, 8.37, 9.25, 9.27, 9.89, 9.99, 11.3], { porcao: 120, passo: 0.5 }],
    ['uva', 'Uva sem semente', '', 'frutas', 'kg', 1000, 'g', [16.74, 22.4, 22.48, 24.75], { porcao: 80, passo: 0.5 }],
    ['melancia', 'Melancia', '', 'frutas', 'kg', 1000, 'g', [2.99, 3.49, 4.59, 5.99, 6.48, 7.25], { porcao: 150, passo: 0.5 }],
    ['frutas_vermelhas', 'Frutas vermelhas congeladas', '', 'frutas', 'pacote', 400, 'g', [34.9], { porcao: 50 }],
    ['groselha', 'Xarope de groselha (grenadine)', '', 'acucar', 'garrafa', 1000, 'ml', [11.35, 12.99, 13.9, 14.29, 14.95]],
    ['mel', 'Mel', '', 'acucar', 'pote', 500, 'g', [39.5, 49.5, 49.9]],
    ['manjericao', 'Manjericão', '', 'decoracao', 'maço', 40, 'folha', 4],
    ['alecrim', 'Alecrim fresco', '', 'decoracao', 'maço', 20, 'un', [5.99]],
    ['gengibre', 'Gengibre', '', 'decoracao', 'kg', 1000, 'g', [10.2, 19.97], { passo: 0.1 }],
    ['pepino', 'Pepino', '', 'decoracao', 'kg', 1000, 'g', [6.16, 7.8, 9.98, 10.87, 10.9, 15.98], { passo: 0.5 }],
    ['azeitona', 'Azeitona verde', '', 'decoracao', 'pacote', 30, 'un', [5.9, 6.19]],
    ['cereja', 'Cereja em calda', '', 'decoracao', 'pote', 15, 'un', [12.35, 12.99, 15.2]],
    ['sal', 'Sal', '', 'outros', 'pacote', 1000, 'g', [2.99, 3.39, 3.49, 4.49, 4.99]],
    ['molho_ingles', 'Molho inglês', '', 'outros', 'garrafa', 150, 'ml', [4.99, 5.6, 6.09, 7.15, 7.2, 7.2]],
    ['pimenta', 'Molho de pimenta', 'Tabasco', 'outros', 'garrafa', 60, 'ml', [19.95, 23.6, 28.39]]
  ];

  const lim = (ml) => ['limao', ml * 2.5], sic = (ml) => ['limao_siciliano', ml * 2.5];
  const lar = (ml) => ['laranja', ml * 2], aba = (ml) => ['abacaxi', ml * 2];
  const calda = (ml) => ['acucar', ml * 0.7];
  const G1 = ['gelo', 120], G2 = ['gelo', 180], GB = ['gelo', 100];
  const RODELA = ['laranja', 20];

  // id, nome, descrição, grupo, copo, canudo, receita por dose, fonte
  const DRINKS = [
    ['caipirissima', 'Caipiríssima', 'Rum, fruta fresca, açúcar e gelo', 'caipi', 'baixo', 1, [['rum', 60], [F, 1], ['acucar', 12], G1]],
    ['caipivinho', 'Caipirinha de vinho', 'Vinho tinto, fruta fresca, açúcar e gelo', 'caipi', 'baixo', 1, [['vinho_tinto', 100], [F, 1], ['acucar', 12], G1]],
    ['batida_coco', 'Batida de coco', 'Cachaça, leite de coco e leite condensado', 'caipi', 'baixo', 1, [['cachaca', 50], ['leite_coco', 50], ['leite_condensado', 50], G1]],
    ['batida_maracuja', 'Batida de maracujá', 'Cachaça, maracujá e leite condensado', 'caipi', 'baixo', 1, [['cachaca', 50], ['maracuja', 100], ['leite_condensado', 40], G1]],
    ['batida_morango', 'Batida de morango', 'Vodka, morango e leite condensado', 'caipi', 'baixo', 1, [['vodka', 50], ['morango', 0.25], ['leite_condensado', 40], G1]],
    ['bombeirinho', 'Bombeirinho', 'Cachaça, groselha e limão', 'caipi', 'shot', 0, [['cachaca', 30], ['groselha', 10], lim(10), ['gelo', 40]]],
    ['rabo_de_galo', 'Rabo de galo', 'Cachaça, vermute rosso e Cynar', 'caipi', 'baixo', 0, [['cachaca', 60], ['vermute_rosso', 20], ['cynar', 15], G1, RODELA], 'IBA'],

    ['moscow_mule', 'Moscow mule', 'Vodka, ginger beer e limão', 'refrescantes', 'caneca', 1, [['vodka', 45], ['ginger_beer', 120], lim(10), G2], 'IBA'],
    ['aperol_tonica', 'Aperol tônica', 'Aperol, água tônica e laranja', 'refrescantes', 'balao', 1, [['aperol', 50], ['tonica', 120], RODELA, G2]],
    ['campari_tonica', 'Campari tônica', 'Campari, água tônica e laranja', 'refrescantes', 'balao', 1, [['campari', 50], ['tonica', 120], RODELA, G2]],
    ['gin_frutas', 'Gin tônica com frutas vermelhas', 'Gin, água tônica, frutas vermelhas e alecrim', 'refrescantes', 'balao', 1, [['gin', 50], ['tonica', 150], ['frutas_vermelhas', 30], ['alecrim', 1], G2]],
    ['gin_siciliano', 'Gin tônica siciliano', 'Gin, água tônica, limão siciliano e alecrim', 'refrescantes', 'balao', 1, [['gin', 50], ['tonica', 150], ['limao_siciliano', 25], ['alecrim', 1], G2]],
    ['gin_pepino', 'Gin tônica com pepino', 'Gin, água tônica, pepino e hortelã', 'refrescantes', 'balao', 1, [['gin', 50], ['tonica', 150], ['pepino', 30], ['hortela', 4], G2]],
    ['gin_tropical', 'Gin tropical', 'Gin, energético e fruta fresca', 'refrescantes', 'balao', 1, [['gin', 50], ['energetico', 125], [F, 0.5], G2]],
    ['sex_on_the_beach', 'Sex on the beach', 'Vodka, licor de pêssego, laranja e cranberry', 'refrescantes', 'longo', 1, [['vodka', 40], ['licor_pessego', 20], lar(40), ['suco_cranberry', 40], G2], 'IBA'],
    ['tequila_sunrise', 'Tequila sunrise', 'Tequila, laranja e grenadine', 'refrescantes', 'longo', 1, [['tequila', 45], lar(90), ['groselha', 15], G2], 'IBA'],
    ['lagoa_azul', 'Lagoa azul', 'Vodka, curaçau blue, limão e refrigerante de limão', 'refrescantes', 'longo', 1, [['vodka', 40], ['curacau_blue', 30], lim(15), ['refri_limao', 100], G2]],
    ['cuba_libre', 'Cuba libre', 'Rum, cola e limão', 'refrescantes', 'longo', 1, [['rum', 50], ['cola', 120], lim(10), G2], 'IBA'],
    ['hi_fi', 'Hi-fi (screwdriver)', 'Vodka e suco de laranja', 'refrescantes', 'longo', 1, [['vodka', 50], lar(100), G2]],
    ['paloma', 'Paloma', 'Tequila, refrigerante citrus, limão e sal', 'refrescantes', 'longo', 1, [['tequila', 50], ['refri_citrus', 100], lim(5), ['sal', 1], G2], 'IBA, com refrigerante citrus no lugar do de toranja'],
    ['long_island', 'Long Island iced tea', 'Vodka, tequila, rum, gin, triple sec, limão e cola', 'refrescantes', 'longo', 1, [['vodka', 15], ['tequila', 15], ['rum', 15], ['gin', 15], ['triple_sec', 15], sic(25), calda(30), ['cola', 60], G2], 'IBA'],
    ['pina_colada', 'Piña colada', 'Rum, coco e abacaxi', 'refrescantes', 'longo', 1, [['rum', 50], ['leite_coco', 30], aba(50), ['acucar', 10], G2], 'IBA, com leite de coco e açúcar no lugar do creme de coco'],
    ['dark_stormy', 'Dark ’n’ stormy', 'Rum e ginger beer', 'refrescantes', 'longo', 1, [['rum', 60], ['ginger_beer', 100], lim(5), G2], 'IBA'],
    ['tom_collins', 'Tom Collins', 'Gin, limão siciliano, açúcar e água com gás', 'refrescantes', 'longo', 1, [['gin', 45], sic(30), calda(15), ['agua_gas', 60], G2], 'IBA (John Collins)'],
    ['gin_fizz', 'Gin fizz', 'Gin, limão siciliano, açúcar e água com gás', 'refrescantes', 'longo', 0, [['gin', 45], sic(30), calda(10), ['agua_gas', 40], GB], 'IBA'],
    ['sea_breeze', 'Sea breeze', 'Vodka, cranberry e laranja', 'refrescantes', 'longo', 1, [['vodka', 40], ['suco_cranberry', 120], lar(30), G2], 'IBA, com laranja no lugar da toranja'],
    ['whisky_cola', 'Whiskey com cola', 'Whiskey americano e cola', 'refrescantes', 'longo', 1, [['bourbon', 50], ['cola', 150], G2]],
    ['whisky_energetico', 'Whisky com energético', 'Whisky e energético', 'refrescantes', 'longo', 1, [['whisky', 50], ['energetico', 125], G2]],
    ['vodka_energetico', 'Vodka com energético', 'Vodka e energético', 'refrescantes', 'longo', 1, [['vodka', 50], ['energetico', 125], G2]],
    ['horses_neck', 'Horse’s neck', 'Conhaque e ginger ale', 'refrescantes', 'longo', 1, [['conhaque', 40], ['ginger_ale', 120], ['angostura', 0.8], G2], 'IBA'],
    ['garibaldi', 'Garibaldi', 'Campari e suco de laranja', 'refrescantes', 'longo', 1, [['campari', 45], lar(120), G2], 'IBA'],
    ['bloody_mary', 'Bloody Mary', 'Vodka, tomate, limão e temperos', 'refrescantes', 'longo', 1, [['vodka', 45], ['suco_tomate', 90], sic(15), ['molho_ingles', 1.6], ['pimenta', 0.5], ['sal', 1], G1], 'IBA'],
    ['michelada', 'Michelada', 'Cerveja, limão, sal e pimenta', 'refrescantes', 'longo', 0, [['cerveja', 330], lim(20), ['sal', 2], ['molho_ingles', 1.6], ['pimenta', 0.5], G1]],

    ['negroni', 'Negroni', 'Gin, Campari e vermute rosso', 'classicos', 'baixo', 0, [['gin', 30], ['campari', 30], ['vermute_rosso', 30], RODELA, G1], 'IBA'],
    ['boulevardier', 'Boulevardier', 'Bourbon, Campari e vermute rosso', 'classicos', 'martini', 0, [['bourbon', 45], ['campari', 30], ['vermute_rosso', 30], RODELA, GB], 'IBA'],
    ['americano', 'Americano', 'Campari, vermute rosso e água com gás', 'classicos', 'baixo', 0, [['campari', 30], ['vermute_rosso', 30], ['agua_gas', 40], RODELA, G1], 'IBA'],
    ['old_fashioned', 'Old fashioned', 'Bourbon, açúcar e bitter', 'classicos', 'baixo', 0, [['bourbon', 45], ['acucar', 4], ['angostura', 2.4], RODELA, G1], 'IBA'],
    ['manhattan', 'Manhattan', 'Whiskey, vermute rosso e bitter', 'classicos', 'martini', 0, [['bourbon', 50], ['vermute_rosso', 20], ['angostura', 0.8], ['cereja', 1], GB], 'IBA'],
    ['dry_martini', 'Dry martini', 'Gin, vermute seco e azeitona', 'classicos', 'martini', 0, [['gin', 60], ['vermute_seco', 10], ['azeitona', 1], GB], 'IBA'],
    ['mint_julep', 'Mint julep', 'Bourbon, hortelã e açúcar', 'classicos', 'baixo', 1, [['bourbon', 60], ['hortela', 12], ['acucar', 4], G2], 'IBA'],
    ['godfather', 'Godfather', 'Whisky e amaretto', 'classicos', 'baixo', 0, [['whisky', 45], ['amaretto', 22], G1]],
    ['black_russian', 'Black Russian', 'Vodka e licor de café', 'classicos', 'baixo', 0, [['vodka', 50], ['licor_cafe', 20], G1], 'IBA'],
    ['french_connection', 'French connection', 'Conhaque e amaretto', 'classicos', 'baixo', 0, [['conhaque', 35], ['amaretto', 35], G1], 'IBA'],

    ['margarita', 'Margarita', 'Tequila, triple sec, limão e borda de sal', 'citricos', 'martini', 0, [['tequila', 50], ['triple_sec', 20], lim(15), ['sal', 2], GB], 'IBA'],
    ['blue_margarita', 'Blue margarita', 'Tequila, curaçau blue, limão e sal', 'citricos', 'martini', 0, [['tequila', 45], ['curacau_blue', 30], lim(30), ['sal', 2], GB]],
    ['cosmopolitan', 'Cosmopolitan', 'Vodka, triple sec, cranberry e limão', 'citricos', 'martini', 0, [['vodka', 40], ['triple_sec', 15], lim(15), ['suco_cranberry', 30], GB], 'IBA'],
    ['daiquiri', 'Daiquiri', 'Rum, limão e açúcar', 'citricos', 'martini', 0, [['rum', 60], lim(20), ['acucar', 8], GB], 'IBA'],
    ['daiquiri_morango', 'Daiquiri de morango', 'Rum, morango, limão e açúcar', 'citricos', 'martini', 0, [['rum', 50], ['morango', 0.24], lim(20), ['acucar', 12], G1]],
    ['whiskey_sour', 'Whiskey sour', 'Bourbon, limão siciliano e açúcar', 'citricos', 'baixo', 0, [['bourbon', 45], sic(25), calda(20), G1], 'IBA'],
    ['new_york_sour', 'New York sour', 'Bourbon, limão siciliano, açúcar e vinho tinto', 'citricos', 'baixo', 0, [['bourbon', 60], sic(30), calda(22.5), ['vinho_tinto', 15], G1], 'IBA'],
    ['penicillin', 'Penicillin', 'Whisky, limão siciliano, mel e gengibre', 'citricos', 'baixo', 0, [['whisky', 67.5], sic(22.5), ['mel', 15], ['gengibre', 8], G1], 'IBA, sem o whisky defumado'],
    ['fitzgerald', 'Fitzgerald', 'Gin, limão siciliano, açúcar e bitter', 'citricos', 'baixo', 0, [['gin', 50], sic(25), calda(15), ['angostura', 1.6], G1]],
    ['amaretto_sour', 'Amaretto sour', 'Amaretto, limão siciliano e açúcar', 'citricos', 'baixo', 0, [['amaretto', 45], sic(25), calda(10), ['cereja', 1], G1]],
    ['pisco_sour', 'Pisco sour', 'Pisco, limão e açúcar', 'citricos', 'martini', 0, [['pisco', 60], lim(30), calda(20), ['angostura', 0.8], GB], 'IBA'],
    ['basil_smash', 'Gin basil smash', 'Gin, manjericão, limão siciliano e açúcar', 'citricos', 'baixo', 0, [['gin', 60], sic(22.5), calda(22.5), ['manjericao', 10], G1], 'IBA'],
    ['bramble', 'Bramble', 'Gin, limão siciliano, açúcar e licor de cassis', 'citricos', 'baixo', 0, [['gin', 50], sic(25), calda(12.5), ['cassis', 15], G1], 'IBA, com cassis no lugar do licor de amora'],
    ['white_lady', 'White lady', 'Gin, triple sec e limão siciliano', 'citricos', 'martini', 0, [['gin', 40], ['triple_sec', 30], sic(20), GB], 'IBA'],
    ['sidecar', 'Sidecar', 'Conhaque, triple sec e limão siciliano', 'citricos', 'martini', 0, [['conhaque', 50], ['triple_sec', 20], sic(20), GB], 'IBA'],
    ['lemon_drop', 'Lemon drop', 'Vodka, triple sec e limão siciliano', 'citricos', 'martini', 0, [['vodka', 30], ['triple_sec', 20], sic(15), ['acucar', 4], GB], 'IBA'],

    ['aperol_spritz', 'Aperol spritz', 'Aperol, prosecco, água com gás e laranja', 'espumantes', 'vinho', 1, [['aperol', 60], ['espumante', 90], ['agua_gas', 30], RODELA, G2], 'IBA'],
    ['campari_spritz', 'Campari spritz', 'Campari, prosecco, água com gás e laranja', 'espumantes', 'vinho', 1, [['campari', 60], ['espumante', 90], ['agua_gas', 30], RODELA, G2], 'IBA (variação do spritz)'],
    ['sbagliato', 'Negroni sbagliato', 'Campari, vermute rosso e espumante', 'espumantes', 'baixo', 0, [['campari', 30], ['vermute_rosso', 30], ['espumante', 30], RODELA, G1]],
    ['mimosa', 'Mimosa', 'Espumante e suco de laranja', 'espumantes', 'flute', 0, [['espumante', 75], lar(75)], 'IBA'],
    ['bellini', 'Bellini', 'Espumante e pêssego', 'espumantes', 'flute', 0, [['espumante', 100], ['suco_pessego', 50]], 'IBA, com néctar no lugar do purê'],
    ['kir_royal', 'Kir royal', 'Espumante e licor de cassis', 'espumantes', 'flute', 0, [['espumante', 90], ['cassis', 10]], 'IBA (variação do kir)'],
    ['french_75', 'French 75', 'Gin, espumante, limão siciliano e açúcar', 'espumantes', 'flute', 0, [['gin', 30], ['espumante', 60], sic(15), calda(15), ['gelo', 80]], 'IBA'],
    ['clericot', 'Clericot', 'Vinho branco, refrigerante de limão e frutas', 'espumantes', 'vinho', 1, [['vinho_branco', 120], ['refri_limao', 50], [F, 0.7], G1]],
    ['sangria', 'Sangria', 'Vinho tinto, laranja e frutas', 'espumantes', 'vinho', 1, [['vinho_tinto', 120], lar(40), [F, 0.4], ['acucar', 10], G1]],

    ['espresso_martini', 'Espresso martini', 'Vodka, licor de café e café', 'cremosos', 'martini', 0, [['vodka', 50], ['licor_cafe', 30], calda(10), ['cafe', 8], GB], 'IBA'],
    ['white_russian', 'White Russian', 'Vodka, licor de café e creme', 'cremosos', 'baixo', 0, [['vodka', 50], ['licor_cafe', 20], ['creme_leite', 30], G1]],
    ['alexander', 'Alexander', 'Conhaque, licor de cacau e creme', 'cremosos', 'martini', 0, [['conhaque', 30], ['licor_cacau', 30], ['creme_leite', 30], GB], 'IBA'],
    ['grasshopper', 'Grasshopper', 'Licor de menta, licor de cacau e creme', 'cremosos', 'martini', 0, [['licor_menta', 20], ['licor_cacau', 20], ['creme_leite', 20], GB], 'IBA'],
    ['espanhola', 'Espanhola', 'Vinho tinto, abacaxi e leite condensado', 'cremosos', 'longo', 1, [['vinho_tinto', 100], ['abacaxi', 150], ['leite_condensado', 40], G1]],
    ['carajillo', 'Carajillo', 'Licor 43 e café', 'cremosos', 'baixo', 0, [['licor_43', 50], ['cafe', 8], G1]],
    ['irish_coffee', 'Irish coffee', 'Whisky, café quente, açúcar e creme', 'cremosos', 'caneca', 0, [['whisky', 50], ['cafe', 12], ['creme_leite', 50], ['acucar', 4]], 'IBA, com o whisky do cadastro'],

    ['b52', 'B-52', 'Licor de café, creme irlandês e triple sec', 'shots', 'shot', 0, [['licor_cafe', 15], ['licor_creme', 15], ['triple_sec', 15]]],
    ['shot_tequila', 'Shot de tequila', 'Tequila, sal e limão', 'shots', 'shot', 0, [['tequila', 45], ['limao', 15], ['sal', 1]]],
    ['kamikaze', 'Kamikaze', 'Vodka, triple sec e limão', 'shots', 'shot', 0, [['vodka', 20], ['triple_sec', 20], lim(20), ['gelo', 60]]],
    ['jager_bomb', 'Jäger bomb', 'Jägermeister e energético', 'shots', 'baixo', 0, [['jager', 40], ['energetico', 125]]],

    ['mojito_sem', 'Mojito sem álcool', 'Limão, hortelã, açúcar e água com gás', 'sem_alcool', 'longo', 1, [['limao', 40], ['hortela', 8], ['acucar', 12], ['agua_gas', 140], G2]],
    ['colada_sem', 'Piña colada sem álcool', 'Abacaxi, leite de coco e leite condensado', 'sem_alcool', 'longo', 1, [aba(100), ['leite_coco', 40], ['leite_condensado', 25], G2]],
    ['soda_italiana', 'Soda italiana', 'Xarope de frutas e água com gás', 'sem_alcool', 'longo', 1, [['xarope', 30], ['agua_gas', 200], G2]],
    ['shirley_temple', 'Shirley Temple', 'Ginger ale, grenadine, limão e cereja', 'sem_alcool', 'longo', 1, [['ginger_ale', 150], ['groselha', 15], lim(10), ['cereja', 1], G2]],
    ['limonada_suica', 'Limonada suíça', 'Limão, leite condensado e gelo', 'sem_alcool', 'longo', 1, [['limao', 60], ['leite_condensado', 35], ['acucar', 8], G2]]
  ];

  // Grupo, copo e fonte dos drinks que já estavam no cadastro.
  const EXISTENTES = {
    caipirinha: ['caipi', 'baixo'], caipirosca: ['caipi', 'baixo'], saque: ['caipi', 'baixo'],
    mojito: ['refrescantes', 'longo'], gin_tonica: ['refrescantes', 'balao'], sem_alcool: ['sem_alcool', 'longo']
  };

  /** Acrescenta o que falta no cadastro, sem mexer em nada que o dono já tenha mudado. */
  function aplicar(db, logo) {
    const nomes = (l) => new Set(l.map((x) => x.nome.toLowerCase()));
    for (const p of db.produtos) {
      const a = ATUALIZAR[p.id];
      if (!a || !p.estimado) continue;
      p.precoMaximo = mediaAlta(a.precos); p.estimado = false; p.pesquisado = true;
      if (a.marca && !p.marca) p.marca = a.marca;
      if (a.porEmbalagem) p.porEmbalagem = a.porEmbalagem;
    }
    // Produto que o dono já cadastrou com o mesmo nome é usado no lugar do novo.
    const troca = new Map();
    for (const [id, nome, marca, categoria, unidade, porEmbalagem, base, precos, extra] of PRODUTOS) {
      if (db.produtos.some((p) => p.id === id)) continue;
      const igual = db.produtos.find((p) => p.nome.toLowerCase() === nome.toLowerCase());
      if (igual && igual.base === base) { troca.set(id, igual.id); continue; }
      const lista = Array.isArray(precos);
      db.produtos.push({
        id, nome, marca, categoria, unidade, porEmbalagem, base, precoMaximo: lista ? mediaAlta(precos) : precos,
        fornecedores: [], passo: 1, ajuste: 1, porcao: 0, estimado: !lista, pesquisado: lista, ...extra
      });
    }
    for (const d of db.drinks) if (!d.copo) { const [grupo, copo] = EXISTENTES[d.id] || ['', 'baixo']; d.grupo = grupo; d.copo = copo; }
    const tem = nomes(db.drinks), ids = new Set(db.produtos.map((p) => p.id));
    for (const [id, nome, descricao, grupo, copo, canudo, receita, fonte] of DRINKS) {
      if (tem.has(nome.toLowerCase()) || db.drinks.some((d) => d.id === id)) continue;
      const linhas = receita.map(([p, q]) => ({ produtoId: troca.get(p) || p, qtd: +q.toFixed(3) }));
      // Sem canudo: leva só o copo descartável, que sai da conta quando o serviço é em vidro.
      if (!canudo && ids.has('copo300')) linhas.push({ produtoId: 'copo300', qtd: 1 });
      db.drinks.push({ id, nome, descricao, peso: 1, usaPadrao: !!canudo, receita: linhas.filter((l) => l.produtoId === F || ids.has(l.produtoId)), grupo, copo, fonte: fonte || '' });
    }
    if (!db.pacotes.some((p) => p.id === 'classicos')) {
      const c = ['negroni', 'boulevardier', 'aperol_spritz', 'moscow_mule', 'sex_on_the_beach', 'gin_tonica'].filter((d) => db.drinks.some((x) => x.id === d));
      db.pacotes.push({ id: 'classicos', nome: 'Clássicos do mundo', descricao: 'Negroni, Boulevardier, Aperol, Moscow mule e outros', cardapio: c.map((drinkId) => ({ drinkId, peso: 1 })), frutas: [] });
    }
    const e = db.empresa;
    if (logo && !e.logo) {
      e.logo = logo; e.logoComNome = true;
      if (e.cor === '#12382d' && e.destaque === '#c3d64a') { e.cor = '#000000'; e.destaque = '#f58220'; }
    }
  }

  return { aplicar, mediaAlta, PRODUTOS, DRINKS };
});
