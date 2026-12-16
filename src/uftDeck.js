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
const FN = { comum: 'Golpe de Agulha', rara: 'Traço Firme', epica: 'Sombra Pesada' };

export const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

// baralho completo, uma entrada por carta
export const DECK = (() => {
  const d = {};
  for (const m of MAJOR) d['m' + m.n] = { key: 'm' + m.n, major: true, num: ROMAN[m.n], name: m.name, sym: m.sym, msg: m.msg, fn: m.fn, rarity: m.r, power: POWER[m.r] };
  for (const [sk, s] of Object.entries(SUITS)) {
    RANKS.forEach((rk, i) => {
      d[`${sk}-${rk.k}`] = { key: `${sk}-${rk.k}`, major: false, suit: sk, rank: rk.k, court: rk.court, pips: /^\d+$/.test(rk.k) ? Number(rk.k) : rk.k === 'as' ? 1 : 0, name: `${rk.name} de ${s.name}`, msg: s.msg[i % s.msg.length], fn: FN[rk.r], rarity: rk.r, power: POWER[rk.r], color: s.color };
    });
  }
  return d;
})();
export const BY_RARITY = Object.values(DECK).reduce((a, c) => { (a[c.rarity] ||= []).push(c.key); return a; }, {});
