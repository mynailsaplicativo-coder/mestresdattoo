// Embrulha as chaves dos filmes pra chave pública do servidor e monta src/cineFilmes.js.
// Uso: node scripts/cine-embrulha.mjs [endereço do site] [pasta com k<n> e <n>/x.m3u8] [arquivo de saída]
import { createCipheriv, createHmac, createPublicKey, diffieHellman, generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
const site = process.argv[2] || 'https://www.mestresdatattoo.com', pasta = process.argv[3] || `${homedir()}/.cine-tattoo`;
const { cofre } = await (await fetch(`${site}/api/cine-ingresso?cofre=1`)).json();
const servidor = createPublicKey({ key: Buffer.from(cofre, 'base64'), format: 'der', type: 'spki' });
const sai = {};
for (const f of [2, 3]) {
  const lista = `${pasta}/${f}/x.m3u8`;
  if (!existsSync(lista) || !readFileSync(lista, 'utf8').includes('ENDLIST')) continue;
  const { publicKey, privateKey } = generateKeyPairSync('x25519'), iv = randomBytes(12);
  const k = createHmac('sha256', diffieHellman({ privateKey, publicKey: servidor })).update(`filme:${f}`).digest();
  const c = createCipheriv('aes-256-gcm', k, iv), ch = Buffer.concat([c.update(readFileSync(`${pasta}/k${f}`)), c.final()]), b = (x) => x.toString('base64');
  sai[f] = { cofre: { de: b(publicKey.export({ format: 'der', type: 'spki' })), iv: b(iv), tag: b(c.getAuthTag()), ch: b(ch) }, pedacos: [...readFileSync(lista, 'utf8').matchAll(/#EXTINF:([\d.]+)/g)].map(m => +m[1]) };
}
writeFileSync(process.argv[4] || new URL('../src/cineFilmes.js', import.meta.url), `// gerado por scripts/cine-embrulha.mjs\nexport default ${JSON.stringify(sai)};\n`);
console.log(Object.entries(sai).map(([f, v]) => `filme ${f}: ${v.pedacos.length} pedaços`).join('\n') || 'nenhum filme pronto');
