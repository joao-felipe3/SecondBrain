import { normalizeLinkValue, sitesInText } from '@src/progress/rules/link.util';
import { mergeProgressSources } from '@src/progress/rules/progress-sources';
import { sanitizePicks } from '@src/ai/services/tasks/link-suggest-ai.service';

describe('normalizeLinkValue', () => {
  it.each([
    ['Dono/Meu-Repo', 'dono/meu-repo'],
    ['https://github.com/Dono/Meu-Repo/pull/3', 'dono/meu-repo'],
    ['github.com/dono/repo.git', 'dono/repo'],
    ['https://gitlab.com/dono/repo', null],
    ['só um nome', null],
    ['dono/', null],
  ])('repositório: %s', (raw, expected) => {
    expect(normalizeLinkValue('repo', raw)).toBe(expected);
  });

  it.each([
    ['https://www.Exemplo.com/aula?token=segredo', 'exemplo.com'],
    ['docs.exemplo.com/a', 'docs.exemplo.com'],
    ['exemplo', null],
    ['javascript:alert(1)', null],
    ['file:///c:/x', null],
  ])('site guarda só o domínio: %s', (raw, expected) => {
    expect(normalizeLinkValue('site', raw)).toBe(expected);
  });

  it('pasta: tira a barra do fim e recusa o disco inteiro', () => {
    expect(normalizeLinkValue('folder', 'C:\\Projetos\\App\\')).toBe('C:\\Projetos\\App');
    expect(normalizeLinkValue('folder', 'C:\\')).toBeNull();
    expect(normalizeLinkValue('folder', '/')).toBeNull();
    expect(normalizeLinkValue('folder', '   ')).toBeNull();
  });
});

it('sitesInText acha os domínios da descrição, sem repetir', () => {
  expect(
    sitesInText(
      'ver https://a.com/x e https://www.a.com/y, depois https://github.com/z/w e http://b.org',
    ),
  ).toEqual(['a.com', 'b.org']);
  expect(sitesInText(undefined)).toEqual([]);
});

it('mergeProgressSources só mexe em fonte conhecida e nasce tudo desligado', () => {
  expect(mergeProgressSources({ github: true, outra: true, calendar: 'sim' })).toEqual({
    github: true,
    guardian: false,
    calendar: false,
    document: false,
    study: false,
  });
  expect(mergeProgressSources({ outra: true })).toBeUndefined();
  expect(mergeProgressSources([true])).toBeUndefined();
});

it('sanitizePicks ignora número fora da lista e repetido', () => {
  const pick = (index: number) => ({ index, reason: 'r' });
  expect(sanitizePicks([pick(2), pick(0), pick(0), pick(-1), pick(1)], 2)).toEqual([pick(0), pick(1)]);
});

it('programa vira só o nome do .exe, e navegador não serve', () => {
  expect(normalizeLinkValue('app', 'C:\\Program Files\\Blender\\Blender.exe')).toBe('blender.exe');
  expect(normalizeLinkValue('app', 'Blender')).toBe('blender.exe');
  expect(normalizeLinkValue('app', 'Chrome')).toBeNull();
  expect(normalizeLinkValue('app', 'a?b')).toBeNull();
});
