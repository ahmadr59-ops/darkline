import { describe, expect, it } from 'vitest';
import {
  classifyGraze,
  segmentsIntersect,
  segmentToCircle,
  segmentToSegmentMinDistance,
} from '../../src/core/math/collision';

describe('Swept Collision & Graze Geometry', () => {
  it('detects crossing segments and prevents high-speed tunneling', () => {
    // Fast step from y=400 to y=300 crossing horizontal laser at y=350
    const res = segmentsIntersect(
      { x: 200, y: 400 },
      { x: 200, y: 300 },
      { x: 100, y: 350 },
      { x: 300, y: 350 },
    );
    expect(res.hit).toBe(true);
    expect(res.point?.x).toBeCloseTo(200, 5);
    expect(res.point?.y).toBeCloseTo(350, 5);
  });

  it('handles parallel non-overlapping and collinear overlapping segments', () => {
    const parallel = segmentsIntersect(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 5 },
      { x: 10, y: 5 },
    );
    expect(parallel.hit).toBe(false);

    const collinear = segmentsIntersect(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 0 },
      { x: 15, y: 0 },
    );
    expect(collinear.hit).toBe(true);
  });

  it('computes exact segment-to-segment minimum distance', () => {
    const res = segmentToSegmentMinDistance(
      { x: 100, y: 340 },
      { x: 150, y: 340 },
      { x: 100, y: 350 },
      { x: 200, y: 350 },
    );
    expect(res.distance).toBeCloseTo(10, 6);

    const crossing = segmentToSegmentMinDistance(
      { x: 150, y: 300 },
      { x: 150, y: 400 },
      { x: 100, y: 350 },
      { x: 200, y: 350 },
    );
    expect(crossing.distance).toBe(0);
  });

  it('detects swept segment against circular pillars and diamonds', () => {
    const hit = segmentToCircle(
      { x: 150, y: 300 },
      { x: 250, y: 300 },
      { x: 200, y: 310 },
      15,
    );
    expect(hit.hit).toBe(true);
    expect(hit.clearance).toBeCloseTo(-5, 5);

    const miss = segmentToCircle(
      { x: 150, y: 300 },
      { x: 250, y: 300 },
      { x: 200, y: 325 },
      15,
    );
    expect(miss.hit).toBe(false);
    expect(miss.clearance).toBeCloseTo(10, 5);
  });

  it('classifies exact Graze boundary clearances cleanly', () => {
    expect(classifyGraze(-0.1)).toBeNull();
    expect(classifyGraze(0)).toBeNull();
    expect(classifyGraze(0.01)).toBe('PHANTOM');
    expect(classifyGraze(6)).toBe('PHANTOM');
    expect(classifyGraze(6.01)).toBe('RAZOR');
    expect(classifyGraze(12)).toBe('RAZOR');
    expect(classifyGraze(12.01)).toBe('CLOSE');
    expect(classifyGraze(20)).toBe('CLOSE');
    expect(classifyGraze(20.01)).toBeNull();
  });
});
