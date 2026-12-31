// Mapa da sala do Cine Tattoo (usado pela página e pelo servidor)
export const FILAS = 'ABCDEFGHIJKL'.split('');
export const POR_FILA = 10;
export const LUGARES = FILAS.length * POR_FILA;
export const poltronaValida = (p) => {
  const m = /^([A-Z])(\d{1,2})$/.exec(p || '');
  return !!m && FILAS.includes(m[1]) && +m[2] >= 1 && +m[2] <= POR_FILA && String(+m[2]) === m[2];
};
