import { describe, expect, it } from 'vitest';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import {
  MAX_QUICK_CHECKLIST,
  MAX_QUICK_POMODOROS,
  buildQuickTask,
  parseQuickAdd,
  recurrenceLabel,
  splitChecklist,
  todayKey,
  type QuickAddProject,
} from '~/composables/utils/quickAddParser';

const TODAY = '2026-12-03'; // quinta-feira
const PROJECTS: QuickAddProject[] = [
  { _id: 'p1', name: 'Chinês HSK 4' },
  { _id: 'p2', name: 'Inglês' },
  { _id: 'p3', name: 'Chinês Avançado' },
];
const parse = (text: string, today = TODAY, projects = PROJECTS) => parseQuickAdd(text, today, projects);

describe('datas relativas', () => {
  it.each([
    ['estudar chinês hoje', '2026-12-03', 'estudar chinês'],
    ['ligar amanhã', '2026-12-04', 'ligar'],
    ['pagar conta depois de amanhã', '2026-12-05', 'pagar conta'],
    ['AMANHÃ revisar', '2026-12-04', 'revisar'],
    ['em 3 dias entregar', '2026-12-06', 'entregar'],
    ['entregar em 1 dia', '2026-12-04', 'entregar'],
    ['relatório daqui a 2 semanas', '2026-12-17', 'relatório'],
    ['relatório em 2 semanas', '2026-12-17', 'relatório'],
  ])('%s → %s', (text, day, name) => {
    const r = parse(text);
    expect(r.deadline).toBe(day);
    expect(r.name).toBe(name);
  });

  it('atravessa o fim do mês e do ano', () => {
    expect(parse('amanhã', '2026-12-31').deadline).toBe('2027-01-01');
    expect(parse('em 3 dias', '2026-02-27').deadline).toBe('2026-03-02');
  });
});

describe('dias da semana (hoje é quinta)', () => {
  it.each([
    ['revisar sexta', '2026-12-04'],
    ['segunda', '2026-12-07'],
    ['terça', '2026-12-08'],
    ['quarta-feira', '2026-12-09'],
    ['sábado', '2026-12-05'],
    ['domingo', '2026-12-06'],
    ['próxima segunda-feira', '2026-12-07'],
    ['proxima sexta feira', '2026-12-04'],
  ])('%s → %s', (text, day) => {
    expect(parse(text).deadline).toBe(day);
  });

  it('o mesmo dia da semana de hoje vale para a semana que vem', () => {
    expect(parse('reunião quinta').deadline).toBe('2026-12-10');
  });

  it('o nome de um dia sozinho deixa o nome vazio', () => {
    expect(parse('próxima segunda-feira').name).toBe('');
  });

  it('"quarta parte", "segunda vez" e "quinta aula" são ordinais, não datas', () => {
    expect(parse('ler a quarta parte').deadline).toBeNull();
    expect(parse('estudar segunda vez').deadline).toBeNull();
    expect(parse('quinta aula de inglês').deadline).toBeNull();
    expect(parse('quinta aula de inglês').name).toBe('quinta aula de inglês');
    expect(parse('fazer a segunda').deadline).toBe('2026-12-07');
  });
});

describe('dia do mês e datas escritas', () => {
  it('"dia N" é o próximo dia N (hoje, se hoje for N)', () => {
    expect(parse('ler dia 15').deadline).toBe('2026-12-15');
    expect(parse('ler dia 3').deadline).toBe('2026-12-03');
    expect(parse('ler dia 2').deadline).toBe('2027-01-02');
    expect(parse('ler dia 31').deadline).toBe('2026-12-31');
  });

  it('"dia 31" pula os meses que não têm 31 dias', () => {
    expect(parse('dia 31', '2026-04-15').deadline).toBe('2026-05-31');
    expect(parse('dia 30', '2026-02-10').deadline).toBe('2026-03-30');
    expect(parse('dia 0').deadline).toBeNull();
    expect(parse('dia 32').deadline).toBeNull();
  });

  it('dd/mm vale neste ano, ou no próximo se já passou', () => {
    expect(parse('entregar 15/12').deadline).toBe('2026-12-15');
    expect(parse('entregar 3/12').deadline).toBe('2026-12-03');
    expect(parse('entregar 2/12').deadline).toBe('2027-12-02');
    expect(parse('entregar 1/1').deadline).toBe('2027-01-01');
  });

  it('dd/mm/aaaa e dd/mm/aa', () => {
    expect(parse('15/12/2027').deadline).toBe('2027-12-15');
    expect(parse('15/12/27').deadline).toBe('2027-12-15');
  });

  it('data impossível não é reconhecida e fica no nome', () => {
    const r = parse('pagar 31/02');
    expect(r.deadline).toBeNull();
    expect(r.name).toBe('pagar 31/02');
    expect(parse('lição 2-3').deadline).toBeNull();
  });

  it('29/02 só vale em ano bissexto: sem um neste ano ou no próximo, não é reconhecida', () => {
    expect(parse('29/02').deadline).toBeNull();
    expect(parse('29/02', '2027-12-03').deadline).toBe('2028-02-29');
  });
});

