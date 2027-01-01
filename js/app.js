import { E, salvar, dia, dataDe, salvou } from './estado.js';
import * as nuvem from './nuvem.js';
import * as ia from './ia.js';
import * as cofre from './cofre.js';
import { FICHAS, PERGUNTAS, CONFERIDO, carimbo } from './fichas.js';
import { semGente } from './palavras.js';
import { memoria, frescas, repete } from './repetidas.js';
import { filo, banca, balcao, predio, passaporte, marca, desenho, cor, bandeira, filoDorme, cenario, sono, envelope } from './arte.js';
const VERSAO = '1.8.0';
const $ = s => document.querySelector(s), app = $('#app'), folha = $('#folha');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ler = t => esc(semGente(t)); // para tudo o que vem de jornal ou da IA
const http = u => /^https:\/\//.test(u) ? esc(u) : '#';
const fora = (u, t, cls = 'link') => `<a class="${cls}" href="${http(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`;

// O app não abre dentro de outro site, para ninguém pôr uma tela falsa por cima.
if (self !== top) { document.body.textContent = 'Abra a Bancinha direto no endereço dela.'; throw new Error('dentro de outra página'); }

let aba = 'tec', pol = 'brasil', lugar = 'europa', lendo = null, vendo = null, acoes = {}, acoesF = {};
let banco = null, falhaBanco = '';
const fazendo = {}, erros = {};
let vez = 0, saindo = false; // vez: muda ao travar ou sair, para descartar cartinhas que cheguem atrasadas

