import { E, salvar, dia, dataDe, salvou } from './estado.js';
import * as nuvem from './nuvem.js';
import * as ia from './ia.js';
import { FICHAS, PERGUNTAS, CONFERIDO, carimbo } from './fichas.js';
import { filo, banca, balcao, predio, passaporte, marca, desenho, cor, bandeira } from './arte.js';
const VERSAO = '1.2.0';
const $ = s => document.querySelector(s), app = $('#app'), folha = $('#folha');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const http = u => /^https:\/\//.test(u) ? esc(u) : '#';
const fora = (u, t, cls = 'link') => `<a class="${cls}" href="${http(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`;

let aba = 'tec', pol = 'brasil', lugar = 'europa', lendo = null, vendo = null, acoes = {}, acoesF = {};
let banco = null, falhaBanco = '';
const fazendo = {}, erros = {};
let vez = 0, saindo = false; // vez: muda ao travar ou sair, para descartar cartinhas que cheguem atrasadas

// Títulos ficam sempre em uma linha: se não couber, a letra diminui.
function caber(raiz) { for (const e of raiz.querySelectorAll('h1,h2,h3')) { e.style.fontSize = ''; let f = parseFloat(getComputedStyle(e).fontSize); while (e.scrollWidth > e.clientWidth && f > 12) e.style.fontSize = (f -= .5) + 'px'; } }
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
const POUCO = { tec: 4, brasil: 2, mundo: 2 };
const pronta = (s, d) => { const e = E().ed[d]?.[s]; return !!e && (e.itens.length >= POUCO[s] || (e.vezes || 0) >= 2); };
async function buscar() {
  try { const r = await fetch('noticias.json', { cache: 'no-cache' }); if (!r.ok) throw 0; banco = await r.json(); falhaBanco = ''; }
  catch { falhaBanco = 'Não consegui buscar as notícias. Confira a internet.'; }
}
async function preparar(s, denovo) {
  if (fazendo[s] || vendo || !banco || !ia.temChave() || pronta(s, hoje()) || (erros[s] && !denovo)) return;
  const d = hoje(), n = vez; fazendo[s] = true; erros[s] = ''; desenhar(false);
  try {
    if (!banco[s]?.length) throw new Error('Hoje não chegou notícia deste assunto.');
    const itens = await (s === 'tec' ? ia.tecnologia(banco.tec) : ia.politica(banco[s], s));
    if (n !== vez) return;
    const e = E().ed[d]?.[s], vezes = (e?.vezes || 0) + 1;
    if (!pronta(s, d)) { if (!e || itens.length > e.itens.length) (E().ed[d] ||= {})[s] = { ts: Date.now(), itens, vezes }; else e.vezes = vezes; salvar(); }
  } catch (e) { if (n !== vez) return; erros[s] = e.message || 'Não deu certo agora. Tente de novo.'; }
  fazendo[s] = false; desenhar(false);
}
const dataLonga = k => { const t = dataDe(k).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', ''); return t[0].toUpperCase() + t.slice(1); };
const quando = () => vendo ? `Cartinhas de ${dataLonga(vendo).split(', ')[1]}` : banco && hoje() !== dia() ? `Cartinhas de ${dataLonga(hoje()).split(', ')[1]}` : dataLonga(dia());

const cru = s => (banco?.[s] || []).slice(0, 12).map(x => `<a class="cru" href="${http(x.l)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.t)}</b><span>${esc(x.f)}</span></a>`).join('');
// O que aparece quando ainda não há cartinhas: carregando, erro, falta da chave ou falta de internet.
function espera(s) {
  if (falhaBanco && !banco) return `<div class="cartao centro"><div class="fmed">${filo}</div><p>${falhaBanco}</p><button class="btn" data-a="recarregar">Tentar de novo</button></div>`;
  if (fazendo[s] || !banco) return `<div class="cartao centro" role="status"><div class="fmed voa">${filo}</div><h2>Separando as cartinhas</h2><p>A Filó está lendo os jornais e escrevendo tudo de um jeito fácil. Leva até um minutinho.</p></div>`;
  if (!ia.temChave()) return `<div class="cartao centro"><div class="fmed">${filo}</div><h2>Falta a chave da Filó</h2><p>Com a chave grátis do Gemini, ela explica as notícias para você.</p><button class="btn" data-a="ajustes">Colocar a chave</button></div><h2>Manchetes de hoje</h2>${cru(s)}`;
  return `<div class="cartao centro"><div class="fmed">${filo}</div><p>${esc(erros[s] || 'As cartinhas ainda não estão prontas.')}</p><button class="btn" data-a="tentar:${s}">Tentar de novo</button></div><h2>Manchetes de hoje</h2>${cru(s)}`;
}
const palavrinha = (p, s, t = 'Palavrinha') => p && s ? `<div class="palavra"><h3>${t}: ${esc(p)}</h3><p>${esc(s)}</p></div>` : '';
const rodapeIA = `<p class="mini">Resumos escritos por IA, que às vezes erra. Na dúvida, abra a original.</p>`;
const antigas = () => Object.keys(E().ed).filter(k => k !== hoje()).length || vendo ? `<button class="btn claro" data-a="dias">Cartinhas de outros dias</button>` : '';

const MENU = [['tec', 'Tecnologia', '<rect x="6" y="6" width="14" height="14" rx="4"/><path d="M10 2v4M16 2v4M10 20v4M16 20v4M2 10h4M2 16h4M20 10h4M20 16h4"/>'], ['politica', 'Política', '<path d="M3 10l10-7 10 7zM6 10v10M13 10v10M20 10v10M3 23h20"/>'], ['fora', 'Morar fora', '<rect x="3" y="8" width="20" height="15" rx="4"/><path d="M9 8V5q0-2 2-2h4q2 0 2 2v3M3 15h20"/>']];
const nav = () => `<nav class="nav" aria-label="Abas">${MENU.map(([k, n, d]) => `<button data-a="ir:${k}" ${aba === k ? 'aria-current="page"' : ''}><i><svg viewBox="0 0 26 26" aria-hidden="true">${d}</svg></i>${n}</button>`).join('')}</nav>`;
const engrenagem = `<button class="redondo eng" data-a="ajustes" aria-label="Ajustes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg></button>`;
const par = (a, v, ops) => `<div class="par">${ops.map(([k, n]) => `<button data-a="${a}:${k}" aria-pressed="${v === k}">${n}</button>`).join('')}</div>`;
const tela = (titulo, topo, corpo, novo) => pintar(`<div class="tela"><main class="rola"><header class="topo">${titulo}${engrenagem}</header>${topo}<div class="corpo">${corpo}</div></main>${nav()}</div>`, ACOES, novo);
const heroi = (cls, fala, botoes, arte) => `<div class="heroi ${cls}"><div><p>${fala}</p>${botoes}</div><div class="arte">${arte}</div></div>`;
const SETA = '<span class="seta"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M8 4l7 7-7 7"/></svg></span>';

function tec(novo) {
  const c = fazendo.tec ? null : cartas('tec'), n = c?.length || 0, l = c ? c.filter((_, i) => lida('tec', i)).length : 0;
  const h = new Date().getHours(), oi = h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!';
  const fala = !c ? oi + ' Já trago as cartinhas.' : l === n ? 'Você leu tudo! Que orgulho.' : l ? `Falta${n - l > 1 ? 'm' : ''} ${n - l} cartinha${n - l > 1 ? 's' : ''}.` : `${oi} Tem ${n} cartinha${n > 1 ? 's' : ''}.`;
  const fim = i => lida('tec', i) ? VISTO : SETA;
  const item = (x, i) => `<button class="${i ? 'item' : 'destaque'}" data-a="ler:${i}"><span class="quadro" style="--c:${cor(x.des)}">${desenho(x.des)}</span><span class="txt"><h3>${esc(x.titulo)}</h3><p>${esc(x.resumo)}</p></span>${fim(i)}</button>`;
  tela(`<h1 class="marca" aria-label="Bancinha">${marca}</h1>`, `<div class="cena"><div class="quiosque">${banca}<div class="janela">${filo}</div>${balcao}</div><p class="balao">${fala}</p></div>`,
    `<div class="oi"><div class="linha"><h2>${quando()}</h2><span>${c ? `${l} de ${n}` : ''}</span></div><p>${c ? (l === n ? 'Todas as cartinhas lidas' : 'Cartinhas lidas') : 'As cartinhas já vêm'}</p><div class="barra"><i style="width:${n ? l / n * 100 : 0}%"></i></div></div>`
    + (c ? `<h2>Novidades de tecnologia</h2>${c.map(item).join('')}${palavrinha(c.find(x => x.palavra)?.palavra, c.find(x => x.palavra)?.sig, 'Palavrinha do dia')}${rodapeIA}` : espera('tec')) + antigas(), novo);
}
const VISTO = '<svg class="visto" viewBox="0 0 24 24" role="img" aria-label="Lida"><circle cx="12" cy="12" r="11"/><path d="M7 12l4 4 6-7"/></svg>';
function noticia(novo) {
  const i = lendo, x = cartas('tec')?.[i]; if (!x) { lendo = null; return tec(true); }
  pintar(`<div class="tela"><main class="rola"><header class="topo"><button class="redondo" data-a="voltar" aria-label="Voltar"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4l-7 7 7 7"/></svg></button><span class="pilula">1 minutinho</span><span class="redondo vazio"></span></header>
  <div class="capa" style="--c:${cor(x.des)}"><i></i><i></i>${desenho(x.des)}</div>
  <article class="corpo leitura"><h1>${esc(x.titulo)}</h1><section class="cartao"><h2>O que aconteceu</h2><p>${esc(x.aconteceu)}</p></section>
  <div class="comose"><div>${filo}</div><section><h2>É como se fosse</h2><p>${esc(x.comose)}</p></section></div>
  <section class="cartao"><h2>Por que isso importa</h2><p>${esc(x.importa)}</p></section>${palavrinha(x.palavra, x.sig)}
  <button class="btn preto" data-a="entendi">${lida('tec', i) ? 'Cartinha lida' : 'Entendi!'}</button>
  ${x.fs.map(f => fora(f.l, `Ler a original: ${esc(f.f)}`)).join('')}${rodapeIA}</article></main></div>`, ACOES, novo);
}
const PASSO = { aprovou: 'ok', agora: 'ja', depois: '' };
function politica(novo) {
  const c = fazendo[pol] ? null : cartas(pol);
  const carta = (x, i) => `<article class="cartao"><div><h2>${esc(x.titulo)}</h2><p class="fato">${esc(x.fato)}</p></div>
  ${x.apoia || x.critica ? `<div class="lados"><div class="la"><h3>Quem apoia diz</h3><p>${esc(x.apoia || 'As notícias de hoje não contaram.')}</p></div><div class="lc"><h3>Quem critica diz</h3><p>${esc(x.critica || 'As notícias de hoje não contaram.')}</p></div></div>` : ''}
  ${x.lei ? `<div><h3>O caminho até virar lei</h3><div class="passos">${['Câmara', 'Senado', 'Presidência'].map((n, k) => `<div>${n}<i class="${PASSO[x.lei[k]]}">${x.lei[k] === 'aprovou' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12l4 4 8-8"/></svg>' : k + 1}</i><span>${esc(x.lei[k])}</span></div>`).join('')}</div></div>` : ''}
  <div class="muda"><h3>O que muda para você</h3><p>${esc(x.muda)}</p></div>${x.palavra && x.sig ? `<p class="dic"><b>${esc(x.palavra)}:</b> ${esc(x.sig)}</p>` : ''}
  <button class="btn rosa" data-a="fontes:${i}">${x.fs.length > 1 ? `Ver as ${x.fs.length} fontes` : 'Ver a fonte'}</button></article>`;
  tela('<h1>Política</h1>', heroi('hpol', 'O fato primeiro, depois cada lado.', par('pol', pol, [['brasil', 'Brasil'], ['mundo', 'Mundo']]), predio),
    (c ? (vendo || hoje() !== dia() ? `<p class="mini">${quando()}</p>` : '') + c.map(carta).join('') + rodapeIA : espera(pol)) + antigas(), novo);
}

// ---------- morar fora ----------
const KR = 'bancinha.sobre';
const respostas = () => { try { return JSON.parse(localStorage.getItem(KR)); } catch { return null; } };
const selo = c => c ? `<span class="selo" style="color:${c.cor}">${c.t}</span>` : '';
function morar(novo) {
  const r = respostas(), fs = FICHAS.filter(f => f.lugar === lugar), ns = banco?.[lugar] || [];
  const hsk = Number(r?.hsk || 0);
  tela('<h1>Morar fora</h1>', heroi('hfora', 'Um passinho por vez.', par('lugar', lugar, [['europa', 'Europa'], ['xangai', 'Xangai']]), filo + passaporte),
    `${r ? '' : `<div class="palavra"><h3>Ganhe os seus carimbos</h3><p>São ${PERGUNTAS.length} perguntinhas. As respostas ficam só neste aparelho.</p><button class="btn sol" data-a="perguntas">Responder</button></div>`}
    ${fs.map(f => `<button class="cartao ficha" data-a="ficha:${f.id}"><span class="cab">${bandeira(f)}<span class="txt"><h2>${f.nome}</h2><p>${f.tipo}</p></span></span><p>${f.texto}</p><span class="linha"><span><b>${f.num()}</b><small>${f.sub()}</small></span>${selo(carimbo(f, r))}</span></button>`).join('')}
    ${lugar === 'xangai' && r ? `<div class="palavra"><h3>Seu mandarim até o HSK 4</h3><p>Cada aula no Traço deixa você mais pertinho da bolsa.</p><div class="hsk">${[1, 2, 3, 4].map(n => `<span class="${n <= hsk ? 'ok' : ''}">HSK ${n}</span>`).join('')}</div></div>` : ''}
    ${r ? '<button class="btn claro" data-a="perguntas">Mudar minhas respostas</button>' : ''}
    ${ns.length ? `<h2>Notícias deste caminho</h2>${cru(lugar)}` : ''}<p class="mini">Fichas conferidas em ${CONFERIDO}. As regras mudam: confirme no site oficial antes de decidir.</p>`, novo);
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
  abrir(`<h2>Perguntinhas</h2><p>Só para carimbar as fichas. As respostas ficam neste aparelho e não vão para a nuvem.</p><form id="fp">${PERGUNTAS.map(q => q.num
    ? `<label class="campo">${q.p}<input type="number" inputmode="numeric" min="0" max="9999999" name="${q.k}" value="${esc(r[q.k] ?? '')}" required></label>`
    : `<fieldset><legend>${q.p}</legend><div class="ops">${q.o.map(([v, t]) => `<label><input type="radio" name="${q.k}" value="${v}" ${r[q.k] === v ? 'checked' : ''} required><span>${t}</span></label>`).join('')}</div></fieldset>`).join('')}<button class="btn">Carimbar</button></form>`);
  $('#fp').onsubmit = e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); for (const q of PERGUNTAS) if (q.num) d[q.k] = Number(d[q.k]) || 0;
    try { localStorage.setItem(KR, JSON.stringify(d)); } catch {} fechar();
  };
}

