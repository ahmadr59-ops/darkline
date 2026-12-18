import type { AtmosphereMotif } from '../config/art-direction.config';
import { BALANCE } from '../config/balance.config';

export interface StaticFloorOptions {
  readonly dpr: number;
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly keyLightColor: string;
  readonly rimAccent: string;
  readonly gridColor: string;
  readonly motif: AtmosphereMotif;
  readonly highContrast: boolean;
}

export interface PillarSpriteEntry {
  readonly canvas: HTMLCanvasElement;
  readonly logicalSize: number;
}

function hexOrCssToRgba(color: string, alpha: number): string {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
    }
  }
  return color;
}

export class ProceduralTextureCache {
  private noiseCanvas: HTMLCanvasElement | null = null;
  private readonly glowSprites = new Map<string, HTMLCanvasElement>();
  private readonly pillarSprites = new Map<string, PillarSpriteEntry>();

  public getNoiseCanvas(): HTMLCanvasElement {
    if (this.noiseCanvas) {
      return this.noiseCanvas;
    }
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      let seed = 0x9e3779b9;
      for (let i = 0; i < data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const v = (seed >>> 24) & 0xff;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = Math.min(255, v + 12);
        data[i + 3] = 16;
      }
      ctx.putImageData(img, 0, 0);
    }
    this.noiseCanvas = canvas;
    return canvas;
  }

  public getGlowSprite(color: string): HTMLCanvasElement {
    const cached = this.glowSprites.get(color);
    if (cached) {
      return cached;
    }
    if (this.glowSprites.size >= 48) {
      const firstKey = this.glowSprites.keys().next().value;
      if (firstKey !== undefined) {
        this.glowSprites.delete(firstKey);
      }
    }

    const size = 64;
    const half = size * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, hexOrCssToRgba(color, 0.72));
      grad.addColorStop(0.28, hexOrCssToRgba(color, 0.34));
      grad.addColorStop(0.65, hexOrCssToRgba(color, 0.09));
      grad.addColorStop(1, hexOrCssToRgba(color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    this.glowSprites.set(color, canvas);
    return canvas;
  }

  public getPillarSprite(
    radius: number,
    fillColor: string,
    rimColor: string,
    coreColor: string,
    highContrast: boolean,
    dpr: number,
  ): PillarSpriteEntry {
    const rRounded = Math.round(radius);
    const key = `${rRounded}|${fillColor}|${rimColor}|${coreColor}|${highContrast ? 1 : 0}|${dpr.toFixed(2)}`;
    const cached = this.pillarSprites.get(key);
    if (cached) {
      return cached;
    }
    if (this.pillarSprites.size >= 24) {
      const firstKey = this.pillarSprites.keys().next().value;
      if (firstKey !== undefined) {
        this.pillarSprites.delete(firstKey);
      }
    }

    const pad = 12;
    const logicalSize = (rRounded + pad) * 2;
    const cx = logicalSize * 0.5;
    const cy = logicalSize * 0.5;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(logicalSize * dpr);
    canvas.height = Math.round(logicalSize * dpr);
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Offset cast drop shadow (bottom-right)
      const shadowGrad = ctx.createRadialGradient(
        cx + 4,
        cy + 6,
        rRounded * 0.25,
        cx + 4,
        cy + 6,
        rRounded + 9,
      );
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
      shadowGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.28)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.arc(cx + 4, cy + 6, rRounded + 9, 0, Math.PI * 2);
      ctx.fill();

      // 2. Outer chamfered octagonal monolith silhouette
      this.traceOctagon(ctx, cx, cy, rRounded);
      const bodyGrad = ctx.createLinearGradient(
        cx - rRounded,
        cy - rRounded,
        cx + rRounded,
        cy + rRounded,
      );
      bodyGrad.addColorStop(0, highContrast ? '#1b2434' : '#25354f');
      bodyGrad.addColorStop(0.45, highContrast ? '#0c1018' : fillColor);
      bodyGrad.addColorStop(1, '#05080f');
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Outer structural bevel stroke
      ctx.strokeStyle = highContrast ? '#f8fafc' : rimColor;
      ctx.lineWidth = highContrast ? 2.4 : 1.8;
      ctx.stroke();

      // 3. Top-left directional rim specular highlight
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rRounded - 1.5, Math.PI * 0.9, Math.PI * 1.68);
      ctx.strokeStyle = highContrast
        ? 'rgba(255, 255, 255, 0.72)'
        : 'rgba(226, 240, 255, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // 4. Recessed beveled inner cap
      const innerR = rRounded * 0.64;
      this.traceOctagon(ctx, cx, cy, innerR);
      const capGrad = ctx.createLinearGradient(
        cx - innerR,
        cy - innerR,
        cx + innerR,
        cy + innerR,
      );
      capGrad.addColorStop(0, '#090e18');
      capGrad.addColorStop(1, '#1a263b');
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.strokeStyle = hexOrCssToRgba(coreColor, highContrast ? 0.68 : 0.34);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 5. Central engraved core plate
      ctx.fillStyle = hexOrCssToRgba(coreColor, highContrast ? 0.48 : 0.2);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, rRounded * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    const entry = { canvas, logicalSize };
    this.pillarSprites.set(key, entry);
    return entry;
  }

  public buildStaticFloor(opts: StaticFloorOptions): HTMLCanvasElement {
    const w = BALANCE.playfield.logicalWidth;
    const h = BALANCE.playfield.logicalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * opts.dpr);
    canvas.height = Math.round(h * opts.dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.setTransform(opts.dpr, 0, 0, opts.dpr, 0, 0);

    // Layer 1: Multi-stop obsidian depth gradient
    const bgGrad = ctx.createLinearGradient(0, 0, w * 0.25, h);
    bgGrad.addColorStop(0, opts.bgTop);
    bgGrad.addColorStop(0.52, opts.bgMid);
    bgGrad.addColorStop(1, opts.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Layer 2: Monument Valley directional key-light wash from upper-left
    if (!opts.highContrast) {
      const keyLight = ctx.createRadialGradient(w * 0.16, h * 0.12, 16, w * 0.25, h * 0.22, 420);
      keyLight.addColorStop(0, opts.keyLightColor);
      keyLight.addColorStop(0.55, hexOrCssToRgba(opts.rimAccent, 0.04));
      keyLight.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = keyLight;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural vignette framing
      const vignette = ctx.createRadialGradient(w * 0.5, h * 0.5, 160, w * 0.5, h * 0.5, 440);
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(1, 'rgba(2, 4, 9, 0.56)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
    }

    // Layer 3: Chapter architectural relief silhouettes (low contrast)
    if (!opts.highContrast) {
      this.drawChapterArchitecturalRelief(ctx, w, h, opts.motif, opts.rimAccent);
    }

    // Layer 4: Subtle baseline grid + micro-grain texture
    ctx.strokeStyle = opts.gridColor;
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 20; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (!opts.highContrast) {
      const pattern = ctx.createPattern(this.getNoiseCanvas(), 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    // Layer 5: Recessed chamfered vault perimeter frame
    this.drawVaultBoundaryFrame(ctx, w, h, opts.rimAccent, opts.highContrast);

    return canvas;
  }

  public dispose(): void {
    this.glowSprites.clear();
    this.pillarSprites.clear();
    this.noiseCanvas = null;
  }

  private traceOctagon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
  ): void {
    const k = radius * 0.92388;
    const d = radius * 0.38268;
    ctx.beginPath();
    ctx.moveTo(cx - d, cy - k);
    ctx.lineTo(cx + d, cy - k);
    ctx.lineTo(cx + k, cy - d);
    ctx.lineTo(cx + k, cy + d);
    ctx.lineTo(cx + d, cy + k);
    ctx.lineTo(cx - d, cy + k);
    ctx.lineTo(cx - k, cy + d);
    ctx.lineTo(cx - k, cy - d);
    ctx.closePath();
  }

  private drawChapterArchitecturalRelief(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    motif: AtmosphereMotif,
    accent: string,
  ): void {
    ctx.save();
    const fillSoft = 'rgba(255, 255, 255, 0.024)';
    const fillDeep = 'rgba(0, 0, 0, 0.24)';
    const rimStroke = hexOrCssToRgba(accent, 0.09);

    if (motif === 'monolith') {
      // Monument Valley stepped isometric slabs
      ctx.fillStyle = fillSoft;
      ctx.beginPath();
      ctx.moveTo(28, 170);
      ctx.lineTo(156, 118);
      ctx.lineTo(156, 285);
      ctx.lineTo(28, 338);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = fillDeep;
      ctx.beginPath();
      ctx.moveTo(232, 360);
      ctx.lineTo(372, 305);
      ctx.lineTo(372, 540);
      ctx.lineTo(232, 595);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (motif === 'radar') {
      // Sweep telemetry arcs & range rings
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1;
      for (const r of [85, 145, 210]) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.48, r, -0.4, Math.PI + 0.4);
        ctx.stroke();
      }
      ctx.fillStyle = fillSoft;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.48);
      ctx.arc(w * 0.5, h * 0.48, 210, -0.95, -0.35);
      ctx.closePath();
      ctx.fill();
    } else if (motif === 'hex_pulse') {
      // Hexagonal resonator tiles
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1;
      const r = 44;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 3; col++) {
          const hx = 68 + col * 132 + (row % 2 === 1 ? 66 : 0);
          const hy = 120 + row * 118;
          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const ang = (Math.PI / 3) * s + Math.PI / 6;
            const px = hx + Math.cos(ang) * r;
            const py = hy + Math.sin(ang) * r;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          if ((row + col) % 2 === 0) {
            ctx.fillStyle = fillSoft;
            ctx.fill();
          }
          ctx.stroke();
        }
      }
    } else if (motif === 'bulkhead') {
      // Heavy vault bulkhead ribs
      ctx.fillStyle = fillSoft;
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1;
      for (const y of [150, 350, 550]) {
        ctx.fillRect(28, y - 18, w - 56, 36);
        ctx.strokeRect(28, y - 18, w - 56, 36);
      }
    } else if (motif === 'prism_warp') {
      // Nested refracted diamond portals
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1;
      for (const scale of [95, 165, 240]) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.5 - scale * 1.25);
        ctx.lineTo(w * 0.5 + scale, h * 0.5);
        ctx.lineTo(w * 0.5, h * 0.5 + scale * 1.25);
        ctx.lineTo(w * 0.5 - scale, h * 0.5);
        ctx.closePath();
        if (scale === 95) {
          ctx.fillStyle = fillSoft;
          ctx.fill();
        }
        ctx.stroke();
      }
    } else {
      // Gilded phantom citadel ziggurat arches
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const inset = 42 + i * 32;
        ctx.strokeRect(inset, inset + 36, w - inset * 2, h - (inset + 36) * 2);
      }
      ctx.fillStyle = fillSoft;
      ctx.fillRect(140, 180, 120, 340);
    }
    ctx.restore();
  }

  private drawVaultBoundaryFrame(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    accent: string,
    highContrast: boolean,
  ): void {
    const m = BALANCE.playfield.wallMargin;
    const c = 12; // 45-degree chamfer cut
    const traceChamfer = (inset: number): void => {
      const l = m + inset;
      const r = w - m - inset;
      const t = m + inset;
      const b = h - m - inset;
      ctx.beginPath();
      ctx.moveTo(l + c, t);
      ctx.lineTo(r - c, t);
      ctx.lineTo(r, t + c);
      ctx.lineTo(r, b - c);
      ctx.lineTo(r - c, b);
      ctx.lineTo(l + c, b);
      ctx.lineTo(l, b - c);
      ctx.lineTo(l, t + c);
      ctx.closePath();
    };

    ctx.save();
    // Recessed outer shadow bevel
    traceChamfer(-2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Primary beveled obsidian frame
    traceChamfer(0);
    ctx.strokeStyle = highContrast
      ? 'rgba(248, 250, 252, 0.45)'
      : hexOrCssToRgba(accent, 0.28);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Micro ruler ticks along left/right vault walls
    ctx.strokeStyle = hexOrCssToRgba(accent, highContrast ? 0.45 : 0.2);
    ctx.lineWidth = 1;
    for (let y = m + 44; y <= h - m - 44; y += 40) {
      ctx.beginPath();
      ctx.moveTo(m, y);
      ctx.lineTo(m + 6, y);
      ctx.moveTo(w - m, y);
      ctx.lineTo(w - m - 6, y);
      ctx.stroke();
    }

    // Corner L-brackets
    ctx.strokeStyle = highContrast ? '#facc15' : hexOrCssToRgba(accent, 0.62);
    ctx.lineWidth = 2;
    const arm = 18;
    const corners: readonly [number, number, number, number][] = [
      [m, m + c, 1, 1],
      [w - m, m + c, -1, 1],
      [m, h - m - c, 1, -1],
      [w - m, h - m - c, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * arm * 0.6);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * c, cy - dy * c);
      ctx.lineTo(cx + dx * (c + arm * 0.6), cy - dy * c);
      ctx.stroke();
    }
    ctx.restore();
  }
}
