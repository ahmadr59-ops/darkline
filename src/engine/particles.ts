import { BALANCE } from '../config/balance.config';
import type { GrazeTier, Vec2 } from '../core/types';

export type ParticleKind = 'spark' | 'shard' | 'ember' | 'converge';

interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  drag: number;
  targetX: number;
  targetY: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  startR: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  scale: number;
}

const PARTICLE_POOL_SIZE = 260;
const SHOCKWAVE_POOL_SIZE = 16;

/**
 * Zero-allocation object-pooled particle, shockwave, and spring popup system.
 */
export class ParticlePool {
  private readonly particles: Particle[];
  private readonly shockwaves: Shockwave[];
  private readonly popups: FloatingPopup[];
  private particleCursor = 0;
  private shockwaveCursor = 0;
  private popupCursor = 0;

  constructor() {
    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      kind: 'spark',
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      drag: 0.94,
      targetX: 0,
      targetY: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#ffffff',
    }));

    this.shockwaves = Array.from({ length: SHOCKWAVE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      startR: 6,
      maxR: 64,
      life: 0,
      maxLife: 0.38,
      color: '#00f5d4',
      lineWidth: 2.5,
    }));

    this.popups = Array.from({ length: BALANCE.renderer.maxPopups }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      text: '',
      color: '#ffffff',
      scale: 1,
    }));
  }

  public clear(): void {
    for (const p of this.particles) p.active = false;
    for (const sw of this.shockwaves) sw.active = false;
    for (const pop of this.popups) pop.active = false;
  }

  public spawnShockwave(
    pos: Vec2,
    maxRadius: number,
    color: string,
    lineWidth = 2.6,
    doubleRing = false,
  ): void {
    this.emitShockwave(pos.x, pos.y, 6, maxRadius, 0.36, color, lineWidth);
    if (doubleRing) {
      this.emitShockwave(pos.x, pos.y, 12, maxRadius * 1.38, 0.46, '#ffffff', lineWidth * 0.75);
    }
  }

  public spawnGrazeSparks(pos: Vec2, tier: GrazeTier, dirX = 0, dirY = -1): void {
    const count = tier === 'PHANTOM' ? 24 : tier === 'RAZOR' ? 15 : 9;
    const color =
      tier === 'PHANTOM' ? '#ffd166' : tier === 'RAZOR' ? '#00f5d4' : '#7df9ff';
    const speed = tier === 'PHANTOM' ? 250 : tier === 'RAZOR' ? 185 : 135;
    const baseAngle = Math.atan2(dirY, dirX);

    for (let i = 0; i < count; i++) {
      const spread = (i / Math.max(1, count - 1) - 0.5) * Math.PI * 1.45;
      const angle = baseAngle + spread + ((i % 3) - 1) * 0.12;
      const spd = speed * (0.48 + ((i * 37) % 100) / 135);
      this.emitParticle(
        'spark',
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.28 + ((i * 19) % 18) / 100,
        tier === 'PHANTOM' ? 2.6 : 2.0,
        color,
        0.91,
      );
    }

    this.spawnShockwave(
      pos,
      tier === 'PHANTOM' ? 68 : tier === 'RAZOR' ? 48 : 34,
      color,
      tier === 'PHANTOM' ? 2.8 : 2.0,
      tier === 'PHANTOM',
    );

    const label =
      tier === 'PHANTOM'
        ? `PHANTOM +${BALANCE.graze.PHANTOM.points}`
        : tier === 'RAZOR'
          ? `RAZOR +${BALANCE.graze.RAZOR.points}`
          : `GRAZE +${BALANCE.graze.CLOSE.points}`;
    this.spawnPopup(
      pos.x,
      pos.y - 18,
      label,
      color,
      tier === 'PHANTOM' ? 1.18 : 0.96,
    );
  }

  public spawnDiamondBurst(pos: Vec2): void {
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const spd = 85 + (i % 4) * 32;
      this.emitParticle(
        i % 3 === 0 ? 'spark' : 'ember',
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd - 14,
        0.46,
        i % 2 === 0 ? 2.8 : 2.2,
        i % 2 === 0 ? '#ffd166' : '#fff3b0',
        0.93,
      );
    }
    this.spawnShockwave(pos, 46, '#ffd166', 2.2, false);
    this.spawnPopup(pos.x, pos.y - 16, `+${BALANCE.scoring.diamondPoints}`, '#ffd166', 1.04);
  }

  public spawnZapFailure(pos: Vec2): void {
    // Rotating obsidian/crimson shatter shards
    for (let i = 0; i < 14; i++) {
      const angle = (Math.PI * 2 * i) / 14 + 0.15;
      const spd = 95 + ((i * 47) % 135);
      const p = this.emitParticle(
        'shard',
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.58,
        3.6 + (i % 3) * 1.1,
        i % 3 === 0 ? '#ffe4e6' : i % 2 === 0 ? '#ff3366' : '#9f1239',
        0.92,
      );
      if (p) {
        p.rot = angle;
        p.vrot = (i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 3);
      }
    }
    // High-velocity impact needle sparks
    for (let i = 0; i < 18; i++) {
      const angle = (Math.PI * 2 * i) / 18;
      const spd = 160 + ((i * 53) % 170);
      this.emitParticle(
        'spark',
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.38,
        2.4,
        i % 2 === 0 ? '#ff3366' : '#ff99ac',
        0.9,
      );
    }
    this.spawnShockwave(pos, 72, '#ff3366', 3.0, true);
  }

  public spawnVaultClear(pos: Vec2): void {
    // Converging magnetic particles spiraling inward to the vault core
    for (let i = 0; i < 20; i++) {
      const angle = (Math.PI * 2 * i) / 20;
      const startR = 54 + (i % 4) * 12;
      const sx = pos.x + Math.cos(angle) * startR;
      const sy = pos.y + Math.sin(angle) * startR;
      const tangentX = -Math.sin(angle) * 95;
      const tangentY = Math.cos(angle) * 95;
      const p = this.emitParticle(
        'converge',
        sx,
        sy,
        tangentX,
        tangentY,
        0.52,
        2.6,
        i % 2 === 0 ? '#00f5d4' : '#ffd166',
        0.95,
      );
      if (p) {
        p.targetX = pos.x;
        p.targetY = pos.y;
      }
    }
    // Outward celebratory sparks
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const spd = 120 + ((i * 29) % 120);
      this.emitParticle(
        'spark',
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.44,
        2.4,
        i % 2 === 0 ? '#00f5d4' : '#ffffff',
        0.92,
      );
    }
    this.spawnShockwave(pos, 78, '#00f5d4', 2.8, true);
  }

  public spawnPortalRing(pos: Vec2, isExit: boolean): void {
    this.spawnShockwave(pos, isExit ? 52 : 44, isExit ? '#e9d5ff' : '#c084fc', 2.2, false);
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10;
      const spd = isExit ? 115 : 70;
      this.emitParticle(
        'spark',
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.32,
        2.1,
        isExit ? '#f3e8ff' : '#c084fc',
        0.91,
      );
    }
  }

  public spawnSwitchBurst(pos: Vec2): void {
    this.spawnShockwave(pos, 48, '#34d399', 2.4, false);
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12;
      const spd = 75 + (i % 3) * 28;
      this.emitParticle(
        'ember',
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd - 12,
        0.42,
        2.4,
        i % 2 === 0 ? '#6ee7b7' : '#ecfdf5',
        0.92,
      );
    }
  }

  public spawnDrawSpark(pos: Vec2, vx: number, vy: number, color: string): void {
    this.emitParticle(
      'spark',
      pos.x,
      pos.y,
      vx * 0.14 + (this.particleCursor % 2 === 0 ? 18 : -18),
      vy * 0.14 - 14,
      0.18,
      1.7,
      color,
      0.88,
    );
  }

  public spawnPopup(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
  ): void {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % this.popups.length;
    if (!pop) return;
    pop.active = true;
    pop.x = Math.min(Math.max(x, 62), BALANCE.playfield.logicalWidth - 62);
    pop.y = Math.max(y, 44);
    pop.vy = -44;
    pop.life = 0;
    pop.maxLife = 0.78;
    pop.text = text;
    pop.color = color;
    pop.scale = scale;
  }

  public update(dtSec: number): void {
    const dragStep = dtSec * 60;
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dtSec;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      p.prevX = p.x;
      p.prevY = p.y;

      if (p.kind === 'converge') {
        const dx = p.targetX - p.x;
        const dy = p.targetY - p.y;
        p.vx += dx * 18 * dtSec;
        p.vy += dy * 18 * dtSec;
        p.vx *= Math.pow(0.92, dragStep);
        p.vy *= Math.pow(0.92, dragStep);
      } else {
        if (p.kind === 'ember') {
          p.vy -= 26 * dtSec;
        } else if (p.kind === 'shard') {
          p.vy += 85 * dtSec;
          p.rot += p.vrot * dtSec;
        }
        const damp = Math.pow(p.drag, dragStep);
        p.vx *= damp;
        p.vy *= damp;
      }

      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life += dtSec;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
      }
    }

    for (const pop of this.popups) {
      if (!pop.active) continue;
      pop.life += dtSec;
      if (pop.life >= pop.maxLife) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dtSec;
      pop.vy *= Math.pow(0.94, dragStep);
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // 1. Shockwaves (additive energy rings)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      const t = Math.min(1, sw.life / sw.maxLife);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const radius = sw.startR + (sw.maxR - sw.startR) * easeOut;
      const alpha = Math.max(0, 1 - t);
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(0.8, sw.lineWidth * (1 - t * 0.65));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Particles
    ctx.save();
    for (const p of this.particles) {
      if (!p.active) continue;
      const t = p.life / p.maxLife;
      const alpha = Math.max(0, 1 - t);

      if (p.kind === 'spark' || p.kind === 'converge') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * (0.45 + 0.55 * alpha);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.prevX - p.vx * 0.016, p.prevY - p.vy * 0.016);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else if (p.kind === 'shard') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const s = p.size * (0.55 + 0.45 * alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.65, s * 0.45);
        ctx.lineTo(-s * 0.55, s * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        // ember
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.88;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 3. Spring-overshoot floating score popups
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of this.popups) {
      if (!pop.active) continue;
      const t = pop.life / pop.maxLife;
      const alpha = Math.max(0, 1 - Math.pow(t, 2));
      const popIn =
        pop.life < 0.14
          ? 0.55 + Math.sin((pop.life / 0.14) * Math.PI * 0.72) * 0.65
          : 1;
      const fontSize = Math.round(13 * pop.scale * popIn);

      ctx.globalAlpha = alpha;
      ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, monospace`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5, 8, 16, 0.9)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  private emitShockwave(
    x: number,
    y: number,
    startR: number,
    maxR: number,
    maxLife: number,
    color: string,
    lineWidth: number,
  ): void {
    const sw = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % this.shockwaves.length;
    if (!sw) return;
    sw.active = true;
    sw.x = x;
    sw.y = y;
    sw.startR = startR;
    sw.maxR = maxR;
    sw.life = 0;
    sw.maxLife = maxLife;
    sw.color = color;
    sw.lineWidth = lineWidth;
  }

  private emitParticle(
    kind: ParticleKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    maxLife: number,
    size: number,
    color: string,
    drag: number,
  ): Particle | undefined {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    if (!p) return undefined;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.prevX = x;
    p.prevY = y;
    p.vx = vx;
    p.vy = vy;
    p.rot = 0;
    p.vrot = 0;
    p.drag = drag;
    p.targetX = x;
    p.targetY = y;
    p.life = 0;
    p.maxLife = maxLife;
    p.size = size;
    p.color = color;
    return p;
  }
}