// ---------- outros dias, fontes e ajustes ----------
function dias() {
  const ks = [...new Set([hoje(), ...Object.keys(E().ed)])].sort().reverse();
  abrir(`<h2>Outros dias</h2><p>Ficam guardadas as últimas 7 edições.</p>${ks.map(k => `<button class="btn claro" data-a="dia:${esc(k)}">${k === hoje() ? 'As mais novas' : esc(dataLonga(k))}</button>`).join('')}`, { dia: k => { vendo = k === hoje() ? null : k; lendo = null; fechar(); desenhar(true); } });
}
function fontes(i) {
  const x = cartas(pol)[i];
  abrir(`<h2>De onde veio</h2><p>${x.fs.length > 1 ? 'Estes jornais falaram do assunto. Vale comparar.' : 'Só um jornal da nossa lista falou deste assunto hoje.'}</p>${x.fs.map(f => `<a class="cru" href="${http(f.l)}" target="_blank" rel="noopener noreferrer"><b>${esc(f.t)}</b><span>${esc(f.f)}</span></a>`).join('')}`);
}
function ajustes() {
  const c = nuvem.conta(); if (!c) return entrada();
  abrir(`<h2>Ajustes</h2>
  <section><h3>Chave do Gemini</h3>${ia.temChave() ? '<p>A Filó já tem a chave. Ela fica só neste aparelho.</p><button class="btn claro" data-a="tirar">Tirar a chave</button>'
    : `<p>Crie uma chave só para a Bancinha. Ela fica só neste aparelho.</p><form id="fk"><label class="campo">Cole a chave aqui<input id="chave" type="password" autocomplete="off" required></label><button class="btn">Guardar a chave</button></form>${fora('https://aistudio.google.com/apikey', 'Pegar a chave no Google AI Studio')}`}<p class="aviso" id="ak" role="status"></p></section>
  <section><h3>Sua conta</h3><p class="email">${esc(c.email)}</p><p class="mini esq" id="sit" role="status">${esc(nuvem.situacao())}</p><button class="btn claro" data-a="sair">Sair da conta</button></section>
  ${salvou ? '' : '<p class="aviso">Este aparelho não está deixando guardar. Confira se não está em aba anônima.</p>'}<p class="mini">Bancinha ${VERSAO}</p>`,
  { tirar: () => { ia.tirarChave(); ajustes(); }, sair: perguntarSair });
  const fk = $('#fk');
  if (fk) fk.onsubmit = e => { e.preventDefault(); guardarChave($('#chave').value, fk.querySelector('button')); };
}
function perguntarSair() {
  abrir(`<h2>Sair da conta?</h2><p>Suas cartinhas ficam guardadas na nuvem. Neste aparelho, apago tudo da Bancinha, até a chave do Gemini.</p>${respostas() ? '<p>As respostas das perguntinhas só existem aqui e também serão apagadas. Depois é só responder de novo.</p>' : ''}<p class="aviso" id="es" role="alert"></p><button class="btn rosa" data-a="sim">Sair e limpar</button>`, {
    sim: async (_, b) => {
      saindo = true; b.disabled = true; b.textContent = 'Guardando tudo...'; $('#es').textContent = '';
      try { await nuvem.sair(); zerar(); entrada(); }
      catch (x) { saindo = false; if (b.isConnected) { $('#es').textContent = x.message; b.disabled = false; b.textContent = 'Sair e limpar'; } }
    } });
}
async function guardarChave(k, b) {
  b.disabled = true; $('#ak').textContent = 'Testando a chave...';
  try { await ia.salvarChave(k); for (const s in erros) erros[s] = ''; fechar(); desenhar(true); } catch (e) { b.disabled = false; if ($('#ak')) $('#ak').textContent = e.message; }
}

