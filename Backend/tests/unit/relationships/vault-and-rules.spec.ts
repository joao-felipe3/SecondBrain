import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  computeGoodNewsFollowUpDate,
  detectSafetyConcern,
  needsPeriodicReview,
  suggestNoteCategory,
} from '@src/relationships/relationships.rules';
import { RelationshipVaultService } from '@src/relationships/relationship-vault.service';
import {
  decryptPayload,
  encryptPayload,
  generateDek,
  generateRecoveryCode,
  normalizeRecoveryCode,
  unwrapDek,
  wrapDek,
} from '@src/relationships/vault-crypto.util';
import { validateSpkiPublicKey, verifyWebAuthnAssertion } from '@src/relationships/webauthn-verify.util';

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

describe('webauthn-verify.util & RelationshipVaultService FIDO2 (Fase 20 — Item 40, Bloco C)', () => {
  function signAssertion(
    privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'],
    challenge: string,
    opts?: { flags?: number; signCount?: number; type?: string },
  ) {
    const clientDataJSON = Buffer.from(
      JSON.stringify({
        type: opts?.type ?? 'webauthn.get',
        challenge: Buffer.from(challenge, 'utf8').toString('base64url'),
        origin: 'https://secondbrain.local',
      }),
      'utf8',
    );
    const authData = Buffer.alloc(37, 0);
    authData[32] = opts?.flags ?? 0x05; // UP (0x01) + UV (0x04)
    authData.writeUInt32BE(opts?.signCount ?? 1, 33);
    const hash = createHash('sha256').update(clientDataJSON).digest();
    const sig = sign('sha256', Buffer.concat([authData, hash]), privateKey);
    return {
      authenticatorData: authData.toString('base64url'),
      clientDataJSON: clientDataJSON.toString('base64url'),
      signature: sig.toString('base64url'),
    };
  }

  it('valida assinatura ECDSA P-256 (ES256), rejeita assinatura forjada, flags sem UV e replay de signCount', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const spkiB64Url = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');

    expect(validateSpkiPublicKey(spkiB64Url)).toBe(true);
    expect(validateSpkiPublicKey('invalido!')).toBe(false);

    const testChallenge = 'desafio-teste-fido';
    const good = signAssertion(privateKey, testChallenge, { signCount: 2 });
    expect(
      verifyWebAuthnAssertion({
        publicKeySpkiBase64Url: spkiB64Url,
        expectedChallenge: testChallenge,
        clientDataJsonBase64Url: good.clientDataJSON,
        authenticatorDataBase64Url: good.authenticatorData,
        signatureBase64Url: good.signature,
        previousSignCount: 1,
      }),
    ).toEqual({ valid: true, signCount: 2 });

    // Assinatura adulterada falha
    expect(
      verifyWebAuthnAssertion({
        publicKeySpkiBase64Url: spkiB64Url,
        expectedChallenge: testChallenge,
        clientDataJsonBase64Url: good.clientDataJSON,
        authenticatorDataBase64Url: good.authenticatorData,
        signatureBase64Url: Buffer.alloc(64, 1).toString('base64url'),
      }).valid,
    ).toBe(false);

    // Sem flag UV (0x01 apenas) falha
    const noUv = signAssertion(privateKey, testChallenge, { flags: 0x01 });
    expect(
      verifyWebAuthnAssertion({
        publicKeySpkiBase64Url: spkiB64Url,
        expectedChallenge: testChallenge,
        clientDataJsonBase64Url: noUv.clientDataJSON,
        authenticatorDataBase64Url: noUv.authenticatorData,
        signatureBase64Url: noUv.signature,
      }).valid,
    ).toBe(false);

    // Replay de signCount falha
    expect(
      verifyWebAuthnAssertion({
        publicKeySpkiBase64Url: spkiB64Url,
        expectedChallenge: testChallenge,
        clientDataJsonBase64Url: good.clientDataJSON,
        authenticatorDataBase64Url: good.authenticatorData,
        signatureBase64Url: good.signature,
        previousSignCount: 2,
      }).valid,
    ).toBe(false);

    // Fluxo completo registerBiometric -> challenge -> unlockWithBiometric no RelationshipVaultService
    let storedVault: Record<string, unknown> | null = null;
    const vaultModel = {
      findOne: jest.fn().mockImplementation(() => ({
        lean: () => ({ exec: jest.fn().mockResolvedValue(storedVault) }),
        exec: jest.fn().mockResolvedValue(storedVault),
      })),
      create: jest.fn().mockImplementation((doc: Record<string, unknown>) => {
        storedVault = { ...doc };
        return Promise.resolve(storedVault);
      }),
      updateOne: jest.fn().mockImplementation((_q: unknown, upd: { $set: Record<string, unknown> }) => {
        storedVault = { ...(storedVault ?? {}), ...upd.$set };
        return { exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }) };
      }),
    };
    const threadModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(0) }),
    };

    const vault = new RelationshipVaultService(vaultModel as never, threadModel as never);
    const setup = await vault.setupVault('u-bio', { passphrase: 'senha-forte-biometria' });
    await vault.registerBiometric('u-bio', setup.vaultToken, {
      credentialId: 'cred-fido2-001',
      publicKeySpki: spkiB64Url,
    });
    vault.lockVault('u-bio', setup.vaultToken);

    const { challenge } = vault.issueBiometricChallenge('u-bio');
    const signed = signAssertion(privateKey, challenge, { signCount: 1 });
    const unlocked = await vault.unlockWithBiometric('u-bio', {
      credentialId: 'cred-fido2-001',
      challenge,
      ...signed,
    });
    expect(unlocked.vaultToken).toBeTruthy();
    expect(unlocked.status.unlocked).toBe(true);
    const savedVault = storedVault as Record<string, unknown> | null;
    expect(savedVault?.biometricSignCount).toBe(1);
  });
});
