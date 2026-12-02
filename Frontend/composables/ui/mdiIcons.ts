// Ícones do app em SVG, só os que as telas usam (tree-shaking do @mdi/js), no lugar da fonte @mdi/font inteira.
// Os templates continuam escrevendo `mdi-nome`; `plugins/vuetify.ts` troca o nome pelo desenho aqui.
// Ao usar um ícone novo, importe-o de '@mdi/js' e acrescente-o à tabela (o teste `mdi-icons.spec.ts` avisa se faltar).
import { h } from 'vue';
import type { IconProps, IconSet } from 'vuetify';
import { mdi as svgIcons } from 'vuetify/iconsets/mdi-svg';
import {
  mdiAlertCircle,
  mdiAlertOctagon,
  mdiAlertOutline,
  mdiAnvil,
  mdiArrowLeft,
  mdiArrowRight,
  mdiAutoFix,
  mdiBell,
  mdiBellAlertOutline,
  mdiBellOff,
  mdiBellOutline,
  mdiBook,
  mdiCalendarClock,
  mdiCalendarQuestion,
  mdiCalendarSyncOutline,
  mdiCheck,
  mdiCheckAll,
  mdiCheckCircle,
  mdiCheckCircleOutline,
  mdiCheckDecagram,
  mdiCheckboxBlankCircleOutline,
  mdiCheckboxBlankOutline,
  mdiCheckboxMarkedCircle,
  mdiChevronDown,
  mdiChevronRight,
  mdiCircleSmall,
  mdiClipboardList,
  mdiClockOutline,
  mdiClose,
  mdiCog,
  mdiContentSave,
  mdiCreation,
  mdiCrystalBall,
  mdiDelete,
  mdiDeleteOutline,
  mdiDumbbell,
  mdiEye,
  mdiEyeOffOutline,
  mdiFileDocumentOutline,
  mdiFileTree,
  mdiFileTreeOutline,
  mdiFlagVariant,
  mdiFolderOutline,
  mdiHelpCircleOutline,
  mdiImageFilterCenterFocus,
  mdiInformation,
  mdiInformationOutline,
  mdiLightbulb,
  mdiLightbulbOn,
  mdiLightningBolt,
  mdiLinkVariant,
  mdiLockOutline,
  mdiMagnify,
  mdiMagnifyMinusOutline,
  mdiMagnifyPlusOutline,
  mdiPencil,
  mdiPencilBox,
  mdiPencilOutline,
  mdiPlayCircle,
  mdiPlus,
  mdiPlusBoxMultiple,
  mdiProgressCheck,
  mdiRefresh,
  mdiRobot,
  mdiScaleBalance,
  mdiTimerPlusOutline,
  mdiTimerSand,
  mdiWave,
  mdiWaveform,
} from '@mdi/js';

export const MDI_ICONS: Record<string, string> = {
  'alert-circle': mdiAlertCircle,
  'alert-octagon': mdiAlertOctagon,
  'alert-outline': mdiAlertOutline,
  anvil: mdiAnvil,
  'arrow-left': mdiArrowLeft,
  'arrow-right': mdiArrowRight,
  'auto-fix': mdiAutoFix,
  bell: mdiBell,
  'bell-alert-outline': mdiBellAlertOutline,
  'bell-off': mdiBellOff,
  'bell-outline': mdiBellOutline,
  book: mdiBook,
  'calendar-clock': mdiCalendarClock,
  'calendar-question': mdiCalendarQuestion,
  'calendar-sync-outline': mdiCalendarSyncOutline,
  check: mdiCheck,
  'check-all': mdiCheckAll,
  'check-circle': mdiCheckCircle,
  'check-circle-outline': mdiCheckCircleOutline,
  'check-decagram': mdiCheckDecagram,
  'checkbox-blank-circle-outline': mdiCheckboxBlankCircleOutline,
  'checkbox-blank-outline': mdiCheckboxBlankOutline,
  'checkbox-marked-circle': mdiCheckboxMarkedCircle,
  'chevron-down': mdiChevronDown,
  'chevron-right': mdiChevronRight,
  'circle-small': mdiCircleSmall,
  'clipboard-list': mdiClipboardList,
  'clock-outline': mdiClockOutline,
  close: mdiClose,
  cog: mdiCog,
  'content-save': mdiContentSave,
  creation: mdiCreation,
  'crystal-ball': mdiCrystalBall,
  delete: mdiDelete,
  'delete-outline': mdiDeleteOutline,
  dumbbell: mdiDumbbell,
  eye: mdiEye,
  'eye-off-outline': mdiEyeOffOutline,
  'file-document-outline': mdiFileDocumentOutline,
  'file-tree': mdiFileTree,
  'file-tree-outline': mdiFileTreeOutline,
  'flag-variant': mdiFlagVariant,
  'folder-outline': mdiFolderOutline,
  'help-circle-outline': mdiHelpCircleOutline,
  'image-filter-center-focus': mdiImageFilterCenterFocus,
  information: mdiInformation,
  'information-outline': mdiInformationOutline,
  lightbulb: mdiLightbulb,
  'lightbulb-on': mdiLightbulbOn,
  'lightning-bolt': mdiLightningBolt,
  'link-variant': mdiLinkVariant,
  'lock-outline': mdiLockOutline,
  magnify: mdiMagnify,
  'magnify-minus-outline': mdiMagnifyMinusOutline,
  'magnify-plus-outline': mdiMagnifyPlusOutline,
  pencil: mdiPencil,
  'pencil-box': mdiPencilBox,
  'pencil-outline': mdiPencilOutline,
  'play-circle': mdiPlayCircle,
  plus: mdiPlus,
  'plus-box-multiple': mdiPlusBoxMultiple,
  'progress-check': mdiProgressCheck,
  refresh: mdiRefresh,
  robot: mdiRobot,
  'scale-balance': mdiScaleBalance,
  'timer-plus-outline': mdiTimerPlusOutline,
  'timer-sand': mdiTimerSand,
  wave: mdiWave,
  waveform: mdiWaveform,
};

const warned = new Set<string>();

/**
 * Desenho SVG de um ícone `mdi-nome`. Valores que não são `mdi-...` (caminhos SVG, `svg:...`, listas)
 * passam direto; um `mdi-` desconhecido não desenha nada e avisa uma vez no console.
 */
export function mdiPath<T>(icon: T): T | string {
  if (typeof icon !== 'string' || !icon.startsWith('mdi-')) return icon;
  const path = MDI_ICONS[icon.slice(4)];
  if (path) return path;
  if (!warned.has(icon)) {
    warned.add(icon);
    console.warn(`[mdi] ícone "${icon}" não está em composables/ui/mdiIcons.ts`);
  }
  return '';
}

/**
 * Conjunto de ícones `mdi` do Vuetify: recebe o nome (`mdi-close`), troca pelo desenho e entrega ao ícone SVG dele.
 * Os ícones internos dos componentes (fechar, caixa de seleção...) já vêm em SVG nos `aliases` do Vuetify.
 */
export const mdiIconSet: IconSet = {
  component: (props: IconProps) => h(svgIcons.component, { ...props, icon: mdiPath(props.icon) }),
};
