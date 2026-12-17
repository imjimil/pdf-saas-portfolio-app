import { describe, it, expect } from 'vitest';
import { toUserSpace, imagePlacement, clampBox, containBox, normRotation } from './placement';

const b = { page: 0, x: 0.1, y: 0.2, w: 0.5, h: 0.25 };
const g = (rotate: 0 | 90 | 180 | 270, view: [number, number, number, number] = [0, 0, 200, 300]) => ({ view, rotate });

describe('toUserSpace', () => {
  it.each([
    [0, { x: 20, y: 165, w: 100, h: 75 }],
    [90, { x: 40, y: 30, w: 50, h: 150 }],
    [180, { x: 80, y: 60, w: 100, h: 75 }],
    [270, { x: 110, y: 120, w: 50, h: 150 }],
  ] as const)('rotate %i', (rot, want) => {
    const r = toUserSpace(b, g(rot));
    for (const k of ['x', 'y', 'w', 'h'] as const) expect(r[k]).toBeCloseTo(want[k], 6);
  });
  it('respects a CropBox that does not start at the origin', () => {
    expect(toUserSpace(b, g(0, [10, 20, 210, 320]))).toMatchObject({ x: 30, y: 185 });
  });
});

describe('imagePlacement', () => {
  const r = { x: 40, y: 30, w: 50, h: 150 };
  it.each([
    [0, { x: 40, y: 30, width: 50, height: 150, rotate: 0 }],
    [90, { x: 90, y: 30, width: 150, height: 50, rotate: 90 }],
    [180, { x: 90, y: 180, width: 50, height: 150, rotate: 180 }],
    [270, { x: 40, y: 180, width: 150, height: 50, rotate: 270 }],
  ] as const)('rotate %i', (rot, want) => expect(imagePlacement(r, rot)).toEqual(want));
});

describe('helpers', () => {
  it('normRotation and clampBox', () => {
    expect([0, 90, -90, 450, 180].map(normRotation)).toEqual([0, 90, 270, 90, 180]);
    expect(clampBox({ page: 0, x: 0.9, y: -0.1, w: 0.5, h: 0.001 })).toEqual({ page: 0, x: 0.5, y: 0, w: 0.5, h: 0.02 });
  });
  it('clampBox keeps a locked shape when it hits the page edge', () => {
    // Shape 2:1. Grown past the page width, both sides stop together instead of the height running on.
    const b = clampBox({ page: 0, x: 0, y: 0, w: 1.4, h: 0.7 }, 0.02, 2);
    expect(b).toMatchObject({ w: 1, h: 0.5 });
    // Tall shape: the height is what hits 1.
    expect(clampBox({ page: 0, x: 0, y: 0, w: 0.8, h: 1.6 }, 0.02, 0.5)).toMatchObject({ w: 0.5, h: 1 });
    // Too small: both grow to the minimum together.
    expect(clampBox({ page: 0, x: 0.5, y: 0.5, w: 0.001, h: 0.0005 }, 0.02, 2)).toMatchObject({ w: 0.04, h: 0.02 });
  });
  it('containBox centres the picture inside the box', () => {
    // A 100 × 100 px box on a 100 × 100 page, picture 2:1 → 100 × 50, centred vertically.
    expect(containBox({ page: 0, x: 0, y: 0, w: 1, h: 1 }, 2, 100, 100)).toEqual({ page: 0, x: 0, y: 0.25, w: 1, h: 0.5 });
    // Picture 1:2 in a wide box → narrower, centred horizontally.
    const c = containBox({ page: 1, x: 0.2, y: 0.2, w: 0.4, h: 0.2 }, 0.5, 100, 100);
    for (const [k, v] of Object.entries({ page: 1, x: 0.35, y: 0.2, w: 0.1, h: 0.2 })) expect(c[k as keyof typeof c]).toBeCloseTo(v, 9);
  });
});
