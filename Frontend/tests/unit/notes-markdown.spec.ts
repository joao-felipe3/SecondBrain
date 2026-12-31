// O Markdown das notas: o que o leitor entende e o que ele deixa como texto.
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { addCheck, continueList, readNote } from '~/composables/utils/notes';
import NoteText from '~/features/notes/components/NoteText.vue';

describe('Markdown nas notas', () => {
  it('lê os blocos e as marcas, sem mexer no que só parece marca', () => {
    const lines = readNote('## Dois\n1. um\n  - dentro\n> dito\n---\n```\n- [ ] **x**\n```');
    expect(lines.map(({ kind }) => kind)).toEqual([
      ...['heading', 'number', 'item', 'quote', 'rule', 'fence', 'code', 'fence'],
    ]);
    expect(lines[0]!.level).toBe(2);
    expect(lines[2]!.depth).toBe(1);
    expect(lines[6]!.spans).toEqual([{ text: '- [ ] **x**' }]);
    expect(readNote('*a* _b_ ~~c~~ `**d**` **_e_** [f](https://x.dev)')[0]!.spans).toEqual([
      { text: 'a', italic: true },
      { text: ' ' },
      { text: 'b', italic: true },
      { text: ' ' },
      { text: 'c', strike: true },
      { text: ' ' },
      { text: '**d**', code: true },
      { text: ' ' },
      { text: 'e', bold: true, italic: true },
      { text: ' ' },
      { text: 'f', href: 'https://x.dev' },
    ]);
    for (const same of ['nome_do_arquivo_novo', '2*3*4 = 24', '[x](javascript:alert(1))']) {
      expect(readNote(same)[0]!.spans).toEqual([{ text: same }]);
    }
  });

  it('segue a numeração, ignora o código ao pôr item e monta os elementos', () => {
    expect(continueList('9. nove', 7)).toMatchObject({ text: '\n10. ' });
    expect(addCheck('- [ ] a\n```\n- [ ] b\n```', 'c')).toBe('- [ ] a\n- [ ] c\n```\n- [ ] b\n```');
    const view = mount(NoteText, { props: { body: '# T\n*i* ~~r~~ <b>x</b>' } });
    expect(view.find('h3').text()).toBe('T');
    expect(view.find('em').text()).toBe('i');
    expect(view.find('s').text()).toBe('r');
    expect(view.find('b').exists()).toBe(false);
  });
});

it('monta a tabela, e barras sem a linha dos traços continuam texto', () => {
  const body = '| A | B |\n|---|:--:|\n| **um** | x \\| y |\n| só |\nfim';
  expect(readNote(body).map(({ kind }) => kind)).toEqual([
    ...['table', 'table-part', 'table-part', 'table-part', 'text'],
  ]);
  expect(readNote('| não é tabela |')[0]!.kind).toBe('text');
  const view = mount(NoteText, { props: { body } });
  expect(view.findAll('th').map((cell) => cell.text())).toEqual(['A', 'B']);
  expect(view.findAll('td').map((cell) => cell.text())).toEqual(['um', 'x | y', 'só', '']);
  expect(view.findAll('td')[1]!.attributes('data-label')).toBe('B');
});
