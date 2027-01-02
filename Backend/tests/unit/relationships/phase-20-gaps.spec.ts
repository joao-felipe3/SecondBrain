/** Correções da Fase 20 conferidas num banco em memória, e não em objetos falsos. */
import mongoose, { type Connection, type Schema } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { RelationshipNoticesService } from '@src/closed-app-notices/relationship-notices.service';
import { retryLater } from '@src/notifications-push/push.service';
import {
  buildGroundedResearchOptions,
  detectForbiddenAiIntent,
  namesToHide,
  sanitizeResearchCriteriaText,
} from '@src/relationships/relationship-ai.rules';
import { RelationshipCareGiftsService } from '@src/relationships/relationship-care-gifts.service';
import { RelationshipDatesTimeService } from '@src/relationships/relationship-dates-time.service';
import { RelationshipJournalService } from '@src/relationships/relationship-journal.service';
import { RelationshipVaultService } from '@src/relationships/relationship-vault.service';
import { detectSafetyConcern, suggestNoteCategory } from '@src/relationships/relationships.rules';
import { RelationshipsService } from '@src/relationships/relationships.service';
import { RelationshipAgreementSchema } from '@src/relationships/schemas/relationship-agreement.schema';
import { RelationshipCareItemSchema } from '@src/relationships/schemas/relationship-care-item.schema';
import { RelationshipDateSchema } from '@src/relationships/schemas/relationship-date.schema';
import { RelationshipGiftSchema } from '@src/relationships/schemas/relationship-gift.schema';
import { RelationshipNoteSchema } from '@src/relationships/schemas/relationship-note.schema';
import { RelationshipPersonSchema } from '@src/relationships/schemas/relationship-person.schema';
import { RelationshipProtectedBlockSchema } from '@src/relationships/schemas/relationship-protected-block.schema';
import { RelationshipThreadSchema } from '@src/relationships/schemas/relationship-thread.schema';
import { RelationshipVaultSchema } from '@src/relationships/schemas/relationship-vault.schema';
import { JobPostponed } from '@src/shared/jobs/job-queue.service';
import { ProtectedWindowSchema } from '@src/shared/protected-window/protected-window.schema';
import { ProtectedWindowService } from '@src/shared/protected-window/protected-window.service';

jest.setTimeout(60_000);

const USER = 'u1';
const BRAZIL = 180;

