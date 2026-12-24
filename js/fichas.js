// Fichas de "Morar fora". Ao mudar uma regra, confira na página oficial e troque CONFERIDO.
export const CONFERIDO = '24/12/2026';
const euro = n => '€\u00a0' + n.toLocaleString('pt-BR');
const pt = (d = new Date()) => d.getFullYear() >= 2027 ? 3880 : 3680; // quatro salários mínimos portugueses
const ES = 2849, DE = 13092;                                             // 200% do salário mínimo espanhol (2026); 12 x 1.091
const NIVEL = { nada: 0, a1: 1, a2: 2, b1: 3, b2: 4, c1: 5 };
const estrela = 'M25 7l3.500 8.500 9 .700-7 5.800 2.200 9-7.700-4.900-7.700 4.900 2.200-9-7-5.800 9-.700z';

// Perguntinhas: as respostas ficam guardadas na conta (estado.js).
export const PERGUNTAS = [
  { k: 'remoto', p: 'Você trabalha pela internet, com clientes de fora da Europa?', o: [['sim', 'Sim'], ['nao', 'Não']] },
  { k: 'renda', p: 'Quanto entra por mês, em euros?', num: 1 },
  { k: 'guardado', p: 'Quanto você tem guardado, em euros?', num: 1 },
  { k: 'idade', p: 'Quantos anos você tem?', num: 1 },
  { k: 'estudo', p: 'Até onde você estudou?', o: [['medio', 'Ensino médio'], ['facul', 'Faculdade'], ['mestrado', 'Mestrado']] },
  { k: 'exatas', p: 'Seu diploma é de tecnologia, exatas ou engenharia?', o: [['sim', 'Sim'], ['nao', 'Não']] },
  { k: 'exp', p: 'Quantos anos de trabalho na sua área?', num: 1 },
  { k: 'ingles', p: 'Como está o seu inglês?', o: [['a2', 'Básico'], ['b1', 'Médio'], ['b2', 'Bom (B2)'], ['c1', 'Avançado (C1)']] },
  { k: 'alemao', p: 'E o alemão?', o: [['nada', 'Nada'], ['a1', 'A1'], ['a2', 'A2'], ['b1', 'B1'], ['b2', 'B2 ou mais']] },
  { k: 'hsk', p: 'E o mandarim, em nível HSK?', o: [['0', 'Começando'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4 ou mais']] },
];
const diploma = r => r.estudo !== 'medio';
export function pontosDe(r) {
  const al = NIVEL[r.alemao];
  return (r.exp >= 5 ? 3 : r.exp >= 2 ? 2 : 0) + (al >= 4 ? 3 : al === 3 ? 2 : al === 2 ? 1 : 0) + (NIVEL[r.ingles] >= 5 ? 1 : 0) + (r.idade <= 35 ? 2 : r.idade <= 40 ? 1 : 0);
}

export const FICHAS = [
  { id: 'portugal', lugar: 'europa', nome: 'Portugal', tipo: 'Visto de nômade digital (D8)', texto: 'Você mora lá e trabalha pela internet para fora de Portugal.',
    num: () => euro(pt()) + ' por mês', sub: () => new Date().getFullYear() >= 2027 ? 'Renda mínima em 2027' : 'Em 2027 sobe para €\u00a03.880', cor: '#C8313B', p: 'M0 0h20v38H0z', b: '#2F7A48', q: 'M20 11a8 8 0 1 0 .1 0z', c: '#FFD25E',
    quem: 'Quem tem emprego remoto ou presta serviço para clientes de fora de Portugal.',
    precisa: ['Provar a renda média dos últimos 3 meses: pelo menos quatro salários mínimos de Portugal.', 'Contrato de trabalho, contrato de serviço ou papel que mostre os serviços prestados.', 'Documento que mostre onde você paga impostos.', 'Certidão de antecedentes criminais e seguro de saúde ou o PB4.'],
    depois: 'Já em Portugal, a autorização de morar vale 2 anos e pode ser renovada.',
    dica: 'Brasil e Portugal têm o acordo CPLP, que pode dispensar alguns papéis. Pergunte no pedido do visto.',
    link: 'https://vistos.mne.gov.pt/pt/vistos-nacionais/documentacao-instrutoria/residencia', site: 'Portal de Vistos de Portugal',
    falta: r => [r.remoto !== 'sim' && 'Ter clientes ou emprego pela internet, de fora de Portugal.', r.renda < pt() && `Aumentar a renda em ${euro(pt() - r.renda)} por mês.`] },
  { id: 'espanha', lugar: 'europa', nome: 'Espanha', tipo: 'Visto de teletrabalho', texto: 'Você trabalha pela internet para empresas de fora da Espanha.',
    num: () => euro(ES) + ' por mês', sub: () => 'Renda mínima em 2026', cor: '#C8313B', p: 'M0 10h50v18H0z', b: '#FFD25E', q: 'M12 15h7v8h-7z', c: '#C8313B',
    quem: 'Quem tem diploma ou pelo menos 3 anos de experiência na profissão.',
    precisa: ['Renda de duas vezes o salário mínimo da Espanha.', 'Trabalhar com a mesma empresa ou cliente há 3 meses ou mais.', 'Diploma apostilado ou provas de 3 anos de experiência.', 'Antecedentes criminais e seguro de saúde sem carência, de seguradora que atua na Espanha.'],
    depois: 'O visto vale até 1 ano. Quem pede a autorização já dentro da Espanha pode receber até 3 anos.',
    dica: 'Clientes espanhóis podem somar no máximo 20% do seu trabalho. O valor da renda muda quando o salário mínimo muda.',
    link: 'https://www.exteriores.gob.es/Consulados/santiagodechile/es/ServiciosConsulares/Documents/Requisitos%20visado%20TEL.pdf', site: 'Regras do governo da Espanha (PDF)',
    falta: r => [r.remoto !== 'sim' && 'Ter clientes ou emprego pela internet, de fora da Espanha.', r.renda < ES && `Aumentar a renda em ${euro(ES - r.renda)} por mês.`, !diploma(r) && r.exp < 3 && 'Ter um diploma ou completar 3 anos de experiência.'] },
  { id: 'alemanha', lugar: 'europa', nome: 'Alemanha', tipo: 'Chancenkarte, busca de emprego', texto: 'Até um ano morando lá enquanto procura trabalho.',
    num: () => euro(DE) + ' guardados', sub: () => 'Mais diploma e 6 pontos', cor: '#27272B', p: 'M0 12.700h50V38H0z', b: '#C8313B', q: 'M0 25.400h50V38H0z', c: '#FFD25E',
    quem: 'Quem tem faculdade ou curso técnico de 2 anos, reconhecido no país onde estudou.',
    precisa: ['Conta bloqueada com € 1.091 para cada mês (valor de 2026).', 'Inglês B2 ou alemão A1.', '6 pontos: contam idade, experiência, alemão, inglês C1, profissão em falta e outros.', 'Diploma já totalmente reconhecido na Alemanha dispensa os pontos.'],
    depois: 'Enquanto procura, pode trabalhar até 20 horas por semana. Com uma proposta, o cartão pode ser estendido.',
    dica: 'Diploma reconhecido em parte vale 4 pontos, e profissão em falta vale 1. A nossa conta não inclui esses, então seu total pode ser maior.',
    link: 'https://www.make-it-in-germany.com/en/visa-residence/opportunity-card/job-search', site: 'Make it in Germany, site do governo',
    falta: r => [!diploma(r) && 'Ter faculdade ou curso técnico de 2 anos.', r.guardado < DE && `Guardar mais ${euro(DE - r.guardado)}.`, NIVEL[r.ingles] < 4 && NIVEL[r.alemao] < 1 && 'Chegar ao inglês B2 ou ao alemão A1.', pontosDe(r) < 6 && `Juntar mais pontos: você tem ${pontosDe(r)} de 6.`] },
  { id: 'bolsa', lugar: 'xangai', nome: 'Bolsa de Xangai', tipo: 'Faculdade, mestrado ou doutorado', texto: 'O governo da cidade ajuda a pagar os seus estudos.',
    num: () => 'Mandarim HSK 4', sub: () => 'Inscrição entre fevereiro e abril', cor: '#C8313B', p: estrela, b: '#FFD25E', q: 'M0 0', c: '#FFD25E',
    quem: 'Faculdade: até 25 anos. Mestrado: até 35 anos, com faculdade. Doutorado: até 40 anos, com mestrado.',
    precisa: ['Mandarim HSK 4, em geral. Cada universidade pode pedir mais.', 'Ser aceita pela universidade de Xangai que você escolher.', 'Boa saúde e não ter outra bolsa do governo chinês.'],
    depois: 'A bolsa completa paga curso, moradia, ajuda de custo e seguro. A parcial paga curso e seguro.',
    dica: 'Se você não se encaixa pela idade, existem cursos de mandarim nas universidades com outras regras.',
    link: 'https://edu.sh.gov.cn/study_en_scholarships/20240904/5d8add31c7ce44a4b1e0d5bdfafe1495.html', site: 'Secretaria de Educação de Xangai',
    fora: r => r.idade > (r.estudo === 'mestrado' ? 40 : r.estudo === 'facul' ? 35 : 25) && 'A idade já passou do limite desta bolsa.',
    falta: r => [Number(r.hsk) < 4 && `Subir o mandarim do ${Number(r.hsk) ? 'HSK ' + r.hsk : 'comecinho'} ao HSK 4.`], longe: r => Number(r.hsk) < 3 },
  { id: 'vistok', lugar: 'xangai', nome: 'Visto K', tipo: 'Jovens de ciência e tecnologia', texto: 'Não precisa de empresa chinesa convidando você.',
    num: () => 'Diploma da área', sub: () => 'Limite de idade não publicado', cor: '#C8313B', p: estrela, b: '#FFD25E', q: 'M0 0', c: '#FFD25E',
    quem: 'Jovens formados em ciência, tecnologia, engenharia ou matemática, em universidade reconhecida.',
    precisa: ['Faculdade ou mais na área.', 'Provas da sua formação e do seu trabalho.', 'Cumprir a idade e a experiência pedidas pelo consulado.'],
    depois: 'Dá para participar de atividades de educação, ciência, cultura e negócios. Antes de aceitar um emprego comum, pergunte ao consulado se este visto permite.',
    dica: 'O visto existe desde outubro de 2025 e não achamos a idade máxima nas páginas oficiais. Confirme com o consulado da China.',
    link: 'https://english.shanghai.gov.cn/en-FAQs-TalentInShanghai/20250912/b76d8eb1f8084cc2b3defa8bdb106518.html', site: 'Site do governo de Xangai',
    falta: r => [!(diploma(r) && r.exatas === 'sim') && 'Ter diploma de tecnologia, exatas ou engenharia.', 'Confirmar o limite de idade no consulado.'] },
];
export function carimbo(f, r) {
  if (!r) return null;
  const fora = f.fora?.(r); if (fora) return { t: 'não encaixa', cor: '#6B4A52', falta: [fora] };
  const falta = f.falta(r).filter(Boolean);
  if (!falta.length) return { t: 'parece que dá', cor: '#2F7A48', falta };
  return falta.length > 2 || f.longe?.(r) ? { t: 'plano longo', cor: '#2F4D88', falta } : { t: 'falta um pouquinho', cor: '#96590A', falta };
}
