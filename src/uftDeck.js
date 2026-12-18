import { LEGENDS } from './uftLegends.js';

// ARCANOS DA TINTA — baralho de tarô do UFT (usado no site e no servidor)
// Raridade define a força da carta na luta; cada carta tem mensagem e função.

export const POWER = { comum: 10, rara: 25, epica: 60, lendaria: 150, ultra: 300 };

export const MAJOR = [
  { n: 0, name: 'O Aprendiz', sym: 'fool', msg: 'Todo mestre já foi o primeiro traço torto.', fn: 'Primeiro Traço', r: 'lendaria' },
  { n: 1, name: 'O Mago da Máquina', sym: 'magician', msg: 'O que tua mão imagina, a agulha obedece.', fn: 'Bobina Viva', r: 'ultra' },
  { n: 2, name: 'A Sacerdotisa da Tinta', sym: 'priestess', msg: 'Nem toda marca se vê. Algumas só se sentem.', fn: 'Tinta Oculta', r: 'lendaria' },
  { n: 3, name: 'A Imperatriz das Flores', sym: 'empress', msg: 'O que você cuida floresce na pele.', fn: 'Jardim de Rosas', r: 'lendaria' },
  { n: 4, name: 'O Imperador do Traço', sym: 'emperor', msg: 'Linha firme, mão firme, nome firme.', fn: 'Contorno Real', r: 'lendaria' },
  { n: 5, name: 'O Mestre', sym: 'hierophant', msg: 'Quem ensina deixa marca até em quem nunca tatuou.', fn: 'Bênção do Mestre', r: 'lendaria' },
  { n: 6, name: 'Os Amantes', sym: 'lovers', msg: 'Nome de amor na pele: coragem ou aviso?', fn: 'Coração Flechado', r: 'lendaria' },
  { n: 7, name: 'A Carruagem', sym: 'chariot', msg: 'Segue em frente. A sessão só acaba quando termina.', fn: 'Avanço Brutal', r: 'lendaria' },
  { n: 8, name: 'A Força', sym: 'strength', msg: 'Aguentar a dor é escolher a arte.', fn: 'Pele de Leão', r: 'lendaria' },
  { n: 9, name: 'O Eremita', sym: 'hermit', msg: 'Às 3 da manhã, só você e o desenho.', fn: 'Lanterna da Madrugada', r: 'lendaria' },
  { n: 10, name: 'A Roda da Sorte', sym: 'wheel', msg: 'Hoje o flash vira fechamento.', fn: 'Giro do Destino', r: 'lendaria' },
  { n: 11, name: 'A Justiça', sym: 'justice', msg: 'Cada traço cobra o seu preço.', fn: 'Balança Certa', r: 'lendaria' },
  { n: 12, name: 'O Pendurado', sym: 'hanged', msg: 'Às vezes o melhor desenho nasce esperando.', fn: 'Virada', r: 'lendaria' },
  { n: 13, name: 'A Morte', sym: 'death', msg: 'Toda cobertura é um renascimento.', fn: 'Cover-up', r: 'ultra' },
  { n: 14, name: 'A Temperança', sym: 'temperance', msg: 'Mistura a tinta com paciência.', fn: 'Degradê Perfeito', r: 'lendaria' },
  { n: 15, name: 'O Diabo', sym: 'devil', msg: 'Só mais uma. Sempre só mais uma.', fn: 'Vício Sagrado', r: 'lendaria' },
  { n: 16, name: 'A Torre', sym: 'tower', msg: 'O que desmorona abre espaço pra obra nova.', fn: 'Raio na Torre', r: 'lendaria' },
  { n: 17, name: 'A Estrela', sym: 'star', msg: 'Teu melhor trabalho ainda nem foi feito.', fn: 'Brilho Guia', r: 'lendaria' },
  { n: 18, name: 'A Lua', sym: 'moon', msg: 'Nem todo sombreado mostra o que esconde.', fn: 'Sombra Lunar', r: 'lendaria' },
  { n: 19, name: 'O Sol', sym: 'sun', msg: 'Cicatrizou. Agora brilha.', fn: 'Cicatrização Solar', r: 'ultra' },
  { n: 20, name: 'O Julgamento', sym: 'judgement', msg: 'A pele não mente: o tempo mostra quem é mestre.', fn: 'Trombeta Final', r: 'lendaria' },
  { n: 21, name: 'O Mundo', sym: 'world', msg: 'Tua arte rodou o mundo sem sair da maca.', fn: 'Volta ao Mundo', r: 'ultra' },
];

