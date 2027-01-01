// Venda de ingressos do Cine Tattoo (usado pela página e pelo servidor).
// Cada filme tem a data de estreia: antes dela é pré-venda, e o filme só abre a partir dela.
// Depois da estreia, a venda só continua se o vídeo estiver configurado na Vercel
// (BUNNY_LIBRARY_ID, BUNNY_TOKEN_KEY e CINE_VIDEO_<número do filme>). Assim ninguém paga sem ter o que assistir.
export const PRECO = 2000; // centavos
export const DIAS = 30;
export const VENDA = {
  2: { titulo: 'Brasília Visceral', aberta: false }, // só abre com o ok por escrito do André Graffiti e a data confirmada
  3: { titulo: 'Tattoo Nation', aberta: true, abre: Date.parse('2027-01-10T00:00:00-03:00'), dia: '10 de janeiro' },
};
export const SESSAO = 3; // filme da sala com poltrona marcada: a poltrona é o ingresso dele
export const preVenda = (f) => !!VENDA[f] && Date.now() < VENDA[f].abre;