describe('prioridade', () => {
  it.each([
    ['!baixa', 1],
    ['!media', 2],
    ['!média', 2],
    ['!alta', 3],
    ['!urgente', 4],
    ['!1', 1],
    ['!4', 4],
  ])('%s → %i', (text, value) => {
    expect(parse(`tarefa ${text}`).priority).toBe(value);
  });

  it('não reconhece o que não é um marcador isolado', () => {
    expect(parse('tarefa !5').priority).toBeNull();
    expect(parse('oi!alta').priority).toBeNull();
    expect(parse('tarefa !altamente').priority).toBeNull();
    expect(parse('tarefa !5').name).toBe('tarefa !5');
  });
});

describe('projeto', () => {
  it('acha pelo nome sem acento, pela primeira palavra quando é única e pelo nome completo com espaços', () => {
    expect(parse('estudar #ingles').projectId).toBe('p2');
    expect(parse('estudar #Inglês').projectId).toBe('p2');
    expect(parse('estudar #chines hsk 4 hoje').projectId).toBe('p1');
    expect(parse('estudar #chinês avançado').projectId).toBe('p3');
  });

  it('o nome completo do projeto sai do nome da tarefa', () => {
    const r = parse('estudar #chines hsk 4 hoje');
    expect(r.name).toBe('estudar');
    expect(r.deadline).toBe(TODAY);
  });

  it('primeira palavra ambígua (dois projetos) ou desconhecida não é reconhecida', () => {
    const ambiguous = parse('estudar #chines');
    expect(ambiguous.projectId).toBeNull();
    expect(ambiguous.name).toBe('estudar #chines');
    expect(parse('estudar #xyz').projectId).toBeNull();
    expect(parse('estudar #ingles', TODAY, []).projectId).toBeNull();
  });

  it('uma palavra do meio do nome também vale, se só um projeto a tem ("#chines" → "Aprender Chinês")', () => {
    const projects: QuickAddProject[] = [
      { _id: 'cot', name: 'Cotidiano' },
      { _id: 'apr', name: 'Aprender Chinês' },
      { _id: 'ing', name: 'Aprender Inglês' },
    ];
    const r = parse('estudar tons #chines amanhã', TODAY, projects);
    expect(r.projectId).toBe('apr');
    expect(r.name).toBe('estudar tons');
    expect(parse('lavar a louça #cotidiano', TODAY, projects).projectId).toBe('cot');
    // "aprender" está em dois projetos: ambíguo, não escolhe
    expect(parse('estudar #aprender', TODAY, projects).projectId).toBeNull();
  });

  it('quem começa pela palavra ganha de quem só a tem no meio', () => {
    const projects: QuickAddProject[] = [
      { _id: 'a', name: 'Chinês' },
      { _id: 'b', name: 'Aprender Chinês' },
    ];
    expect(parse('estudar #chines', TODAY, projects).projectId).toBe('a');
  });

  it('entre dois nomes onde um é começo do outro, vale o mais longo', () => {
    const nested: QuickAddProject[] = [
      { _id: 'curto', name: 'Chinês' },
      { _id: 'longo', name: 'Chinês HSK' },
    ];
    expect(parse('estudar #chinês hsk', TODAY, nested).projectId).toBe('longo');
    expect(parse('estudar #chinês', TODAY, nested).projectId).toBe('curto');
  });

  it('um # no meio da palavra não é projeto', () => {
    expect(parse('c#ingles').projectId).toBeNull();
  });
});

describe('esforço', () => {
  it.each([
    ['2p', 2],
    ['3 pomodoros', 3],
    ['1 pomodoro', 1],
    ['25min', 1],
    ['45 min', 2],
    ['90 minutos', 3],
    ['1h', 2],
    ['1,5h', 3],
    ['1.5h', 3],
    ['2 horas', 4],
    ['0p', 1],
  ])('%s → %i pomodoros', (text, value) => {
    const r = parse(`estudar ${text}`);
    expect(r.pomodoros).toBe(value);
    expect(r.name).toBe('estudar');
  });

  it('limita a 12 pomodoros', () => {
    expect(parse('maratona 20p').pomodoros).toBe(MAX_QUICK_POMODOROS);
    expect(parse('maratona 15h').pomodoros).toBe(MAX_QUICK_POMODOROS);
  });

  it('"às 15h" é horário, não esforço', () => {
    const r = parse('reunião às 15h');
    expect(r.pomodoros).toBeNull();
    expect(r.name).toBe('reunião às 15h');
    expect(parse('reunião as 9h').pomodoros).toBeNull();
  });

  it('"p" colado numa palavra não é pomodoro', () => {
    expect(parse('apostila2p3').pomodoros).toBeNull();
    expect(parse('4pm').pomodoros).toBeNull();
  });
});

