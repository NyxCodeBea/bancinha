// A dona do app não quer ler "a gente" nem "gente". Pedir para a IA não basta, e as manchetes vêm dos jornais:
// a troca é feita aqui, na hora de mostrar. O verbo mais comum depois da palavra também é acertado.
const VERBOS = `é somos são|está estamos estão|tá estamos estão|vai vamos vão|tem temos têm|pode podemos podem|quer queremos querem|faz fazemos fazem|sabe sabemos sabem|vê vemos veem|foi fomos foram|era éramos eram|tinha tínhamos tinham|teve tivemos tiveram|fez fizemos fizeram|estava estávamos estavam|ia íamos iam|viu vimos viram|diz dizemos dizem|deve devemos devem|vive vivemos vivem|perde perdemos perdem|recebe recebemos recebem|come comemos comem|entende entendemos entendem|aprende aprendemos aprendem|escreve escrevemos escrevem|sente sentimos sentem|consegue conseguimos conseguem|prefere preferimos preferem|sai saímos saem|dorme dormimos dormem|abre abrimos abrem|lê lemos leem|acha achamos acham|usa usamos usam|precisa precisamos precisam|gosta gostamos gostam|fala falamos falam|paga pagamos pagam|compra compramos compram|trabalha trabalhamos trabalham|mora moramos moram|espera esperamos esperam|começa começamos começam|fica ficamos ficam|pensa pensamos pensam|passa passamos passam|ganha ganhamos ganham|gasta gastamos gastam|procura procuramos procuram|chega chegamos chegam|conversa conversamos conversam|acredita acreditamos acreditam|joga jogamos jogam|manda mandamos mandam|olha olhamos olham|conta contamos contam|toma tomamos tomam|deixa deixamos deixam|estuda estudamos estudam|viaja viajamos viajam|ficou ficamos ficaram|usou usamos usaram|achou achamos acharam|perdeu perdemos perderam|morreu morremos morreram|chegou chegamos chegaram|precisou precisamos precisaram|passou passamos passaram`
  .split('|').map(v => v.split(' '));
const verbo = (v, i) => { const x = VERBOS.find(l => l[0] === v.toLowerCase()); return x && caixa(v, x[i]); };
const caixa = (de, para) => de.length > 1 && de === de.toUpperCase() ? para.toUpperCase() : de[0] !== de[0].toLowerCase() ? para[0].toUpperCase() + para.slice(1) : para;
const I = '\\b', F = '\\b', MEIO = '((?:\\s+(?:que|já|não|nem|só|também|sempre|nunca|ainda|se|nos|lhe))*)';
const re = s => new RegExp(I + s + F, 'giu');
const COM = re('com a gente'), DA = re('d([ao]?) gente'), A = new RegExp(`${I}(para |pra |por |sobre |entre )?(a gente)${F}${MEIO}(\\s+)?([\\p{L}]+)?`, 'giu');
const G = new RegExp(`${I}(?:(muita|tanta|mais|pouca|toda|essa|esta|aquela|quanta) )?(gentes?)${F}${MEIO}(\\s+)?([\\p{L}]+)?`, 'giu');
const PL = { muita: 'muitas', tanta: 'tantas', mais: 'mais', pouca: 'poucas', toda: 'todas as', essa: 'essas', esta: 'estas', aquela: 'aquelas', quanta: 'quantas' };
export function semGente(s) {
  s = String(s ?? ''); if (!/gente/i.test(s)) return s;
  return s.replace(COM, x => caixa(x, 'conosco')).replace(DA, x => caixa(x, 'das pessoas'))
    .replace(A, (x, prep, g, meio, esp, v) => {
      const c = v && !prep ? verbo(v, 1) : ''; const resto = meio + (esp || '') + (c || v || '');
      return (prep || '') + caixa(prep ? g.toLowerCase() : g, c || prep ? 'nós' : 'todo mundo') + resto;
    })
    .replace(G, (x, q, g, meio, esp, v) => (q ? caixa(q, PL[q.toLowerCase()]) + ' ' : '') + caixa(g, 'pessoas') + meio + (esp || '') + ((v && verbo(v, 2)) || v || ''));
}
