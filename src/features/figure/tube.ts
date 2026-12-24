import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  type ColorRepresentation,
} from 'three';
import { add, cross, dot, length, normalize, subtract, type Vec } from './skeleton';

/** One oval slice through an arm, a leg or the body. */
export interface Ring {
  at: Vec;
  /** Half the width along `side`, and half the depth across it. */
  width: number;
  depth: number;
  color: Color;
}

const around = 18;

/**
 * A soft shape through a list of slices. The slices move every frame, so knees, elbows
 * and the back bend smoothly instead of looking like joined pieces.
 */
export class Tube {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly positions: BufferAttribute;
  private readonly normals: BufferAttribute;
  private readonly colors: BufferAttribute;

  constructor(private readonly count: number) {
    // One extra point at each end closes the shape.
    const vertices = count * around + 2;
    this.positions = new BufferAttribute(new Float32Array(vertices * 3), 3);
    this.normals = new BufferAttribute(new Float32Array(vertices * 3), 3);
    this.colors = new BufferAttribute(new Float32Array(vertices * 3), 3);
    const index: number[] = [];
    for (let ring = 0; ring < count - 1; ring++) {
      for (let i = 0; i < around; i++) {
        const a = ring * around + i;
        const b = ring * around + ((i + 1) % around);
        index.push(a, b, a + around, b, b + around, a + around);
      }
    }
    const start = count * around;
    for (let i = 0; i < around; i++) {
      const next = (i + 1) % around;
      index.push(start, next, i);
      const last = (count - 1) * around;
      index.push(start + 1, last + i, last + next);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('normal', this.normals);
    geometry.setAttribute('color', this.colors);
    geometry.setIndex(index);
    this.mesh = new Mesh(
      geometry,
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
    );
    this.mesh.castShadow = true;
    // The shape moves outside the size measured at the start.
    this.mesh.frustumCulled = false;
  }

  /** `side` is the direction of each slice's width. */
  update(rings: Ring[], side: Vec): void {
    const at = (i: number) => rings[Math.min(Math.max(i, 0), rings.length - 1)] as Ring;
    for (let ring = 0; ring < this.count; ring++) {
      const { at: center, width, depth, color } = at(ring);
      const along = normalize(subtract(at(ring + 1).at, at(ring - 1).at));
      let across = add(side, along, -dot(side, along));
      if (length(across) < 0.001) across = [0, 0, 1];
      const x = normalize(across);
      const y = cross(along, x);
      const slope =
        (at(ring + 1).width - at(ring - 1).width) /
        (length(subtract(at(ring + 1).at, at(ring - 1).at)) || 1);
      for (let i = 0; i < around; i++) {
        const angle = (i / around) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const vertex = ring * around + i;
        const point = add(add(center, x, cos * width), y, sin * depth);
        const normal = normalize(
          add(add([0, 0, 0], add([0, 0, 0], x, cos / width), 1), y, sin / depth),
        );
        const tilted = normalize(add(normal, along, -slope));
        this.positions.setXYZ(vertex, ...point);
        this.normals.setXYZ(vertex, ...tilted);
        this.colors.setXYZ(vertex, color.r, color.g, color.b);
      }
    }
    const ends = [
      { ring: at(0), next: at(1), vertex: this.count * around },
      {
        ring: at(rings.length - 1),
        next: at(rings.length - 2),
        vertex: this.count * around + 1,
      },
    ];
    for (const { ring, next, vertex } of ends) {
      const out = normalize(subtract(ring.at, next.at));
      this.positions.setXYZ(vertex, ...add(ring.at, out, ring.width * 0.35));
      this.normals.setXYZ(vertex, ...out);
      this.colors.setXYZ(vertex, ring.color.r, ring.color.g, ring.color.b);
    }
    this.positions.needsUpdate = true;
    this.normals.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}

export interface LimbPart {
  /** 0 is the shoulder or hip, 1 the elbow or knee, 2 the wrist or ankle. */
  at: number;
  radius: number;
  color: ColorRepresentation;
}

const rounding = 0.17;

/** A point along a limb, with the elbow or knee rounded off. */
function alongLimb(root: Vec, middle: Vec, end: Vec, at: number): Vec {
  const upper = subtract(middle, root);
  const lower = subtract(end, middle);
  if (at <= 1 - rounding) return add(root, upper, at);
  if (at >= 1 + rounding) return add(middle, lower, at - 1);
  const t = (at - (1 - rounding)) / (2 * rounding);
  const from = add(root, upper, 1 - rounding);
  const to = add(middle, lower, rounding);
  const a = add(from, subtract(middle, from), t);
  const b = add(middle, subtract(to, middle), t);
  return add(a, subtract(b, a), t);
}

export class Limb {
  readonly tube: Tube;
  private readonly slices: { at: number; radius: number; color: Color }[] = [];

  constructor(parts: LimbPart[]) {
    // Extra slices between the given ones keep the bend smooth.
    parts.forEach((part, i) => {
      const next = parts[i + 1];
      const color = new Color(part.color);
      this.slices.push({ at: part.at, radius: part.radius, color });
      if (!next) return;
      const steps = Math.max(1, Math.ceil((next.at - part.at) / 0.07));
      for (let step = 1; step < steps; step++) {
        const t = step / steps;
        const eased = t * t * (3 - 2 * t);
        this.slices.push({
          at: part.at + (next.at - part.at) * t,
          radius: part.radius + (next.radius - part.radius) * eased,
          color,
        });
      }
    });
    this.tube = new Tube(this.slices.length);
  }

  update(root: Vec, middle: Vec, end: Vec, side: Vec): void {
    this.tube.update(
      this.slices.map(({ at, radius, color }) => ({
        at: alongLimb(root, middle, end, at),
        width: radius,
        depth: radius,
        color,
      })),
      side,
    );
  }
}
