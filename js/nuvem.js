// Conta e sincronização (Supabase). A chave abaixo é PÚBLICA e pode ficar no código:
// quem protege os dados é a regra do banco, em que cada conta só lê e grava a própria linha.
import * as cofre from './cofre.js';
import { E, trocar, juntar, aoSalvar, dia, limpar, deOutraAba } from './estado.js';
const URL_ = 'https://hxskchxnljvkictkpgih.supabase.co';
const PUB = 'sb_publishable_kW43IRyYvWK1XbEkf2377Q_8sEGq1aX';
const DONO = 'bancinha.dono';  // de quem é o que está guardado neste aparelho
const SK = 'bancinha.nuvem', TAB = '/rest/v1/bancinha_progress';
let sess = null, aviso = '', rodando = null, denovo = false, relogio = null, mudou = 0;
let vez = 0; // muda quando a conta fecha ou troca: resposta atrasada da conta anterior é descartada
const quem = a => { try { return JSON.parse(atob(a.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''; } catch { return ''; } };
try {
  sess = JSON.parse(localStorage.getItem(SK));
  // versões antigas não anotavam a dona: tira do próprio acesso
  if (sess) { sess.id ||= quem(sess.a); if (sess.id && !localStorage.getItem(DONO)) localStorage.setItem(DONO, sess.id); }
} catch {}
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
function abrirSessao(j) { sess = { a: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, id: j.user?.id || sess?.id || quem(j.access_token), email: j.user?.email || sess?.email || '', ult: sess?.ult || 0 }; guardar(); }
async function ficha() {
  if (Date.now() < sess.exp - 60000) return sess.a;
  const n = vez, r = await pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: sess.r }) });
  if (n !== vez) throw new Error('trocou');
  if (r.ok) { abrirSessao(await r.json()); return sess.a; }
  if (r.status === 400 || r.status === 401 || r.status === 403) {
    // outra aba pode ter renovado o acesso antes: usa o que ela guardou, em vez de travar
    try { const s = JSON.parse(localStorage.getItem(SK)); if (s && s.r !== sess.r && s.id === sess.id) { sess = s; return ficha(); } } catch {}
    vez++; sess = null; guardar(); throw new Error('Entre de novo na sua conta.'); // trava, sem apagar nada
  }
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
  // Conta diferente da que usou este aparelho: apaga o que ficou, para uma pessoa nunca ver nem herdar o que é da outra.
  const id = j.user?.id || quem(j.access_token); let dono = ''; try { dono = localStorage.getItem(DONO) || ''; } catch {}
  const trocou = !!dono && dono !== id;
  if (trocou) { limpar(); await cofre.esvaziar(); }
  try { localStorage.setItem(DONO, id); } catch {}
  vez++; mudou = 0; abrirSessao(j); if (rodando) await rodando; await sincronizar();
  try { await cofre.destrancar(senha, id); } catch {}
  if (mudou) await sincronizar(); // a chave criptografada sobe já
  return trocou;
}
// Pede a senha de novo para abrir o cofre da chave neste aparelho.
export const confirmar = senha => sess ? entrar(sess.email, senha) : Promise.reject(new Error('Entre de novo na sua conta.'));
// Sair de verdade: primeiro garante que tudo subiu, depois limpa este aparelho. Ao entrar de novo, tudo volta da nuvem.
// Com chave antiga, ainda sem criptografia, a tela pede a senha antes, para ligar a chave à conta.
export async function sair() {
  for (let i = 0; i < 3; i++) { clearTimeout(relogio); if (rodando) await rodando; await sincronizar(); clearTimeout(relogio); if (!sess || aviso || !mudou) break; }
  if (!sess) throw new Error('Entre de novo na sua conta.'); // acesso venceu: trava, mas não apaga nada
  if (aviso || mudou) throw new Error('Preciso de internet para guardar tudo antes de sair. Tente de novo daqui a pouco.');
  if (cofre.situacao() === 'solta') throw new Error('Confirme a senha para guardar a sua chave antes de sair.');
  const a = sess.a; vez++; sess = null; denovo = false; guardar(); limpar(); await cofre.esvaziar();
  pedir('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: 'Bearer ' + a } }).catch(() => {});
}
// A senha é a mesma do Traço, e é lá que a senha nova é criada.
export async function esqueci(email) { await pedir('/auth/v1/recover?redirect_to=' + encodeURIComponent('https://nyxcodebea.github.io/traco/'), { method: 'POST', body: JSON.stringify({ email: email.trim() }) }); }

// Pergunta à nuvem se o acesso ainda vale. Se foi cancelado, a renovação é recusada e o app trava, sem apagar nada.
async function conferir() {
  const n = vez, a = await ficha(), r = await pedir('/auth/v1/user', { headers: { Authorization: 'Bearer ' + a } });
  if (n !== vez) throw new Error('trocou');
  if (r.status !== 401 && r.status !== 403) return a;
  sess.exp = 0; return ficha();
}
async function enviar(a, keepalive) {
  const r = await pedir(TAB + '?on_conflict=user_id', { method: 'POST', keepalive, headers: { Authorization: 'Bearer ' + a, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ data: E(), updated_at: new Date().toISOString() }) });
  if (!r.ok) throw new Error('envio ' + r.status);
}
export function sincronizar() {
  if (!sess) return Promise.resolve();
  if (rodando) { denovo = true; return rodando; }
  rodando = (async () => {
    let novo = false; const n = vez, valer = () => { if (n !== vez) throw new Error('trocou'); };
    try {
      const a = await conferir();
      const r = await pedir(TAB + '?select=data', { headers: { Authorization: 'Bearer ' + a } });
      if (r.status === 401 && sess) sess.exp = 0; // acesso recusado: na próxima, renova ou trava
      if (!r.ok) throw new Error('busca ' + r.status);
      const la = (await r.json())[0]?.data; valer();
      if (la) { const antes = JSON.stringify(E()), junto = juntar(E(), la); novo = JSON.stringify(junto) !== antes; if (novo) { trocar(junto); await cofre.carregar(); valer(); } }
      const v = mudou;
      if (sess) { await enviar(a); valer(); if (v === mudou) mudou = 0; sess.ult = Date.now(); guardar(); }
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
  if (!sess) return aviso;
  if (rodando) return 'Sincronizando...';
  if (aviso) return aviso;
  if (!sess.ult) return 'Ainda não sincronizado.';
  const d = new Date(sess.ult);
  return `Salvo na nuvem ${dia(d) === dia() ? 'hoje' : 'em ' + d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
}
// Saiu, travou ou trocou de conta em outra aba: esta aba acompanha, sem gravar nada por cima.
addEventListener('storage', ev => {
  if (sess && deOutraAba(ev)) return void cofre.carregar().then(() => avisar(true));
  if (ev.key !== SK && ev.key !== null) return;
  let s = null; try { s = JSON.parse(ev.newValue); } catch {}
  if (s && sess && s.id === sess.id) { sess = s; return; }
  vez++; sess = null; clearTimeout(relogio); location.reload();
});
