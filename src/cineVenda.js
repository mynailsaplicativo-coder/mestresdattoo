// Venda de ingressos do Cine Tattoo (usado pela página e pelo servidor).
// `aberta: true` libera a venda, mas ela só abre de verdade quando o vídeo do filme está configurado
// na Vercel (BUNNY_LIBRARY_ID, BUNNY_TOKEN_KEY e CINE_VIDEO_<número do filme>). Assim ninguém paga sem ter o que assistir.
export const PRECO = 2000; // centavos
export const DIAS = 30;
export const VENDA = {
  2: { titulo: 'Brasília Visceral', aberta: false },
  3: { titulo: 'Tattoo Nation', aberta: true },
};
