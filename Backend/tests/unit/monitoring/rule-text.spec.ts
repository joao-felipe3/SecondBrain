import {
  defaultDopamineCategories,
  normalizeSources,
} from '@src/monitoring/rules/dopamine-sources.util';
import { parseRuleText } from '@src/monitoring/rules/rule-text.util';

const parse = (text: string) => parseRuleText(text, defaultDopamineCategories());

describe('regra escrita com as próprias palavras (Fase 13, item 1)', () => {
  it.each([
    ['Se eu abrir o Instagram, então ler 1 página', 'dopamine-source', 'show-intention'],
    ['Quando eu abrir o TikTok então bloqueia', 'dopamine-source', 'soft-block'],
    ['Se eu passar de 80% da cota de jogos, voltar para a tarefa', 'dopamine-quota', 'resume-mission'],
    ['Se eu adiar 3 vezes, fazer 10 min', 'task-postponed', 'suggest-5min-sprint'],
    ['Se der 14h, então fazer um check-in', 'time-of-day', 'quick-checkin'],
    ['Se o foco for interrompido, beber água', 'focus-interrupted', 'custom-message'],
  ])('%s', (text, trigger, action) => {
    const draft = parse(text);
    expect(draft?.trigger.type).toBe(trigger);
    expect(draft?.action.type).toBe(action);
  });

  it('guarda a categoria, os números e a intenção como foi escrita', () => {
    expect(parse('Se eu abrir o Instagram, então ler 1 página.')).toMatchObject({
      name: 'Se eu abrir o Instagram',
      trigger: { category: 'social' },
      action: { message: 'Ler 1 página' },
    });
    expect(parse('Se eu adiar 3 vezes, fazer 10 min')).toMatchObject({
      trigger: { minPostpones: 3 },
      action: { sprintMinutes: 10 },
    });
    expect(parse('Se der 14h30, então alongar')?.trigger.hhmm).toBe('14:30');
  });

  it('avisa quando o horário não cabe na regra', () => {
    const draft = parse('Se eu abrir o Instagram depois das 22h, então dormir');
    expect(draft?.warnings.join(' ')).toContain('horário');
  });

  it('reconhece uma fonte que só está na lista da pessoa', () => {
    const categories = defaultDopamineCategories();
    categories[0].sources = [{ matchType: 'domain', pattern: 'bluesky.app' }];
    const draft = parseRuleText('Se eu abrir o Bluesky, então respirar', categories);
    expect(draft?.trigger).toEqual({ type: 'dopamine-source', category: 'social' });
  });

  it('tira só a pontuação do fim e lê os minutos', () => {
    const draft = parse('Se eu abrir o Instagram, então focar 25 minutos!!.');
    expect(draft?.action).toMatchObject({ sprintMinutes: 25, message: 'Focar 25 minutos' });
  });

  it('texto repetitivo e longo não trava', () => {
    const started = Date.now();
    parse(`Se eu abrir o Instagram, então ${'!'.repeat(100_000)}a ${'0'.repeat(100_000)}`);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it('sem gatilho ou sem ação, não inventa', () => {
    expect(parse('quero ser mais produtivo')).toBeNull();
    expect(parse('Se chover, então levar guarda-chuva')).toBeNull();
  });
});

describe('lista de fontes', () => {
  it('limpa o domínio e tira repetidos', () => {
    expect(
      normalizeSources([
        { matchType: 'domain', pattern: 'https://www.Instagram.com/reels?x=1' },
        { matchType: 'domain', pattern: 'instagram.com' },
        { matchType: 'app', pattern: ' Steam.exe ' },
      ]),
    ).toEqual([
      { matchType: 'domain', pattern: 'instagram.com' },
      { matchType: 'app', pattern: 'steam.exe' },
    ]);
  });

  it('recusa um domínio inválido', () => {
    expect(() => normalizeSources([{ matchType: 'domain', pattern: 'instagram' }])).toThrow(/domínio/);
  });
});