// Títulos ficam sempre em uma linha: se não couber, a letra diminui.
// A letra só desce para outro tamanho da escala (20, 16, 14), nunca para um tamanho solto.
function caber(raiz) { for (const e of raiz.querySelectorAll('h1:not(.conta),h2,h3')) { e.style.fontSize = ''; const f = parseFloat(getComputedStyle(e).fontSize); for (const t of [16, 14]) if (t < f && e.scrollWidth > e.clientWidth) e.style.fontSize = t + 'px'; } }
document.fonts?.ready.then(() => { caber(app); caber(folha); }); addEventListener('resize', () => caber(app));
function pintar(html, a, novo) {
  const y = app.querySelector('.rola')?.scrollTop || 0, foco = document.activeElement?.dataset?.a;
  acoes = a; app.innerHTML = html; caber(app);
  const r = app.querySelector('.rola');
  if (!novo) { r.scrollTop = y; if (foco) app.querySelector(`[data-a="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true }); }
  else { const h = app.querySelector('h1'); h?.setAttribute('tabindex', '-1'); h?.focus({ preventScroll: true }); }
}
const clicar = mapa => ev => { const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return; const [n, v] = b.dataset.a.split(':'); mapa()[n]?.(v, b); };
app.addEventListener('click', clicar(() => acoes));
folha.addEventListener('click', ev => ev.target === folha ? fechar() : clicar(() => acoesF)(ev));
function abrir(html, a = {}) { acoesF = { fechar, ...a }; folha.innerHTML = `<div class="fl" role="dialog" aria-modal="true">${html}<button class="btn claro" data-a="fechar">Fechar</button></div>`; app.inert = true; caber(folha); const h = folha.querySelector('h2'); h?.setAttribute('tabindex', '-1'); h?.focus(); }
function fechar() { if (saindo) return; folha.innerHTML = ''; app.inert = false; desenhar(false); }
document.addEventListener('gesturestart', ev => ev.preventDefault()); // pinça no iPhone: aplicativo não dá zoom
addEventListener('keydown', e => { if (e.key === 'Escape' && folha.innerHTML) fechar(); });

// ---------- entrada ----------
// Sem entrar na conta, nada aparece: nem cartinhas, nem respostas, nem e-mail.
function entrada(msg = '') {
  vez++; ia.parar(); saindo = false; for (const s in fazendo) delete fazendo[s];
  folha.innerHTML = ''; app.inert = false;
  pintar(`<main class="tela"><form class="rola entrada" id="fl"><div class="fent">${filo}</div><h1 class="marca" aria-label="Bancinha">${marca}</h1>
  <div class="cartao"><label class="campo">E-mail<input id="mail" type="email" autocomplete="username" autocapitalize="off" required></label><label class="campo">Senha<input id="senha" type="password" autocomplete="current-password" required></label><p class="aviso" id="el" role="alert">${esc(msg)}</p></div>
  <button class="btn">Entrar</button><button type="button" class="link" data-a="esqueci">Esqueci a senha</button></form></main>`, {
    esqueci: async (_, b) => {
      const m = $('#mail').value.trim(), l = $('#el'); if (!m) { l.textContent = 'Escreva o seu e-mail primeiro.'; return; }
      b.disabled = true; try { await nuvem.esqueci(m); l.textContent = 'Se esse e-mail tiver conta, vai chegar um link. A senha nova é criada no Traço e vale em todos os apps.'; } catch { l.textContent = 'Sem internet agora. Tente de novo.'; } b.disabled = false;
    } }, true);
  $('#fl').onsubmit = async ev => {
    ev.preventDefault(); const b = $('#fl .btn'), l = $('#el'); b.disabled = true; b.textContent = 'Entrando...'; l.textContent = '';
    try { if (await nuvem.entrar($('#mail').value, $('#senha').value)) zerar(); if (!nuvem.conta()) throw new Error(nuvem.situacao()); abrirApp(); }
    catch (x) { if (l.isConnected) { l.textContent = x.message; b.disabled = false; b.textContent = 'Entrar'; } }
  };
}
const naEntrada = () => !!$('#mail');
// Volta a memória do app ao começo; as manchetes ficam, porque são públicas.
function zerar() { aba = 'tec'; pol = 'brasil'; lugar = 'europa'; lendo = vendo = null; for (const s in erros) delete erros[s]; }
async function abrirApp(sincronizar) {
  if (!nuvem.conta()) return entrada();
  desenhar(true);
  await Promise.all([banco ? 0 : buscar(), sincronizar ? Promise.race([nuvem.sincronizar(), new Promise(r => setTimeout(r, 6000))]) : 0]);
  if (nuvem.conta() && !folha.innerHTML) desenhar(false);
}

// ---------- notícias do dia ----------
// A edição leva a data em que o robô juntou as manchetes, para não misturar dois dias.
const hoje = () => banco ? dia(new Date(banco.em)) : dia();
const edicao = () => vendo || hoje();
const cartas = (s, d = edicao()) => E().ed[d]?.[s]?.itens || null;
// Só vale como lida se foi lida depois que esta edição ficou pronta.
const lida = (s, i, d = edicao()) => (E().lidas[`${d}-${s}-${i}`] || 0) >= (E().ed[d]?.[s]?.ts ?? Infinity);
// Edição com poucas cartinhas é refeita, no máximo duas vezes, para não gastar a cota.
const POUCO = { tec: 4, brasil: 2, mundo: 2, europa: 0, xangai: 0 };
const pronta = (s, d) => { const e = E().ed[d]?.[s]; 
  // A edição de hoje feita antes da 1.7.0 é refeita uma vez, só se repetiu notícia de outro dia.
  if (e && !e.r && d === hoje() && e.itens.some(c => repete(c, memoria(E().ed, d, s)))) return false;
  return !!e && (e.itens.length >= POUCO[s] || (e.vezes || 0) >= 2); };
// O que ainda não virou cartinha. Em morar fora, notícia velha demais não é mais novidade.
const PRAZO = { europa: 10, xangai: 30 };
const aContar = (s, m = memoria(E().ed, hoje(), s)) => { const t = new Date(); t.setDate(t.getDate() - (PRAZO[s] || 99)); return frescas(banco?.[s] || [], m).filter(x => x.d >= dia(t)); };
async function buscar() {
  try { const r = await fetch('noticias.json', { cache: 'no-cache', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw 0; banco = await r.json(); falhaBanco = ''; }
  catch { falhaBanco = 'Não consegui buscar as notícias. Confira a internet.'; }
}
let saidas = 0; // quantas vezes o app saiu da tela
async function preparar(s, denovo) {
  if (fazendo[s] || vendo || !banco || !ia.temChave() || pronta(s, hoje()) || (erros[s] && !denovo)) return;
  const d = hoje(), n = vez, s0 = saidas; fazendo[s] = true; erros[s] = ''; desenhar(false);
  try {
    if (!banco[s]?.length) throw new Error('Hoje não chegou notícia deste assunto.');
    const m = memoria(E().ed, d, s), novas = aContar(s, m), fora = s === 'europa' || s === 'xangai';
    if (!novas.length) throw new Error('Hoje ainda não chegou notícia nova deste assunto.');
    const itens = await (fora ? ia.morar(novas, s, m) : s === 'tec' ? ia.tecnologia(novas, m) : ia.politica(novas, s, m));
    if (n !== vez) return;
    const e = E().ed[d]?.[s], vezes = e && !e.r ? 1 : (e?.vezes || 0) + 1;
    if (!pronta(s, d)) { if (!e || !e.r || itens.length > e.itens.length) (E().ed[d] ||= {})[s] = { ts: Date.now(), itens, vezes, r: 1 }; else e.vezes = vezes; salvar(); }
  } catch (e) {
    if (n !== vez) return; erros[s] = e.message || 'Não deu certo agora. Tente de novo.';
    if (s0 !== saidas && !document.hidden && !denovo) { fazendo[s] = false; return preparar(s, true); } // o celular cortou o pedido quando o app saiu da tela
  }
  fazendo[s] = false; if (!folha.innerHTML) desenhar(false);
}
const dataLonga = k => { const t = dataDe(k).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', ''); return t[0].toUpperCase() + t.slice(1); };
const quando = () => vendo ? `Cartinhas de ${dataLonga(vendo).split(', ')[1]}` : banco && hoje() !== dia() ? `Cartinhas de ${dataLonga(hoje()).split(', ')[1]}` : dataLonga(dia());

// Dia da notícia: hoje, ontem ou a data.
const ontem = () => { const t = new Date(); t.setDate(t.getDate() - 1); return dia(t); };
const diaDela = d => !d ? '' : d >= dia() ? 'hoje' : d === ontem() ? 'ontem' : dataLonga(d).split(', ')[1];
const manchetes = l => l.map(x => `<a class="cru" href="${http(x.l)}" target="_blank" rel="noopener noreferrer"><b>${ler(x.t)}</b><span>${[esc(x.f), diaDela(x.d)].filter(Boolean).join(' · ')}</span></a>`).join('');
const cru = s => manchetes(frescas(banco?.[s] || [], memoria(E().ed, hoje(), s)).slice(0, 12));
// Morar fora: as de hoje e ontem em cima; o resto vem depois, com a data, para não parecer novo.
function caminho() {
  const l = restantes(); const novas = l.filter(x => x.d >= ontem()), velhas = l.filter(x => x.d < ontem());
  return (novas.length ? `<h2>Outras manchetes</h2>${manchetes(novas)}` : '') + (velhas.length ? `<button class="btn claro" data-a="velhas">Manchetes dos últimos dias</button>` : '');
}
const FALTA = {
  vazia: '<h2>Falta a chave da Filó</h2><p>Ela usa uma chave grátis do Google para explicar as notícias para você.</p><button class="btn" data-a="ajustes">Colocar a chave</button><button class="link" data-a="guia">Como crio a minha?</button>',
  trancada: '<h2>A Filó precisa da senha</h2><p>Sua chave está guardada na conta. Confirme a senha para usar neste aparelho. Se você trocou a senha, use a nova.</p><button class="btn" data-a="ajustes">Confirmar a senha</button>',
  perdida: '<h2>A chave não abre mais</h2><p>A senha da conta mudou, e a chave guardada ficou trancada. Cole a chave outra vez.</p><button class="btn" data-a="ajustes">Colar a chave</button>' };
// Chave das versões antigas: continua funcionando, e este aviso pede a senha uma vez.
const proteger = () => cofre.situacao() === 'solta' ? '<div class="palavra"><h3>Proteja a sua chave</h3><p>Confirme a senha uma vez para criptografar a chave do Gemini.</p><button class="btn sol" data-a="ajustes">Confirmar a senha</button></div>' : '';
// O que aparece quando ainda não há cartinhas: carregando, erro, falta da chave ou falta de internet.
// Na casa, o aviso mora no cartão da cena, onde a Filó já está.
function espera(s) {
  const m = miolo(s); return `<div class="cartao centro"${m.voa ? ' role="status"' : ''}><div class="fmed${m.voa ? ' voa' : ''}">${filo}</div>${m.h}</div>${m.depois}`;
}
function miolo(s) {
  if (falhaBanco && !banco) return { h: `<p>${falhaBanco}</p><button class="btn" data-a="recarregar">Tentar de novo</button>`, depois: '' };
  if (fazendo[s] || !banco) return { voa: true, h: '<h2>Separando as cartinhas</h2><p>A Filó está lendo os jornais e escrevendo tudo de um jeito fácil. Leva até um minutinho.</p>', depois: banco ? `<h2>Manchetes enquanto isso</h2>${cru(s)}` : '' };
  if (!ia.temChave()) return { h: FALTA[cofre.situacao()] || FALTA.vazia, depois: `<h2>Manchetes de hoje</h2>${cru(s)}` };
  return { h: `<p>${esc(erros[s] || 'As cartinhas ainda não estão prontas.')}</p><button class="btn" data-a="tentar:${s}">Tentar de novo</button>`, depois: `<h2>Manchetes de hoje</h2>${cru(s)}` };
}
const palavrinha = (p, s, t = 'Palavrinha') => p && s ? `<div class="palavra"><h3>${t}: ${ler(p)}</h3><p>${ler(s)}</p></div>` : '';
const rodapeIA = `<p class="mini">Resumos escritos por IA, que às vezes erra. Na dúvida, abra a original.</p>`;
const antigas = () => Object.keys(E().ed).filter(k => k !== hoje()).length || vendo ? `<button class="btn claro" data-a="dias">Cartinhas de outros dias</button>` : '';

const MENU = [['tec', 'Tecnologia', '<rect x="6" y="6" width="14" height="14" rx="4"/><path d="M10 2v4M16 2v4M10 20v4M16 20v4M2 10h4M2 16h4M20 10h4M20 16h4"/>'], ['politica', 'Política', '<path d="M3 10l10-7 10 7zM6 10v10M13 10v10M20 10v10M3 23h20"/>'], ['fora', 'Morar fora', '<rect x="3" y="8" width="20" height="15" rx="4"/><path d="M9 8V5q0-2 2-2h4q2 0 2 2v3M3 15h20"/>']];
const nav = () => `<nav class="nav" aria-label="Abas">${MENU.map(([k, n, d]) => `<button data-a="ir:${k}" ${aba === k ? 'aria-current="page"' : ''}><i><svg viewBox="0 0 26 26" aria-hidden="true">${d}</svg></i>${n}</button>`).join('')}</nav>`;
const engrenagem = `<button class="redondo eng" data-a="ajustes" aria-label="Ajustes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg></button>`;
const par = (a, v, ops) => `<div class="par">${ops.map(([k, n]) => `<button data-a="${a}:${k}" aria-pressed="${v === k}">${n}</button>`).join('')}</div>`;
const tela = (titulo, topo, corpo, novo) => pintar(`<div class="tela"><main class="rola"><header class="topo">${titulo}${engrenagem}</header>${topo}<div class="corpo">${corpo}</div></main>${nav()}</div>`, ACOES, novo);
const SETA = '<span class="seta"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M8 4l7 7-7 7"/></svg></span>';

// ---------- luz da casa ----------
// A cena acompanha a hora. Tocar 5 vezes na data testa as três luzes; depois, cada toque passa para a próxima.
const LUZES = ['manha', 'tarde', 'noite'], NOMES = { manha: 'manhã', tarde: 'tarde', noite: 'noite' };
let teste = null, toques = 0, soltou = 0;
const luz = () => { const h = new Date().getHours(); return teste || (h >= 5 && h < 12 ? 'manha' : h >= 12 && h < 18 ? 'tarde' : 'noite'); };
const textoData = () => teste ? `Teste da luz: ${NOMES[teste]}` : quando();
function acender() { const c = app.querySelector('.cena[data-luz]'); if (c) c.dataset.luz = luz(); const d = app.querySelector('.data'); if (d) d.textContent = textoData(); }
function tocarData() {
  clearTimeout(soltou);
  if (teste) teste = LUZES[LUZES.indexOf(teste) + 1] || null;
  else if (++toques >= 5) { teste = LUZES[0]; toques = 0; } else soltou = setTimeout(() => { toques = 0; }, 1500);
  acender();
}
setInterval(acender, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) acender(); });
// Cartão principal: folhas de jornal atrás, a cena em cima e as informações embaixo.
const palco = (cena, dentro, cls = '') => `<section class="palco ${cls}"><i class="atras"></i><i class="atras"></i><div class="frente">${cena}<div class="miolo">${dentro}</div></div></section>`;
const casa = () => `<div class="cena" data-luz="${luz()}">${cenario}<div class="mascote"><div class="luz dia">${filo}</div><div class="luz noite">${filoDorme}</div></div>${sono}</div>`;

function tec(novo) {
  const c = fazendo.tec ? null : cartas('tec'), n = c?.length || 0, l = c ? c.filter((_, i) => lida('tec', i)).length : 0;
  const falta = n - l, prox = c ? c.findIndex((_, i) => !lida('tec', i)) : -1, m = c ? null : miolo('tec'), s = k => k === 1 ? '' : 's';
  const fim = i => lida('tec', i) ? VISTO : SETA;
  const item = (x, i) => `<button class="item" data-a="ler:${i}"><span class="quadro" style="--c:${cor(x.des)}">${desenho(x.des)}</span><span class="txt"><h3>${ler(x.titulo)}</h3><p>${ler(x.resumo)}</p></span>${fim(i)}</button>`;
  const dentro = c ? `<h1 class="conta"><b>${falta || n}</b> cartinha${s(falta || n)} ${falta ? 'para ler' : `lida${s(n)}`}</h1>
    <div class="fila" role="img" aria-label="${l} de ${n} lidas">${c.map((_, i) => envelope(lida('tec', i))).join('')}</div>
    ${falta ? `<div><p class="det">${l ? 'A próxima é' : 'A primeira é'}</p><h2>${ler(c[prox].titulo)}</h2></div><button class="btn" data-a="ler:${prox}">Abrir a cartinha</button>` : `<p>${vendo ? 'Você leu tudo deste dia.' : 'Você leu tudo. Amanhã tem mais.'}</p>`}` : `<div class="centro"${m.voa ? ' role="status"' : ''}>${m.h}</div>`;
  tela(`<button class="data" data-a="luz">${textoData()}</button>`, palco(casa(), dentro),
    proteger() + (c ? `<h2>Todas as cartinhas</h2>${c.map(item).join('')}${palavrinha(c.find(x => x.palavra)?.palavra, c.find(x => x.palavra)?.sig, 'Palavrinha do dia')}${rodapeIA}` : m.depois) + antigas(), novo);
}
const VISTO = '<svg class="visto" viewBox="0 0 24 24" role="img" aria-label="Lida"><circle cx="12" cy="12" r="11"/><path d="M7 12l4 4 6-7"/></svg>';
function noticia(novo) {
  const i = lendo, x = cartas('tec')?.[i]; if (!x) { lendo = null; return tec(true); }
  pintar(`<div class="tela"><main class="rola"><header class="topo"><button class="redondo" data-a="voltar" aria-label="Voltar"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4l-7 7 7 7"/></svg></button><span class="pilula">1 minutinho</span><span class="redondo vazio"></span></header>
  <div class="capa" style="--c:${cor(x.des)}"><i></i>${desenho(x.des)}</div>
  <article class="corpo leitura"><h1>${ler(x.titulo)}</h1><section class="cartao"><h2>O que aconteceu</h2><p>${ler(x.aconteceu)}</p></section>
  <div class="comose"><div>${filo}</div><section><h2>É como se fosse</h2><p>${ler(x.comose)}</p></section></div>
  <section class="cartao"><h2>Por que isso importa</h2><p>${ler(x.importa)}</p></section>${palavrinha(x.palavra, x.sig)}
  <button class="btn preto" data-a="entendi">${lida('tec', i) ? 'Cartinha lida' : 'Entendi!'}</button>
  ${x.fs.map(f => fora(f.l, `Ler a original: ${esc(f.f)}`)).join('')}${rodapeIA}</article></main></div>`, ACOES, novo);
}
const PASSO = { aprovou: 'ok', agora: 'ja', depois: '' };
function politica(novo) {
  const c = fazendo[pol] ? null : cartas(pol);
  const carta = (x, i) => `<div><h2>${ler(x.titulo)}</h2><p class="fato">${ler(x.fato)}</p></div>
  ${x.apoia || x.critica ? `<div class="lados"><div class="la"><h3>Quem apoia diz</h3><p>${ler(x.apoia || 'As notícias de hoje não contaram.')}</p></div><div class="lc"><h3>Quem critica diz</h3><p>${ler(x.critica || 'As notícias de hoje não contaram.')}</p></div></div>` : ''}
  ${x.lei ? `<div><h3>O caminho até virar lei</h3><div class="passos">${['Câmara', 'Senado', 'Presidência'].map((n, k) => `<div>${n}<i class="${PASSO[x.lei[k]]}">${x.lei[k] === 'aprovou' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12l4 4 8-8"/></svg>' : k + 1}</i><span>${esc(x.lei[k])}</span></div>`).join('')}</div></div>` : ''}
  <div class="muda"><h3>O que muda para você</h3><p>${ler(x.muda)}</p></div>${x.palavra && x.sig ? `<p class="dic"><b>${ler(x.palavra)}:</b> ${ler(x.sig)}</p>` : ''}
  <button class="btn rosa" data-a="fontes:${i}">${x.fs.length > 1 ? `Ver as ${x.fs.length} fontes` : 'Ver a fonte'}</button>`;
  const cena = `<div class="cena capitolio">${predio}<div class="mascote">${filo}</div></div>`;
  tela('<h1>Política</h1>', `<div class="faixa">${par('pol', pol, [['brasil', 'Brasil'], ['mundo', 'Mundo']])}</div>${c ? palco(cena, `<p class="det">${vendo || hoje() !== dia() ? `${quando()}, assunto` : 'Assunto'} 1 de ${c.length}</p>${carta(c[0], 0)}`, 'alto') : ''}`,
    (c ? c.slice(1).map((x, i) => `<article class="cartao"><p class="det">Assunto ${i + 2} de ${c.length}</p>${carta(x, i + 1)}</article>`).join('') + rodapeIA : espera(pol)) + antigas(), novo);
}

// ---------- morar fora ----------
const respostas = () => E().sobre?.r || null;
const selo = c => c ? `<span class="selo" style="color:${c.cor}">${c.t}</span>` : '';
const restantes = () => { const usadas = new Set((cartas(lugar, hoje()) || []).flatMap(x => x.fs.map(f => f.l))); return (banco?.[lugar] || []).filter(x => !usadas.has(x.l)); };
const velhasDaqui = () => restantes().filter(x => x.d < ontem());
// As novidades explicadas pela Filó, com o mesmo cartão da Política.
function explicadas() {
  const s = lugar, c = fazendo[s] ? null : cartas(s, hoje()), nada = '<div class="cartao centro"><p>Hoje não chegou novidade para este plano. Amanhã a Filó procura de novo.</p></div>';
  const t = '<h2>O que há de novo</h2>';
  if (!c) { if (banco && !fazendo[s] && ia.temChave() && !aContar(s).length) return t + nada; const m = miolo(s); return `${t}<div class="cartao centro"${m.voa ? ' role="status"' : ''}>${m.voa ? `<div class="fmed voa">${filo}</div>` : ''}${m.h}</div>`; }
  return t + (c.length ? c.map((x, i) => `<article class="cartao"><p class="det">${[esc(x.fs[0].f), diaDela(x.fs[0].d)].filter(Boolean).join(' · ')}</p><div><h2>${ler(x.titulo)}</h2><p class="fato">${ler(x.fato)}</p></div>
  <div class="muda"><h3>O que pode mudar para você</h3><p>${ler(x.muda)}</p></div>${x.palavra && x.sig ? `<p class="dic"><b>${ler(x.palavra)}:</b> ${ler(x.sig)}</p>` : ''}
  ${fora(x.fs[0].l, 'Ler a original', 'btn rosa')}</article>`).join('') + '<p class="mini">Resumos escritos por IA, que às vezes erra. Antes de decidir, confira no site oficial.</p>' : nada);
}
function morar(novo) {
  const r = respostas(), fs = FICHAS.filter(f => f.lugar === lugar);
  const hsk = Number(r?.hsk || 0);
  const carta = (f, cls) => `<button class="ficha ${cls}" data-a="ficha:${f.id}"><span class="cab">${bandeira(f)}<span class="txt"><h2>${f.nome}</h2><p>${f.tipo}</p></span></span><p>${f.texto}</p><span class="linha"><span><b>${f.num()}</b><small>${f.sub()}</small></span>${selo(carimbo(f, r))}</span></button>`;
  const cena = `<div class="cena viagem">${passaporte}<div class="mascote">${filo}</div></div>`;
  tela('<h1>Morar fora</h1>', `<div class="faixa">${par('lugar', lugar, [['europa', 'Europa'], ['xangai', 'Xangai']])}</div>${palco(cena, `<p class="det">Um passinho por vez.</p>${carta(fs[0], '')}`)}`,
    `${explicadas()}<h2>Outros caminhos</h2>${r ? '' : `<div class="palavra"><h3>Ganhe os seus carimbos</h3><p>São ${PERGUNTAS.length} perguntinhas. As respostas ficam guardadas na sua conta.</p><button class="btn sol" data-a="perguntas">Responder</button></div>`}
    ${fs.slice(1).map(f => carta(f, 'cartao')).join('')}
    ${lugar === 'xangai' && r ? `<div class="palavra"><h3>Seu mandarim até o HSK 4</h3><p>Cada aula no Traço deixa você mais pertinho da bolsa.</p><div class="hsk">${[1, 2, 3, 4].map(n => `<span class="${n <= hsk ? 'ok' : ''}">HSK ${n}</span>`).join('')}</div></div>` : ''}
    ${r ? '<button class="btn claro" data-a="perguntas">Mudar minhas respostas</button>' : ''}
    ${caminho()}<p class="mini">Fichas conferidas em ${CONFERIDO}. As regras mudam: confirme no site oficial antes de decidir.</p>`, novo);
}
function ficha(id) {
  const f = FICHAS.find(x => x.id === id), c = carimbo(f, respostas());
  abrir(`<span class="cab">${bandeira(f)}<span class="txt"><h2>${f.nome}</h2><p>${f.tipo}</p></span>${selo(c)}</span>
  ${c ? `<div class="muda"><h3>${c.falta.length ? 'O que falta para você' : 'Pelas suas respostas, encaixa'}</h3>${c.falta.length ? `<ul>${c.falta.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p>Agora é conferir os documentos no site oficial.</p>'}</div>` : ''}
  <section><h3>Para quem é</h3><p>${f.quem}</p></section><section><h3>O que pedem</h3><ul>${f.precisa.map(t => `<li>${t}</li>`).join('')}</ul></section>
  <section><h3>Como funciona depois</h3><p>${f.depois}</p></section><section><h3>Bom saber</h3><p>${f.dica}</p></section>
  ${fora(f.link, `Abrir: ${f.site}`, 'btn')}<p class="mini">Conferido em ${CONFERIDO}. Lista resumida, sem valor de orientação jurídica.</p>`);
}
function perguntas() {
  const r = respostas() || {};
  abrir(`<h2>Perguntinhas</h2><p>Só para carimbar as fichas. As respostas ficam guardadas na sua conta, e só você vê.</p><form id="fp">${PERGUNTAS.map(q => q.num
    ? `<label class="campo">${q.p}<input type="number" inputmode="numeric" min="0" max="9999999" name="${q.k}" value="${esc(r[q.k] ?? '')}" required></label>`
    : `<fieldset><legend>${q.p}</legend><div class="ops">${q.o.map(([v, t]) => `<label><input type="radio" name="${q.k}" value="${v}" ${r[q.k] === v ? 'checked' : ''} required><span>${t}</span></label>`).join('')}</div></fieldset>`).join('')}<button class="btn">Carimbar</button></form>`);
  $('#fp').onsubmit = e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); for (const q of PERGUNTAS) if (q.num) d[q.k] = Number(d[q.k]) || 0;
    E().sobre = { r: d, ts: Date.now() }; salvar(); fechar();
  };
}

// ---------- outros dias, fontes e ajustes ----------
function dias() {
  const ks = [...new Set([hoje(), ...Object.keys(E().ed)])].sort().reverse();
  abrir(`<h2>Outros dias</h2><p>Ficam guardadas as últimas 7 edições.</p>${ks.map(k => `<button class="btn claro" data-a="dia:${esc(k)}">${k === hoje() ? 'As mais novas' : esc(dataLonga(k))}</button>`).join('')}`, { dia: k => { vendo = k === hoje() ? null : k; lendo = null; fechar(); desenhar(true); } });
}
function fontes(i) {
  const x = cartas(pol)[i];
  abrir(`<h2>De onde veio</h2><p>${x.fs.length > 1 ? 'Estes jornais falaram do assunto. Vale comparar.' : 'Só um jornal da nossa lista falou deste assunto hoje.'}</p>${x.fs.map(f => `<a class="cru" href="${http(f.l)}" target="_blank" rel="noopener noreferrer"><b>${ler(f.t)}</b><span>${esc(f.f)}</span></a>`).join('')}`);
}
function ajustes() {
  const c = nuvem.conta(); if (!c) return entrada();
  abrir(`<h2>Ajustes</h2>
  <section><h3>Chave do Gemini</h3>${chaveUI()}<p class="aviso" id="ak" role="status"></p></section>
  <section><h3>Sua conta</h3><p class="email">${esc(c.email)}</p><p class="mini esq" id="sit" role="status">${esc(nuvem.situacao())}</p><button class="btn claro" data-a="sair">Sair da conta</button></section>
  ${salvou ? '' : '<p class="aviso">Este aparelho não está deixando guardar. Confira se não está em aba anônima.</p>'}<p class="mini">Bancinha ${VERSAO}</p>`,
  { guia, tirar: perguntarTirar, sair: perguntarSair });
  const fk = $('#fk');
  if (fk) fk.onsubmit = e => { e.preventDefault(); guardarChave($('#chave').value, fk.querySelector('button')); };
  const fs = $('#fs'); if (fs) fs.onsubmit = async e => {
    e.preventDefault(); const b = fs.querySelector('button'); b.disabled = true; $('#ak').textContent = 'Conferindo a senha...';
    try { await nuvem.confirmar($('#senha2').value); if (nuvem.conta()) ajustes(); } catch (x) { if (b.isConnected) { b.disabled = false; $('#ak').textContent = x.message; } }
  };
}
// ---------- chave da Filó ----------
const SENHA2 = '<label class="campo">Senha da conta<input id="senha2" type="password" autocomplete="current-password" required></label>';
const TIRAR = '<button class="btn claro" data-a="tirar">Apagar a chave</button>';
function chaveUI() {
  const s = cofre.situacao(), colar = `<button class="btn claro" data-a="guia">Como crio a minha?</button><form id="fk"><label class="campo">Cole a chave aqui<input id="chave" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>${cofre.aberto() ? '' : SENHA2}<button class="btn">Guardar a chave</button></form>`;
  const confirmar = `<form id="fs">${SENHA2}<button class="btn">Confirmar a senha</button></form>${TIRAR}`;
  if (s === 'pronta') return `<p>A Filó já tem a chave. Ela fica criptografada na sua conta e vale em qualquer celular.</p>${TIRAR}`;
  if (s === 'solta') return `<p>A chave está funcionando. Falta um passo: confirme a senha uma vez para criptografar.</p>${confirmar}`;
  if (s === 'trancada') return `<p>Sua chave está guardada na conta. Confirme a senha para usar neste aparelho. Se você trocou a senha, use a nova.</p>${confirmar}`;
  if (s === 'perdida') return `<p>A senha da conta mudou, e a chave guardada não abre mais. É uma proteção. Cole a chave outra vez ou crie uma nova.</p>${colar}`;
  return `<p>A Filó usa uma chave grátis do Google, que é só sua. Ela fica criptografada na sua conta e vale em qualquer celular.</p>${colar}`;
}
const PASSOS_CHAVE = [
  ['Abra o site do Google', 'Toque no botão aqui embaixo e entre com a sua conta do Google.'],
  ['Aceite os termos', 'Só aparece na primeira vez.'],
  ['Encontre a sua chave', 'O site costuma criar uma sozinho. Se não houver nenhuma, toque em “Create API key”, que quer dizer “criar chave”.'],
  ['Copie a chave', 'É um texto comprido, de letras e números. Copie inteira.'],
  ['Volte e cole aqui', 'Em Ajustes, cole no campo da chave e toque em Guardar a chave.']];
function guia() {
  abrir(`<h2>Criar a minha chave</h2><p>Leva poucos minutos e é grátis.</p><ol class="guia">${PASSOS_CHAVE.map(([t, p], i) => `<li><i>${i + 1}</i><div><b>${t}</b><p>${p}</p></div></li>`).join('')}</ol>
  <div class="muda"><h3>Cuide dela como uma senha</h3><p>Não mande para ninguém, nem por mensagem. Se o site oferecer plano pago ou pedir cartão, não aceite: a parte grátis basta.</p></div>
  ${fora('https://aistudio.google.com/apikey', 'Abrir o site do Google', 'btn')}<button class="btn claro" data-a="ja">Já tenho a chave</button>`, { ja: ajustes });
}
function perguntarTirar() {
  abrir('<h2>Apagar a chave?</h2><p>Ela sai da sua conta e de todos os aparelhos. Para a Filó voltar a explicar, você vai precisar colar uma chave.</p><button class="btn rosa" data-a="sim">Apagar a chave</button>', { sim: () => { ia.tirarChave(); ajustes(); } });
}
function perguntarSair() {
  abrir(`<h2>Sair da conta?</h2><p>Guardo tudo na sua conta e limpo este aparelho. Quando você entrar de novo, aqui ou em outro celular, volta tudo, até a chave do Gemini.</p>${cofre.situacao() === 'solta' ? '<label class="campo">Confirme a senha para guardar a chave<input id="senha4" type="password" autocomplete="current-password"></label>' : ''}<p class="aviso" id="es" role="alert"></p><button class="btn rosa" data-a="sim">Sair da conta</button>`, {
    sim: async (_, b) => {
      saindo = true; b.disabled = true; b.textContent = 'Guardando tudo...'; $('#es').textContent = '';
      try {
        const s = $('#senha4');
        if (s && cofre.situacao() === 'solta') { if (!s.value) throw new Error('Escreva a senha da conta para guardar a chave.'); await nuvem.confirmar(s.value); }
        await nuvem.sair(); zerar(); entrada();
      }
      catch (x) { saindo = false; if (b.isConnected) { $('#es').textContent = x.message; b.disabled = false; b.textContent = 'Sair da conta'; } }
    } });
}
async function guardarChave(k, b) {
  b.disabled = true; $('#ak').textContent = 'Testando a chave...';
  try { if (!cofre.aberto()) await nuvem.confirmar($('#senha2').value); await ia.salvarChave(k); if (!nuvem.conta()) return; for (const s in erros) erros[s] = ''; fechar(); desenhar(true); } catch (e) { if (b.isConnected) { b.disabled = false; $('#ak').textContent = e.message; } }
}

const ACOES = {
  velhas: () => abrir(`<h2>Dos últimos dias</h2>${manchetes(velhasDaqui())}`),
  luz: tocarData,
  ir: k => { if (aba === k && !lendo) $('.rola').scrollTo({ top: 0 }); aba = k; lendo = null; desenhar(true); }, ajustes, guia, dias, perguntas, ficha, fontes,
  ler: i => { lendo = Number(i); desenhar(true); }, voltar: () => { lendo = null; desenhar(true); },
  entendi: () => { E().lidas[`${edicao()}-tec-${lendo}`] = Date.now(); salvar(); lendo = null; desenhar(true); },
  pol: k => { pol = k; desenhar(true); }, lugar: k => { lugar = k; desenhar(true); },
  tentar: s => preparar(s, true), recarregar: async (_, b) => { b.disabled = true; await buscar(); desenhar(true); },
};
function desenhar(novo) {
  if (!nuvem.conta()) return entrada(nuvem.situacao());
  if (aba === 'fora') { morar(novo); return void preparar(lugar); }
  if (aba === 'politica') { politica(novo); return void preparar(pol); }
  lendo !== null ? noticia(novo) : tec(novo); preparar('tec');
}
nuvem.aoSincronizar(mudou => {
  if (naEntrada()) return;
  if (!nuvem.conta()) return entrada(nuvem.situacao()); // acesso venceu: trava, e ao entrar continua de onde parou
  const s = $('#sit'); if (s) s.textContent = nuvem.situacao();
  if (mudou && !folha.innerHTML && lendo === null) desenhar(false);
});
// Ao voltar para o app, o que falhou é tentado de novo sozinho.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saidas++; return; }
  if (!nuvem.conta() || !Object.values(erros).some(Boolean)) return;
  for (const s in erros) erros[s] = ''; if (!folha.innerHTML) desenhar(false);
});
// Ao voltar para o app em outro dia, busca as notícias novas.
document.addEventListener('visibilitychange', async () => { if (document.hidden || !nuvem.conta() || (banco && hoje() === dia())) return; const antes = banco?.em; await buscar(); if (nuvem.conta() && banco?.em !== antes && lendo === null && !folha.innerHTML) desenhar(false); });
if (nuvem.conta()) await cofre.carregar();
abrirApp(true);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
