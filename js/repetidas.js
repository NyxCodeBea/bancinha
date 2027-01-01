// O app lembra o que já contou: notícia que virou cartinha em outro dia não volta.
// Compara o endereço e as palavras do título, porque o mesmo assunto sai em vários jornais.
const palavras = t => new Set((String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{4,}/g) || []).map(p => p.slice(0, 6)));
function parecidas(a, b, minimo, parte) {
  let n = 0; for (const p of a) if (b.has(p)) n++;
  return n >= minimo && n / Math.min(a.size, b.size) >= parte;
}
const limpo = l => String(l || '').split(/[?#]/)[0].replace(/\/$/, '');
// Tudo o que as edições de outros dias já contaram.
export function memoria(ed, d, setor) {
  const m = { links: new Set(), fontes: [], titulos: [], textos: [] };
  for (const k of Object.keys(ed).sort().reverse()) if (k < d) for (const s in ed[k]) for (const c of ed[k][s]?.itens || []) {
    for (const f of c.fs || []) { m.links.add(limpo(f.l)); m.fontes.push(palavras(f.t)); }
    m.titulos.push(palavras(c.titulo)); if (s === setor) m.textos.push(`${c.titulo}: ${String(c.fato || c.resumo || '').slice(0, 140)}`);
  }
  return m;
}
const contada = (x, m) => { const p = palavras(x.t); return m.links.has(limpo(x.l)) || m.fontes.some(f => parecidas(p, f, 3, .6)); };
export const frescas = (itens, m) => itens.filter(x => !contada(x, m));
// Uma cartinha repete quando vem da mesma notícia ou tem quase o mesmo título de outra já contada.
export const repete = (c, m) => (c.fs || []).some(f => contada(f, m)) || m.titulos.some(t => parecidas(palavras(c.titulo), t, 2, .75));