// Expansão ARCANOS DA TINTA (22 cartas extras = baralho de 100)
export const EXP = [
  { n: 0, name: 'O Tatuador', r: 'epica', fn: 'Mão Firme', msg: 'Quem segura a máquina segura a responsa.' },
  { n: 1, name: 'Agulha Sangrenta', r: 'comum', fn: 'Picada Certeira', msg: 'Uma linha de cada vez.' },
  { n: 2, name: 'A Máquina Viva', r: 'comum', fn: 'Zumbido', msg: 'O som que acalma e assusta.' },
  { n: 3, name: 'O Flash Proibido', r: 'comum', fn: 'Arrancada', msg: 'Escolheu rápido, levou pra sempre.' },
  { n: 4, name: 'Sessão Sem Fim', r: 'comum', fn: 'Sessão Longa', msg: 'Começa no traço, termina na conversa.' },
  { n: 5, name: 'A Dor Bendita', r: 'comum', fn: 'Aguenta', msg: 'Passa. A arte fica.' },
  { n: 6, name: 'O Unguento', r: 'comum', fn: 'Pomada', msg: 'Cuidar também é parte do trampo.' },
  { n: 7, name: 'O Traço Eterno', r: 'comum', fn: 'Traço Limpo', msg: 'A linha certa não treme.' },
  { n: 8, name: 'A Sombra Viva', r: 'rara', fn: 'Sombra Pesada', msg: 'O escuro dá volume ao sonho.' },
  { n: 9, name: 'Pigmento Ancestral', r: 'comum', fn: 'Tinta Nova', msg: 'Preto bem preto, cor bem viva.' },
  { n: 10, name: 'A Pele Virgem', r: 'comum', fn: 'Pele Firme', msg: 'Toda pele merece respeito.' },
  { n: 11, name: 'A Cicatriz', r: 'rara', fn: 'Marcada', msg: 'Cada cicatriz conta uma história.' },
  { n: 12, name: 'O Espelho da Verdade', r: 'rara', fn: 'Confere', msg: 'Olha no espelho antes de fechar.' },
  { n: 13, name: 'Aço Temperado', r: 'comum', fn: 'Ponta de Aço', msg: 'Afia a agulha, afia a ideia.' },
  { n: 14, name: 'A Luva Negra', r: 'comum', fn: 'Mão Limpa', msg: 'Higiene primeiro, arte depois.' },
  { n: 15, name: 'O Estúdio Assombrado', r: 'rara', fn: 'Casa da Tinta', msg: 'Onde a pele vira galeria.' },
  { n: 16, name: 'O Trono da Maca', r: 'comum', fn: 'Cadeira Fixa', msg: 'Senta, respira e confia.' },
  { n: 17, name: 'O Grimório de Flashes', r: 'comum', fn: 'Rascunho', msg: 'No papel antes da pele.' },
  { n: 18, name: 'A Linha do Destino', r: 'comum', fn: 'Linha Reta', msg: 'Reta, curva, firme e sua.' },
  { n: 19, name: 'O Contorno de Ouro', r: 'rara', fn: 'Contorno Forte', msg: 'O contorno segura a obra inteira.' },
  { n: 20, name: 'O Fechamento', r: 'epica', fn: 'Sessão Final', msg: 'A última agulhada é a mais gostosa.' },
  { n: 21, name: 'A Obra-Prima', r: 'lendaria', fn: 'Assinatura do Mestre', msg: 'Sai da maca como lenda.' },
];

