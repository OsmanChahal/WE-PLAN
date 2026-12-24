import type { Gender } from '../../data/profile';

/**
 * The bones behind the exercise animations. Everything is in metres. The figure faces
 * +x, up is +y, and its right-hand side is +z.
 *
 * A pose says where the hips, hands and feet are. The elbows and knees are worked out
 * from that, so planted hands and feet never slide.
 */
export type Vec = [x: number, y: number, z: number];
export type Pair<T> = [left: T, right: T];

export interface Pose {
  /** The centre of the hips. */
  hip: Vec;
  /** 0 is upright, 90 lies face down, -90 lies face up. */
  lean: number;
  /** How much the chest bends forward from the hips. */
  curl: number;
  /** Turns the whole body around its own length. */
  spin: number;
  /** Turns the chest away from the hips. */
  twist: number;
  /** Chin down is positive. */
  nod: number;
  hands: Pair<Vec>;
  feet: Pair<Vec>;
  /** 0 points the toes forward, 90 up, -90 down, 180 back. */
  toes: Pair<number>;
}

export interface Rig {
  /** Where hand positions are measured from. */
  handsFrom: 'floor' | 'shoulder' | 'chest';
  /** Which way elbows and knees point, for the right side. */
  elbows: Vec;
  knees?: Vec;
  /** Different directions for the left side, when it is not a mirror image. */
  leftElbow?: Vec;
  leftKnee?: Vec;
  /** Palms flat, fingers in this direction. Otherwise hands follow the forearm. */
  palms?: Vec;
  /** Overrides the toes with a fixed direction. */
  feetPoint?: Vec;
}

export interface Joints {
  pelvis: Vec;
  chest: Vec;
  /** Directions of the pelvis and the chest. */
  pelvisUp: Vec;
  pelvisFront: Vec;
  chestUp: Vec;
  chestFront: Vec;
  chestRight: Vec;
  head: Vec;
  headUp: Vec;
  headFront: Vec;
  shoulders: Pair<Vec>;
  elbows: Pair<Vec>;
  hands: Pair<Vec>;
  hips: Pair<Vec>;
  knees: Pair<Vec>;
  feet: Pair<Vec>;
  toeDirections: Pair<Vec>;
}

export const bones = {
  spine: 0.42,
  upperArm: 0.28,
  forearm: 0.25,
  thigh: 0.43,
  shin: 0.42,
  hipWidth: 0.09,
  /** From the shoulder line to the middle of the head. */
  neck: 0.27,
  /** The ankle's height when standing. */
  ankle: 0.08,
};
export const shoulderWidth: Record<Gender, number> = { male: 0.18, female: 0.15 };

export const add = (a: Vec, b: Vec, scale = 1): Vec => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
];
export const subtract = (a: Vec, b: Vec): Vec => add(a, b, -1);
export const length = (a: Vec): number => Math.hypot(...a);
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normalize = (a: Vec): Vec => {
  const size = length(a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Turns a direction measured on the body into one in the room. */
function orient([x, y, z]: Vec, lean: number, spin: number): Vec {
  const s = radians(spin);
  const turnedX = x * Math.cos(s) + z * Math.sin(s);
  const turnedZ = -x * Math.sin(s) + z * Math.cos(s);
  const l = radians(lean);
  return [
    turnedX * Math.cos(l) + y * Math.sin(l),
    -turnedX * Math.sin(l) + y * Math.cos(l),
    turnedZ,
  ];
}

/** Finds the elbow or knee between two points, bending towards `pole`. */
export function bend(
  root: Vec,
  target: Vec,
  upper: number,
  lower: number,
  pole: Vec,
): { middle: Vec; end: Vec } {
  const line = subtract(target, root);
  const distance = Math.min(
    Math.max(length(line), Math.abs(upper - lower) + 0.001),
    upper + lower - 0.0005,
  );
  const along = normalize(line);
  const along1 = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
  const height = Math.sqrt(Math.max(0, upper ** 2 - along1 ** 2));
  let side = add(pole, along, -dot(pole, along));
  // The pole points exactly along the limb, so any other direction will do.
  if (length(side) < 0.001) side = cross(along, [0, 0, 1]);
  return {
    middle: add(add(root, along, along1), normalize(side), height),
    end: add(root, along, distance),
  };
}

const mirror = ([x, y, z]: Vec): Vec => [x, y, -z];

export function solve(pose: Pose, rig: Rig, gender: Gender): Joints {
  const { lean, curl, spin, twist } = pose;
  const pelvisUp = orient([0, 1, 0], lean, spin);
  const pelvisFront = orient([1, 0, 0], lean, spin);
  const pelvisRight = orient([0, 0, 1], lean, spin);
  const chestLean = lean + curl;
  const chestUp = orient([0, 1, 0], chestLean, spin + twist);
  const chestFront = orient([1, 0, 0], chestLean, spin + twist);
  const chestRight = orient([0, 0, 1], chestLean, spin + twist);

  const pelvis = pose.hip;
  const chest = add(add(pelvis, pelvisUp, bones.spine / 2), chestUp, bones.spine / 2);
  const headUp = orient([0, 1, 0], chestLean + pose.nod, spin + twist);
  const headFront = orient([1, 0, 0], chestLean + pose.nod, spin + twist);
  const head = add(add(chest, chestUp, bones.neck * 0.4), headUp, bones.neck * 0.6);

  const sides = [0, 1] as const;
  const limbs = sides.map((side) => {
    const sign = side === 0 ? -1 : 1;
    const onSide = (right: Vec, left?: Vec) =>
      side === 1 ? right : (left ?? mirror(right));

    const shoulder = add(chest, chestRight, sign * shoulderWidth[gender]);
    const given = pose.hands[side];
    const hand =
      rig.handsFrom === 'floor'
        ? given
        : rig.handsFrom === 'shoulder'
          ? add(shoulder, given)
          : add(shoulder, orient(given, chestLean, spin + twist));
    const elbowPole = onSide(rig.elbows, rig.leftElbow);
    const arm = bend(
      shoulder,
      hand,
      bones.upperArm,
      bones.forearm,
      rig.handsFrom === 'chest' ? orient(elbowPole, chestLean, spin + twist) : elbowPole,
    );

    const hip = add(add(pelvis, pelvisUp, -0.02), pelvisRight, sign * bones.hipWidth);
    const leg = bend(
      hip,
      pose.feet[side],
      bones.thigh,
      bones.shin,
      rig.knees ? onSide(rig.knees, rig.leftKnee) : pelvisFront,
    );
    const toe = radians(pose.toes[side]);
    const toes: Vec = rig.feetPoint ?? [Math.cos(toe), Math.sin(toe), 0];
    return {
      shoulder,
      elbow: arm.middle,
      hand: arm.end,
      hip,
      knee: leg.middle,
      foot: leg.end,
      toes,
    };
  }) as Pair<
    Record<'shoulder' | 'elbow' | 'hand' | 'hip' | 'knee' | 'foot' | 'toes', Vec>
  >;
  const both = (name: keyof (typeof limbs)[0]): Pair<Vec> => [
    limbs[0][name],
    limbs[1][name],
  ];

  return {
    pelvis,
    chest,
    pelvisUp,
    pelvisFront,
    chestUp,
    chestFront,
    chestRight,
    head,
    headUp,
    headFront,
    shoulders: both('shoulder'),
    elbows: both('elbow'),
    hands: both('hand'),
    hips: both('hip'),
    knees: both('knee'),
    feet: both('foot'),
    toeDirections: both('toes'),
  };
}
