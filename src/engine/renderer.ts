import {
  getChapterAtmosphere,
  SKIN_STYLE_MAP,
  THEME_ATMOSPHERE_OVERRIDES,
  TRAIL_STYLE_MAP,
  type ChapterAtmosphere,
} from '../config/art-direction.config';
import { BALANCE } from '../config/balance.config';
import { findCosmeticById } from '../config/cosmetics.data';
import { clamp, dist } from '../core/math/vec2';
import { isPortalJumpSegment } from '../core/simulation/path-runner';
import type { SessionSnapshot } from '../core/simulation/session-controller';
import type { ActiveHazardState, CosmeticItem, HazardDefinition, Vec2 } from '../core/types';
import type { FeedbackState } from './feedback';
import type { ViewportTransform } from './input';
import type { ParticlePool } from './particles';
import { ProceduralTextureCache } from './texture-cache';

export interface CosmeticStyle {
  readonly trail: CosmeticItem;
  readonly skin: CosmeticItem;
  readonly theme: CosmeticItem;
}

interface AmbientMote {
  readonly baseX: number;
  readonly baseY: number;
  readonly speedY: number;
  readonly swayAmp: number;
  readonly swayFreq: number;
  readonly phase: number;
  readonly size: number;
  readonly alpha: number;
}

interface EffectiveAtmosphere {
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly keyLightColor: string;
  readonly rimAccent: string;
  readonly gridColor: string;
  readonly gridGlowColor: string;
  readonly moteColor: string;
  readonly pillarFill: string;
  readonly pillarRim: string;
  readonly pillarCore: string;
  readonly motif: ChapterAtmosphere['motif'];
}