describe('frase completa', () => {
  it('separa tudo, deixa o nome e lista o que reconheceu na ordem do texto', () => {
    const r = parse('Estudar HSK amanhã !alta #ingles 2p');
    expect(r).toMatchObject({
      name: 'Estudar HSK',
      deadline: '2026-12-04',
      priority: 3,
      projectId: 'p2',
      pomodoros: 2,
    });
    expect(r.recognized).toEqual([
      { field: 'deadline', text: 'amanhã', label: 'Prazo 04/12' },
      { field: 'priority', text: '!alta', label: 'Prioridade alta' },
      { field: 'project', text: '#ingles', label: 'Projeto Inglês' },
      { field: 'effort', text: '2p', label: '2 pomodoros' },
    ]);
  });

  it('usa só a primeira data que aparece e deixa as outras no nome', () => {
    const r = parse('ligar amanhã ou hoje');
    expect(r.deadline).toBe('2026-12-04');
    expect(r.name).toBe('ligar ou hoje');
  });

  it('arruma espaços e pontuação que sobram', () => {
    expect(parse('ligar   amanhã   para   João').name).toBe('ligar para João');
    expect(parse('Comprar pão, amanhã.').name).toBe('Comprar pão');
    expect(parse('hoje: estudar').name).toBe('estudar');
  });

  it('sem nada reconhecível, devolve o texto como nome', () => {
    expect(parse('comprar pão')).toEqual({
      name: 'comprar pão',
      deadline: null,
      priority: null,
      projectId: null,
      pomodoros: null,
      checklist: [],
      recurrence: null,
      recognized: [],
    });
  });

  it('vazio ou só espaços', () => {
    expect(parse('').name).toBe('');
    expect(parse('   ').name).toBe('');
    expect(parse('   ').recognized).toEqual([]);
    expect(parseQuickAdd(undefined as any, TODAY).name).toBe('');
  });

  it('o texto reconhecido é o do original, com acento e caixa', () => {
    expect(parse('Ligar AMANHÃ').recognized[0]!.text).toBe('AMANHÃ');
  });
});

describe('buildQuickTask', () => {
  it('sem nada dito, usa os padrões: prazo hoje, 1 pomodoro, prioridade média', () => {
    const task = buildQuickTask(parse('comprar pão'), { today: TODAY });
    expect(task).toEqual({
      name: 'comprar pão',
      deadline: dayToDeadline(TODAY),
      priority: 2,
      pomodorosPlanned: 1,
    });
    expect('project' in task).toBe(false);
  });

  it('o que a frase disse vale mais que os padrões', () => {
    const task = buildQuickTask(parse('estudar amanhã !urgente #ingles 3p'), {
      today: TODAY,
      projectId: 'p1',
    });
    expect(task).toMatchObject({
      name: 'estudar',
      deadline: dayToDeadline('2026-12-04'),
      priority: 4,
      pomodorosPlanned: 3,
      project: 'p2',
    });
  });

  it('sem projeto na frase, usa o do filtro do mural', () => {
    expect(buildQuickTask(parse('ler'), { today: TODAY, projectId: 'p1' }).project).toBe('p1');
    expect(buildQuickTask(parse('ler'), { today: TODAY, projectId: null })).not.toHaveProperty(
      'project',
    );
  });
});

