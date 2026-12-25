/*
 * Cadastro com que o sistema começa. Tudo aqui pode ser mudado pelas telas.
 * Preços: estimativas para o sistema não começar zerado. Ficam marcados como
 * "a confirmar" até o proprietário informar o valor real.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./motor.js'), require('./catalogo.js'), require('./logo.js'));
  else raiz.DadosIniciais = fabrica(raiz.Motor, raiz.Catalogo, raiz.LOGO);
})(typeof self !== 'undefined' ? self : this, function (Motor, Catalogo, LOGO) {
  'use strict';
  const F = Motor.FRUTAS_DO_EVENTO;

  const produto = (id, nome, categoria, unidade, porEmbalagem, base, precoMaximo, extra) => ({
    id, nome, marca: '', categoria, unidade, porEmbalagem, base, precoMaximo,
    fornecedores: [], passo: 1, ajuste: 1, porcao: 0, estimado: true, ...extra
  });
  const drink = (id, nome, descricao, peso, receita, extra) => ({
    id, nome, descricao, peso, usaPadrao: true,
    receita: receita.map(([produtoId, qtd]) => ({ produtoId, qtd })), ...extra
  });

  // Modelo inicial de contrato. As chaves são trocadas pelos dados do orçamento.
  const CONTRATO = `CONTRATANTE: {cliente}, CPF/CNPJ {documento_cliente}, residente ou com sede em {endereco_cliente}.
CONTRATADO: {empresa}, CPF/CNPJ {documento_empresa}, com endereço em {endereco_empresa}.

## 1. Serviço
O contratado prestará serviço de bar e coquetelaria no evento do contratante ({tipo}), em {data}, no local {local}, com duração de {horas}, para {convidados} convidados.
Drinks incluídos: {drinks}.

## 2. Valor e pagamento
O valor total é de {total}. O sinal é de {sinal}, com pagamento até {sinal_ate}. O saldo de {saldo} será pago até {saldo_ate}.

## 3. Obrigações do contratado
Levar os materiais e a equipe combinados no orçamento {numero} e prestar o serviço durante o período contratado. Convidados além do combinado são acertados à parte. A festa pode ser estendida com aviso ao contratado, e cada hora extra custa {hora_extra}.

## 4. Obrigações do contratante
Garantir o acesso ao local para montagem e desmontagem, com espaço, água e energia para o bar, e pagar nas datas combinadas.

## 5. Consumo de álcool
Não serão servidas bebidas alcoólicas a menores de 18 anos.

## 6. Cancelamento e mudança de data
{cancelamento}`;

  const CONTRATO_1 = CONTRATO.replace('Convidados além do combinado são acertados à parte. A festa pode ser estendida com aviso ao contratado, e cada hora extra custa {hora_extra}.', 'Horas ou convidados além do combinado são acertados à parte.');

  // Checklist de cada festa. Linhas com ## são grupos.
  const CHECKLIST = `## Na semana da festa
Confirmar número de convidados, horário e endereço
Confirmar ponto de água, energia e lixo no local
Confirmar a equipe
Fazer as compras
Separar e contar os copos

## Levar para o bar
Coqueteleiras
Dosadores
Macetadores
Colheres bailarinas
Peneiras e coadores
Facas e tábuas de corte
Baldes, pinças e pás de gelo
Caixas térmicas
Abridores e saca-rolhas
Espremedor de limão
Porta-canudos e guardanapos
Panos, luvas e avental
Balcão, toalhas e iluminação
Cardápio impresso
Detergente, esponja e sacos de lixo
Extensão elétrica

## Na hora
Cortar as frutas
Montar o bar uma hora antes
Combinar com o cliente quem autoriza hora extra

## No fim
Contar as sobras
Conferir copos e equipamentos
Recolher o lixo`;

  /** Acrescenta uma única vez o que veio depois do cadastro inicial. Devolve true se mudou algo. */
  function migrar(db) {
    let a = criarPacotes(db);
    if (db.empresa.contrato === CONTRATO_1) { db.empresa.contrato = CONTRATO; a = true; }
    if (db.config.catalogo >= 1) return a;
    Catalogo.aplicar(db, LOGO);
    db.config.catalogo = 1;
    return true;
  }
  function criarPacotes(db) {
    if (db.config.pacotesCriados) return false;
    const pacote = (id, nome, descricao, drinks) => ({
      id, nome, descricao,
      cardapio: drinks.filter((d) => db.drinks.some((x) => x.id === d)).map((d) => ({ drinkId: d, peso: db.drinks.find((x) => x.id === d).peso })),
      frutas: ['limao', 'morango', 'maracuja'].filter((f) => db.produtos.some((x) => x.id === f)).map((f) => ({ produtoId: f, peso: 1 }))
    });
    if (!db.pacotes.length) {
      db.pacotes = [
        pacote('basico', 'Básico', 'Os clássicos com fruta', ['caipirinha', 'caipirosca', 'saque']),
        pacote('premium', 'Premium', 'Clássicos, mojito e gin tônica', ['caipirinha', 'caipirosca', 'saque', 'mojito', 'gin_tonica']),
        pacote('luxo', 'Luxo', 'Cardápio completo, com opção sem álcool', ['caipirinha', 'caipirosca', 'saque', 'mojito', 'gin_tonica', 'sem_alcool'])
      ].filter((p) => p.cardapio.length);
    }
    db.config.pacotesCriados = true;
    return true;
  }

  function criar() {
    const db = {
      versao: 1,
      produtos: [
        produto('cachaca', 'Cachaça', 'alcoolicas', 'garrafa', 910, 'ml', 18, { marca: 'Velho Barreiro' }),
        produto('vodka', 'Vodka', 'alcoolicas', 'garrafa', 1000, 'ml', 45),
        produto('saque', 'Saquê', 'alcoolicas', 'garrafa', 750, 'ml', 38),
        produto('rum', 'Rum branco', 'alcoolicas', 'garrafa', 980, 'ml', 45),
        produto('gin', 'Gin', 'alcoolicas', 'garrafa', 750, 'ml', 65),
        produto('tonica', 'Água tônica', 'nao_alcoolicas', 'lata', 350, 'ml', 5),
        produto('agua_gas', 'Água com gás', 'nao_alcoolicas', 'garrafa', 1500, 'ml', 5),
        produto('limao', 'Limão', 'frutas', 'kg', 1000, 'g', 9, { porcao: 96, passo: 0.5 }),
        produto('morango', 'Morango', 'frutas', 'caixa', 4, 'bandeja', 40, { porcao: 0.192 }),
        produto('maracuja', 'Maracujá', 'frutas', 'kg', 1000, 'g', 16, { porcao: 96, passo: 0.5 }),
        produto('acucar', 'Açúcar', 'acucar', 'pacote', 1000, 'g', 6),
        produto('xarope', 'Xarope de frutas', 'acucar', 'garrafa', 700, 'ml', 35),
        produto('gelo', 'Gelo', 'gelo', 'saco', 5000, 'g', 18),
        produto('copo300', 'Copo 300 ml', 'copos', 'pacote', 50, 'un', 14),
        produto('canudo', 'Canudo', 'canudos', 'pacote', 100, 'un', 10),
        produto('hortela', 'Hortelã', 'decoracao', 'maço', 60, 'folha', 4)
      ],
      drinks: [
        drink('caipirinha', 'Caipirinha', 'Cachaça, fruta fresca, açúcar e gelo', 1,
          [['cachaca', 60], [F, 1], ['acucar', 12], ['gelo', 120]]),
        drink('caipirosca', 'Caipirosca', 'Vodka, fruta fresca, açúcar e gelo', 1.3333333333,
          [['vodka', 60], [F, 1], ['acucar', 12], ['gelo', 120]]),
        drink('saque', 'Saquê', 'Saquê, fruta fresca, açúcar e gelo', 1,
          [['saque', 60], [F, 1], ['acucar', 12], ['gelo', 120]]),
        drink('mojito', 'Mojito', 'Rum, limão, hortelã, açúcar e água com gás', 1,
          [['rum', 50], ['limao', 40], ['hortela', 8], ['acucar', 12], ['agua_gas', 90], ['gelo', 120]]),
        drink('gin_tonica', 'Gin tônica', 'Gin, água tônica e limão', 1,
          [['gin', 50], ['tonica', 150], ['limao', 20], ['gelo', 150]]),
        drink('sem_alcool', 'Coquetel sem álcool', 'Fruta fresca, xarope, água com gás e gelo', 0.6,
          [[F, 1], ['xarope', 20], ['agua_gas', 150], ['gelo', 120]])
      ],
      referencias: [],
      orcamentos: [],
      clientes: [],
      pacotes: [],
      pedidos: [],
      agenda: [],
      mercado: null,
      sequencia: {},
      config: {
        taxasPorHora: [1, 0.9, 0.7, 0.525, 0.45, 0.4],
        tamanho: [
          { convidados: 30, fator: 1.1 }, { convidados: 50, fator: 1.05 },
          { convidados: 80, fator: 1 }, { convidados: 150, fator: 0.97 },
          { convidados: 300, fator: 0.94 }, { convidados: 600, fator: 0.9 }
        ],
        variedade: [0.9, 0.95, 1, 1.03, 1.06],
        perfis: [
          { id: 'leve', nome: 'Leve', fator: 0.8 },
          { id: 'normal', nome: 'Normal', fator: 1 },
          { id: 'alto', nome: 'Alto', fator: 1.2 }
        ],
        materiaisPadrao: [
          { produtoId: 'copo300', qtd: 1, por: 'dose' },
          { produtoId: 'canudo', qtd: 1, por: 'dose' }
        ],
        copoPadrao: 'descartavel',
        copos: { para30: 40, reserva: 10 },
        tiposCopo: [
          ['baixo', 'Copo baixo'], ['longo', 'Copo long drink'], ['balao', 'Taça balão (gin)'], ['vinho', 'Taça de vinho'],
          ['martini', 'Taça de coquetel'], ['flute', 'Taça flute'], ['caneca', 'Caneca'], ['shot', 'Copo de shot']
        ].map(([id, nome]) => ({ id, nome, tenho: null, valor: 0 })),
        margem: 0,
        lucroPadrao: null,
        horasPadrao: 5,
        valorHoraExtra: null,
        checklist: CHECKLIST,
        colunas: [{ id: 'fazer', nome: 'A fazer' }, { id: 'andamento', nome: 'Em andamento' }, { id: 'aguardando', nome: 'Aguardando cliente' }, { id: 'feito', nome: 'Concluído' }],
        lembretesFesta: [10080, 1440, 180],
        lembretesCartao: [1440, 60],
        horaAviso: '09:00',
        fontePreco: 'mercado',
        precosCidade: { cidade: '', uf: 'SP', cep: '' },
        alertaAlta: 15,
        aprender: true
      },
      empresa: {
        nome: 'Mr Gomes Bartender', slogan: 'Bartender e coquetelaria profissional',
        telefone: '', instagram: '', logo: '', cor: '#12382d', destaque: '#c3d64a',
        validadeDias: 10,
        condicoes: '', documento: '', endereco: '', cidade: '', cancelamento: '', contrato: CONTRATO
      }
    };

    // Referência do proprietário: 80 convidados. A duração não foi informada; 4 h é suposição.
    const evento = {
      convidados: 80, horas: 4, perfil: 'normal',
      cardapio: ['caipirinha', 'caipirosca', 'saque'].map((id) => ({
        drinkId: id, peso: db.drinks.find((d) => d.id === id).peso
      })),
      frutas: ['limao', 'morango', 'maracuja'].map((id) => ({ produtoId: id, peso: 1 }))
    };
    const embalagens = {
      vodka: 6, saque: 6, cachaca: 5, acucar: 3, limao: 8, morango: 4, maracuja: 8, gelo: 6, copo300: 5
    };
    const previsto = new Map(Motor.calcular(db, evento, { puro: true }).itens.map((i) => [i.produtoId, i.previsto]));
    db.referencias.push({
      id: 'ref_80', nome: 'Referência inicial – 80 convidados', data: '', ativa: true, ...evento,
      itens: Object.entries(embalagens).map(([produtoId, q]) => ({
        produtoId, previsto: previsto.get(produtoId),
        real: q * db.produtos.find((p) => p.id === produtoId).porEmbalagem
      }))
    });
    return db;
  }

  return { criar, migrar, CONTRATO, CHECKLIST };
});