export class GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly textures = new ProceduralTextureCache();
  private readonly motes: readonly AmbientMote[];
  private staticLayer: HTMLCanvasElement | null = null;
  private transform: ViewportTransform = { scale: 1, offsetX: 0, offsetY: 0 };
  private cssWidth = 400;
  private cssHeight = 700;
  private dpr = 1;
  private animTimeSec = 0;
  private activeChapter = 1;
  private highContrastColorblind = false;
  private reducedMotion = false;

  private style: CosmeticStyle = {
    trail: findCosmeticById('trail_cyan')!,
    skin: findCosmeticById('skin_runner')!,
    theme: findCosmeticById('theme_obsidian')!,
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('2D canvas context unavailable.');
    }
    this.ctx = context;
    this.motes = this.createAmbientMotes(28);
    this.resize();
  }

  public setCosmetics(trailId: string, skinId: string, themeId: string): void {
    const nextTrail = findCosmeticById(trailId) ?? this.style.trail;
    const nextSkin = findCosmeticById(skinId) ?? this.style.skin;
    const nextTheme = findCosmeticById(themeId) ?? this.style.theme;
    const themeChanged = nextTheme.id !== this.style.theme.id;
    this.style = { trail: nextTrail, skin: nextSkin, theme: nextTheme };
    if (themeChanged) {
      this.rebuildStaticLayer();
    }
  }

  public setAccessibility(opts: {
    readonly highContrastColorblind: boolean;
    readonly reducedMotion: boolean;
  }): void {
    const hcChanged = this.highContrastColorblind !== opts.highContrastColorblind;
    this.highContrastColorblind = opts.highContrastColorblind;
    this.reducedMotion = opts.reducedMotion;
    if (hcChanged) {
      this.rebuildStaticLayer();
    }
  }

  public resize(): ViewportTransform {
    const rect = this.canvas.getBoundingClientRect();
    this.cssWidth = Math.max(240, rect.width || window.innerWidth);
    this.cssHeight = Math.max(360, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, BALANCE.renderer.maxDpr);

    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);

    const scaleX = this.cssWidth / BALANCE.playfield.logicalWidth;
    const scaleY = this.cssHeight / BALANCE.playfield.logicalHeight;
    const scale = Math.min(scaleX, scaleY);

    const offsetX = (this.cssWidth - BALANCE.playfield.logicalWidth * scale) * 0.5;
    const offsetY = (this.cssHeight - BALANCE.playfield.logicalHeight * scale) * 0.5;

    this.transform = { scale, offsetX, offsetY };
    this.rebuildStaticLayer();
    return this.transform;
  }

  public getViewportTransform(): ViewportTransform {
    return this.transform;
  }

  public render(
    snapshot: SessionSnapshot,
    feedback: FeedbackState,
    particles: ParticlePool,
    touchIndicator: { readonly finger: Vec2; readonly tip: Vec2 } | null,
    frameDtSec: number,
  ): void {
    this.animTimeSec += frameDtSec;
    if (snapshot.level.chapter !== this.activeChapter) {
      this.activeChapter = snapshot.level.chapter;
      this.rebuildStaticLayer();
    }

    const ctx = this.ctx;
    const atmo = this.getEffectiveAtmosphere();

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = atmo.bgBottom;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    ctx.save();
    ctx.translate(
      this.transform.offsetX + feedback.shakeX,
      this.transform.offsetY + feedback.shakeY,
    );
    ctx.scale(this.transform.scale, this.transform.scale);

    ctx.beginPath();
    ctx.rect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
    ctx.clip();

    if (
      feedback.cameraZoom !== 1 ||
      feedback.cameraX !== 0 ||
      feedback.cameraY !== 0
    ) {
      const cx = BALANCE.playfield.logicalWidth * 0.5;
      const cy = BALANCE.playfield.logicalHeight * 0.5;
      ctx.translate(cx + feedback.cameraX, cy + feedback.cameraY);
      ctx.scale(feedback.cameraZoom, feedback.cameraZoom);
      ctx.translate(-cx, -cy);
    }

    const isPeekLit = snapshot.state === 'PEEK_FLASH' && snapshot.peekFlashActive;
    const blackoutAlpha = isPeekLit ? 0.25 : feedback.blackoutAlpha;
    const isFullBlackout = !isPeekLit && blackoutAlpha >= 0.999;

    // 1. Pre-baked architectural static floor + atmospheric layers (omitted during pure blackout)
    if (!isFullBlackout) {
      if (this.staticLayer) {
        ctx.drawImage(
          this.staticLayer,
          0,
          0,
          BALANCE.playfield.logicalWidth,
          BALANCE.playfield.logicalHeight,
        );
      }

      if (!this.highContrastColorblind) {
        this.renderAtmosphericDepth(snapshot.thiefPos, atmo);
      }
      this.renderReactiveFloorGrid(
        snapshot.thiefPos,
        snapshot.level.spawn,
        snapshot.level.exit,
        atmo,
      );
    }

    // 2. Onboarding guide (Room 1) & Campaign Dynamic Assist Hint
    if (snapshot.level.onboardingGuidePath && snapshot.state !== 'MENU') {
      this.renderOnboardingGuide(
        snapshot.level.onboardingGuidePath,
        snapshot.state === 'BLACKOUT_DRAW' ? snapshot.blackoutElapsedSec : 0,
        snapshot.state === 'SCAN',
      );
    }
    if (
      snapshot.assistActive &&
      snapshot.assistHintPath &&
      (snapshot.state === 'SCAN' || snapshot.state === 'BLACKOUT_DRAW')
    ) {
      this.renderAssistHint(snapshot.assistHintPath, snapshot.state === 'SCAN');
    }

    // 3. Vault Exit & Spawn + 4. Diamonds & Hazards + Diegetic Fuse (omitted when 100% blackout)
    if (!isFullBlackout) {
      if (snapshot.state === 'SCAN') {
        this.renderDiegeticFusePerimeter(snapshot.fuseRatio, atmo);
      }
      this.renderExitVault(
        snapshot.level.exit,
        snapshot.level.exitRadius,
        snapshot.state,
        snapshot.thiefPos,
      );
      this.renderSpawnPad(snapshot.level.spawn, snapshot.state === 'SCAN');
      this.renderDiamonds(snapshot);
      this.renderHazards(snapshot.activeHazards, atmo, snapshot.lastResult?.failHazardId);
    }

    // 5. Blackout veil (exact #03050a at full blackout so zero bleed-through occurs)
    if (blackoutAlpha > 0.01) {
      ctx.fillStyle = isFullBlackout
        ? '#03050a'
        : isPeekLit
          ? 'rgba(8, 22, 42, 0.25)'
          : `rgba(3, 5, 10, ${blackoutAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);

      if (snapshot.state === 'BLACKOUT_DRAW' || snapshot.state === 'PEEK_FLASH') {
        this.renderBlackoutExitBeacon(snapshot.level.exit, snapshot.level.exitRadius);
        if (snapshot.level.onboardingGuidePath) {
          this.renderOnboardingGuide(
            snapshot.level.onboardingGuidePath,
            snapshot.blackoutElapsedSec,
            false,
          );
        }
      }
    }

    // 6. Friend Ghost path & runner during PLAYBACK / RESULT
    if (snapshot.ghostPath && snapshot.ghostPath.length > 1) {
      this.renderStroke(
        snapshot.ghostPath,
        'rgba(192, 132, 252, 0.6)',
        '#f3e8ff',
        snapshot.level.hazards,
        true,
        'glass_ribbon',
      );
      if (snapshot.ghostPos) {
        this.renderGhostRunner(snapshot.ghostPos);
      }
    }

    // 7. Player multi-layer cosmetic path
    if (snapshot.strokePoints.length > 1) {
      const isFailed = snapshot.state === 'RUN_FAILED';
      const trailStyle = isFailed
        ? 'crimson_wire'
        : (TRAIL_STYLE_MAP[this.style.trail.id] ?? 'glass_ribbon');
      this.renderStroke(
        snapshot.strokePoints,
        isFailed ? '#ff4d6d' : this.style.trail.primaryColor,
        isFailed ? '#ffd6df' : this.style.trail.secondaryColor,
        snapshot.level.hazards,
        false,
        trailStyle,
      );
    }

    // 8. Touch Cursor-Offset tether
    if (
      snapshot.state === 'BLACKOUT_DRAW' &&
      touchIndicator !== null &&
      snapshot.strokePoints.length > 0
    ) {
      this.renderTouchOffsetTether(touchIndicator.finger, touchIndicator.tip);
    }

    // 9. Peek Anchor
    if (snapshot.state === 'PEEK_FLASH' && snapshot.anchorPoint !== null) {
      this.renderPeekAnchor(snapshot.anchorPoint, snapshot.peekFlashActive);
    }

    // 10. Thief avatar (multi-layer geometric cosmetic skin) + Diegetic combo aura
    if (snapshot.state === 'PLAYBACK' && snapshot.grazeEvents.length > 0) {
      this.renderDiegeticComboAura(snapshot.thiefPos, snapshot.grazeEvents.length);
    }
    this.renderThief(snapshot.thiefPos, snapshot.state);

    // 11. Fail impact marker
    if (snapshot.state === 'RUN_FAILED' && snapshot.lastResult?.failPoint) {
      this.renderFailMarker(snapshot.lastResult.failPoint);
    }

    // 12. Particles, shockwaves & popups
    particles.render(ctx);

    // 13. Diegetic tension vignette & instant retry pulse (strictly disabled on full blackout)
    if (!isFullBlackout) {
      if (feedback.vignetteColor && feedback.vignetteAlpha > 0.01) {
        this.renderPerimeterVignette(feedback.vignetteColor, feedback.vignetteAlpha);
      }
      if (feedback.resetPulseAlpha > 0.01) {
        this.renderPerimeterVignette(feedback.resetPulseColor, feedback.resetPulseAlpha);
      }
    }

    // 14. Flash overlay
    if (feedback.flashColor && feedback.flashAlpha > 0.01) {
      ctx.fillStyle = feedback.flashColor;
      ctx.globalAlpha = feedback.flashAlpha;
      ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private getEffectiveAtmosphere(): EffectiveAtmosphere {
    const chAtmo = getChapterAtmosphere(this.activeChapter);
    if (this.highContrastColorblind) {
      const hc = THEME_ATMOSPHERE_OVERRIDES.theme_high_contrast!;
      return {
        ...chAtmo,
        ...hc,
        pillarFill: '#121824',
        pillarRim: '#f8fafc',
        pillarCore: '#facc15',
      };
    }
    const override = THEME_ATMOSPHERE_OVERRIDES[this.style.theme.id];
    if (override) {
      return {
        ...chAtmo,
        ...override,
      };
    }
    return chAtmo;
  }

  private rebuildStaticLayer(): void {
    const atmo = this.getEffectiveAtmosphere();
    this.staticLayer = this.textures.buildStaticFloor({
      dpr: this.dpr,
      bgTop: atmo.bgTop,
      bgMid: atmo.bgMid,
      bgBottom: atmo.bgBottom,
      keyLightColor: atmo.keyLightColor,
      rimAccent: atmo.rimAccent,
      gridColor: atmo.gridColor,
      motif: atmo.motif,
      highContrast: this.highContrastColorblind,
    });
  }

  private createAmbientMotes(count: number): readonly AmbientMote[] {
    const motes: AmbientMote[] = [];
    let seed = 0x517cc1b7;
    const nextRand = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      motes.push({
        baseX: 28 + nextRand() * 344,
        baseY: 28 + nextRand() * 644,
        speedY: 4 + nextRand() * 8,
        swayAmp: 4 + nextRand() * 8,
        swayFreq: 0.4 + nextRand() * 0.7,
        phase: nextRand() * Math.PI * 2,
        size: 0.9 + nextRand() * 1.4,
        alpha: 0.14 + nextRand() * 0.24,
      });
    }
    return motes;
  }

  private renderAtmosphericDepth(thiefPos: Vec2, atmo: EffectiveAtmosphere): void {
    const ctx = this.ctx;
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;
    const px = this.reducedMotion ? 0 : (thiefPos.x - w * 0.5) * -0.025;
    const py = this.reducedMotion ? 0 : (thiefPos.y - h * 0.5) * -0.025;

    ctx.save();
    // Soft drifting parallax light column
    const beamSprite = this.textures.getGlowSprite(atmo.rimAccent);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.08;
    ctx.drawImage(beamSprite, 40 + px * 1.4, 50 + py * 1.4, 240, 240);
    ctx.drawImage(beamSprite, 140 + px, 380 + py, 220, 220);

    // Floating bioluminescent dust motes
    const t = this.reducedMotion ? 0 : this.animTimeSec;
    ctx.fillStyle = atmo.moteColor;
    for (const m of this.motes) {
      const mx = m.baseX + px + Math.sin(t * m.swayFreq + m.phase) * m.swayAmp;
      const rawY = m.baseY - t * m.speedY + py;
      const my = ((rawY % (h - 40)) + (h - 40)) % (h - 40) + 20;
      ctx.globalAlpha = m.alpha * (0.65 + 0.35 * Math.sin(t * 1.8 + m.phase));
      ctx.beginPath();
      ctx.arc(mx, my, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderReactiveFloorGrid(
    thiefPos: Vec2,
    spawn: Vec2,
    exit: Vec2,
    atmo: EffectiveAtmosphere,
  ): void {
    const ctx = this.ctx;
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;
    const radius = 115;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = atmo.gridGlowColor;
    ctx.lineWidth = 1;

    for (let x = 20; x < w; x += 40) {
      for (let y = 20; y < h; y += 40) {
        const dThief = Math.hypot(x - thiefPos.x, y - thiefPos.y);
        const dSpawn = Math.hypot(x - spawn.x, y - spawn.y);
        const dExit = Math.hypot(x - exit.x, y - exit.y);
        const influence = Math.max(
          clamp(1 - dThief / radius, 0, 1),
          clamp(1 - dSpawn / 90, 0, 1) * 0.45,
          clamp(1 - dExit / 100, 0, 1) * 0.5,
        );
        if (influence <= 0.04) continue;

        ctx.globalAlpha = influence * 0.55;
        const arm = 4 + influence * 4;
        ctx.beginPath();
        ctx.moveTo(x - arm, y);
        ctx.lineTo(x + arm, y);
        ctx.moveTo(x, y - arm);
        ctx.lineTo(x, y + arm);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawGlowSprite(color: string, x: number, y: number, radius: number, alpha: number): void {
    const sprite = this.textures.getGlowSprite(color);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  private renderAssistHint(path: readonly Vec2[], inScan: boolean): void {
    const first = path[0];
    if (!first || path.length < 2) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = inScan ? 0.65 : 0.24;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 7]);
    ctx.lineDashOffset = this.reducedMotion ? 0 : -this.animTimeSec * 28;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < path.length; i++) {
      const pt = path[i];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private renderOnboardingGuide(
    path: readonly Vec2[],
    blackoutElapsedSec: number,
    inScan: boolean,
  ): void {
    const first = path[0];
    if (!first || path.length < 2) return;

    let alpha = 0.48;
    if (!inScan) {
      const fadeSec = BALANCE.onboarding.guideFadeDurationMs / 1000;
      alpha = clamp(1 - blackoutElapsedSec / fadeSec, 0, 1) * 0.3;
    }
    if (alpha <= 0.01) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = this.style.theme.primaryColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = this.reducedMotion ? 0 : -this.animTimeSec * 42;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < path.length; i++) {
      const pt = path[i];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    if (inScan) {
      const t = this.reducedMotion ? 0.5 : (this.animTimeSec * 0.55) % 1;
      const idxFloat = t * (path.length - 1);
      const idx = Math.floor(idxFloat);
      const frac = idxFloat - idx;
      const a = path[idx] ?? first;
      const b = path[Math.min(path.length - 1, idx + 1)] ?? a;
      const hx = a.x + (b.x - a.x) * frac;
      const hy = a.y + (b.y - a.y) * frac;

      this.drawGlowSprite(this.style.theme.primaryColor, hx, hy, 22, 0.55);
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = this.style.theme.primaryColor;
      ctx.beginPath();
      ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx, hy, 12.5 + (this.reducedMotion ? 0 : Math.sin(this.animTimeSec * 8) * 2), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderSpawnPad(spawn: Vec2, pulse: boolean): void {
    const ctx = this.ctx;
    const primary = this.style.theme.primaryColor;
    const spin = this.reducedMotion ? 0 : this.animTimeSec * 1.1;
    const r = 22 + (pulse && !this.reducedMotion ? Math.sin(this.animTimeSec * 4.5) * 2.5 : 0);

    this.drawGlowSprite(primary, spawn.x, spawn.y, 34, pulse ? 0.45 : 0.22);

    ctx.save();
    // Recessed obsidian socket
    ctx.fillStyle = '#09101d';
    ctx.beginPath();
    ctx.arc(spawn.x, spawn.y, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Counter-rotating iris arcs
    ctx.strokeStyle = pulse ? primary : 'rgba(0, 245, 212, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(spawn.x, spawn.y, r, spin, spin + Math.PI * 0.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(spawn.x, spawn.y, r, spin + Math.PI, spin + Math.PI * 1.72);
    ctx.stroke();

    // Inner rim plate
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(spawn.x, spawn.y, 12.5, 0, Math.PI * 2);
    ctx.stroke();

    // Pulsing upward chevron cue during SCAN
    if (pulse) {
      const bob = this.reducedMotion ? 0 : Math.sin(this.animTimeSec * 5) * 2.5;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(spawn.x - 5, spawn.y - 26 + bob);
      ctx.lineTo(spawn.x, spawn.y - 31 + bob);
      ctx.lineTo(spawn.x + 5, spawn.y - 26 + bob);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderExitVault(exit: Vec2, radius: number, state: string, thiefPos: Vec2): void {
    const ctx = this.ctx;
    const isClear = state === 'ROOM_CLEAR';
    const primary = isClear ? this.style.theme.secondaryColor : this.style.theme.primaryColor;
    const proximity = clamp(1 - dist(thiefPos, exit) / 145, 0, 1);
    const spin = this.reducedMotion ? 0 : this.animTimeSec * (1.2 + proximity * 1.8);

    this.drawGlowSprite(primary, exit.x, exit.y, radius * 1.85, 0.34 + proximity * 0.34);

    ctx.save();
    // Recessed dark glass chamber
    const chamberGrad = ctx.createRadialGradient(exit.x - 4, exit.y - 4, 2, exit.x, exit.y, radius);
    chamberGrad.addColorStop(0, '#13243b');
    chamberGrad.addColorStop(0.65, '#09111f');
    chamberGrad.addColorStop(1, '#04070e');
    ctx.fillStyle = chamberGrad;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Beveled metallic outer rim
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Top-left glass specular edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius - 2, Math.PI * 0.9, Math.PI * 1.65);
    ctx.stroke();

    // Counter-rotating segmented bioluminescent rings
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 6]);
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius * 0.72, spin, spin + Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = this.style.theme.secondaryColor;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius * 0.48, -spin * 1.3, -spin * 1.3 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inward converging attraction wave
    if (!this.reducedMotion) {
      const waveT = (this.animTimeSec * 0.85) % 1;
      const waveR = radius * (1.0 - waveT * 0.72);
      ctx.globalAlpha = (1 - waveT) * (0.35 + proximity * 0.35);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(exit.x, exit.y, waveR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Faceted central diamond sanctuary core
    const cs = 6.5 + proximity * 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(exit.x, exit.y - cs);
    ctx.lineTo(exit.x + cs * 0.8, exit.y);
    ctx.lineTo(exit.x, exit.y + cs);
    ctx.lineTo(exit.x - cs * 0.8, exit.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private renderBlackoutExitBeacon(exit: Vec2, radius: number): void {
    const ctx = this.ctx;
    const pulse = this.reducedMotion ? 0.3 : 0.25 + 0.14 * Math.sin(this.animTimeSec * 4.5);
    this.drawGlowSprite(this.style.theme.primaryColor, exit.x, exit.y, radius * 1.2, pulse * 0.8);

    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = this.style.theme.primaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius * 0.86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderDiamonds(snapshot: SessionSnapshot): void {
    const ctx = this.ctx;
    const collected = new Set(snapshot.collectedDiamondIds);
    const secColor = this.style.theme.secondaryColor;

    for (const d of snapshot.level.diamonds) {
      if (collected.has(d.id)) continue;
      const bob = this.reducedMotion ? 0 : Math.sin(this.animTimeSec * 3.8 + d.pos.x) * 2.8;
      const cx = d.pos.x;
      const cy = d.pos.y + bob;
      const s = 10.5;

      // Soft cast shadow on floor
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx + 2, d.pos.y + 12, 8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pre-baked warm radial glow
      this.drawGlowSprite(secColor, cx, cy, 24, 0.42);

      ctx.save();
      // Multi-facet cut gemstone (top crown + lower pavilion + bright table facet)
      // Left facet
      ctx.fillStyle = secColor;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx - s * 0.84, cy - s * 0.12);
      ctx.lineTo(cx, cy + s);
      ctx.closePath();
      ctx.fill();

      // Right shaded pavilion facet
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.84, cy - s * 0.12);
      ctx.lineTo(cx, cy + s);
      ctx.closePath();
      ctx.fill();

      // Crown highlight facet
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.45, cy - s * 0.12);
      ctx.lineTo(cx, cy + s * 0.25);
      ctx.lineTo(cx - s * 0.45, cy - s * 0.12);
      ctx.closePath();
      ctx.fill();

      // Crisp specular rim
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.84, cy - s * 0.12);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s * 0.84, cy - s * 0.12);
      ctx.closePath();
      ctx.stroke();

      // Orbiting micro-glint
      if (!this.reducedMotion) {
        const ang = this.animTimeSec * 2.6 + d.pos.y;
        const gx = cx + Math.cos(ang) * 14;
        const gy = cy + Math.sin(ang) * 7;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderHazards(
    hazards: readonly ActiveHazardState[],
    atmo: EffectiveAtmosphere,
    failHazardId?: string,
  ): void {
    const ctx = this.ctx;
    const baseLaserColor = this.highContrastColorblind
      ? '#ff6b00'
      : (this.style.theme.laserColor ?? '#ff295d');

    for (const h of hazards) {
      if (h.type === 'WALL_PILLAR') {
        const r = h.radius ?? BALANCE.entities.defaultPillarRadius;
        const isFail = failHazardId === h.id;
        const sprite = this.textures.getPillarSprite(
          r,
          atmo.pillarFill,
          isFail ? '#ff4d6d' : atmo.pillarRim,
          isFail ? '#ff4d6d' : atmo.pillarCore,
          this.highContrastColorblind,
          this.dpr,
        );
        const half = sprite.logicalSize * 0.5;
        ctx.drawImage(
          sprite.canvas,
          h.a.x - half,
          h.a.y - half,
          sprite.logicalSize,
          sprite.logicalSize,
        );

        // Live energy seam / fail fracture overlay
        ctx.save();
        const seamRot = this.reducedMotion ? 0.4 : this.animTimeSec * 0.65;
        ctx.strokeStyle = isFail ? '#ff4d6d' : atmo.pillarCore;
        ctx.globalAlpha = isFail ? 0.9 : 0.35;
        ctx.lineWidth = isFail ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r * 0.42, seamRot, seamRot + Math.PI * 0.55);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r * 0.42, seamRot + Math.PI, seamRot + Math.PI * 1.55);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (h.type === 'LOCK_SWITCH') {
        const r = h.radius ?? 20;
        const unlocked = Boolean(h.unlocked);
        const accent = unlocked ? '#6ee7b7' : '#34d399';
        this.drawGlowSprite(accent, h.a.x, h.a.y, r * 1.65, unlocked ? 0.52 : 0.25);

        ctx.save();
        // Cast shadow + beveled hexagonal housing
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        this.traceHexagon(ctx, h.a.x + 2, h.a.y + 3, r);
        ctx.fill();

        ctx.fillStyle = unlocked ? '#0d2b24' : '#091815';
        this.traceHexagon(ctx, h.a.x, h.a.y, r);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Inner circular bezel
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();

        // Distinct keyhole / prism glyph (always clear even for colorblind players)
        ctx.strokeStyle = unlocked ? '#ecfdf5' : accent;
        ctx.fillStyle = unlocked ? '#a7f3d0' : '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y - 7);
        ctx.lineTo(h.a.x + 6, h.a.y);
        ctx.lineTo(h.a.x, h.a.y + 7);
        ctx.lineTo(h.a.x - 6, h.a.y);
        ctx.closePath();
        if (unlocked) ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (h.type === 'ONE_WAY_PORTAL' && h.b !== undefined) {
        const r = h.radius ?? 22;
        const spin = this.reducedMotion ? 0 : this.animTimeSec * 2.5;
        this.drawGlowSprite('#c084fc', h.a.x, h.a.y, r * 1.75, 0.38);
        this.drawGlowSprite('#e9d5ff', h.b.x, h.b.y, r * 1.65, 0.34);

        ctx.save();
        // Curved dashed quantum tether between entry and exit
        const midX = (h.a.x + h.b.x) * 0.5 + (h.b.y - h.a.y) * 0.14;
        const midY = (h.a.y + h.b.y) * 0.5 - (h.b.x - h.a.x) * 0.14;
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = this.reducedMotion ? 0 : -this.animTimeSec * 36;
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.quadraticCurveTo(midX, midY, h.b.x, h.b.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Entry vortex (a) — inward swirling glass arcs
        ctx.fillStyle = '#140c24';
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        for (let k = 0; k < 2; k++) {
          const baseAng = spin + k * Math.PI;
          ctx.strokeStyle = '#f3e8ff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(h.a.x, h.a.y, r * 0.65, baseAng, baseAng + Math.PI * 0.65);
          ctx.stroke();
        }
        // Inward entry chevron
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(h.a.x - 5, h.a.y + 3);
        ctx.lineTo(h.a.x, h.a.y - 4);
        ctx.lineTo(h.a.x + 5, h.a.y + 3);
        ctx.stroke();

        // Exit ripple (b) — outward radiating rings
        ctx.fillStyle = '#1a1030';
        ctx.beginPath();
        ctx.arc(h.b.x, h.b.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(h.b.x, h.b.y, r, -spin, -spin + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#e9d5ff';
        ctx.beginPath();
        ctx.arc(h.b.x, h.b.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      if (
        (h.type === 'STATIC_LASER' ||
          h.type === 'PATROL_LASER' ||
          h.type === 'BLINK_LASER') &&
        h.b !== undefined
      ) {
        const isLinked = h.linkGroupId !== undefined;
        const beamColor = failHazardId === h.id
          ? '#ff7597'
          : isLinked
            ? '#34d399'
            : baseLaserColor;

        // Patrol track groove underneath patrol lasers
        if (h.type === 'PATROL_LASER') {
          ctx.save();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.moveTo(h.a.x - 16, h.a.y);
          ctx.lineTo(h.b.x + 16, h.b.y);
          ctx.stroke();
          ctx.restore();
        }

        if (!h.isActive) {
          ctx.save();
          const pulse = this.reducedMotion ? 0.35 : 0.25 + 0.2 * Math.sin(this.animTimeSec * 8);
          ctx.strokeStyle = h.unlocked
            ? 'rgba(52, 211, 153, 0.38)'
            : `rgba(255, 138, 45, ${pulse.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = this.reducedMotion ? 0 : -this.animTimeSec * 24;
          ctx.beginPath();
          ctx.moveTo(h.a.x, h.a.y);
          ctx.lineTo(h.b.x, h.b.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          this.drawLaserEmitterPod(
            h.a,
            h.b,
            h.unlocked ? '#34d399' : '#f59e0b',
            false,
            h.type === 'PATROL_LASER',
          );
          this.drawLaserEmitterPod(
            h.b,
            h.a,
            h.unlocked ? '#34d399' : '#f59e0b',
            false,
            h.type === 'PATROL_LASER',
          );
          continue;
        }

        // Pre-warning shimmer in final 20% of active blink cycle
        const isAboutToBlink =
          h.type === 'BLINK_LASER' && h.blinkProgress !== undefined && h.blinkProgress > 0.8;
        const flickerAlpha =
          isAboutToBlink && !this.reducedMotion
            ? 0.68 + 0.32 * Math.sin(this.animTimeSec * 36)
            : 1;

        ctx.save();
        ctx.globalAlpha = flickerAlpha;
        ctx.lineCap = 'round';

        // Pass 1: Wide soft additive plasma sheath (zero shadowBlur)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = isLinked
          ? 'rgba(52, 211, 153, 0.24)'
          : this.highContrastColorblind
            ? 'rgba(255, 130, 0, 0.32)'
            : 'rgba(255, 41, 93, 0.28)';
        ctx.lineWidth = h.thickness + 12;
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.lineTo(h.b.x, h.b.y);
        ctx.stroke();
        ctx.restore();

        // Pass 2: Saturated primary chromatic beam (guaranteed high R channel at midpoint)
        ctx.strokeStyle = beamColor;
        ctx.lineWidth = h.thickness;
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.lineTo(h.b.x, h.b.y);
        ctx.stroke();

        // Pass 3: White-hot inner filament (dashed in colorblind mode for BLINK_LASER)
        ctx.strokeStyle = '#fff5f7';
        ctx.lineWidth = Math.max(1.5, h.thickness * 0.32);
        if (this.highContrastColorblind && h.type === 'BLINK_LASER') {
          ctx.setLineDash([6, 5]);
        }
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.lineTo(h.b.x, h.b.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Travelling shimmer node on beam
        if (!this.reducedMotion) {
          const travel = (this.animTimeSec * 0.9) % 1;
          const sx = h.a.x + (h.b.x - h.a.x) * travel;
          const sy = h.a.y + (h.b.y - h.a.y) * travel;
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.75 * flickerAlpha;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = flickerAlpha;
        }

        // Patrol directional diamond at midpoint in colorblind mode
        if (this.highContrastColorblind && h.type === 'PATROL_LASER') {
          const midX = (h.a.x + h.b.x) * 0.5;
          const midY = (h.a.y + h.b.y) * 0.5;
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(midX, midY - 7);
          ctx.lineTo(midX + 6, midY);
          ctx.lineTo(midX, midY + 7);
          ctx.lineTo(midX - 6, midY);
          ctx.closePath();
          ctx.fill();
        }

        // Blink countdown ring at midpoint
        if (h.type === 'BLINK_LASER' && h.blinkProgress !== undefined) {
          const midX = (h.a.x + h.b.x) * 0.5;
          const midY = (h.a.y + h.b.y) * 0.5;
          ctx.strokeStyle = isAboutToBlink ? '#fde047' : '#ffffff';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(
            midX,
            midY,
            10.5,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * (1 - h.blinkProgress),
          );
          ctx.stroke();
        }

        ctx.restore();

        // Oriented mechanical emitter pods at both endpoints
        this.drawLaserEmitterPod(h.a, h.b, beamColor, true, h.type === 'PATROL_LASER');
        this.drawLaserEmitterPod(h.b, h.a, beamColor, true, h.type === 'PATROL_LASER');
      }
    }
  }

  private drawLaserEmitterPod(
    pos: Vec2,
    target: Vec2,
    beamColor: string,
    active: boolean,
    isPatrol: boolean,
  ): void {
    const ctx = this.ctx;
    const angle = Math.atan2(target.y - pos.y, target.x - pos.x);
    if (active) {
      this.drawGlowSprite(beamColor, pos.x, pos.y, 16, 0.52);
    }

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(angle);

    // Dark obsidian beveled emitter housing
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = this.highContrastColorblind ? '#facc15' : '#64748b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7, -6);
    ctx.lineTo(4, -5);
    ctx.lineTo(7, -3);
    ctx.lineTo(7, 3);
    ctx.lineTo(4, 5);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Patrol motion fins
    if (isPatrol) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-9, -4);
      ctx.lineTo(-11, 0);
      ctx.lineTo(-9, 4);
      ctx.stroke();
    }

    // Focusing lens core
    ctx.fillStyle = active ? '#ffffff' : beamColor;
    ctx.beginPath();
    ctx.arc(3.5, 0, active ? 2.6 : 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderStroke(
    points: readonly Vec2[],
    primaryColor: string,
    secondaryColor: string,
    hazards: readonly HazardDefinition[],
    dashed: boolean,
    trailStyle: string,
  ): void {
    const first = points[0];
    if (!first) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const tracePath = (): void => {
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i++) {
        const prev = points[i - 1];
        const curr = points[i];
        if (!prev || !curr) continue;
        if (isPortalJumpSegment(prev, curr, hazards)) {
          ctx.moveTo(curr.x, curr.y);
        } else {
          ctx.lineTo(curr.x, curr.y);
        }
      }
    };

    if (dashed) {
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = primaryColor;
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 2.4;
      tracePath();
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Layer 1: Additive soft outer aura ribbon
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = primaryColor;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 11;
    tracePath();
    ctx.stroke();
    ctx.restore();

    // Layer 2: Variable-width tapered bioluminescent glass ribbon
    const total = points.length;
    const stride = total > 320 ? Math.ceil(total / 260) : 1;
    ctx.strokeStyle = primaryColor;
    ctx.globalAlpha = 0.9;

    for (let i = 1; i < total; i += stride) {
      const prev = points[Math.max(0, i - stride)];
      const curr = points[i];
      if (!prev || !curr) continue;
      if (isPortalJumpSegment(prev, curr, hazards)) continue;
      const t = i / total;
      ctx.lineWidth = 1.8 + t * 2.8;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }

    // Layer 3: Crisp luminous inner filament
    ctx.strokeStyle = secondaryColor;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.3;
    tracePath();
    ctx.stroke();

    // Layer 4: Cosmetic-specific material signature along ribbon
    this.renderTrailSignature(points, primaryColor, secondaryColor, hazards, trailStyle);
    ctx.restore();
  }

  private renderTrailSignature(
    points: readonly Vec2[],
    primaryColor: string,
    secondaryColor: string,
    hazards: readonly HazardDefinition[],
    trailStyle: string,
  ): void {
    const ctx = this.ctx;
    const n = points.length;
    if (n < 4) return;
    const step = Math.max(4, Math.floor(n / 18));

    ctx.save();
    if (trailStyle === 'plasma_braid') {
      ctx.strokeStyle = secondaryColor;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      let started = false;
      for (let i = 1; i < n; i += 2) {
        const prev = points[i - 1];
        const curr = points[i];
        if (!prev || !curr || isPortalJumpSegment(prev, curr, hazards)) {
          started = false;
          continue;
        }
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const wave = Math.sin(i * 0.55 - this.animTimeSec * 6) * 3.8;
        const wx = curr.x + nx * wave;
        const wy = curr.y + ny * wave;
        if (!started) {
          ctx.moveTo(wx, wy);
          started = true;
        } else {
          ctx.lineTo(wx, wy);
        }
      }
      ctx.stroke();
    } else if (trailStyle === 'crimson_wire') {
      ctx.strokeStyle = secondaryColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.4;
      for (let i = step; i < n; i += step) {
        const prev = points[i - 1];
        const curr = points[i];
        if (!prev || !curr || isPortalJumpSegment(prev, curr, hazards)) continue;
        const ang = Math.atan2(curr.y - prev.y, curr.x - prev.x);
        ctx.save();
        ctx.translate(curr.x, curr.y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-4, -3.5);
        ctx.lineTo(1, 0);
        ctx.lineTo(-4, 3.5);
        ctx.stroke();
        ctx.restore();
      }
    } else if (trailStyle === 'arctic_prism') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = secondaryColor;
      ctx.lineWidth = 1;
      for (let i = step; i < n; i += step) {
        const pt = points[i];
        if (!pt) continue;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - 3.5);
        ctx.lineTo(pt.x + 3.5, pt.y);
        ctx.lineTo(pt.x, pt.y + 3.5);
        ctx.lineTo(pt.x - 3.5, pt.y);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = trailStyle === 'midas_dust' ? '#fff3b0' : secondaryColor;
      const offset = this.reducedMotion ? 0 : Math.floor(this.animTimeSec * 12) % step;
      for (let i = 2 + offset; i < n; i += step) {
        const pt = points[i];
        if (!pt) continue;
        ctx.globalAlpha = (i / n) * 0.85;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, trailStyle === 'emerald_pulse' ? 2.6 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      void primaryColor;
    }
    ctx.restore();
  }

  private renderGhostRunner(pos: Vec2): void {
    this.drawGlowSprite('#c084fc', pos.x, pos.y, 18, 0.36);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = '#1e1036';
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y - 8);
    ctx.lineTo(pos.x + 7, pos.y);
    ctx.lineTo(pos.x, pos.y + 8);
    ctx.lineTo(pos.x - 7, pos.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f3e8ff';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderTouchOffsetTether(finger: Vec2, tip: Vec2): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(finger.x, finger.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(finger.x, finger.y, 13, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 245, 212, 0.16)';
    ctx.beginPath();
    ctx.arc(finger.x, finger.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderPeekAnchor(anchor: Vec2, flashActive: boolean): void {
    const ctx = this.ctx;
    const pulse = 18 + (this.reducedMotion ? 0 : Math.sin(this.animTimeSec * 7) * 3.5);
    const color = flashActive ? '#7df9ff' : this.style.theme.primaryColor;
    this.drawGlowSprite(color, anchor.x, anchor.y, 28, flashActive ? 0.6 : 0.35);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderThief(pos: Vec2, state: string): void {
    const ctx = this.ctx;
    const r = BALANCE.entities.thiefVisualRadius;
    const isFailed = state === 'RUN_FAILED';
    const isClear = state === 'ROOM_CLEAR';
    const primary = isFailed
      ? '#ff3366'
      : isClear
        ? '#ffd166'
        : this.style.skin.primaryColor;
    const secondary = isFailed ? '#ffe4e6' : this.style.skin.secondaryColor;
    const skinStyle = SKIN_STYLE_MAP[this.style.skin.id] ?? 'shadow_core';
    const pulse = this.reducedMotion ? 0 : Math.sin(this.animTimeSec * 6) * 0.9;
    const spin = this.reducedMotion ? 0 : this.animTimeSec * 2.2;

    // 1. Offset soft shadow + pre-baked bioluminescent aura
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(pos.x + 2.5, pos.y + 4, r + 1.5, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.drawGlowSprite(primary, pos.x, pos.y, r * 2.4, 0.55);

    ctx.save();
    ctx.translate(pos.x, pos.y);

    if (skinStyle === 'violet_specter') {
      ctx.rotate(spin * 0.7);
      ctx.fillStyle = '#18102b';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        const rad = i % 2 === 0 ? r + 2.5 : r * 0.58;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, Math.PI, Math.PI * 1.65);
      ctx.stroke();
    } else if (skinStyle === 'solar_flare') {
      ctx.fillStyle = '#231407';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.rotate(spin);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56);
      ctx.restore();

      ctx.save();
      ctx.rotate(-spin * 0.8 + Math.PI / 4);
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56);
      ctx.restore();
    } else if (skinStyle === 'obsidian_crown') {
      ctx.rotate(spin * 0.35);
      ctx.fillStyle = '#160910';
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI / 4) * i;
        const rad = i % 2 === 0 ? r + 3.5 : r * 0.65;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#091422';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -(r + 2.5));
      ctx.lineTo(r + 1, 0);
      ctx.lineTo(0, r + 2.5);
      ctx.lineTo(-(r + 1), 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-(r + 1), 0);
      ctx.lineTo(0, -(r + 2.5));
      ctx.lineTo(r + 1, 0);
      ctx.stroke();
    }

    // Pulsing bioluminescent inner core shared across all skins
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(0, 0, 3.8 + pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderFailMarker(failPoint: Vec2): void {
    this.drawGlowSprite('#ff3366', failPoint.x, failPoint.y, 24, 0.55);
    const ctx = this.ctx;
    ctx.save();
    const s = 10;
    ctx.strokeStyle = '#ff3366';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(failPoint.x, failPoint.y, 15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffe4e6';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(failPoint.x - s, failPoint.y - s);
    ctx.lineTo(failPoint.x + s, failPoint.y + s);
    ctx.moveTo(failPoint.x + s, failPoint.y - s);
    ctx.lineTo(failPoint.x - s, failPoint.y + s);
    ctx.stroke();
    ctx.restore();
  }

  private renderDiegeticFusePerimeter(fuseRatio: number, atmo: EffectiveAtmosphere): void {
    if (fuseRatio <= 0.01) return;
    const ctx = this.ctx;
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;
    const m = BALANCE.playfield.wallMargin;
    const c = 12;

    const barColor =
      fuseRatio > 0.5
        ? atmo.rimAccent
        : fuseRatio > 0.25
          ? '#ffd166'
          : '#ff4d6d';

    const topSpan = (w - (m + c) * 2) * 0.5;
    const sideSpan = h - (m + c) * 2;
    const totalHalfPerim = topSpan + c * 1.414 + sideSpan + c * 1.414 + topSpan;
    const activeLen = totalHalfPerim * clamp(fuseRatio, 0, 1);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = barColor;
    ctx.lineWidth = fuseRatio < 0.25 ? 2.6 : 2.0;
    ctx.globalAlpha =
      fuseRatio < 0.25 && !this.reducedMotion
        ? 0.55 + 0.3 * Math.sin(this.animTimeSec * 14)
        : 0.65;

    // Symmetric left & right perimeter drain from bottom-center up toward top-center
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h - m);
      ctx.lineTo(w * 0.5 + dir * topSpan, h - m);
      ctx.lineTo(dir < 0 ? m : w - m, h - m - c);
      ctx.lineTo(dir < 0 ? m : w - m, m + c);
      ctx.lineTo(w * 0.5 + dir * topSpan, m);
      ctx.lineTo(w * 0.5, m);
      ctx.setLineDash([activeLen, totalHalfPerim * 2]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private renderDiegeticComboAura(pos: Vec2, grazeCount: number): void {
    const ctx = this.ctx;
    const clamped = Math.min(6, grazeCount);
    const orbitR = 17 + clamped * 1.2;
    const spin = this.reducedMotion ? 0 : this.animTimeSec * (3.2 + clamped * 0.5);
    const color = clamped >= 3 ? '#ffd166' : '#00f5d4';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, orbitR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < clamped; i++) {
      const ang = spin + (Math.PI * 2 * i) / clamped;
      const px = pos.x + Math.cos(ang) * orbitR;
      const py = pos.y + Math.sin(ang) * orbitR;
      ctx.beginPath();
      ctx.arc(px, py, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderPerimeterVignette(color: string, alpha: number): void {
    const ctx = this.ctx;
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 130, w * 0.5, h * 0.5, 420);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private traceHexagon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
  ): void {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 6;
      const x = cx + Math.cos(ang) * radius;
      const y = cy + Math.sin(ang) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}
