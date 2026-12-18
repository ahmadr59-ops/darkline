import { BALANCE } from '../config/balance.config';
import { findCosmeticById } from '../config/cosmetics.data';
import { clamp } from '../core/math/vec2';
import { isPortalJumpSegment } from '../core/simulation/path-runner';
import type { SessionSnapshot } from '../core/simulation/session-controller';
import type { ActiveHazardState, CosmeticItem, HazardDefinition, Vec2 } from '../core/types';
import type { FeedbackState } from './feedback';
import type { ViewportTransform } from './input';
import type { ParticlePool } from './particles';

export interface CosmeticStyle {
  readonly trail: CosmeticItem;
  readonly skin: CosmeticItem;
  readonly theme: CosmeticItem;
}

export class GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private staticLayer: HTMLCanvasElement | null = null;
  private transform: ViewportTransform = { scale: 1, offsetX: 0, offsetY: 0 };
  private cssWidth = 400;
  private cssHeight = 700;
  private dpr = 1;
  private animTimeSec = 0;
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
    const ctx = this.ctx;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = this.style.theme.bgBottom ?? '#05070c';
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

    // 1. Static cached floor
    if (this.staticLayer) {
      ctx.drawImage(
        this.staticLayer,
        0,
        0,
        BALANCE.playfield.logicalWidth,
        BALANCE.playfield.logicalHeight,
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

    // 3. Vault Exit & Spawn base + 4. Diamonds & Hazards (omitted when 100% blackout)
    const isPeekLit = snapshot.state === 'PEEK_FLASH' && snapshot.peekFlashActive;
    const blackoutAlpha = isPeekLit ? 0.25 : feedback.blackoutAlpha;
    const isFullBlackout = !isPeekLit && blackoutAlpha >= 0.999;

    if (!isFullBlackout) {
      this.renderExitVault(snapshot.level.exit, snapshot.level.exitRadius, snapshot.state);
      this.renderSpawnPad(snapshot.level.spawn, snapshot.state === 'SCAN');
      this.renderDiamonds(snapshot);
      this.renderHazards(snapshot.activeHazards, snapshot.lastResult?.failHazardId);
    }

    // 5. Blackout veil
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
        'rgba(192, 132, 252, 0.55)',
        snapshot.level.hazards,
        true,
      );
      if (snapshot.ghostPos) {
        this.renderGhostRunner(snapshot.ghostPos);
      }
    }

    // 7. Player neon path
    if (snapshot.strokePoints.length > 1) {
      this.renderStroke(
        snapshot.strokePoints,
        snapshot.state === 'RUN_FAILED' ? '#ff4d6d' : this.style.trail.primaryColor,
        snapshot.level.hazards,
        false,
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

    // 10. Thief avatar
    this.renderThief(snapshot.thiefPos, snapshot.state);

    // 11. Fail impact marker
    if (snapshot.state === 'RUN_FAILED' && snapshot.lastResult?.failPoint) {
      this.renderFailMarker(snapshot.lastResult.failPoint);
    }

    // 12. Particles & popups
    particles.render(ctx);

    // 13. Flash overlay
    if (feedback.flashColor && feedback.flashAlpha > 0.01) {
      ctx.fillStyle = feedback.flashColor;
      ctx.globalAlpha = feedback.flashAlpha;
      ctx.fillRect(0, 0, BALANCE.playfield.logicalWidth, BALANCE.playfield.logicalHeight);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private renderAssistHint(path: readonly Vec2[], inScan: boolean): void {
    const first = path[0];
    if (!first || path.length < 2) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = inScan ? 0.58 : 0.2;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < path.length; i++) {
      const pt = path[i];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private rebuildStaticLayer(): void {
    const offscreen = document.createElement('canvas');
    offscreen.width = BALANCE.playfield.logicalWidth * this.dpr;
    offscreen.height = BALANCE.playfield.logicalHeight * this.dpr;
    const octx = offscreen.getContext('2d');
    if (!octx) return;

    octx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;

    const grad = octx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, this.highContrastColorblind ? '#000000' : (this.style.theme.bgTop ?? '#0a0f1c'));
    grad.addColorStop(1, this.highContrastColorblind ? '#050505' : (this.style.theme.bgBottom ?? '#070a12'));
    octx.fillStyle = grad;
    octx.fillRect(0, 0, w, h);

    octx.strokeStyle = 'rgba(125, 249, 255, 0.045)';
    octx.lineWidth = 1;
    for (let x = 20; x < w; x += 40) {
      octx.beginPath();
      octx.moveTo(x, 0);
      octx.lineTo(x, h);
      octx.stroke();
    }
    for (let y = 20; y < h; y += 40) {
      octx.beginPath();
      octx.moveTo(0, y);
      octx.lineTo(w, y);
      octx.stroke();
    }

    const m = BALANCE.playfield.wallMargin;
    octx.strokeStyle = 'rgba(110, 145, 210, 0.22)';
    octx.lineWidth = 2;
    octx.strokeRect(m, m, w - m * 2, h - m * 2);

    this.staticLayer = offscreen;
  }

  private renderOnboardingGuide(
    path: readonly Vec2[],
    blackoutElapsedSec: number,
    inScan: boolean,
  ): void {
    const first = path[0];
    if (!first || path.length < 2) return;

    let alpha = 0.42;
    if (!inScan) {
      const fadeSec = BALANCE.onboarding.guideFadeDurationMs / 1000;
      alpha = clamp(1 - blackoutElapsedSec / fadeSec, 0, 1) * 0.28;
    }
    if (alpha <= 0.01) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = this.style.theme.primaryColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -this.animTimeSec * 40;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < path.length; i++) {
      const pt = path[i];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    // Animated hand-dot moving along guide during SCAN (respects reducedMotion)
    if (inScan) {
      const t = this.reducedMotion ? 0.5 : (this.animTimeSec * 0.55) % 1;
      const idxFloat = t * (path.length - 1);
      const idx = Math.floor(idxFloat);
      const frac = idxFloat - idx;
      const a = path[idx] ?? first;
      const b = path[Math.min(path.length - 1, idx + 1)] ?? a;
      const hx = a.x + (b.x - a.x) * frac;
      const hy = a.y + (b.y - a.y) * frac;

      ctx.setLineDash([]);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = this.style.theme.primaryColor;
      ctx.beginPath();
      ctx.arc(hx, hy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 13 + Math.sin(this.animTimeSec * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderSpawnPad(spawn: Vec2, pulse: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    const r = 20 + (pulse ? Math.sin(this.animTimeSec * 5) * 3.5 : 0);
    ctx.strokeStyle = pulse ? this.style.theme.primaryColor : 'rgba(0, 245, 212, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(spawn.x, spawn.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private renderExitVault(exit: Vec2, radius: number, state: string): void {
    const ctx = this.ctx;
    ctx.save();
    const spin = this.animTimeSec * 1.4;

    ctx.fillStyle = 'rgba(0, 245, 212, 0.08)';
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle =
      state === 'ROOM_CLEAR' ? this.style.theme.secondaryColor : this.style.theme.primaryColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([10, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius * 0.68, spin, spin + Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = this.style.theme.primaryColor;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderBlackoutExitBeacon(exit: Vec2, radius: number): void {
    const ctx = this.ctx;
    ctx.save();
    const pulse = 0.22 + 0.12 * Math.sin(this.animTimeSec * 4.5);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = this.style.theme.primaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, radius * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = this.style.theme.primaryColor;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderDiamonds(snapshot: SessionSnapshot): void {
    const ctx = this.ctx;
    const collected = new Set(snapshot.collectedDiamondIds);
    for (const d of snapshot.level.diamonds) {
      if (collected.has(d.id)) continue;
      const bob = Math.sin(this.animTimeSec * 4 + d.pos.x) * 2.5;
      const cx = d.pos.x;
      const cy = d.pos.y + bob;
      const s = 9;

      ctx.save();
      ctx.fillStyle = 'rgba(255, 209, 102, 0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = this.style.theme.secondaryColor;
      ctx.strokeStyle = '#fff5cc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.82, cy);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s * 0.82, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderHazards(
    hazards: readonly ActiveHazardState[],
    failHazardId?: string,
  ): void {
    const ctx = this.ctx;
    const baseLaserColor = this.highContrastColorblind
      ? '#ff6b00'
      : (this.style.theme.laserColor ?? '#ff295d');

    for (const h of hazards) {
      if (h.type === 'WALL_PILLAR') {
        const r = h.radius ?? BALANCE.entities.defaultPillarRadius;
        ctx.save();
        ctx.fillStyle = '#182235';
        ctx.strokeStyle = failHazardId === h.id ? '#ff3366' : this.highContrastColorblind ? '#ffffff' : '#587199';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r * 0.58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (h.type === 'LOCK_SWITCH') {
        const r = h.radius ?? 20;
        const unlocked = Boolean(h.unlocked);
        ctx.save();
        ctx.fillStyle = unlocked ? 'rgba(52, 211, 153, 0.28)' : 'rgba(52, 211, 153, 0.12)';
        ctx.strokeStyle = unlocked ? '#6ee7b7' : '#34d399';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (this.highContrastColorblind) {
          // Diamond keyhole glyph for colorblind distinction
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(h.a.x, h.a.y - 7);
          ctx.lineTo(h.a.x + 7, h.a.y);
          ctx.lineTo(h.a.x, h.a.y + 7);
          ctx.lineTo(h.a.x - 7, h.a.y);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.fillStyle = unlocked ? '#a7f3d0' : '#34d399';
          ctx.beginPath();
          ctx.arc(h.a.x, h.a.y, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        continue;
      }

      if (h.type === 'ONE_WAY_PORTAL' && h.b !== undefined) {
        const r = h.radius ?? 22;
        const spin = this.reducedMotion ? 0 : this.animTimeSec * 2.4;
        ctx.save();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.lineTo(h.b.x, h.b.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(192, 132, 252, 0.18)';
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, r * 0.55, spin, spin + Math.PI * 1.4);
        ctx.stroke();

        ctx.strokeStyle = '#e9d5ff';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(h.b.x, h.b.y, r, -spin, -spin + Math.PI * 2);
        ctx.stroke();

        if (this.highContrastColorblind) {
          ctx.setLineDash([]);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(h.a.x - 5, h.a.y + 3);
          ctx.lineTo(h.a.x, h.a.y - 4);
          ctx.lineTo(h.a.x + 5, h.a.y + 3);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      if (
        (h.type === 'STATIC_LASER' ||
          h.type === 'PATROL_LASER' ||
          h.type === 'BLINK_LASER') &&
        h.b !== undefined
      ) {
        ctx.save();
        if (!h.isActive) {
          ctx.strokeStyle = h.unlocked
            ? 'rgba(52, 211, 153, 0.35)'
            : 'rgba(255, 107, 0, 0.28)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.moveTo(h.a.x, h.a.y);
          ctx.lineTo(h.b.x, h.b.y);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const isLinked = h.linkGroupId !== undefined;
        const beamColor = failHazardId === h.id
          ? '#ff7597'
          : isLinked
            ? '#34d399'
            : baseLaserColor;

        ctx.lineCap = 'round';
        ctx.strokeStyle = isLinked
          ? 'rgba(52, 211, 153, 0.28)'
          : this.highContrastColorblind
            ? 'rgba(255, 159, 28, 0.35)'
            : 'rgba(255, 36, 90, 0.30)';
        ctx.lineWidth = h.thickness + 10;
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.lineTo(h.b.x, h.b.y);
        ctx.stroke();

        ctx.strokeStyle = beamColor;
        ctx.lineWidth = h.thickness;
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.lineTo(h.b.x, h.b.y);
        ctx.stroke();

        // Core (in high-contrast colorblind mode, blink lasers use dashed core & patrol lasers get center ticks)
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, h.thickness * 0.34);
        if (this.highContrastColorblind && h.type === 'BLINK_LASER') {
          ctx.setLineDash([6, 5]);
        }
        ctx.beginPath();
        ctx.moveTo(h.a.x, h.a.y);
        ctx.lineTo(h.b.x, h.b.y);
        ctx.stroke();
        ctx.setLineDash([]);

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

        if (h.type === 'BLINK_LASER' && h.blinkProgress !== undefined) {
          const midX = (h.a.x + h.b.x) * 0.5;
          const midY = (h.a.y + h.b.y) * 0.5;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(midX, midY, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - h.blinkProgress));
          ctx.stroke();
        }

        ctx.fillStyle = this.highContrastColorblind ? '#facc15' : '#8fa3bf';
        ctx.beginPath();
        ctx.arc(h.a.x, h.a.y, 4.5, 0, Math.PI * 2);
        ctx.arc(h.b.x, h.b.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private renderStroke(
    points: readonly Vec2[],
    color: string,
    hazards: readonly HazardDefinition[],
    dashed: boolean,
  ): void {
    const first = points[0];
    if (!first) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dashed) {
      ctx.setLineDash([6, 6]);
    }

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

    if (!dashed) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 10;
      tracePath();
      ctx.stroke();
    }

    ctx.strokeStyle = color;
    ctx.globalAlpha = dashed ? 0.65 : 0.95;
    ctx.lineWidth = dashed ? 2.2 : 3.2;
    tracePath();
    ctx.stroke();
    ctx.restore();
  }

  private renderGhostRunner(pos: Vec2): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = '#c084fc';
    ctx.strokeStyle = '#f3e8ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderTouchOffsetTether(finger: Vec2, tip: Vec2): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(finger.x, finger.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(finger.x, finger.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderPeekAnchor(anchor: Vec2, flashActive: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    const pulse = 18 + Math.sin(this.animTimeSec * 7) * 4;
    ctx.strokeStyle = flashActive ? '#7df9ff' : this.style.theme.primaryColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderThief(pos: Vec2, state: string): void {
    const ctx = this.ctx;
    ctx.save();
    const r = BALANCE.entities.thiefVisualRadius;
    const bodyColor =
      state === 'RUN_FAILED'
        ? '#ff3366'
        : state === 'ROOM_CLEAR'
          ? '#ffd166'
          : this.style.skin.primaryColor;

    ctx.fillStyle = 'rgba(0, 245, 212, 0.22)';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = this.style.skin.secondaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderFailMarker(failPoint: Vec2): void {
    const ctx = this.ctx;
    ctx.save();
    const s = 11;
    ctx.strokeStyle = '#ff3366';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(failPoint.x - s, failPoint.y - s);
    ctx.lineTo(failPoint.x + s, failPoint.y + s);
    ctx.moveTo(failPoint.x + s, failPoint.y - s);
    ctx.lineTo(failPoint.x - s, failPoint.y + s);
    ctx.stroke();
    ctx.restore();
  }
}