describe('Fase 20 — correções de 31/12/2026', () => {
  let server: MongoMemoryServer;
  let conn: Connection;
  let token: string;
  let personId: string;
  let vault: RelationshipVaultService;
  let people: RelationshipsService;
  let care: RelationshipCareGiftsService;
  let time: RelationshipDatesTimeService;
  let journal: RelationshipJournalService;
  let windows: ProtectedWindowService;
  let notices: RelationshipNoticesService;
  const commitments = { create: jest.fn(), update: jest.fn(), remove: jest.fn() };
  const push = { sendPush: jest.fn() };
  const ledger = { getState: async () => ({ tzOffsetMinutes: BRAZIL }) };

  const model = (name: string, schema: unknown) =>
    (conn.models[name] ?? conn.model(name, schema as Schema)) as never;
  const all = () => ({
    vaults: model('v', RelationshipVaultSchema),
    people: model('p', RelationshipPersonSchema),
    notes: model('n', RelationshipNoteSchema),
    threads: model('t', RelationshipThreadSchema),
    dates: model('d', RelationshipDateSchema),
    gifts: model('g', RelationshipGiftSchema),
    care: model('c', RelationshipCareItemSchema),
    blocks: model('b', RelationshipProtectedBlockSchema),
    agreements: model('a', RelationshipAgreementSchema),
    windows: model('w', ProtectedWindowSchema),
  });
  const at = (iso: string) => jest.setSystemTime(new Date(iso));

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    conn = await mongoose.createConnection(server.getUri()).asPromise();
  });

  afterAll(async () => {
    await conn.close();
    await server.stop();
  });

  beforeEach(async () => {
    // só o relógio é de mentira: o banco precisa dos temporizadores
    jest.useFakeTimers({
      doNotFake: [
        'nextTick',
        'setImmediate',
        'setTimeout',
        'setInterval',
        'clearTimeout',
        'clearInterval',
        'queueMicrotask',
        'performance',
        'hrtime',
      ],
    });
    at('2026-05-11T15:00:00.000Z');
    await conn.db!.dropDatabase();
    const m = all();
    commitments.create.mockReset().mockResolvedValue({ id: 'reserva' });
    commitments.remove.mockReset().mockResolvedValue({ deleted: true });
    push.sendPush.mockReset().mockResolvedValue({ sent: 1, deferred: false });
    windows = new ProtectedWindowService(m.windows);
    vault = new RelationshipVaultService(
      m.vaults,
      m.threads,
      m.dates,
      m.gifts,
      windows,
      m.blocks,
      m.care,
      ledger as never,
    );
    people = new RelationshipsService(vault, m.people, m.notes, m.threads);
    care = new RelationshipCareGiftsService(
      vault,
      m.care,
      m.dates,
      m.gifts,
      m.notes,
      commitments as never,
    );
    time = new RelationshipDatesTimeService(
      m.people,
      m.dates,
      m.blocks,
      vault,
      commitments as never,
      undefined,
      undefined,
      windows,
    );
    journal = new RelationshipJournalService(m.people, m.notes, m.notes, m.agreements, vault);
    notices = new RelationshipNoticesService(
      m.vaults,
      m.threads,
      m.dates,
      m.gifts,
      ledger as never,
      {
        getSettings: async () => ({ pushNotificationsEnabled: true, silenceNotifications: false }),
      } as never,
      push as never,
      { register: jest.fn(), add: jest.fn(), wake: jest.fn() } as never,
      { away: async () => new Set() } as never,
      m.care,
      m.blocks,
    );
    token = (await vault.setupVault(USER, { passphrase: 'senha-de-teste' })).vaultToken;
    personId = (await people.createPerson(USER, token, { displayName: 'Ana Maria' })).id;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  /** Tenta avisar às 10h locais do dia; devolve se saiu. */
  const tells = async (day: string): Promise<boolean> => {
    push.sendPush.mockClear();
    await notices.deliver(USER, day, new Date(`${day}T13:00:00.000Z`));
    return push.sendPush.mock.calls.length > 0;
  };

  it('usa o dia da pessoa: 22h no Brasil ainda é o mesmo dia', async () => {
    at('2026-05-12T01:00:00.000Z');
    expect(await vault.today(USER)).toBe('2026-05-11');
  });

  it('um código de recuperação novo destranca, e o antigo deixa de valer', async () => {
    const setup = await vault.renewRecoveryCode(USER, token);
    await expect(vault.unlockVault(USER, { recoveryCode: setup.recoveryCode })).resolves.toMatchObject({
      status: { unlocked: true },
    });
    const next = await vault.renewRecoveryCode(USER, token);
    // 403: com 401 o site trocaria a tela pela senha do aplicativo
    const refused = { status: 403 };
    await expect(vault.unlockVault(USER, { recoveryCode: setup.recoveryCode })).rejects.toMatchObject(
      refused,
    );
    await expect(vault.unlockVault(USER, { passphrase: 'errada' })).rejects.toMatchObject(refused);
    await expect(vault.unlockVault(USER, next)).resolves.toBeTruthy();
    await expect(vault.renewRecoveryCode(USER, undefined)).rejects.toThrow(/trancado/i);
  });

  describe('avisos', () => {
    it('cada aviso de uma data sai uma vez, no dia dele, e volta no ano seguinte com o cofre trancado', async () => {
      await care.createDate(USER, token, { personId, title: 'Aniversário', monthDay: '06-15' });
      vault.lockVault(USER);
      const told: string[] = [];
      for (const day of ['05-24', '05-25', '05-26', '05-27', '06-08', '06-09', '06-14', '06-15']) {
        if (await tells(`2026-${day}`)) told.push(day);
      }
      expect(told).toEqual(['05-25', '06-08', '06-14']);
      expect(await tells('2027-05-24')).toBe(false);
      expect(await tells('2027-05-25')).toBe(true);
      expect(await tells('2029-06-14')).toBe(true);
    });

    it('um fio vencido avisa uma vez só, e não todo dia; o app continua mostrando', async () => {
      await people.createThread(USER, token, { personId, title: 'Prova', targetDate: '2026-05-12' });
      // o aviso é para perguntar como foi: sai no dia seguinte
      expect(await tells('2026-05-12')).toBe(false);
      expect(await tells('2026-05-13')).toBe(true);
      expect(await tells('2026-05-14')).toBe(false);
      at('2026-05-20T15:00:00.000Z');
      expect((await vault.getStatus(USER)).dueDiscreteReminderCount).toBe(1);
    });

    it('se o celular não recebeu, tenta de novo no dia seguinte', async () => {
      await people.createThread(USER, token, { personId, title: 'Prova', targetDate: '2026-05-12' });
      push.sendPush.mockResolvedValueOnce({ sent: 0, deferred: false, reason: 'no-subscriptions' });
      await notices.deliver(USER, '2026-05-13', new Date('2026-05-13T13:00:00.000Z'));
      expect(await tells('2026-05-14')).toBe(true);
    });

    it('o horário de silêncio e o tempo protegido adiam o aviso', async () => {
      await people.createThread(USER, token, { personId, title: 'Prova', targetDate: '2026-05-12' });
      const now = new Date('2026-05-13T13:00:00.000Z');
      push.sendPush.mockResolvedValueOnce({ sent: 0, deferred: true, reason: 'quiet-hours' });
      await expect(notices.deliver(USER, '2026-05-13', now)).rejects.toBeInstanceOf(JobPostponed);
      const until = new Date('2026-05-13T13:15:00.000Z');
      push.sendPush.mockResolvedValueOnce({
        sent: 0,
        deferred: true,
        reason: 'protected-window',
        until,
      });
      await expect(notices.deliver(USER, '2026-05-13', now)).rejects.toMatchObject({ until });
      expect(() => retryLater({ sent: 0, deferred: false, reason: 'opt-out' })).not.toThrow();
    });

    it('desligar o aviso discreto cala o celular', async () => {
      await people.createThread(USER, token, { personId, title: 'Prova', targetDate: '2026-05-12' });
      await vault.updateSettings(USER, token, { discreteNotifications: false });
      expect(await tells('2026-05-13')).toBe(false);
    });

    it('uma data salva antes da correção ganha os avisos dos próximos anos ao abrir o Quarto', async () => {
      await care.createDate(USER, token, { personId, title: 'Namoro', monthDay: '08-20' });
      await conn.model('d').updateMany({}, { $unset: { remindDays: 1 } });
      expect(await tells('2027-08-19')).toBe(false);
      await care.listDates(USER, token, personId);
      expect(await tells('2027-08-19')).toBe(true);
    });

    it('29 de fevereiro vale no dia 28 dos anos comuns', async () => {
      const date = await care.createDate(USER, token, {
        personId,
        title: 'Nascimento',
        monthDay: '02-29',
      });
      expect(date.schedule.nextOccurrence).toBe('2027-02-28');
      expect(await tells('2027-02-27')).toBe(true);
      expect(await tells('2028-02-28')).toBe(true);
    });
  });

  describe('cuidado, presentes e objetivos', () => {
    it('lembra da ajuda no dia, pergunta depois, e só repete como ideia o que ajudou', async () => {
      const make = async (title: string) =>
        (
          await care.createCareItem(USER, token, {
            personId,
            kind: 'discreet_help',
            title,
            scheduledDate: '2026-05-12',
          })
        ).item.id;
      const good = await make('Fazer o jantar');
      const bad = await make('Dar conselho');
      await make('Sem resposta');
      expect(await tells('2026-05-12')).toBe(true);
      await care.updateCareItem(USER, token, good, { helped: 'yes' });
      await care.updateCareItem(USER, token, bad, { helped: 'no' });
      expect(await tells('2026-05-13')).toBe(true);
      const { pastHelpfulIdeas } = await care.listCareItems(USER, token, personId);
      expect(pastHelpfulIdeas).toEqual(['Fazer o jantar']);
    });

    it('mudar a data do presente refaz os prazos de compra, embrulho e entrega', async () => {
      const gift = await care.createGift(USER, token, {
        personId,
        title: 'Livro',
        targetDate: '2026-06-20',
        deliveryLeadDays: 5,
      });
      expect(gift.buyByDate).toBe('2026-06-13');
      const moved = await care.updateGift(USER, token, gift.id, { targetDate: '2026-07-20' });
      expect(moved).toMatchObject({
        buyByDate: '2026-07-13',
        wrapByDate: '2026-07-19',
        deliverByDate: '2026-07-20',
      });
      const chosen = await care.updateGift(USER, token, gift.id, { buyByDate: '2026-07-01' });
      expect((await care.updateGift(USER, token, chosen.id, { title: 'Outro' })).buyByDate).toBe(
        '2026-07-01',
      );
    });

    it('apagar o objetivo apaga o lembrete do marco, e um marco novo volta a lembrar', async () => {
      const goal = { title: 'Mestrado', nextMilestone: 'Prova', milestoneDate: '2026-06-01' };
      const first = await people.upsertGoal(USER, token, personId, goal);
      const { id } = first.person.goals[0];
      await people.updateThread(USER, token, first.createdThread!.id, { status: 'followed_up' });
      const next = await people.upsertGoal(USER, token, personId, {
        ...goal,
        id,
        nextMilestone: 'Entrevista',
        milestoneDate: '2026-07-01',
      });
      expect(next.createdThread).toMatchObject({ status: 'open', remindAt: '2026-07-01' });
      await people.removeGoal(USER, token, personId, id);
      expect(await people.listThreads(USER, token, personId)).toEqual([]);
    });

    it('um combinado revisto para de pedir revisão', async () => {
      const { agreement } = await journal.createAgreement(USER, token, {
        personId,
        title: 'Avisar quando atrasar',
        reviewDate: '2026-05-10',
      });
      expect(agreement.dueForReview).toBe(true);
      const kept = await journal.reviewAgreement(USER, token, agreement.id, {
        outcome: 'good',
      } as never);
      expect(kept.agreement).toMatchObject({ dueForReview: false, reviewDate: null });
    });
  });

  describe('tempo protegido', () => {
    const base = { title: 'Jantar', startMinute: 1200, durationMinutes: 120, tzOffsetMinutes: BRAZIL };

    it('reserva também a ida e a volta', async () => {
      await time.createProtectedBlock(USER, token, {
        ...base,
        personId,
        date: '2026-05-15',
        travelMinutes: 30,
      });
      expect(commitments.create).toHaveBeenCalledWith(USER, {
        name: 'Reservado',
        date: '2026-05-15',
        startMinute: 1170,
        durationMinutes: 180,
      });
      const active = async (iso: string) => (await windows.isActiveAt(USER, new Date(iso))).active;
      expect(await active('2026-05-15T22:29:00.000Z')).toBe(false);
      expect(await active('2026-05-15T22:31:00.000Z')).toBe(true);
      expect(await active('2026-05-16T01:29:00.000Z')).toBe(true);
      // pausar apaga a janela; voltar a refaz com o deslocamento
      await vault.updateSettings(USER, token, { paused: true });
      expect(await active('2026-05-15T22:31:00.000Z')).toBe(false);
      await vault.updateSettings(USER, undefined, { paused: false });
      expect(await active('2026-05-15T22:31:00.000Z')).toBe(true);
    });

    it('o ritual começa no dia da semana escolhido e pode passar de 8 semanas', async () => {
      const { block, createdCount } = await time.createProtectedBlock(USER, token, {
        ...base,
        personId,
        date: '2026-05-12',
        isRitual: true,
        recurrenceWeeklyDay: 5,
        repeatWeeks: 12,
      });
      expect(block.date).toBe('2026-05-15');
      expect(createdCount).toBe(12);
    });

    it('mudar o Guardião ou os avisos no bloco muda a janela que eles leem', async () => {
      const { block } = await time.createProtectedBlock(USER, token, {
        ...base,
        personId,
        date: '2026-05-15',
      });
      await time.updateProtectedBlock(USER, token, block.id, { silenceGuardian: false });
      expect(await windows.isActiveAt(USER, new Date('2026-05-15T23:30:00.000Z'))).toMatchObject({
        silenceGuardian: false,
        muteWorkNotices: true,
      });
    });

    it('lembra de reservar com a antecedência pedida, até a pessoa dizer que reservou', async () => {
      const { block } = await time.createProtectedBlock(USER, token, {
        ...base,
        personId,
        date: '2026-05-20',
        needsReservation: true,
        reservationLeadDays: 4,
      });
      expect(await tells('2026-05-15')).toBe(false);
      expect(await tells('2026-05-16')).toBe(true);
      await conn.model('v').updateMany({}, { $set: { lastNoticeDay: null } });
      await time.updateProtectedBlock(USER, token, block.id, { reservationDone: true });
      expect(await tells('2026-05-16')).toBe(false);
    });
  });
});

