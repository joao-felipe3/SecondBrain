// Estado do diálogo "Registrar o dia" (peso, exercício, energia). Abre da ficha do herói.
import { ref } from 'vue';

const isOpen = ref(false);

export const openWellbeingLog = () => {
  isOpen.value = true;
};
export const closeWellbeingLog = () => {
  isOpen.value = false;
};

export const useWellbeingDialog = () => ({ isOpen, open: openWellbeingLog, close: closeWellbeingLog });