export const SUITS = {
  agulhas: { name: 'Agulhas', el: 'Fogo', color: '#ff7a1a', msg: ['A ponta certa abre caminho.', 'Coragem é a primeira agulha.', 'O fogo do começo não pode apagar.', 'Quem arrisca, marca.'] },
  tintas: { name: 'Tintas', el: 'Água', color: '#b14bff', msg: ['A cor certa muda tudo.', 'Sente antes de pigmentar.', 'Toda emoção vira tom.', 'A tinta lembra o que a gente esquece.'] },
  maquinas: { name: 'Máquinas', el: 'Ar', color: '#38e1ff', msg: ['Ideia afiada, traço limpo.', 'O zumbido é o som do foco.', 'Pensa no desenho, depois liga.', 'Ritmo constante vence a pressa.'] },
  peles: { name: 'Peles', el: 'Terra', color: '#7cff6b', msg: ['Toda pele tem uma história.', 'Constância paga as contas.', 'Cuida bem e dura pra sempre.', 'O trampo bem feito volta em indicação.'] },
};
export const RANKS = [
  { k: 'as', name: 'Ás', r: 'rara' },
  { k: '2', name: 'Dois', r: 'comum' }, { k: '3', name: 'Três', r: 'comum' }, { k: '4', name: 'Quatro', r: 'comum' },
  { k: '5', name: 'Cinco', r: 'comum' }, { k: '6', name: 'Seis', r: 'comum' }, { k: '7', name: 'Sete', r: 'comum' },
  { k: '8', name: 'Oito', r: 'rara' }, { k: '9', name: 'Nove', r: 'rara' }, { k: '10', name: 'Dez', r: 'rara' },
  { k: 'valete', name: 'Valete', r: 'epica', court: 'page' }, { k: 'cavaleiro', name: 'Cavaleiro', r: 'epica', court: 'knight' },
  { k: 'rainha', name: 'Rainha', r: 'epica', court: 'queen' }, { k: 'rei', name: 'Rei', r: 'epica', court: 'king' },
];

