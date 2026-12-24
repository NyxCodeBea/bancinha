// Cofre da chave do Gemini. A chave só sai deste aparelho criptografada (AES-GCM de 256 bits).
// O segredo que abre o cofre nasce da senha da conta (PBKDF2) e nunca é enviado nem escrito em texto:
// fica no aparelho como uma chave que o navegador usa, mas não deixa copiar. No banco só há texto embaralhado.
import { E, salvar } from './estado.js';
const SOLTA = 'bancinha.gemini', BD = 'bancinha-cofre', VOLTAS = 600000;
let segredo = null, dono = '', clara = '', lida = null, falhou = null; // falhou: pacote que nem a senha atual abriu
const ler = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const tirar = k => { try { localStorage.removeItem(k); } catch {} };
const txt = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...u)), deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function banco(modo, f) {
  const limite = new Promise((_, erro) => setTimeout(() => erro(new Error('demorou')), 2500)); // o iPhone às vezes não responde: o app abre mesmo assim
  return Promise.race([limite, new Promise((ok, erro) => {
    const a = indexedDB.open(BD, 1);
    a.onupgradeneeded = () => a.result.createObjectStore('s'); a.onerror = () => erro(a.error); a.onblocked = () => erro(new Error('ocupado'));
    a.onsuccess = () => { const d = a.result, t = d.transaction('s', modo), r = f(t.objectStore('s')); t.oncomplete = () => { d.close(); ok(r.result); }; t.onabort = t.onerror = () => { d.close(); erro(t.error); }; };
  })]);
}
async function nascer(senha, uid) {
  const m = await crypto.subtle.importKey('raw', txt.encode(senha), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: txt.encode('bancinha|gemini|' + uid), iterations: VOLTAS }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function fechar(texto, s, uid) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return 'v1.' + b64(iv) + '.' + b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: txt.encode(uid) }, s, txt.encode(texto))));
}
async function abrir(pacote, s, uid) {
  try { const [v, iv, c] = pacote.split('.'); if (v !== 'v1') return ''; return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(iv), additionalData: txt.encode(uid) }, s, deB64(c))); }
  catch { return ''; }
}
const por = c => { E().chave = { c, ts: Date.now() }; lida = c; salvar(); };
const pacote = () => E().chave?.c || '';
// Chave das versões antigas, ainda sem criptografia: no aparelho (até a 1.3.0) ou na conta (1.4.0 e 1.4.1).
const antiga = () => E().chave?.k || ler(SOLTA);

// Lê o que está guardado. Roda ao abrir o app e sempre que chega algo novo da nuvem.
export async function carregar() {
  if (!segredo) { try { const g = await banco('readonly', l => l.get('atual')); if (g && g.dono === ler('bancinha.dono')) { segredo = g.segredo; dono = g.dono; } } catch {} }
  const p = pacote(), s = segredo;
  if (p === lida && (clara || !p)) return;
  const c = p && s ? await abrir(p, s, dono) : '';
  if (p === pacote() && s === segredo) { clara = c; lida = p; }
}
// Chamado no login, o único momento em que a senha existe no app. A senha não é guardada.
export async function destrancar(senha, uid) {
  const novo = await nascer(senha, uid), velho = dono === uid ? segredo : null, p = pacote(), solta = antiga();
  let c = p ? await abrir(p, novo, uid) : '', refazer = false;
  if (!c && p && velho) { c = await abrir(p, velho, uid); refazer = !!c; } // a senha mudou: troca a fechadura
  if (!c && solta) { c = solta; refazer = true; }
  const pronto = refazer ? await fechar(c, novo, uid) : '';
  if (refazer && await abrir(pronto, novo, uid) !== c) throw new Error('cofre'); // só troca a antiga depois de provar que a nova abre
  if (p !== pacote()) return destrancar(senha, uid); // chegou outra chave enquanto isso
  segredo = novo; dono = uid; clara = c; lida = p; falhou = p && !c ? p : null;
  try { await banco('readwrite', l => l.put({ segredo, dono }, 'atual')); } catch {}
  if (refazer) por(pronto);
  if (c) tirar(SOLTA);
}
export const chave = () => clara || antiga();
export const aberto = () => !!segredo;
// vazia: não há chave | pronta | solta: falta criptografar | trancada: falta a senha | perdida: a senha mudou e nada abre
export function situacao() {
  if (clara) return 'pronta';
  if (antiga()) return 'solta';
  return !pacote() ? 'vazia' : falhou === pacote() ? 'perdida' : 'trancada';
}
export async function guardar(k) {
  if (!segredo) throw new Error('Confirme a senha da conta para guardar a chave.');
  const s = segredo, c = await fechar(k, s, dono); if (s !== segredo) throw new Error('A conta mudou. Tente de novo.');
  clara = k; falhou = null; por(c); tirar(SOLTA);
}
export function apagarChave() { clara = ''; falhou = null; tirar(SOLTA); por(''); }
// Chave antiga que nunca subiu para a conta: ao sair, fica no aparelho até o próximo login, que a criptografa.
export const presa = () => !E().chave?.k && !clara && ler(SOLTA) ? [SOLTA, 'bancinha.dono'] : [];
export async function esvaziar() { segredo = null; dono = ''; clara = ''; lida = null; falhou = null; try { await banco('readwrite', l => l.clear()); } catch {} }
