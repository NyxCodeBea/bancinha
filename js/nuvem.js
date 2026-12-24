// Conta e sincronização (Supabase). A chave abaixo é PÚBLICA e pode ficar no código:
// quem protege os dados é a regra do banco, em que cada conta só lê e grava a própria linha.
import { E, trocar, juntar, aoSalvar, dia } from './estado.js';
const URL_ = 'https://hxskchxnljvkictkpgih.supabase.co';
const PUB = 'sb_publishable_kW43IRyYvWK1XbEkf2377Q_8sEGq1aX';
const SK = 'bancinha.nuvem', TAB = '/rest/v1/bancinha_progress';
let sess = null, aviso = '', rodando = null, denovo = false, relogio = null, mudou = 0;
try { sess = JSON.parse(localStorage.getItem(SK)); } catch {}
const ouvintes = [];
export const aoSincronizar = f => ouvintes.push(f);
const avisar = novo => ouvintes.forEach(f => f(novo));
const guardar = () => { try { sess ? localStorage.setItem(SK, JSON.stringify(sess)) : localStorage.removeItem(SK); } catch {} };
export const conta = () => sess && { email: sess.email };

async function pedir(url, op = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try { return await fetch(URL_ + url, { ...op, signal: op.keepalive ? undefined : c.signal, headers: { apikey: PUB, 'Content-Type': 'application/json', ...op.headers } }); }
  finally { clearTimeout(t); }
}
function abrirSessao(j) { sess = { a: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: j.user?.email || sess?.email || '', ult: sess?.ult || 0 }; guardar(); }
async function ficha() {
  if (Date.now() < sess.exp - 60000) return sess.a;
  const r = await pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: sess.r }) });
  if (r.ok) { abrirSessao(await r.json()); return sess.a; }
  if (r.status === 400 || r.status === 401 || r.status === 403) { sess = null; guardar(); throw new Error('Entre de novo na sua conta.'); }
  throw new Error('nuvem ' + r.status);
}
export async function entrar(email, senha) {
  let r;
  try { r = await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email.trim(), password: senha }) }); }
  catch { throw new Error('Sem internet agora. Tente de novo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = String(j.msg || j.error_description || j.message || '').toLowerCase();
    throw new Error(m.includes('invalid login') ? 'E-mail ou senha errados.' : m.includes('not confirmed') ? 'Falta confirmar o e-mail na sua caixa de entrada.' : r.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : 'Não deu certo agora. Tente de novo.');
  }
  abrirSessao(j); await sincronizar();
}
export function sair() { const a = sess?.a; sess = null; aviso = ''; guardar(); if (a) pedir('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: 'Bearer ' + a } }).catch(() => {}); avisar(false); }

async function enviar(a, keepalive) {
  const r = await pedir(TAB + '?on_conflict=user_id', { method: 'POST', keepalive, headers: { Authorization: 'Bearer ' + a, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ data: E(), updated_at: new Date().toISOString() }) });
  if (!r.ok) throw new Error('envio ' + r.status);
}
export function sincronizar() {
  if (!sess) return Promise.resolve();
  if (rodando) { denovo = true; return rodando; }
  rodando = (async () => {
    let novo = false;
    try {
      const a = await ficha();
      const r = await pedir(TAB + '?select=data', { headers: { Authorization: 'Bearer ' + a } });
      if (!r.ok) throw new Error('busca ' + r.status);
      const la = (await r.json())[0]?.data;
      if (la) { const antes = JSON.stringify(E()), junto = juntar(E(), la); novo = JSON.stringify(junto) !== antes; if (novo) trocar(junto); }
      const v = mudou;
      if (sess) { await enviar(a); if (v === mudou) mudou = 0; sess.ult = Date.now(); guardar(); }
      aviso = '';
    } catch (e) { aviso = !sess ? e.message : navigator.onLine === false ? 'Sem internet. Está salvo no aparelho e vai para a nuvem depois.' : 'A nuvem não respondeu. Está salvo no aparelho; tento de novo sozinho.'; }
    rodando = null; avisar(novo);
    if (denovo) { denovo = false; agendar(500); }
  })();
  return rodando;
}
const agendar = ms => { clearTimeout(relogio); relogio = setTimeout(sincronizar, ms); };
aoSalvar(() => { mudou++; if (sess) agendar(2500); });
document.addEventListener('visibilitychange', () => {
  if (!sess) return;
  if (!document.hidden) return void sincronizar();
  if (mudou && Date.now() < sess.exp - 5000 && JSON.stringify(E()).length < 60000) { clearTimeout(relogio); enviar(sess.a, true).then(() => { mudou = 0; }).catch(() => {}); }
});
addEventListener('online', () => sincronizar());
export function situacao() {
  if (!sess) return aviso || 'Salvo só neste aparelho.';
  if (rodando) return 'Sincronizando...';
  if (aviso) return aviso;
  if (!sess.ult) return 'Ainda não sincronizado.';
  const d = new Date(sess.ult);
  return `Salvo na nuvem ${dia(d) === dia() ? 'hoje' : 'em ' + d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
}