const ACOES = {
  ir: k => { if (aba === k && !lendo) $('.rola').scrollTo({ top: 0 }); aba = k; lendo = null; desenhar(true); }, ajustes, dias, perguntas, ficha, fontes,
  ler: i => { lendo = Number(i); desenhar(true); }, voltar: () => { lendo = null; desenhar(true); },
  entendi: () => { E().lidas[`${edicao()}-tec-${lendo}`] = Date.now(); salvar(); lendo = null; desenhar(true); },
  pol: k => { pol = k; desenhar(true); }, lugar: k => { lugar = k; desenhar(true); },
  tentar: s => preparar(s, true), recarregar: async (_, b) => { b.disabled = true; await buscar(); desenhar(true); },
};
function desenhar(novo) {
  if (!nuvem.conta()) return entrada(nuvem.situacao());
  if (aba === 'fora') return morar(novo);
  if (aba === 'politica') { politica(novo); return void preparar(pol); }
  lendo !== null ? noticia(novo) : tec(novo); preparar('tec');
}
nuvem.aoSincronizar(mudou => {
  if (naEntrada()) return;
  if (!nuvem.conta()) return entrada(nuvem.situacao()); // acesso venceu: trava, e ao entrar continua de onde parou
  const s = $('#sit'); if (s) s.textContent = nuvem.situacao();
  if (mudou && !folha.innerHTML && lendo === null) desenhar(false);
});
// Ao voltar para o app em outro dia, busca as notícias novas.
document.addEventListener('visibilitychange', async () => { if (document.hidden || !nuvem.conta() || (banco && hoje() === dia())) return; const antes = banco?.em; await buscar(); if (nuvem.conta() && banco?.em !== antes && lendo === null && !folha.innerHTML) desenhar(false); });
abrirApp(true);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
