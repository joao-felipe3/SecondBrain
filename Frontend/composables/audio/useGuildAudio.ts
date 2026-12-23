// Som da guilda: a API única que as telas usam. Os sons ficam em hallSounds, muralSounds, calendarSounds e shopSounds;
// o estado de mudo e o contexto Web Audio ficam em audioEngine.
import { isAmbientPlaying, isMuted, setMuted } from './audioEngine';
import { createHallSounds } from './hallSounds';
import {
  playParchmentDragSound,
  playPaperTearSound,
  playQuillScratchSound,
  playSwordDrawSound,
  playTorchLightSound,
  playTorchOutSound,
  playWaxStampSound,
} from './muralSounds';
import { playHourglassFlipSound, playSphereSpinSound } from './calendarSounds';
import {
  playChestCloseSound,
  playChestOpenSound,
  playChestRattleSound,
  playCoinTossSound,
  playLuteSound,
  playScaleSound,
} from './shopSounds';

export { CALENDAR_VOLUME, MURAL_VOLUME, getAudioContext } from './audioEngine';

export function useGuildAudio() {
  const {
    playCoinsSound,
    playDaggerSound,
    playPaperFlipSound,
    playDoorOpenSound,
    playDoorCloseSound,
    playFootstepsStoneSound,
    playPortalHumSound,
    playPennantFlutterSound,
    startAmbientSound,
    stopAmbientSound,
    toggleAmbientSound,
  } = createHallSounds();

  function toggleMute() {
    setMuted(!isMuted.value);
    if (isMuted.value && isAmbientPlaying.value) {
      stopAmbientSound();
    }
  }

  // DISPATCHER GERAL DE EFEITOS SONOROS (playSFX)
  function playSFX(sfxName: string) {
    switch (sfxName) {
      case 'footsteps-stone':
        playFootstepsStoneSound();
        break;
      case 'coins':
        playCoinsSound();
        break;
      case 'dagger':
        playDaggerSound();
        break;
      case 'paper':
        playPaperFlipSound();
        break;
      case 'door':
        playDoorOpenSound();
        break;
      case 'portal-hum':
        playPortalHumSound();
        break;
      case 'pennant':
      case 'flutter':
        playPennantFlutterSound();
        break;
      case 'parchment-drag':
        playParchmentDragSound();
        break;
      case 'wax-stamp':
        playWaxStampSound();
        break;
      case 'quill':
        playQuillScratchSound();
        break;
      case 'paper-tear':
        playPaperTearSound();
        break;
      default:
        playFootstepsStoneSound();
    }
  }

  return {
    isMuted,
    isAmbientPlaying,
    toggleMute,
    playSFX,
    playCoinsSound,
    playDaggerSound,
    playPaperFlipSound,
    playDoorOpenSound,
    playDoorCloseSound,
    playPortalHumSound,
    playPennantFlutterSound,
    playFootstepsStoneSound,
    playParchmentDragSound,
    playWaxStampSound,
    playQuillScratchSound,
    playPaperTearSound,
    playTorchOutSound,
    playTorchLightSound,
    playHourglassFlipSound,
    playSphereSpinSound,
    playSwordDrawSound,
    playChestRattleSound,
    playChestOpenSound,
    playChestCloseSound,
    playScaleSound,
    playLuteSound,
    playCoinTossSound,
    toggleAmbientSound,
    startAmbientSound,
    stopAmbientSound,
  };
}