// Nome próprio de cada carta dos naipes: [nome, função, mensagem]
export const SUIT_NAMES = {
  agulhas: {
    as: ['A Primeira Agulha', 'Ignição', 'Todo fogo começa numa ponta.'],
    2: ['Faísca na Ponta', 'Centelha', 'Uma faísca basta pra acender a sessão.'],
    3: ['Traço de Brasa', 'Linha Quente', 'O traço que queima não some.'],
    4: ['Linha de Fogo', 'Contorno Aceso', 'Segura a linha, segura o fogo.'],
    5: ['Agulha Inquieta', 'Picada Rápida', 'Mão parada não marca ninguém.'],
    6: ['Chama do Contorno', 'Fogo Contido', 'Quem domina a chama domina o traço.'],
    7: ['Ponta Rebelde', 'Desvio Ousado', 'Arrisca o traço que ninguém faria.'],
    8: ['Rajada de Liner', 'Rajada', 'Oito linhas num piscar de olhos.'],
    9: ['Tempestade de Pontos', 'Dotwork Furioso', 'Mil pontos fazem uma tempestade.'],
    10: ['Fornalha do Traço', 'Forja Viva', 'O estúdio ferve quando o mestre trabalha.'],
    valete: ['Aprendiz da Brasa', 'Mão Quente', 'Ainda tremendo, já queimando.'],
    cavaleiro: ['Cavaleiro do Liner', 'Investida Firme', 'Chega montado numa linha só.'],
    rainha: ['Rainha do Fineline', 'Traço de Seda', 'Delicada como seda, afiada como aço.'],
    rei: ['Rei do Old School', 'Tradição de Fogo', 'Contorno grosso, cor chapada, respeito eterno.'],
  },
  tintas: {
    as: ['Gota Primordial', 'Primeira Cor', 'Toda obra nasce de uma gota.'],
    2: ['Respingo', 'Salpico', 'Até o acidente vira arte.'],
    3: ['Aquarela Viva', 'Mancha Bela', 'A cor escorre e acha o caminho.'],
    4: ['Maré de Pigmento', 'Onda de Cor', 'A cor vem em ondas.'],
    5: ['Tinta Derramada', 'Recomeço', 'Derramou? Transforma em sombra.'],
    6: ['Lágrima de Nanquim', 'Preto Profundo', 'O preto guarda o que a gente sente.'],
    7: ['Degradê Sereno', 'Transição Suave', 'Do escuro ao claro sem pressa.'],
    8: ['Oceano de Preto', 'Blackout', 'Afunda no preto e volta mestre.'],
    9: ['Poção Vermelha', 'Cor Encantada', 'O vermelho certo enfeitiça.'],
    10: ['Cálice Transbordante', 'Paleta Cheia', 'Quando a paleta transborda, a pele agradece.'],
    valete: ['Pajem do Nanquim', 'Mistura Nova', 'Aprende a cor antes de usá-la.'],
    cavaleiro: ['Cavaleiro da Aquarela', 'Avanço Fluido', 'Corre como água entre as linhas.'],
    rainha: ['Rainha do Realismo', 'Olhar Vivo', 'Faz a pele parecer foto.'],
    rei: ['Rei do Blackwork', 'Domínio do Preto', 'Quem manda no preto manda em tudo.'],
  },
  maquinas: {
    as: ['Bobina Desperta', 'Liga a Máquina', 'O primeiro zumbido muda o dia.'],
    2: ['Zumbido Gêmeo', 'Ritmo Duplo', 'Duas máquinas, um só compasso.'],
    3: ['Engrenagem Solta', 'Improviso', 'A peça solta às vezes é a ideia.'],
    4: ['Vapor no Ar', 'Pressão', 'Respira fundo antes da linha longa.'],
    5: ['Pistão Nervoso', 'Batida Seca', 'Força demais rasga, força certa marca.'],
    6: ['Mola Afinada', 'Ajuste Fino', 'Máquina regulada, traço perfeito.'],
    7: ['Ponteiro do Ritmo', 'Compasso', 'O ritmo constante vence a pressa.'],
    8: ['Rotativa Furiosa', 'Giro Máximo', 'Gira tão rápido que parece silêncio.'],
    9: ['Relógio de Latão', 'Hora Certa', 'Cada segundo da sessão conta.'],
    10: ['Motor Celeste', 'Força Total', 'Quando tudo gira junto, voa.'],
    valete: ['Mecânico de Bancada', 'Conserto Rápido', 'Quem conhece a máquina não para.'],
    cavaleiro: ['Cavaleiro a Vapor', 'Arrancada', 'Chega fumegando e sai campeão.'],
    rainha: ['Rainha das Engrenagens', 'Precisão', 'Nada gira sem a ordem dela.'],
    rei: ['Rei da Bobina', 'Comando', 'O zumbido dele cala o estúdio.'],
  },
  peles: {
    as: ['Pele Sagrada', 'Tela Viva', 'A pele é a tela mais rara do mundo.'],
    2: ['Primeira Marca', 'Estreia', 'Ninguém esquece a primeira tattoo.'],
    3: ['Mapa de Cicatrizes', 'Memória', 'Cada marca é um caminho percorrido.'],
    4: ['Raiz Profunda', 'Fixação', 'Tinta bem posta não desbota.'],
    5: ['Casca Grossa', 'Resistência', 'Aguenta a sessão inteira sem reclamar.'],
    6: ['Flor na Pele', 'Florescer', 'Onde tinha dor, nasceu flor.'],
    7: ['Pele de Serpente', 'Troca de Pele', 'Muda por fora, cresce por dentro.'],
    8: ['Armadura de Tinta', 'Proteção', 'Quem tem a pele fechada não teme nada.'],
    9: ['Fechamento de Braço', 'Manga Fechada', 'Paciência de sessão em sessão.'],
    10: ['Corpo Galeria', 'Obra Completa', 'Um corpo inteiro contando uma história.'],
    valete: ['Guardiã do Estúdio', 'Acolhimento', 'Cuida de quem senta na maca.'],
    cavaleiro: ['Cavaleiro Tatuado', 'Marcha', 'Leva a história no corpo pra onde for.'],
    rainha: ['Rainha da Pele Fechada', 'Coleção', 'Cada centímetro já tem dono.'],
    rei: ['Rei da Maca', 'Autoridade', 'Quem senta na maca dele sai lenda.'],
  },
};

