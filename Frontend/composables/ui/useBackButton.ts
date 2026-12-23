// O botão (ou gesto) de voltar do aparelho fecha a folha que está na frente, em vez de sair da sala: a volta que chega
// com uma folha aberta é recusada na rota (o vue-router devolve o endereço) e só fecha a folha.
import { onBeforeUnmount, onMounted } from 'vue';
import { useRouter } from 'vue-router';

const sheets: Array<() => void> = [];

export function useBackButton(close: () => void) {
  const router = useRouter();
  let popped = false;
  let stop: (() => void) | undefined;

  function onPop() {
    popped = true;
    setTimeout(() => (popped = false), 50);
  }

  onMounted(() => {
    sheets.push(close);
    // na captura: precisa marcar a volta antes de o vue-router tratar o mesmo evento
    addEventListener('popstate', onPop, true);
    stop = router?.beforeEach?.(() => {
      if (!popped || sheets.at(-1) !== close) return true;
      popped = false;
      close();
      return false;
    });
  });
  onBeforeUnmount(() => {
    removeEventListener('popstate', onPop, true);
    stop?.();
    sheets.splice(sheets.indexOf(close), 1);
  });
}
