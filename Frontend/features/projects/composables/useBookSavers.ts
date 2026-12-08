// As páginas do livro do projeto podem ter edições que só vivem na tela (a árvore da WBS, por exemplo). O botão
// "Salvar" do livro grava os dados do projeto e sai do modo de edição: sem isto, essas edições se perdiam em silêncio.
// O livro oferece a lista; cada página registra a sua função de salvar, que devolve false quando falha.
import { inject, onBeforeUnmount, provide } from 'vue';

export type BookSaver = () => Promise<boolean>;
const KEY = Symbol('book-savers');

interface BookSavers {
  register(saver: BookSaver): () => void;
}

/** No livro: devolve `saveAll`, que roda todas as funções registradas e diz se todas deram certo. */
export function provideBookSavers(): { saveAll: () => Promise<boolean> } {
  const savers = new Set<BookSaver>();
  const registry: BookSavers = {
    register(saver) {
      savers.add(saver);
      return () => savers.delete(saver);
    },
  };
  provide(KEY, registry);
  return {
    async saveAll() {
      for (const saver of [...savers]) {
        if (!(await saver())) return false;
      }
      return true;
    },
  };
}

/** Numa página do livro: registra o que ela precisa gravar antes de o livro sair do modo de edição. */
export function useBookSaver(saver: BookSaver): void {
  const registry = inject<BookSavers | null>(KEY, null);
  if (!registry) return;
  const unregister = registry.register(saver);
  onBeforeUnmount(unregister);
}
