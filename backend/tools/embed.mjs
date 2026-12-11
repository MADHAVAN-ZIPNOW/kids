// Build step (run once):  node tools/embed.mjs
// Computes CLIP text embeddings for the picture vocabulary -> web/ai/vocab.json
import { env, AutoTokenizer, CLIPTextModelWithProjection } from '@xenova/transformers';
import { createRequire } from 'module';
import fs from 'fs';
const words = createRequire(import.meta.url)('./vocab.cjs');
env.cacheDir = 'D:/claude_tmp/hfcache';
const CLIP = { mortar: 'stone mortar and pestle', sailboat: 'small sailing boat', five: 'hand showing five fingers', top: 'spinning top toy', bat: 'cricket bat', fly: 'housefly insect', pot: 'clay cooking pot', glass: 'drinking glass', ring: 'finger ring', bell: 'ringing bell', star: 'star shape', circle: 'circle shape', square: 'square shape', triangle: 'triangle shape', rectangle: 'rectangle shape', hexagon: 'hexagon shape', diamond: 'diamond shape', mouse: 'mouse animal', watch: 'wrist watch', fan: 'ceiling fan', kiwi: 'kiwi fruit', bag: 'school backpack bag', pen: 'ball pen', eye: 'human eye', hand: 'human hand', foot: 'human foot', ear: 'human ear', nose: 'human nose', mouth: 'human mouth', tooth: 'tooth', heart: 'heart shape', key: 'door key', 'paint brush': 'paint brush', chilli: 'red chilli pepper', corn: 'corn cob', beans: 'green beans', peas: 'green peas', crayons: 'colour crayons', globe: 'world globe', bed: 'bed', cup: 'tea cup', plate: 'dinner plate', fire: 'fire flames', sun: 'smiling sun', moon: 'crescent moon', cloud: 'cloud', 'auto rickshaw': 'auto rickshaw three wheeler', idli: 'idli south indian food', dosa: 'dosa south indian food', 'fire engine': 'red fire truck', spectacles: 'eye glasses spectacles', boy: 'little boy', girl: 'little girl', baby: 'baby', rooster: 'rooster cock', hen: 'hen chicken', chick: 'baby chick', bull: 'bull', whale: 'whale', crown: 'gold crown', ladder: 'wooden ladder', swing: 'playground swing', wheel: 'wheel', flower: 'flower', house: 'house', tree: 'tree', leaf: 'green leaf', lamp: 'table lamp', gift: 'gift box present', juice: 'glass of juice' };
const tok = await AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32');
const model = await CLIPTextModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32');
const T = ['a cartoon illustration of a {w}', 'a clipart picture of a {w}', 'a children book drawing of a {w}'];
const dim = 512, out = new Float32Array(words.length * dim);
for (let i = 0; i < words.length; i++) {
  const w = CLIP[words[i].en] || words[i].en;
  const acc = new Float32Array(dim);
  for (const t of T) {
    const inp = tok(t.replace('{w}', w), { padding: true, truncation: true });
    const { text_embeds } = await model(inp);
    const v = text_embeds.data; let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n);
    for (let k = 0; k < dim; k++) acc[k] += v[k] / n;
  }
  let n = 0; for (const x of acc) n += x * x; n = Math.sqrt(n);
  for (let k = 0; k < dim; k++) out[i * dim + k] = acc[k] / n;
  if (i % 40 === 0) console.log(i, words[i].en);
}
fs.writeFileSync(new URL('../../web/ai/vocab.json', import.meta.url), JSON.stringify({ dim, words, emb: Buffer.from(out.buffer).toString('base64') }));
console.log('saved', words.length);
