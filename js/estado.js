// Guarda as edições do dia e o que já foi lido: na hora no aparelho e, com login, também na nuvem (nuvem.js).
const K = 'bancinha.v1', DIAS = 7;
const vazio = () => ({ v: 1, ed: {}, lidas: {} });
let st = vazio();
try { const s = JSON.parse(localStorage.getItem(K)); if (s && s.v === 1) st = { ...vazio(), ...s }; } catch {}
const ouvintes = [];
export const aoSalvar = f => ouvintes.push(f);
export const E = () => st;
export let salvou = true;
function gravar() { try { localStorage.setItem(K, JSON.stringify(st)); salvou = true; } catch { salvou = false; } }
export function salvar() { podar(st); gravar(); ouvintes.forEach(f => f()); }
export function trocar(novo) { st = podar({ ...vazio(), ...novo }); gravar(); }
export const dia = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dataDe = k => new Date(k + 'T12:00:00');

// Ficam as últimas 7 edições; o que é mais antigo sai para o app continuar leve.
function podar(s) {
  const fica = new Set(Object.keys(s.ed).sort().slice(-DIAS));
  for (const k in s.ed) if (!fica.has(k)) delete s.ed[k];
  for (const k in s.lidas) if (!fica.has(k.slice(0, 10))) delete s.lidas[k];
  return s;
}
// Junta dois aparelhos: em cada setor vale a edição que ficou pronta primeiro, para as duas telas mostrarem o mesmo.
export function juntar(a, b) {
  if (!b || b.v !== 1) return a;
  const o = { ...vazio(), ed: {}, lidas: { ...b.lidas, ...a.lidas } };
  for (const k of new Set([...Object.keys(a.ed), ...Object.keys(b.ed || {})])) {
    const x = a.ed[k] || {}, y = b.ed?.[k] || {}; o.ed[k] = {};
    for (const s of new Set([...Object.keys(x), ...Object.keys(y)])) o.ed[k][s] = !x[s] ? y[s] : !y[s] ? x[s] : x[s].ts <= y[s].ts ? x[s] : y[s];
  }
  return podar(o);
}