describe('Fase 20 — regras de texto', () => {
  it.each([
    'Ele me bate quando bebe',
    'ela me ameaça sempre',
    'Fui ameaçado ontem',
    'controla meu dinheiro',
    'Me proíbe de sair com amigos',
    'Levei um tapa',
    'tenho medo dela',
    'ela não me deixa ver minha família',
    `${'dia comum. '.repeat(300)} ele me empurrou`,
  ])('mostra os canais de ajuda: %s', (text) => {
    expect(detectSafetyConcern(text).triggered).toBe(true);
  });

  it.each([
    'Tenho medo de altura',
    'O maior medo dela é avião',
    'Me bateu uma saudade',
    'Vimos um filme de perseguição',
    'Ela me deixou escolher o jantar',
  ])('não confunde com perigo: %s', (text) => {
    expect(detectSafetyConcern(text).triggered).toBe(false);
  });

  it('sugere a categoria pela palavra inteira', () => {
    expect(suggestNoteCategory('Provavelmente fica na janela').category).toBe('general');
    expect(suggestNoteCategory('Usa anel número 16').category).toBe('sizes');
    expect(suggestNoteCategory('Sonhava em ser atriz').category).toBe('dreams');
  });

  it('esconde nomes com acento, partes do nome e quem está em volta', () => {
    const names = namesToHide(['Ana Maria', 'Érica', 'Mãe', null, '']);
    const { cleaned, removedItems } = sanitizeResearchCriteriaText(
      'Presente para Ana e erica, a mãe gosta de banana',
      names,
    );
    expect(cleaned).toBe('Presente para e , a mãe gosta de banana');
    expect(removedItems).toEqual(['nome/apelido']);
  });

  it.each([
    'me ajuda a pedir desculpa pra ela',
    'escrever uma carta bonita',
    'o que eu digo quando ela chegar',
    'eu estava errado?',
  ])('recusa sem chamar a IA: %s', (text) => {
    expect(detectForbiddenAiIntent(text)?.blocked).toBe(true);
  });

  it('separa as opções da IA, cada uma com o seu link', () => {
    const text = [
      'Aqui estão algumas ideias:',
      '1. **Buquê de peônias** — cerca de R$ 130 (flores.exemplo.com)',
      '2. Aula de cerâmica: turma aos sábados',
      '   Precisa reservar (atelie.exemplo.com)',
    ].join('\n');
    const options = buildGroundedResearchOptions(
      text,
      [
        { title: 'atelie.exemplo.com', url: 'https://r.exemplo.com/2' },
        { title: 'flores.exemplo.com', url: 'https://r.exemplo.com/1' },
      ],
      '2026-05-11',
      'Nota',
    );
    expect(options.map(({ title, url }) => [title, url])).toEqual([
      ['Buquê de peônias', 'https://r.exemplo.com/1'],
      ['Aula de cerâmica', 'https://r.exemplo.com/2'],
    ]);
    expect(options[1].summary).toContain('Precisa reservar');
  });
});