export const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

// baralho completo, uma entrada por carta
export const DECK = (() => {
  const d = {};
  for (const m of MAJOR) d['m' + m.n] = { key: 'm' + m.n, major: true, num: ROMAN[m.n], name: m.name, sym: m.sym, msg: m.msg, fn: m.fn, rarity: m.r, power: POWER[m.r] };
  for (const [sk, s] of Object.entries(SUITS)) {
    RANKS.forEach((rk, i) => {
      d[`${sk}-${rk.k}`] = { key: `${sk}-${rk.k}`, major: false, suit: sk, rank: rk.k, court: rk.court, pips: /^\d+$/.test(rk.k) ? Number(rk.k) : rk.k === 'as' ? 1 : 0, name: SUIT_NAMES[sk][rk.k][0], sub: `Arcano de ${s.name}`, msg: SUIT_NAMES[sk][rk.k][2], fn: SUIT_NAMES[sk][rk.k][1], rarity: rk.r, power: POWER[rk.r], color: s.color };
    });
  }
  for (const x of EXP) d['x' + x.n] = { key: 'x' + x.n, exp: true, major: false, num: 'Nº ' + (x.n + 1), name: x.name, sigil: x.n + 1, msg: x.msg, fn: x.fn, rarity: x.r, power: POWER[x.r], color: '#e9b75a' };
  // Lendas da Tinta: tatuadores reais (com autorização)
  for (const l of LEGENDS) {
    const r = l.rarity === 'ultra' ? 'ultra' : 'lendaria';
    const id = l.id || l.ig;
    d['l-' + id] = { key: 'l-' + id, legend: true, major: false, num: '★', name: l.name, sub: l.style || 'Lenda da Tinta', ig: l.ig || null, photo: l.photo, skill: l.skill, msg: l.msg || 'Uma lenda viva da tatuagem.', fn: l.fn || 'Assinatura de Lenda', rarity: r, power: POWER[r], color: '#ffcc0d' };
  }
  // Carta FUNDADOR da Temporada 1: só os 100 primeiros inscritos. Nunca sai em pacote.
  d['f-t1'] = { key: 'f-t1', special: true, founder: true, major: false, num: 'T1', name: 'Fundador da Temporada 1', sub: 'Edição de Fundador', msg: 'Estava aqui quando o ringue abriu.', fn: 'Primeiro do Ringue', rarity: 'ultra', power: POWER.ultra, color: '#ffcc0d' };
  return d;
})();
export const BY_RARITY = Object.values(DECK).filter(c => !c.legend && !c.special).reduce((a, c) => { (a[c.rarity] ||= []).push(c.key); return a; }, {});
// LENDAS DA TINTA (cartas de artista): qualquer artista pode vir em 4 tipos.
// O tipo é a raridade da cópia: rara = Rara, epica = Shine, lendaria = Lendária, ultra = Ultra.
export const LEGEND_TIERS = ['rara', 'epica', 'lendaria', 'ultra'];
export const LEGEND_TIER_LABEL = { rara: 'Rara', epica: 'Shine', lendaria: 'Lendária', ultra: 'Ultra' };
// chance (em %) de, ao sair essa raridade no pacote, vir uma carta de artista
export const LEGEND_CHANCE = { rara: 12, epica: 25, lendaria: 45, ultra: 50 };
const LEGEND_KEYS_ALL = Object.values(DECK).filter(c => c.legend).map(c => c.key);
export const LEGENDS_BY_RARITY = Object.fromEntries(LEGEND_TIERS.map(t => [t, LEGEND_KEYS_ALL]));
export const isLegend = (key) => !!DECK[key]?.legend;
// rótulo da raridade de uma cópia (carta de artista épica aparece como Shine)
export const rarityLabelOf = (o) => (isLegend(o?.card_key) ? LEGEND_TIER_LABEL[o.rarity] : null) || ({ comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', ultra: 'Ultra' })[o?.rarity] || '';
