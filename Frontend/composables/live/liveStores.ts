// Que store busca de novo cada visão avisada pelo Backend (Fase 7, Onda C). As stores só são lidas na hora do
// aviso, quando o Pinia já está de pé.
import { onLiveView } from './useLiveUpdates';
import { scheduleCharacterRefresh } from '../useCharacter';
import { useRpgEntities } from '../useRpgEntities';
import { refreshMonitoringIfLoaded } from '../useMonitoring';
import { useAlertsStore } from '../../stores/alerts';
import { useTaskStore } from '../../stores/task';
import { useProjectStore } from '../../stores/project';
import { useWellbeingStore } from '../../stores/wellbeing';

/** Assina as visões das stores. Devolve a função que desfaz tudo. */
export function registerLiveStores(): () => void {
  const offs = [
    onLiveView('tasks', () => void useTaskStore().loadTasks(true)),
    onLiveView('projects', () => void useProjectStore().loadProjects(true)),
    // a ficha só recarrega se já foi aberta (scheduleCharacterRefresh não faz nada antes)
    onLiveView('character', () => scheduleCharacterRefresh(0)),
    onLiveView('rpg', () => void useRpgEntities().refresh()),
    onLiveView('monitoring', () => refreshMonitoringIfLoaded()),
    onLiveView('wellbeing', () => void useWellbeingStore().syncIfLoaded()),
    onLiveView('alerts', () => void useAlertsStore().loadAlerts()),
  ];
  return () => offs.forEach((off) => off());
}
