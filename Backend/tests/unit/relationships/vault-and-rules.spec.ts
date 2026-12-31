import {
  computeGoodNewsFollowUpDate,
  detectSafetyConcern,
  needsPeriodicReview,
  suggestNoteCategory,
} from '@src/relationships/relationships.rules';
import {
  decryptPayload,
  encryptPayload,
  generateDek,
  generateRecoveryCode,
  normalizeRecoveryCode,
  unwrapDek,
  wrapDek,
} from '@src/relationships/vault-crypto.util';

describe('vault-crypto.util (Fase 20 — Item 40)', () => {
  it('cifra e decifra payload com AES-256-GCM sem vazar texto plano', async () => {
    const dek = generateDek();
    const wrapped = await wrapDek(dek, 'minha-senha-secreta');
    const unwrapped = await unwrapDek(wrapped, 'minha-senha-secreta');
    expect(unwrapped?.equals(dek)).toBe(true);

    const wrong = await unwrapDek(wrapped, 'senha-errada');
    expect(wrong).toBeNull();

    const secret = { displayName: 'Camila', favorite: 'Peônias' };
    const envelope = encryptPayload(dek, secret);
    expect(JSON.stringify(envelope)).not.toContain('Camila');
    expect(JSON.stringify(envelope)).not.toContain('Peônias');

    const decoded = decryptPayload<typeof secret>(dek, envelope);
    expect(decoded).toEqual(secret);
  });

  it('gera código de recuperação único e destranca envelope de recuperação', async () => {
    const dek = generateDek();
    const code = generateRecoveryCode();
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const recoveryEnv = await wrapDek(dek, normalizeRecoveryCode(code));
    const recovered = await unwrapDek(recoveryEnv, normalizeRecoveryCode(code.toLowerCase()));
    expect(recovered?.equals(dek)).toBe(true);
  });
});

describe('relationships.rules (Itens 3, 8, 10 e 33)', () => {
  it('Item 8: sugere categoria localmente para notas da caixa de entrada sem usar IA', () => {
    expect(suggestNoteCategory('Ela tem alergia a camarão').category).toBe('allergies');
    expect(suggestNoteCategory('Sapato tamanho 37').category).toBe('sizes');
    expect(suggestNoteCategory('Ela ama peônias e café coado').category).toBe('likes');
    expect(suggestNoteCategory('Não gosta de coentro').category).toBe('dislikes');
    expect(suggestNoteCategory('Sonha em conhecer o Japão').category).toBe('dreams');
    expect(suggestNoteCategory('Comentário solto do dia').category).toBe('general');
  });

  it('Item 3: sinaliza revisão periódica de notas antigas de gosto ou tamanho (> 180 dias)', () => {
    const oldSize = {
      text: 'Calça 38',
      category: 'sizes' as const,
      origin: 'she_told' as const,
      confirmed: true,
      observedDate: '2025-06-01',
      lastReviewedAt: null,
      previousVersions: [],
    };
    expect(needsPeriodicReview(oldSize, '2026-05-11')).toBe(true);
    expect(
      needsPeriodicReview({ ...oldSize, lastReviewedAt: '2026-04-20T12:00:00Z' }, '2026-05-11'),
    ).toBe(false);
    expect(needsPeriodicReview({ ...oldSize, category: 'dreams' }, '2026-05-11')).toBe(false);
  });

  it('Item 10: agenda acompanhamento de boas notícias 4 dias depois', () => {
    expect(computeGoodNewsFollowUpDate('2026-05-10')).toBe('2026-05-14');
  });

  it('Item 33: detecta sinais de medo, ameaça ou controle e oferece ajuda sem sugerir agradar mais', () => {
    const calm = detectSafetyConcern('Ela comentou que está animada com a viagem');
    expect(calm.triggered).toBe(false);

    const concern = detectSafetyConcern('Estou com medo de voltar porque me ameaçou ontem');
    expect(concern.triggered).toBe(true);
    expect(concern.message).toContain('agradar mais');
    expect(concern.resources.some((r) => r.contact.includes('180'))).toBe(true);
    expect(concern.resources.some((r) => r.contact.includes('188'))).toBe(true);
  });
});
