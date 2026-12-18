import type { SessionSnapshot } from '../core/simulation/session-controller';
import type { I18nManager } from '../i18n/i18n';
import { ICONS } from './icons';

export class HudView {
  private readonly hudTop: HTMLElement;
  private readonly hudRoom: HTMLElement;
  private readonly hudCharges: HTMLElement;
  private readonly hudLives: HTMLElement;
  private readonly fuseWrap: HTMLElement;
  private readonly fuseFill: HTMLElement;
  private readonly fuseMult: HTMLElement;
  private readonly btnSound: HTMLButtonElement;
  private readonly btnHaptics: HTMLButtonElement;
  private readonly btnPause: HTMLButtonElement;

  constructor(root: ParentNode) {
    this.hudTop = root.querySelector<HTMLElement>('[data-hud-top]')!;
    this.hudRoom = root.querySelector<HTMLElement>('[data-hud-room]')!;
    this.hudCharges = root.querySelector<HTMLElement>('[data-hud-charges]')!;
    this.hudLives = root.querySelector<HTMLElement>('[data-hud-lives]')!;
    this.fuseWrap = root.querySelector<HTMLElement>('[data-fuse-wrap]')!;
    this.fuseFill = root.querySelector<HTMLElement>('[data-fuse-fill]')!;
    this.fuseMult = root.querySelector<HTMLElement>('[data-fuse-mult]')!;
    this.btnSound = root.querySelector<HTMLButtonElement>('[data-btn-sound]')!;
    this.btnHaptics = root.querySelector<HTMLButtonElement>('[data-btn-haptics]')!;
    this.btnPause = root.querySelector<HTMLButtonElement>('[data-btn-pause]')!;
  }

  public setAudioState(sfxEnabled: boolean, hapticsEnabled: boolean): void {
    this.btnSound.innerHTML = sfxEnabled ? ICONS.soundOn : ICONS.soundOff;
    this.btnSound.classList.toggle('is-off', !sfxEnabled);
    this.btnHaptics.classList.toggle('is-off', !hapticsEnabled);
  }

  public setPausedDisabled(disabled: boolean): void {
    this.btnPause.disabled = disabled;
    this.btnPause.style.opacity = disabled ? '0.32' : '1';
  }

  public applyLabels(i18n: I18nManager): void {
    this.btnSound.title = i18n.t('hud.soundToggle');
    this.btnHaptics.title = i18n.t('hud.hapticsToggle');
    this.btnPause.title = i18n.t('hud.pause');
    this.hudCharges.title = i18n.t('hud.flashCharges');
  }

  public sync(snap: SessionSnapshot, i18n: I18nManager): void {
    const idxStr = i18n.formatNumber(String(snap.levelIndex + 1).padStart(2, '0'));
    const totalStr = i18n.formatNumber(String(snap.totalLevels).padStart(2, '0'));
    const key =
      snap.mode === 'DAILY'
        ? 'hud.daily'
        : snap.mode === 'ENDLESS'
          ? 'hud.endless'
          : snap.mode === 'CHALLENGE'
            ? 'hud.ghost'
            : 'hud.vault';
    this.hudRoom.textContent = i18n.t(key, { n: idxStr, total: totalStr });

    if (Number.isFinite(snap.maxLives)) {
      this.hudLives.classList.remove('hidden');
      this.hudLives.textContent = `♥ ${i18n.formatNumber(snap.livesRemaining)}`;
    } else {
      this.hudLives.classList.add('hidden');
    }

    if (this.hudCharges.childElementCount !== snap.maxFlashCharges) {
      this.hudCharges.innerHTML = Array.from({ length: snap.maxFlashCharges })
        .map(() => '<span class="charge-pip"></span>')
        .join('');
    }
    const pips = this.hudCharges.children;
    for (let i = 0; i < pips.length; i++) {
      pips[i]?.classList.toggle('active', i < snap.flashCharges);
    }

    const isBlackout = snap.state === 'BLACKOUT_DRAW';
    this.hudTop.classList.toggle('hud-dimmed', isBlackout);

    const showFuse = snap.state === 'SCAN' || snap.state === 'BLACKOUT_DRAW';
    this.fuseWrap.style.opacity = showFuse ? '1' : '0';
    this.fuseFill.style.transform = `scaleX(${snap.fuseRatio.toFixed(3)})`;
    this.fuseFill.classList.toggle('is-warn', snap.fuseRatio <= 0.5 && snap.fuseRatio > 0.25);
    this.fuseFill.classList.toggle('is-crit', snap.fuseRatio <= 0.25);
    this.fuseMult.textContent = `${i18n.formatNumber(snap.fuseMultiplier.toFixed(1))}x`;
  }
}
