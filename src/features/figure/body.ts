import {
  CapsuleGeometry,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import type { Gender } from '../../data/profile';
import {
  add,
  cross,
  dot,
  length,
  normalize,
  subtract,
  type Joints,
  type Rig,
  type Vec,
} from './skeleton';
import { Limb, Tube, type LimbPart, type Ring } from './tube';

const skin = '#e0a27c';
const looks = {
  male: { hair: '#2c211d', top: '#5b67ff', topDark: '#4651e0', legs: '#232748' },
  female: { hair: '#4a2c22', top: '#e54d6b', topDark: '#cb3a58', legs: '#232748' },
};
const shoe = '#f6f7ff';
const sole = '#ffc93c';

/** Slices of the body: height above the hips, half width, half depth, clothing. */
type Slice = [
  height: number,
  width: number,
  depth: number,
  part: 'legs' | 'top' | 'skin',
];
const torsos: Record<Gender, Slice[]> = {
  male: [
    [-0.1, 0.1, 0.078, 'legs'],
    [-0.06, 0.142, 0.104, 'legs'],
    [0, 0.156, 0.114, 'legs'],
    [0.03, 0.156, 0.113, 'legs'],
    [0.03, 0.163, 0.12, 'top'],
    [0.09, 0.154, 0.112, 'top'],
    [0.16, 0.149, 0.106, 'top'],
    [0.24, 0.165, 0.116, 'top'],
    [0.32, 0.182, 0.124, 'top'],
    [0.39, 0.186, 0.112, 'top'],
    [0.44, 0.165, 0.088, 'top'],
    [0.475, 0.105, 0.07, 'top'],
    [0.49, 0.068, 0.062, 'top'],
    [0.488, 0.056, 0.055, 'skin'],
    [0.55, 0.052, 0.053, 'skin'],
    [0.6, 0.05, 0.05, 'skin'],
  ],
  female: [
    [-0.1, 0.1, 0.084, 'legs'],
    [-0.06, 0.144, 0.112, 'legs'],
    [-0.02, 0.164, 0.122, 'legs'],
    [-0.02, 0.17, 0.128, 'top'],
    [0.04, 0.164, 0.12, 'top'],
    [0.1, 0.143, 0.104, 'top'],
    [0.17, 0.127, 0.094, 'top'],
    [0.24, 0.135, 0.104, 'top'],
    [0.31, 0.147, 0.118, 'top'],
    [0.38, 0.15, 0.1, 'top'],
    [0.435, 0.134, 0.078, 'top'],
    [0.47, 0.085, 0.062, 'top'],
    [0.485, 0.058, 0.054, 'top'],
    [0.483, 0.047, 0.047, 'skin'],
    [0.55, 0.043, 0.045, 'skin'],
    [0.6, 0.042, 0.043, 'skin'],
  ],
};

function armParts(gender: Gender): LimbPart[] {
  const { top, topDark } = looks[gender];
  if (gender === 'female') {
    return [
      { at: 0, radius: 0.05, color: top },
      { at: 0.3, radius: 0.047, color: top },
      { at: 1, radius: 0.039, color: top },
      { at: 1.25, radius: 0.04, color: top },
      { at: 1.78, radius: 0.031, color: topDark },
      { at: 1.86, radius: 0.031, color: topDark },
      { at: 1.86, radius: 0.024, color: skin },
      { at: 2, radius: 0.023, color: skin },
    ];
  }
  return [
    { at: 0, radius: 0.064, color: top },
    { at: 0.3, radius: 0.064, color: top },
    { at: 0.58, radius: 0.062, color: topDark },
    { at: 0.64, radius: 0.062, color: topDark },
    { at: 0.64, radius: 0.05, color: skin },
    { at: 1, radius: 0.041, color: skin },
    { at: 1.3, radius: 0.043, color: skin },
    { at: 2, radius: 0.027, color: skin },
  ];
}

function legParts(gender: Gender): LimbPart[] {
  const { legs } = looks[gender];
  const wide = gender === 'female' ? 0.086 : 0.083;
  return [
    { at: 0, radius: wide, color: legs },
    { at: 0.3, radius: wide - 0.005, color: legs },
    { at: 1, radius: 0.058, color: legs },
    { at: 1.35, radius: 0.058, color: legs },
    { at: 1.82, radius: 0.041, color: legs },
    { at: 1.86, radius: 0.041, color: legs },
    { at: 1.86, radius: 0.033, color: skin },
    { at: 2, radius: 0.033, color: skin },
  ];
}

const material = (color: string, roughness = 0.75) =>
  new MeshStandardMaterial({ color, roughness });

function part(
  geometry: BufferGeometry,
  paint: MeshStandardMaterial,
  position: Vec = [0, 0, 0],
  scale: Vec = [1, 1, 1],
): Mesh {
  const mesh = new Mesh(geometry, paint);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  return mesh;
}

/** Turns an object so that its x axis points `front` and its y axis `up`. */
export function face(object: Object3D, position: Vec, front: Vec, up: Vec): void {
  const x = normalize(front);
  let above = add(up, x, -dot(up, x));
  if (length(above) < 0.01) above = Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const y = normalize(add(above, x, -dot(above, x)));
  object.matrixAutoUpdate = false;
  object.matrix
    .copy(
      new Matrix4().makeBasis(
        new Vector3(...x),
        new Vector3(...y),
        new Vector3(...cross(x, y)),
      ),
    )
    .setPosition(...position);
}

function makeHead(gender: Gender): Group {
  const head = new Group();
  const ball = new SphereGeometry(1, 28, 20);
  const face = material(skin, 0.7);
  const hair = material(looks[gender].hair, 0.9);
  const dark = material('#231a1a', 0.35);
  const white = material('#ffffff', 0.4);

  head.add(part(ball, face, [0, 0, 0], [0.104, 0.124, 0.098]));
  // The jaw and the nose.
  head.add(part(ball, face, [0.022, -0.06, 0], [0.076, 0.062, 0.07]));
  head.add(part(ball, face, [0.106, -0.018, 0], [0.018, 0.016, 0.015]));
  for (const side of [-1, 1]) {
    head.add(part(ball, face, [-0.004, -0.014, side * 0.098], [0.02, 0.028, 0.012]));
    head.add(part(ball, white, [0.09, 0.012, side * 0.036], [0.012, 0.0165, 0.017]));
    head.add(part(ball, dark, [0.0985, 0.012, side * 0.035], [0.007, 0.0115, 0.0105]));
    head.add(part(ball, hair, [0.097, 0.042, side * 0.037], [0.009, 0.005, 0.021]));
  }
  const smile = part(
    new TorusGeometry(0.024, 0.0042, 8, 16, Math.PI),
    material('#8c3b35'),
  );
  smile.rotation.set(0, Math.PI / 2, Math.PI);
  smile.position.set(0.0945, -0.05, 0);
  smile.castShadow = false;
  head.add(smile);

  // A cap of hair that leaves the face free.
  const cap = new SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const top = part(cap, hair, [-0.012, 0.018, 0], [0.111, 0.124, 0.107]);
  top.rotation.z = 0.42;
  head.add(top);
  head.add(part(ball, hair, [-0.045, 0.004, 0], [0.074, 0.098, 0.098]));
  if (gender === 'male') {
    head.add(part(ball, hair, [0.05, 0.106, 0.012], [0.058, 0.03, 0.066]));
  } else {
    head.add(part(ball, hair, [0.045, 0.092, -0.03], [0.06, 0.034, 0.064]));
    head.add(part(ball, material('#ffc93c'), [-0.122, 0.052, 0], [0.018, 0.024, 0.024]));
  }
  return head;
}

/** The ponytail hangs down, whichever way the head points. */
class Ponytail {
  private readonly rings = Array.from({ length: 9 }, (_, i) => i / 8);
  private readonly color = new Color(looks.female.hair);
  readonly tube = new Tube(this.rings.length);

  update({ head, headFront, headUp }: Joints): void {
    const root = add(add(head, headFront, -0.12), headUp, 0.045);
    const back = add(root, headFront, -0.09);
    const lowest = 0.05;
    this.tube.update(
      this.rings.map((t) => {
        const swing = add(root, subtract(back, root), 2 * t - t * t);
        const at: Vec = [swing[0], Math.max(lowest, swing[1] - t * t * 0.17), swing[2]];
        // Thick in the middle, narrow at both ends.
        const radius = 0.012 + Math.sin(Math.min(1, t * 0.95 + 0.12) * Math.PI) * 0.026;
        return { at, width: radius, depth: radius, color: this.color };
      }),
      [0, 0, 1],
    );
  }
}

function makeFoot(): Group {
  const foot = new Group();
  const ball = new SphereGeometry(1, 20, 14);
  const upper = material(shoe, 0.6);
  // The ankle is the centre. The sole is 8 cm below it.
  foot.add(part(ball, upper, [-0.012, -0.026, 0], [0.052, 0.048, 0.042]));
  const middle = part(new CapsuleGeometry(0.037, 0.11, 6, 16), upper, [0.052, -0.04, 0]);
  middle.rotation.z = Math.PI / 2 - 0.1;
  foot.add(middle);
  foot.add(part(ball, upper, [0.115, -0.048, 0], [0.052, 0.027, 0.043]));
  const under = part(
    new CapsuleGeometry(0.042, 0.135, 6, 16),
    material(sole, 0.7),
    [0.05, -0.069, 0],
    [1, 1, 1],
  );
  under.rotation.z = Math.PI / 2;
  under.scale.set(0.27, 1, 1.02);
  foot.add(under);
  return foot;
}

function makeHand(side: number): Group {
  const hand = new Group();
  const ball = new SphereGeometry(1, 16, 12);
  const paint = material(skin, 0.7);
  hand.add(part(ball, paint, [0.036, 0, 0], [0.046, 0.021, 0.034]));
  hand.add(part(ball, paint, [0.072, -0.004, 0], [0.036, 0.016, 0.03]));
  const thumb = part(new CapsuleGeometry(0.011, 0.034, 4, 10), paint, [
    0.036,
    -0.004,
    -side * 0.036,
  ]);
  thumb.rotation.set(0, side * 0.6, Math.PI / 2);
  hand.add(thumb);
  return hand;
}

export class Body {
  readonly group = new Group();
  private readonly torso: Tube;
  private readonly slices: { slice: Slice; color: Color }[];
  private readonly arms: [Limb, Limb];
  private readonly legs: [Limb, Limb];
  private readonly feet: [Group, Group] = [makeFoot(), makeFoot()];
  private readonly hands: [Group, Group] = [makeHand(-1), makeHand(1)];
  private readonly head: Group;
  private readonly tail?: Ponytail;
  /** Round shoulders that close the gap between a raised arm and the body. */
  private readonly caps: [Mesh, Mesh];

  constructor(gender: Gender) {
    const { top, legs } = looks[gender];
    const colors = { top, legs, skin };
    this.slices = torsos[gender].map((slice) => ({
      slice,
      color: new Color(colors[slice[3]]),
    }));
    this.torso = new Tube(this.slices.length);
    this.arms = [new Limb(armParts(gender)), new Limb(armParts(gender))];
    this.legs = [new Limb(legParts(gender)), new Limb(legParts(gender))];
    this.head = makeHead(gender);
    if (gender === 'female') this.tail = new Ponytail();
    const radius = gender === 'female' ? 0.053 : 0.067;
    const cap = () =>
      part(new SphereGeometry(radius, 20, 16), material(looks[gender].top, 0.78));
    this.caps = [cap(), cap()];
    this.group.add(
      this.torso.mesh,
      ...this.arms.map((arm) => arm.tube.mesh),
      ...this.legs.map((leg) => leg.tube.mesh),
      ...this.feet,
      ...this.hands,
      this.head,
      ...this.caps,
    );
    if (this.tail) this.group.add(this.tail.tube.mesh);
  }

  update(joints: Joints, rig: Rig): void {
    this.torso.update(this.spine(joints), joints.chestRight);
    for (const side of [0, 1] as const) {
      const shoulder = joints.shoulders[side];
      const elbow = joints.elbows[side];
      const wrist = joints.hands[side];
      this.arms[side].update(
        shoulder,
        elbow,
        wrist,
        sideways(shoulder, elbow, wrist, joints.chestRight),
      );
      this.caps[side].position.set(...shoulder);
      const forearm = subtract(wrist, elbow);
      face(
        this.hands[side],
        wrist,
        rig.palms ?? forearm,
        rig.palms ? [0, 1, 0] : joints.chestRight,
      );

      const hip = joints.hips[side];
      const knee = joints.knees[side];
      const ankle = joints.feet[side];
      this.legs[side].update(hip, knee, ankle, sideways(hip, knee, ankle, [0, 0, 1]));
      const toes = joints.toeDirections[side];
      // The toe angle fixes which way the sole faces, even when the leg is in line.
      const up: Vec = rig.feetPoint ? subtract(knee, ankle) : [-toes[1], toes[0], 0];
      face(this.feet[side], ankle, toes, up);
    }
    face(this.head, joints.head, joints.headFront, joints.headUp);
    this.tail?.update(joints);
  }

  /** The back is a curve that leaves the hips and enters the neck smoothly. */
  private spine(joints: Joints): Ring[] {
    const { pelvis, pelvisUp, chestUp, headUp } = joints;
    const curve = (height: number): Vec => {
      if (height <= 0) return add(pelvis, pelvisUp, height);
      const bendEnd = 0.42;
      const t = Math.min(height / bendEnd, 1);
      const point = add(
        add(pelvis, pelvisUp, bendEnd * (t - (t * t) / 2)),
        chestUp,
        (bendEnd * (t * t)) / 2,
      );
      const above = height - bendEnd;
      if (above <= 0) return point;
      const straight = Math.min(above, 0.08);
      return add(add(point, chestUp, straight), headUp, above - straight);
    };
    return this.slices.map(({ slice: [height, width, depth], color }) => ({
      at: curve(height),
      width,
      depth,
      color,
    }));
  }
}

function sideways(root: Vec, middle: Vec, end: Vec, otherwise: Vec): Vec {
  const normal = cross(subtract(middle, root), subtract(end, middle));
  return length(normal) > 0.002 ? normalize(normal) : otherwise;
}
