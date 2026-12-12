import {
  MAX_SIGNAL_LENGTH,
  classifySignalLocally,
  matchPrivacyRule,
  sanitizeContextSignal,
} from '../../../src/monitoring/rules/signal-sanitizer.util';
import { sanitizeEmaQuestions } from '../../../src/settings/settings.service';

describe('SignalSanitizer, PrivacyRules & EMA settings (Fase 11, Fatia 1)', () => {
  it('removes URLs with query/tokens, emails, Bearer/sk tokens, file paths, CPFs and truncates to 140 chars', () => {
    const raw =
      'Abrindo https://app.example.com/private?token=secret123&user=ana com email ana@corp.com, ' +
      'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def, sk-1234567890abcdef, ' +
      'arquivo C:\\Users\\Gilson\\Documents\\segredo.txt e CPF 123.456.789-00 além de texto extra bem longo para estourar o limite';

    const res = sanitizeContextSignal(raw);
    expect(res.extractedHost).toBe('app.example.com');
    expect(res.sanitizedText.length).toBeLessThanOrEqual(MAX_SIGNAL_LENGTH);
    expect(res.sanitizedText).toContain('[url:app.example.com]');
    expect(res.sanitizedText).toContain('[email]');
    expect(res.sanitizedText).toContain('[token]');
    expect(res.sanitizedText).toContain('[path]');
    expect(res.sanitizedText).not.toContain('secret123');
    expect(res.sanitizedText).not.toContain('ana@corp.com');
    expect(res.sanitizedText).not.toContain('sk-1234567890abcdef');
    expect(res.sanitizedText).not.toContain('Gilson');
    expect(res.sanitizedText).not.toContain('123.456.789-00');
  });

  it('redacts POSIX home/var paths and long numeric sequences', () => {
    const res = sanitizeContextSignal('Editando /home/gilson/secret.env pedido 987654321');
    expect(res.sanitizedText).toBe('Editando [path] pedido [num]');
    expect(res.redactions).toEqual(expect.arrayContaining(['path', 'number']));
  });

  it('applies strict precedence in matchPrivacyRule: Denylist > allowAi=false > longest pattern', () => {
    const rules = [
      { pattern: 'bank.com', matchType: 'domain' as const, recordSignal: true, allowAi: true },
      { pattern: 'my.bank.com', matchType: 'domain' as const, recordSignal: false, allowAi: false },
      { pattern: 'vscode', matchType: 'app' as const, recordSignal: true, allowAi: true },
      { pattern: 'vscode-insiders', matchType: 'app' as const, recordSignal: true, allowAi: false },
    ];

    const denied = matchPrivacyRule(
      {
        rawHint: 'https://my.bank.com/login',
        sanitizedText: '[url:my.bank.com]',
        extractedHost: 'my.bank.com',
      },
      rules,
    );
    expect(denied?.recordSignal).toBe(false);

    const localOnly = matchPrivacyRule(
      { rawHint: 'vscode-insiders', sanitizedText: 'Editando no vscode-insiders', extractedHost: null },
      rules,
    );
    expect(localOnly?.pattern).toBe('vscode-insiders');
    expect(localOnly?.allowAi).toBe(false);
  });

  it('classifies clear productive/distracted/neutral signals locally', () => {
    expect(classifySignalLocally('Escrevendo teste no vscode', null).classification).toBe('productive');
    expect(classifySignalLocally('Vendo reels no instagram', null).classification).toBe('distracted');
    expect(classifySignalLocally('Organizando mesa', null).classification).toBe('neutral');
  });

  it('sanitizes EMA question pairs safely without overwriting with incomplete pairs', () => {
    expect(sanitizeEmaQuestions(['mood', 'clarity'])).toEqual(['mood', 'clarity']);
    expect(sanitizeEmaQuestions(['energy', 'energy'])).toBeUndefined();
    expect(sanitizeEmaQuestions(['invalid', 'mood'])).toBeUndefined();
    expect(sanitizeEmaQuestions(['mood', 'anxiety', 'energy'])).toEqual(['mood', 'anxiety']);
  });
});