describe('todayKey', () => {
  it('é o dia local', () => {
    expect(todayKey(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03');
  });
});

describe('checklist (+passo)', () => {
  it('cada + abre um passo; o que vem antes é a frase', () => {
    const r = parse('lavar a louça amanhã +guardar os pratos +limpar a pia +passar pano');
    expect(r.name).toBe('lavar a louça');
    expect(r.deadline).toBe('2026-12-04');
    expect(r.checklist).toEqual(['guardar os pratos', 'limpar a pia', 'passar pano']);
    expect(r.recognized.find((x) => x.field === 'checklist')?.label).toBe('Checklist: 3 passos');
  });

  it('!prioridade e #projeto escritos depois dos passos voltam para a frase', () => {
    const r = parse('lavar a louça +guardar pratos !alta +limpar a pia #ingles');
    expect(r.checklist).toEqual(['guardar pratos', 'limpar a pia']);
    expect(r.priority).toBe(3);
    expect(r.projectId).toBe('p2');
    expect(r.name).toBe('lavar a louça');
  });

  it('prioridade com acento (!média) também volta para a frase', () => {
    const r = parse('lavar +um passo !média');
    expect(r.priority).toBe(2);
    expect(r.checklist).toEqual(['um passo']);
  });

  it('sem + não há checklist; "c++" e "5 + 3" não abrem passos', () => {
    expect(parse('estudar chinês hoje').checklist).toEqual([]);
    expect(parse('estudar c++ hoje').checklist).toEqual([]);
    expect(parse('somar 5 + 3 hoje').checklist).toEqual([]);
  });

  it('repetidos saem, passos longos são cortados e há um máximo', () => {
    expect(splitChecklist('x +a +a +b').items).toEqual(['a', 'b']);
    expect(splitChecklist(`x +${'y'.repeat(200)}`).items[0]).toHaveLength(80);
    const many = Array.from({ length: 15 }, (_, i) => `+p${i}`).join(' ');
    expect(splitChecklist(`x ${many}`).items).toHaveLength(MAX_QUICK_CHECKLIST);
  });

  it('a tarefa montada leva o checklist', () => {
    const task = buildQuickTask(parse('lavar +um +dois'), { today: TODAY });
    expect(task.checklist).toEqual(['um', 'dois']);
    expect(buildQuickTask(parse('lavar'), { today: TODAY })).not.toHaveProperty('checklist');
  });
});

describe('repetição (hábito)', () => {
  it.each([
    ['academia toda segunda', { frequency: 'weekly', daysOfWeek: [1] }, 'academia'],
    ['treinar toda sexta-feira', { frequency: 'weekly', daysOfWeek: [5] }, 'treinar'],
    ['yoga todas as quartas', { frequency: 'weekly', daysOfWeek: [3] }, 'yoga'],
    ['missa todo domingo', { frequency: 'weekly', daysOfWeek: [0] }, 'missa'],
    ['meditar todo dia', { frequency: 'daily', daysOfWeek: [] }, 'meditar'],
    ['estudar todos os dias', { frequency: 'daily', daysOfWeek: [] }, 'estudar'],
    ['ler dias úteis', { frequency: 'weekdays', daysOfWeek: [] }, 'ler'],
    ['revisar de segunda a sexta', { frequency: 'weekdays', daysOfWeek: [] }, 'revisar'],
    ['planejar toda semana', { frequency: 'weekly', daysOfWeek: [] }, 'planejar'],
    ['relatório a cada 2 semanas', { frequency: 'biweekly', daysOfWeek: [] }, 'relatório'],
    ['pagar conta todo mês', { frequency: 'monthly', daysOfWeek: [] }, 'pagar conta'],
  ])('%s → hábito', (text, rule, name) => {
    const r = parse(text);
    expect(r.recurrence).toMatchObject({ ...rule, interval: 1 });
    expect(r.name).toBe(name);
    expect(r.recognized.find((x) => x.field === 'recurrence')).toBeTruthy();
  });

  it('"toda segunda" não vira o prazo "segunda"; um prazo escrito à parte continua valendo', () => {
    const r = parse('academia toda segunda amanhã');
    expect(r.recurrence?.daysOfWeek).toEqual([1]);
    expect(r.deadline).toBe('2026-12-04');
    expect(r.name).toBe('academia');
    expect(parse('academia toda segunda').deadline).toBeNull();
  });

  it('convive com prioridade, projeto e esforço na mesma frase', () => {
    const r = parse('estudar #ingles todo dia !alta 2p');
    expect(r.recurrence?.frequency).toBe('daily');
    expect([r.projectId, r.priority, r.pomodoros, r.name]).toEqual(['p2', 3, 2, 'estudar']);
  });

  it('sem repetição, recurrence é null; "manhã/tarde/noite" ficam para a IA', () => {
    expect(parse('comprar pão').recurrence).toBeNull();
    expect(parse('treinar toda manhã').recurrence).toBeNull();
    expect(parse('hábito toda segundaa').recurrence).toBeNull(); // palavra colada: não é dia da semana
  });

  it('o texto da regra', () => {
    expect(recurrenceLabel({ frequency: 'weekly', interval: 1, daysOfWeek: [1] })).toBe('toda segunda');
    expect(recurrenceLabel({ frequency: 'weekly', interval: 1, daysOfWeek: [] })).toBe('toda semana');
    expect(recurrenceLabel({ frequency: 'daily', interval: 1, daysOfWeek: [] })).toBe('todo dia');
  });
});
