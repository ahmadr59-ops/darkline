import { BALANCE } from '../config/balance.config';
import type { GrazeTier, Vec2 } from '../core/types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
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

/**
 * Fixed-size pre-allocated particle & popup pool (zero per-frame allocations).
 */
export class ParticlePool {
  private readonly particles: Particle[];
  private readonly popups: FloatingPopup[];
  private particleCursor = 0;
  private popupCursor = 0;

  constructor() {
    this.particles = Array.from({ length: BALANCE.renderer.maxParticles }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      color: '#ffffff',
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
    for (const pop of this.popups) pop.active = false;
  }

  public spawnGrazeSparks(pos: Vec2, tier: GrazeTier): void {
    const count = tier === 'PHANTOM' ? 22 : tier === 'RAZOR' ? 14 : 8;
    const color =
      tier === 'PHANTOM' ? '#ffd166' : tier === 'RAZOR' ? '#00f5d4' : '#7df9ff';
    const speed = tier === 'PHANTOM' ? 220 : 160;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.25;
      const spd = speed * (0.45 + ((i * 37) % 100) / 140);
      this.emitParticle(
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.35 + ((i * 19) % 20) / 100,
        tier === 'PHANTOM' ? 3 : 2.2,
        color,
      );
    }

    const label =
      tier === 'PHANTOM'
        ? `PHANTOM +${BALANCE.graze.PHANTOM.points}`
        : tier === 'RAZOR'
          ? `RAZOR +${BALANCE.graze.RAZOR.points}`
          : `GRAZE +${BALANCE.graze.CLOSE.points}`;
    this.spawnPopup(
      pos.x,
      pos.y - 16,
      label,
      color,
      tier === 'PHANTOM' ? 1.15 : 0.95,
    );
  }

  public spawnDiamondBurst(pos: Vec2): void {
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const spd = 95 + (i % 4) * 35;
      this.emitParticle(
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.42,
        2.6,
        i % 2 === 0 ? '#ffd166' : '#fff3b0',
      );
    }
    this.spawnPopup(pos.x, pos.y - 14, `+${BALANCE.scoring.diamondPoints}`, '#ffd166', 1);
  }

  public spawnZapFailure(pos: Vec2): void {
    for (let i = 0; i < 28; i++) {
      const angle = (Math.PI * 2 * i) / 28;
      const spd = 110 + ((i * 53) % 160);
      this.emitParticle(
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.55,
        3,
        i % 2 === 0 ? '#ff3366' : '#ff99ac',
      );
    }
  }

  public spawnVaultClear(pos: Vec2): void {
    for (let i = 0; i < 24; i++) {
      const angle = (Math.PI * 2 * i) / 24;
      const spd = 100 + ((i * 29) % 140);
      this.emitParticle(
        pos.x,
        pos.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd,
        0.5,
        2.5,
        i % 2 === 0 ? '#00f5d4' : '#ffffff',
      );
    }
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
    pop.x = Math.min(Math.max(x, 60), BALANCE.playfield.logicalWidth - 60);
    pop.y = Math.max(y, 40);
    pop.vy = -42;
    pop.life = 0;
    pop.maxLife = 0.75;
    pop.text = text;
    pop.color = color;
    pop.scale = scale;
  }

  public update(dtSec: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dtSec;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    for (const pop of this.popups) {
      if (!pop.active) continue;
      pop.life += dtSec;
      if (pop.life >= pop.maxLife) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dtSec;
      pop.vy *= 0.95;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of this.popups) {
      if (!pop.active) continue;
      const alpha = Math.max(0, 1 - Math.pow(pop.life / pop.maxLife, 1.8));
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(13 * pop.scale)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = '#07090f';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  private emitParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    maxLife: number,
    size: number,
    color: string,
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    if (!p) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = 0;
    p.maxLife = maxLife;
    p.size = size;
    p.color = color;
  }
}
