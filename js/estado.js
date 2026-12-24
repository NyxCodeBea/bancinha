// Guarda as edições do dia e o que já foi lido: na hora no aparelho e, com login, também na nuvem (nuvem.js).
const K = 'bancinha.v1', DIAS = 7;
const vazio = () => ({ v: 1, ed: {}, lidas: {}, sobre: null, chave: null });
let st = vazio();
try { const s = JSON.parse(localStorage.getItem(K)); if (s && s.v === 1) st = { ...vazio(), ...s }; } catch {}
const ouvintes = [];
export const aoSalvar = f => ouvintes.push(f);
export const E = () => st;
export let salvou = true;
function gravar() { try { localStorage.setItem(K, JSON.stringify(st)); salvou = true; } catch { salvou = false; } }
// As respostas das perguntinhas moravam só no aparelho (até a 1.2.0): passam para cá e seguem com a conta.
const KR = 'bancinha.sobre';
try {
  const r = JSON.parse(localStorage.getItem(KR));
  if (r && typeof r === 'object') { if (!st.sobre) { st.sobre = { r, ts: 1 }; gravar(); } if (salvou) localStorage.removeItem(KR); }
} catch {}
// A chave do Gemini também morava só no aparelho (até a 1.3.0): agora acompanha a conta, para valer em qualquer celular.
const KG = 'bancinha.gemini';
try { const k = localStorage.getItem(KG); if (k) { if (!st.chave) { st.chave = { k, ts: 1 }; gravar(); } if (salvou) localStorage.removeItem(KG); } } catch {}
export function salvar() { podar(st); gravar(); ouvintes.forEach(f => f()); }
export function trocar(novo) { st = podar({ ...vazio(), ...novo }); gravar(); }
export const dia = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dataDe = k => new Date(k + 'T12:00:00');

// Apaga tudo o que é da Bancinha neste aparelho (e só dela: os outros apps ficam no mesmo endereço).
// Ao sair, a chave do Gemini continua no celular (sairDaqui); só outra conta entrando apaga tudo.
export function limpar(sairDaqui) {
  const chave = sairDaqui ? st.chave : null; st = { ...vazio(), chave };
  try { Object.keys(localStorage).filter(k => k.startsWith('bancinha.') && !(chave && k === 'bancinha.dono')).forEach(k => localStorage.removeItem(k)); } catch {}
  if (chave) gravar();
}
// Ficam as últimas 7 edições; o que é mais antigo sai para o app continuar leve.
function podar(s) {
  const fica = new Set(Object.keys(s.ed).sort().slice(-DIAS));
  for (const k in s.ed) if (!fica.has(k)) delete s.ed[k];
  for (const k in s.lidas) if (!fica.has(k.slice(0, 10))) delete s.lidas[k];
  return s;
}
// Junta dois aparelhos: em cada setor vale a edição com mais cartinhas; no empate, a que ficou pronta primeiro.
const melhor = (x, y) => x.itens.length !== y.itens.length ? (x.itens.length > y.itens.length ? x : y) : x.ts <= y.ts ? x : y;
export function juntar(a, b) {
  if (!b || b.v !== 1) return a;
  const o = { ...vazio(), ed: {}, lidas: { ...b.lidas } };
  o.sobre = (b.sobre?.ts || 0) > (a.sobre?.ts || 0) ? b.sobre : a.sobre || null; // vale a resposta mais recente
  o.chave = (b.chave?.ts || 0) > (a.chave?.ts || 0) ? b.chave : a.chave || null;
  for (const k in a.lidas) o.lidas[k] = Math.max(a.lidas[k], o.lidas[k] || 0);
  for (const k of new Set([...Object.keys(a.ed), ...Object.keys(b.ed || {})])) {
    const x = a.ed[k] || {}, y = b.ed?.[k] || {}; o.ed[k] = {};
    for (const s of new Set([...Object.keys(x), ...Object.keys(y)])) o.ed[k][s] = !x[s] ? y[s] : !y[s] ? x[s] : melhor(x[s], y[s]);
  }
  return podar(o);
}
