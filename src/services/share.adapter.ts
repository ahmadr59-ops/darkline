import { BALANCE } from '../config/balance.config';
import { isPortalJumpSegment } from '../core/simulation/path-runner';
import type { LevelDefinition, SimulationResult, Vec2 } from '../core/types';

export interface BlueprintCardMeta {
  readonly title: string;
  readonly rankBadge: string;
  readonly subtitle: string;
  readonly accentColor: string;
}

export function renderBlueprintCardCanvas(
  level: LevelDefinition,
  stroke: readonly Vec2[],
  result: SimulationResult,
  meta: BlueprintCardMeta,
): HTMLCanvasElement {
  const w = 600;
  const h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Background
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#09101f');
  grad.addColorStop(1, '#04060c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Header
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px Inter, system-ui, sans-serif';
  ctx.fillText('DARKLINE', 36, 58);

  ctx.fillStyle = meta.accentColor;
  ctx.font = '700 16px Inter, system-ui, sans-serif';
  ctx.fillText(meta.title, 36, 88);

  ctx.textAlign = 'right';
  ctx.fillStyle = result.isPhantomRank ? '#c084fc' : '#ffd166';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.fillText(meta.rankBadge, w - 36, 62);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px Inter, system-ui, sans-serif';
  ctx.fillText(meta.subtitle, w - 36, 88);
  ctx.textAlign = 'left';

  // Playfield blueprint frame
  const frameX = 100;
  const frameY = 124;
  const frameW = 400;
  const frameH = 620;
  const scale = frameW / BALANCE.playfield.logicalWidth;
  const scaleY = frameH / BALANCE.playfield.logicalHeight;
  const mapScale = Math.min(scale, scaleY);
  const mapOffX = frameX + (frameW - BALANCE.playfield.logicalWidth * mapScale) * 0.5;
  const mapOffY = frameY + (frameH - BALANCE.playfield.logicalHeight * mapScale) * 0.5;

  ctx.fillStyle = '#070c17';
  ctx.strokeStyle = 'rgba(0, 245, 212, 0.25)';
  ctx.lineWidth = 2;
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.strokeRect(frameX, frameY, frameW, frameH);

  ctx.save();
  ctx.translate(mapOffX, mapOffY);
  ctx.scale(mapScale, mapScale);

  // Subtle hazards
  for (const hz of level.hazards) {
    if (hz.type === 'WALL_PILLAR') {
      ctx.fillStyle = 'rgba(88, 113, 153, 0.35)';
      ctx.beginPath();
      ctx.arc(hz.a.x, hz.a.y, hz.radius ?? 28, 0, Math.PI * 2);
      ctx.fill();
    } else if (hz.b) {
      ctx.strokeStyle = 'rgba(255, 41, 93, 0.45)';
      ctx.lineWidth = hz.thickness ?? 6;
      ctx.beginPath();
      ctx.moveTo(hz.a.x, hz.a.y);
      ctx.lineTo(hz.b.x, hz.b.y);
      ctx.stroke();
    }
  }

  // Exit & Spawn
  ctx.strokeStyle = '#00f5d4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(level.exit.x, level.exit.y, level.exitRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Stroke
  if (stroke.length > 1) {
    ctx.strokeStyle = meta.accentColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const first = stroke[0];
    if (first) ctx.moveTo(first.x, first.y);
    for (let i = 1; i < stroke.length; i++) {
      const prev = stroke[i - 1];
      const curr = stroke[i];
      if (!prev || !curr) continue;
      if (isPortalJumpSegment(prev, curr, level.hazards)) {
        ctx.moveTo(curr.x, curr.y);
      } else {
        ctx.lineTo(curr.x, curr.y);
      }
    }
    ctx.stroke();
  }

  // Graze markers
  for (const g of result.grazeEvents) {
    ctx.fillStyle = g.tier === 'PHANTOM' ? '#ffd166' : '#7df9ff';
    ctx.beginPath();
    ctx.arc(g.point.x, g.point.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Footer score bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(36, 772, w - 72, 92);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 14px Inter, system-ui, sans-serif';
  ctx.fillText('SCORE', 58, 804);
  ctx.fillText('GRAZES', 240, 804);
  ctx.fillText('DIAMONDS', 410, 804);

  ctx.fillStyle = '#ffd166';
  ctx.font = '900 28px Inter, system-ui, sans-serif';
  ctx.fillText(String(result.scoreBreakdown.total), 58, 842);
  ctx.fillStyle = '#00f5d4';
  ctx.fillText(String(result.grazeEvents.length), 240, 842);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${result.collectedDiamondIds.length}/${level.diamonds.length}`, 410, 842);

  return canvas;
}

export async function shareOrDownloadBlueprint(
  canvas: HTMLCanvasElement,
  filename: string,
  shareText: string,
): Promise<'shared' | 'downloaded'> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) {
    throw new Error('Failed to render blueprint PNG.');
  }

  const file = new File([blob], filename, { type: 'image/png' });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: 'DARKLINE Blueprint',
        text: shareText,
        files: [file],
      });
      return 'shared';
    } catch {
      // User cancelled or share unsupported -> fallback to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return 'downloaded';
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  return false;
}
