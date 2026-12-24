import type { ExerciseKey } from '../workout/library';
import type { Pair, Pose, Rig, Vec } from './skeleton';

/** How each exercise moves. See skeleton.ts for the directions. */

export type Prop =
  | { type: 'mat'; from: number; to: number }
  | { type: 'dumbbells'; axis: 'x' | 'z' }
  | { type: 'goblet' }
  | { type: 'band' }
  | { type: 'bench'; from: number; to: number; width: number }
  | { type: 'bar'; height: number }
  | { type: 'wall'; at: number }
  | { type: 'pulldown' }
  | { type: 'leg-press' }
  | { type: 'treadmill' };

export interface Motion {
  /** The length of one repetition. */
  seconds: number;
  rig: Rig;
  /** The pose at a moment between 0 and 1. The end meets the beginning. */
  at: (time: number) => Pose;
  props: Prop[];
  /** The camera's angle: 0 looks from the side, 90 from the front. */
  view: number;
}

interface Frame {
  hip: [x: number, y: number];
  lean?: number;
  curl?: number;
  spin?: number;
  twist?: number;
  nod?: number;
  /** One value is mirrored to both sides, two are left and right. */
  hands: Vec | Pair<Vec>;
  feet: Vec | Pair<Vec>;
  toes?: number | Pair<number>;
}

const mirrored = ([x, y, z]: Vec): Vec => [x, y, -z];
const isPair = (value: Vec | Pair<Vec>): value is Pair<Vec> => Array.isArray(value[0]);
const pair = (value: Vec | Pair<Vec>): Pair<Vec> =>
  isPair(value) ? value : [mirrored(value), value];

function toPose(frame: Frame): Pose {
  const { toes = 0 } = frame;
  return {
    hip: [...frame.hip, 0],
    lean: frame.lean ?? 0,
    curl: frame.curl ?? 0,
    spin: frame.spin ?? 0,
    twist: frame.twist ?? 0,
    nod: frame.nod ?? 0,
    hands: pair(frame.hands),
    feet: pair(frame.feet),
    toes: typeof toes === 'number' ? [toes, toes] : toes,
  };
}

/** The same pose with left and right exchanged. */
function swapSides(frame: Frame): Frame {
  const swap = (value: Vec | Pair<Vec>): Pair<Vec> => {
    const [left, right] = pair(value);
    return [mirrored(right), mirrored(left)];
  };
  return {
    ...frame,
    spin: -(frame.spin ?? 0),
    twist: -(frame.twist ?? 0),
    hands: swap(frame.hands),
    feet: swap(frame.feet),
    toes: Array.isArray(frame.toes) ? [frame.toes[1], frame.toes[0]] : frame.toes,
  };
}

const mixNumber = (a: number, b: number, t: number) => a + (b - a) * t;
const mixVec = (a: Vec, b: Vec, t: number): Vec => [
  mixNumber(a[0], b[0], t),
  mixNumber(a[1], b[1], t),
  mixNumber(a[2], b[2], t),
];

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  return {
    hip: mixVec(a.hip, b.hip, t),
    lean: mixNumber(a.lean, b.lean, t),
    curl: mixNumber(a.curl, b.curl, t),
    spin: mixNumber(a.spin, b.spin, t),
    twist: mixNumber(a.twist, b.twist, t),
    nod: mixNumber(a.nod, b.nod, t),
    hands: [mixVec(a.hands[0], b.hands[0], t), mixVec(a.hands[1], b.hands[1], t)],
    feet: [mixVec(a.feet[0], b.feet[0], t), mixVec(a.feet[1], b.feet[1], t)],
    toes: [mixNumber(a.toes[0], b.toes[0], t), mixNumber(a.toes[1], b.toes[1], t)],
  };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

type Timeline = [time: number, frame: Frame][];

/** Moves smoothly through the frames, then back to the first one. */
function through(timeline: Timeline): Motion['at'] {
  const keys = timeline.map(([time, frame]) => ({ time, pose: toPose(frame) }));
  const start = keys[0];
  if (!start) throw new Error('A motion needs at least one frame');
  return (time) => {
    const index = keys.findLastIndex((key) => key.time <= time);
    const from = keys[index] ?? start;
    const to = keys[index + 1] ?? { time: 1, pose: start.pose };
    return mixPose(
      from.pose,
      to.pose,
      smooth((time - from.time) / (to.time - from.time || 1)),
    );
  };
}

/** Plays the frames for one side, then again for the other. */
function alternating(timeline: Timeline): Motion['at'] {
  return through([
    ...timeline.map(([time, frame]): Timeline[number] => [time / 2, frame]),
    ...timeline.map(([time, frame]): Timeline[number] => [
      0.5 + time / 2,
      swapSides(frame),
    ]),
  ]);
}

/** Down, a short stop, up, a short stop. */
const upAndDown = (start: Frame, end: Frame): Motion['at'] =>
  through([
    [0, start],
    [0.08, start],
    [0.5, end],
    [0.6, end],
  ]);

/** Holding still, but breathing. */
const breathing = (frame: Frame): Motion['at'] => {
  const pose = toPose(frame);
  return (time) => {
    const breath = Math.sin(time * 2 * Math.PI);
    return {
      ...pose,
      hip: [pose.hip[0], pose.hip[1] + breath * 0.006, pose.hip[2]],
      nod: pose.nod + breath * 1.5,
    };
  };
};

const backAndDown: Vec = [-1, -0.4, 0.25];
const outward: Vec = [-0.3, -0.2, 1];

const atSides: Vec = [0.03, -0.5, 0.07];
const onWaist: Vec = [0.05, -0.33, -0.01];
const standing = {
  hip: [0, 0.947],
  hands: atSides,
  feet: [0, 0.08, 0.1],
} satisfies Frame;

const lying = { hip: [0, 0.11], lean: -90 } satisfies Partial<Frame>;
const palmsByHips: Vec = [0.05, 0.05, 0.27];
/** Beside the head, measured on the chest. */
const atHead: Vec = [0.02, 0.23, -0.05];
const elbowsWide: Vec = [-0.1, 0.1, 1];

const kneeling = {
  hip: [-0.22, 0.49],
  lean: 84,
  hands: [0.2, 0.06, 0.17],
  feet: [-0.64, 0.07, 0.1],
  toes: 180,
  nod: -20,
} satisfies Frame;

const plankTop = {
  hip: [0.154, 0.43],
  lean: 70.5,
  nod: -18,
  hands: [0.6, 0.06, 0.24],
  feet: [-0.625, 0.153, 0.08],
  toes: -70,
} satisfies Frame;

const seatedLegs: Vec = [1, 1, 0];

/** A running step for one foot. Time 0 is when it lands. */
function runningFoot(
  time: number,
  ground: number,
): { foot: [number, number]; toe: number } {
  const landing = 0.24;
  const leaving = -0.36;
  const onGround = 0.42;
  if (time < onGround) {
    const t = time / onGround;
    const roll = Math.max(0, t - 0.55) / 0.45;
    return {
      foot: [mixNumber(landing, leaving, t), ground + 0.08 + roll * 0.08],
      toe: mixNumber(8, 0, Math.min(1, t * 4)) - roll * 50,
    };
  }
  const t = (time - onGround) / (1 - onGround);
  return {
    foot: [
      mixNumber(leaving, landing, smooth(t)),
      ground + mixNumber(0.16, 0.08, t) + Math.sin(t * Math.PI) * 0.3,
    ],
    toe: mixNumber(-50, 8, smooth(t)) - Math.sin(t * Math.PI) * 25,
  };
}

const deck = 0.18;

function running(time: number): Pose {
  const left = runningFoot((time + 0.5) % 1, deck);
  const right = runningFoot(time, deck);
  const swing = Math.cos(time * 2 * Math.PI);
  const arm = (forward: number, side: number): Vec => [
    0.1 + forward * 0.2,
    -0.26 + forward * 0.1,
    side * (0.03 - Math.max(0, forward) * 0.06),
  ];
  return {
    hip: [0, deck + 0.87 + Math.abs(Math.sin(time * 2 * Math.PI)) * 0.045, 0],
    lean: 6,
    curl: 3,
    spin: 0,
    twist: swing * -8,
    nod: -6,
    hands: [arm(swing, -1), arm(-swing, 1)],
    feet: [
      [...left.foot, -0.08],
      [...right.foot, 0.08],
    ],
    toes: [left.toe, right.toe],
  };
}

function armCircles(time: number): Pose {
  const angle = time * 2 * Math.PI;
  const x = Math.cos(angle) * 0.17;
  const y = Math.sin(angle) * 0.17;
  return toPose({ ...standing, hands: [x, y, 0.47] });
}

/** Straight legs travel on a circle around the hips. */
function legRaise(time: number): Pose {
  const lifted = (1 - Math.cos(time * 2 * Math.PI)) / 2;
  const angle = mixNumber(3, 84, lifted);
  const radians = (angle * Math.PI) / 180;
  return toPose({
    ...lying,
    hands: palmsByHips,
    feet: [0.02 + Math.cos(radians) * 0.846, 0.11 + Math.sin(radians) * 0.846, 0.07],
    toes: angle + 62,
  });
}

export const motions: Record<ExerciseKey, Motion> = {
  crunch: {
    seconds: 3,
    view: 22,
    props: [{ type: 'mat', from: -0.85, to: 0.75 }],
    rig: { handsFrom: 'chest', elbows: elbowsWide },
    at: upAndDown(
      { ...lying, hands: atHead, feet: [0.46, 0.08, 0.11] },
      { ...lying, curl: 42, nod: 8, hands: atHead, feet: [0.46, 0.08, 0.11] },
    ),
  },
  reverse_crunch: {
    seconds: 3,
    view: 22,
    props: [{ type: 'mat', from: -0.85, to: 0.75 }],
    rig: { handsFrom: 'floor', elbows: outward, palms: [1, 0, 0] },
    at: upAndDown(
      { ...lying, hands: palmsByHips, feet: [0.4, 0.5, 0.08], toes: 20 },
      {
        hip: [-0.02, 0.23],
        lean: -122,
        curl: 32,
        hands: palmsByHips,
        feet: [0.02, 0.8, 0.08],
        toes: 60,
      },
    ),
  },
  dead_bug: {
    seconds: 5,
    view: 25,
    props: [{ type: 'mat', from: -0.95, to: 0.85 }],
    rig: { handsFrom: 'shoulder', elbows: outward },
    at: alternating([
      [0, { ...lying, hands: [0, 0.51, 0], feet: [0.4, 0.5, 0.09], toes: 20 }],
      [
        0.45,
        {
          ...lying,
          hands: [
            [0, 0.51, 0],
            [-0.47, 0.18, 0],
          ],
          feet: [
            [0.855, 0.2, -0.09],
            [0.4, 0.5, 0.09],
          ],
          toes: [70, 20],
        },
      ],
      [
        0.55,
        {
          ...lying,
          hands: [
            [0, 0.51, 0],
            [-0.47, 0.18, 0],
          ],
          feet: [
            [0.855, 0.2, -0.09],
            [0.4, 0.5, 0.09],
          ],
          toes: [70, 20],
        },
      ],
    ]),
  },
  plank: {
    seconds: 4,
    view: 20,
    props: [{ type: 'mat', from: -0.85, to: 1 }],
    rig: { handsFrom: 'floor', elbows: [-1, -1, 0], palms: [1, 0, 0] },
    at: breathing({
      hip: [0.184, 0.267],
      lean: 82,
      nod: -10,
      hands: [0.84, 0.05, 0.13],
      feet: [-0.638, 0.152, 0.07],
      toes: -70,
    }),
  },
  bird_dog: {
    seconds: 5,
    view: 20,
    props: [{ type: 'mat', from: -0.85, to: 0.6 }],
    rig: { handsFrom: 'floor', elbows: [-1, 0, 0.2], palms: [1, 0, 0] },
    at: alternating([
      [0, kneeling],
      [
        0.4,
        {
          ...kneeling,
          hands: [
            [0.2, 0.06, -0.17],
            [0.69, 0.6, 0.17],
          ],
          feet: [
            [-1.084, 0.5, -0.09],
            [-0.64, 0.07, 0.1],
          ],
          toes: [200, 180],
        },
      ],
      [
        0.6,
        {
          ...kneeling,
          hands: [
            [0.2, 0.06, -0.17],
            [0.69, 0.6, 0.17],
          ],
          feet: [
            [-1.084, 0.5, -0.09],
            [-0.64, 0.07, 0.1],
          ],
          toes: [200, 180],
        },
      ],
    ]),
  },
  side_plank: {
    seconds: 4,
    view: 8,
    props: [{ type: 'mat', from: -0.85, to: 1 }],
    rig: {
      handsFrom: 'floor',
      elbows: [0, 0, -1],
      leftElbow: [0, -1, -1],
      knees: [0, 0, 1],
      leftKnee: [0, 0, 1],
      feetPoint: [0, 0, 1],
    },
    at: breathing({
      hip: [0.146, 0.374],
      lean: 74,
      spin: -90,
      hands: [
        [0.57, 0.05, 0.25],
        [0.46, 1.13, 0],
      ],
      feet: [
        [-0.64, 0.06, 0],
        [-0.64, 0.17, 0],
      ],
    }),
  },
  leg_raise: {
    seconds: 4,
    view: 20,
    props: [{ type: 'mat', from: -0.85, to: 1 }],
    rig: { handsFrom: 'floor', elbows: outward, palms: [1, 0, 0] },
    at: legRaise,
  },
  flutter_kicks: {
    seconds: 0.9,
    view: 20,
    props: [{ type: 'mat', from: -0.85, to: 1 }],
    rig: { handsFrom: 'floor', elbows: outward, palms: [1, 0, 0] },
    at: alternating([
      [
        0,
        {
          ...lying,
          curl: 14,
          nod: 10,
          hands: palmsByHips,
          feet: [
            [0.86, 0.19, -0.08],
            [0.8, 0.43, 0.08],
          ],
          toes: 45,
        },
      ],
    ]),
  },
  bicycle_crunch: {
    seconds: 3,
    view: 25,
    props: [{ type: 'mat', from: -0.85, to: 1 }],
    rig: { handsFrom: 'chest', elbows: elbowsWide },
    at: alternating([
      [
        0,
        {
          ...lying,
          curl: 38,
          twist: 32,
          nod: 6,
          hands: atHead,
          feet: [
            [0.24, 0.5, -0.08],
            [0.845, 0.27, 0.09],
          ],
          toes: [20, 50],
        },
      ],
      [
        0.25,
        {
          ...lying,
          curl: 38,
          twist: 32,
          nod: 6,
          hands: atHead,
          feet: [
            [0.24, 0.5, -0.08],
            [0.845, 0.27, 0.09],
          ],
          toes: [20, 50],
        },
      ],
    ]),
  },
  russian_twist: {
    seconds: 3,
    view: 50,
    props: [{ type: 'mat', from: -0.65, to: 0.85 }],
    rig: { handsFrom: 'floor', elbows: [-0.3, -1, 0.5] },
    at: alternating([
      [
        0,
        {
          hip: [0, 0.11],
          lean: -38,
          curl: 16,
          twist: -46,
          hands: [
            [0.22, 0.35, 0.25],
            [0.17, 0.33, 0.31],
          ],
          feet: [0.56, 0.08, 0.09],
          toes: 10,
        },
      ],
      [
        0.2,
        {
          hip: [0, 0.11],
          lean: -38,
          curl: 16,
          twist: -46,
          hands: [
            [0.22, 0.35, 0.25],
            [0.17, 0.33, 0.31],
          ],
          feet: [0.56, 0.08, 0.09],
          toes: 10,
        },
      ],
      [
        0.6,
        {
          hip: [0, 0.11],
          lean: -38,
          curl: 16,
          hands: [
            [0.24, 0.42, -0.035],
            [0.24, 0.42, 0.035],
          ],
          feet: [0.56, 0.08, 0.09],
          toes: 10,
        },
      ],
    ]),
  },
  hollow_hold: {
    seconds: 4,
    view: 20,
    props: [{ type: 'mat', from: -1, to: 0.95 }],
    rig: { handsFrom: 'shoulder', elbows: outward },
    at: breathing({
      ...lying,
      curl: 22,
      nod: 6,
      hands: [-0.46, 0.24, -0.02],
      feet: [0.84, 0.3, 0.07],
      toes: 40,
    }),
  },
  hanging_knee_raise: {
    seconds: 3,
    view: 35,
    props: [{ type: 'bar', height: 2.15 }],
    rig: { handsFrom: 'floor', elbows: [-0.6, 0, 1], knees: [1, 0.2, 0] },
    at: upAndDown(
      { hip: [0, 1.2], hands: [0, 2.12, 0.26], feet: [-0.03, 0.38, 0.07], toes: -55 },
      {
        hip: [-0.1, 1.21],
        lean: -22,
        curl: 22,
        hands: [0, 2.12, 0.26],
        feet: [0.24, 0.9, 0.07],
        toes: -45,
      },
    ),
  },

  squat: {
    seconds: 3,
    view: 38,
    props: [],
    rig: { handsFrom: 'shoulder', elbows: backAndDown, knees: [1, 0, 0.35] },
    at: upAndDown(
      { hip: [0, 0.94], hands: [0.3, -0.36, -0.06], feet: [0, 0.08, 0.17] },
      {
        hip: [-0.3, 0.5],
        lean: 40,
        nod: -22,
        hands: [0.47, 0.02, -0.08],
        feet: [0, 0.08, 0.17],
      },
    ),
  },
  glute_bridge: {
    seconds: 3,
    view: 20,
    props: [{ type: 'mat', from: -0.85, to: 0.7 }],
    rig: { handsFrom: 'floor', elbows: outward, palms: [1, 0, 0] },
    at: upAndDown(
      { ...lying, hands: [-0.01, 0.05, 0.27], feet: [0.36, 0.08, 0.11] },
      {
        hip: [-0.07, 0.35],
        lean: -124,
        curl: 14,
        nod: 18,
        hands: [-0.01, 0.05, 0.27],
        feet: [0.36, 0.08, 0.11],
      },
    ),
  },
  calf_raise: {
    seconds: 2.4,
    view: 25,
    props: [],
    rig: { handsFrom: 'shoulder', elbows: outward },
    at: upAndDown(
      { ...standing, hands: onWaist },
      { hip: [0.06, 0.99], hands: onWaist, feet: [0.07, 0.142, 0.1], toes: -35 },
    ),
  },
  wall_sit: {
    seconds: 4,
    view: 35,
    props: [{ type: 'wall', at: -0.14 }],
    rig: { handsFrom: 'shoulder', elbows: backAndDown },
    at: breathing({
      hip: [0, 0.5],
      hands: [0.3, -0.33, -0.05],
      feet: [0.42, 0.08, 0.11],
    }),
  },
  lunge: {
    seconds: 3,
    view: 28,
    props: [],
    rig: { handsFrom: 'shoulder', elbows: outward, knees: [1, 0, 0] },
    at: upAndDown(
      {
        hip: [-0.03, 0.83],
        hands: onWaist,
        feet: [
          [-0.42, 0.15, -0.1],
          [0.36, 0.08, 0.1],
        ],
        toes: [-55, 0],
      },
      {
        hip: [-0.03, 0.52],
        hands: onWaist,
        feet: [
          [-0.42, 0.15, -0.1],
          [0.36, 0.08, 0.1],
        ],
        toes: [-65, 0],
      },
    ),
  },
  goblet_squat: {
    seconds: 3,
    view: 38,
    props: [{ type: 'goblet' }],
    rig: { handsFrom: 'chest', elbows: [0, -1, 0.4], knees: [1, 0, 0.45] },
    at: upAndDown(
      { hip: [0, 0.935], hands: [0.23, -0.1, -0.1], feet: [0, 0.08, 0.2] },
      {
        hip: [-0.26, 0.47],
        lean: 28,
        nod: -14,
        hands: [0.23, -0.1, -0.1],
        feet: [0, 0.08, 0.2],
      },
    ),
  },
  romanian_deadlift: {
    seconds: 3.4,
    view: 25,
    props: [{ type: 'dumbbells', axis: 'z' }],
    rig: { handsFrom: 'floor', elbows: [-1, 0, 0.4] },
    at: upAndDown(
      { hip: [0, 0.92], hands: [0.15, 0.86, 0.19], feet: [0, 0.08, 0.1] },
      {
        hip: [-0.2, 0.86],
        lean: 74,
        nod: -12,
        hands: [0.13, 0.48, 0.19],
        feet: [0, 0.08, 0.1],
      },
    ),
  },
  leg_press: {
    seconds: 3,
    view: 22,
    props: [{ type: 'leg-press' }],
    rig: { handsFrom: 'floor', elbows: [-1, 0, 0.6], knees: [-0.3, 1, 0.45] },
    at: upAndDown(
      {
        hip: [0, 0.42],
        lean: -57,
        curl: 10,
        nod: 18,
        hands: [0.06, 0.4, 0.27],
        feet: [0.64, 0.87, 0.15],
        toes: 125,
      },
      {
        hip: [0, 0.42],
        lean: -57,
        curl: 10,
        nod: 18,
        hands: [0.06, 0.4, 0.27],
        feet: [0.47, 0.75, 0.16],
        toes: 125,
      },
    ),
  },

  knee_push_up: {
    seconds: 3,
    view: 25,
    props: [{ type: 'mat', from: -0.8, to: 0.95 }],
    rig: { handsFrom: 'floor', elbows: [-1, 0.4, 0.8], palms: [1, 0, 0] },
    at: upAndDown(
      {
        hip: [0.126, 0.315],
        lean: 55,
        nod: -14,
        hands: [0.53, 0.06, 0.24],
        feet: [-0.6, 0.22, 0.08],
        toes: 165,
      },
      {
        hip: [0.2, 0.15],
        lean: 79,
        nod: -16,
        hands: [0.53, 0.06, 0.24],
        feet: [-0.6, 0.22, 0.08],
        toes: 165,
      },
    ),
  },
  push_up: {
    seconds: 3,
    view: 25,
    props: [{ type: 'mat', from: -0.8, to: 1 }],
    rig: { handsFrom: 'floor', elbows: [-1, 0.4, 0.8], palms: [1, 0, 0] },
    at: upAndDown(plankTop, {
      ...plankTop,
      hip: [0.202, 0.195],
      lean: 87,
      nod: -14,
    }),
  },
  band_pull_apart: {
    seconds: 2.8,
    view: 52,
    props: [{ type: 'band' }],
    rig: { handsFrom: 'shoulder', elbows: [0, -1, 0.2] },
    at: (time) => {
      const opened = (1 - Math.cos(time * 2 * Math.PI)) / 2;
      const angle = mixNumber(-0.04, 1.42, opened);
      return toPose({
        ...standing,
        hands: [Math.cos(angle) * 0.515, 0, Math.sin(angle) * 0.515],
      });
    },
  },
  biceps_curl: {
    seconds: 2.8,
    view: 38,
    props: [{ type: 'dumbbells', axis: 'z' }],
    rig: { handsFrom: 'shoulder', elbows: [-1, -0.6, 0.1] },
    at: through([
      [0, { ...standing, hands: [0.06, -0.51, 0.06] }],
      [0.1, { ...standing, hands: [0.06, -0.51, 0.06] }],
      [0.28, { ...standing, hands: [0.25, -0.27, 0.06] }],
      [0.45, { ...standing, hands: [0.16, -0.08, 0.05] }],
      [0.55, { ...standing, hands: [0.16, -0.08, 0.05] }],
      [0.78, { ...standing, hands: [0.25, -0.27, 0.06] }],
    ]),
  },
  dumbbell_row: {
    seconds: 2.8,
    view: 28,
    props: [{ type: 'dumbbells', axis: 'x' }],
    rig: { handsFrom: 'floor', elbows: [-1, 0.8, 0.2] },
    at: upAndDown(
      {
        hip: [-0.22, 0.86],
        lean: 68,
        nod: -14,
        hands: [0.17, 0.51, 0.2],
        feet: [0, 0.08, 0.1],
      },
      {
        hip: [-0.22, 0.86],
        lean: 68,
        nod: -14,
        hands: [0, 0.82, 0.25],
        feet: [0, 0.08, 0.1],
      },
    ),
  },
  shoulder_press: {
    seconds: 2.8,
    view: 58,
    props: [{ type: 'dumbbells', axis: 'z' }],
    rig: { handsFrom: 'shoulder', elbows: [0.25, -1, 0.5] },
    at: upAndDown(
      { ...standing, hands: [0.05, 0.13, 0.13] },
      { ...standing, hands: [0.02, 0.51, 0.04] },
    ),
  },
  bench_press: {
    seconds: 3,
    view: 32,
    props: [
      { type: 'dumbbells', axis: 'z' },
      { type: 'bench', from: -0.8, to: 0.1, width: 0.32 },
    ],
    rig: { handsFrom: 'floor', elbows: [0, -1, 0.7], knees: seatedLegs },
    at: upAndDown(
      {
        hip: [0, 0.56],
        lean: -90,
        hands: [-0.4, 1.07, 0.19],
        feet: [0.36, 0.08, 0.2],
      },
      {
        hip: [0, 0.56],
        lean: -90,
        hands: [-0.36, 0.72, 0.36],
        feet: [0.36, 0.08, 0.2],
      },
    ),
  },
  triceps_dip: {
    seconds: 3,
    view: 28,
    props: [{ type: 'bench', from: -0.42, to: 0, width: 0.95 }],
    rig: {
      handsFrom: 'floor',
      elbows: [-1, 0.2, 0.15],
      knees: seatedLegs,
      palms: [1, 0, 0],
    },
    at: upAndDown(
      { hip: [0.13, 0.57], hands: [-0.03, 0.5, 0.2], feet: [0.76, 0.08, 0.1], toes: 12 },
      { hip: [0.15, 0.3], hands: [-0.03, 0.5, 0.2], feet: [0.76, 0.08, 0.1], toes: 12 },
    ),
  },
  lat_pulldown: {
    seconds: 3,
    view: 42,
    props: [{ type: 'pulldown' }],
    rig: { handsFrom: 'floor', elbows: [-0.3, -1, 0.5], knees: seatedLegs },
    at: upAndDown(
      { hip: [0, 0.59], lean: -4, hands: [0.2, 1.41, 0.35], feet: [0.4, 0.08, 0.13] },
      {
        hip: [0, 0.59],
        lean: -14,
        nod: -4,
        hands: [0.2, 1.06, 0.35],
        feet: [0.4, 0.08, 0.13],
      },
    ),
  },
  pull_up: {
    seconds: 3.2,
    view: 38,
    props: [{ type: 'bar', height: 2.15 }],
    rig: { handsFrom: 'floor', elbows: [0, -1, 0.5], knees: [1, 0, 0] },
    at: upAndDown(
      {
        hip: [0, 1.2],
        hands: [0, 2.12, 0.27],
        feet: [
          [-0.26, 0.53, -0.06],
          [-0.3, 0.57, 0.06],
        ],
        toes: -110,
      },
      {
        hip: [-0.17, 1.5],
        lean: -4,
        nod: -12,
        hands: [0, 2.12, 0.27],
        feet: [
          [-0.34, 0.83, -0.06],
          [-0.38, 0.87, 0.06],
        ],
        toes: -110,
      },
    ),
  },

  march: {
    seconds: 1.8,
    view: 35,
    props: [],
    rig: { handsFrom: 'shoulder', elbows: [-1, -0.5, 0.2] },
    at: alternating([
      [0, standing],
      [
        0.5,
        {
          ...standing,
          hands: [
            [0.3, -0.27, 0.02],
            [-0.14, -0.42, 0.05],
          ],
          feet: [
            [0, 0.08, -0.1],
            [0.32, 0.5, 0.1],
          ],
          toes: [0, -20],
        },
      ],
    ]),
  },
  jumping_jack: {
    seconds: 1.3,
    view: 68,
    props: [],
    rig: { handsFrom: 'shoulder', elbows: [-0.5, -0.4, 1] },
    at: through([
      [0, { ...standing, feet: [0, 0.08, 0.06] }],
      [
        0.25,
        { hip: [0, 0.98], hands: [0.04, 0.02, 0.5], feet: [0.02, 0.16, 0.22], toes: -20 },
      ],
      [0.5, { hip: [0, 0.87], hands: [0.04, 0.49, 0.1], feet: [0, 0.08, 0.36] }],
      [
        0.75,
        { hip: [0, 0.98], hands: [0.04, 0.02, 0.5], feet: [0.02, 0.16, 0.22], toes: -20 },
      ],
    ]),
  },
  high_knees: {
    seconds: 0.95,
    view: 32,
    props: [],
    rig: { handsFrom: 'shoulder', elbows: [-1, -0.5, 0.15] },
    at: alternating([
      [
        0,
        {
          hip: [0, 0.95],
          hands: [0.16, -0.25, 0.01],
          feet: [0.04, 0.17, 0.09],
          toes: -30,
        },
      ],
      [
        0.5,
        {
          hip: [0, 0.96],
          hands: [
            [0.28, -0.13, 0.02],
            [-0.05, -0.31, 0.04],
          ],
          feet: [
            [0.04, 0.13, -0.09],
            [0.3, 0.62, 0.09],
          ],
          toes: [-28, -25],
        },
      ],
    ]),
  },
  mountain_climber: {
    seconds: 1.2,
    view: 22,
    props: [{ type: 'mat', from: -0.8, to: 1 }],
    rig: {
      handsFrom: 'floor',
      elbows: [-1, 0.2, 0.3],
      knees: [1, -0.6, 0],
      palms: [1, 0, 0],
    },
    at: alternating([
      [
        0,
        {
          ...plankTop,
          feet: [
            [-0.625, 0.153, -0.08],
            [0.03, 0.24, 0.08],
          ],
          toes: [-70, -60],
        },
      ],
      // Both feet pass each other in the air.
      [
        0.5,
        {
          ...plankTop,
          hip: [0.154, 0.45],
          feet: [-0.33, 0.33, 0.08],
          toes: -65,
        },
      ],
    ]),
  },
  burpee: {
    seconds: 5.2,
    view: 30,
    props: [],
    rig: { handsFrom: 'floor', elbows: [-1, 0.1, 0.5], knees: [1, 0, 0.25] },
    at: through([
      [0, { hip: [0, 0.92], hands: [0.05, 0.87, 0.24], feet: [0, 0.08, 0.12] }],
      [
        0.17,
        {
          hip: [-0.24, 0.42],
          lean: 68,
          nod: -14,
          hands: [0.3, 0.07, 0.2],
          feet: [0.02, 0.1, 0.13],
          toes: -10,
        },
      ],
      [
        0.27,
        {
          hip: [-0.2, 0.5],
          lean: 74,
          nod: -14,
          hands: [0.3, 0.07, 0.2],
          feet: [-0.5, 0.24, 0.1],
          toes: -60,
        },
      ],
      [
        0.36,
        {
          ...plankTop,
          hip: [-0.146, 0.43],
          hands: [0.3, 0.07, 0.24],
          feet: [-0.925, 0.153, 0.1],
        },
      ],
      [
        0.44,
        {
          ...plankTop,
          hip: [-0.146, 0.43],
          hands: [0.3, 0.07, 0.24],
          feet: [-0.925, 0.153, 0.1],
        },
      ],
      [
        0.53,
        {
          hip: [-0.2, 0.5],
          lean: 74,
          nod: -14,
          hands: [0.3, 0.07, 0.2],
          feet: [-0.5, 0.24, 0.1],
          toes: -60,
        },
      ],
      [
        0.62,
        {
          hip: [-0.24, 0.42],
          lean: 68,
          nod: -14,
          hands: [0.3, 0.07, 0.2],
          feet: [0.02, 0.1, 0.13],
          toes: -10,
        },
      ],
      // The arms swing up in front and come down at the sides.
      [
        0.71,
        {
          hip: [-0.08, 0.82],
          lean: 6,
          hands: [0.38, 1.36, 0.22],
          feet: [0, 0.08, 0.12],
        },
      ],
      [
        0.8,
        {
          hip: [0, 1.12],
          nod: -8,
          hands: [0.08, 2.03, 0.2],
          feet: [-0.02, 0.29, 0.1],
          toes: -45,
        },
      ],
      [
        0.87,
        {
          hip: [0, 0.96],
          hands: [0.14, 1.48, 0.62],
          feet: [0, 0.13, 0.12],
          toes: -20,
        },
      ],
      [
        0.94,
        { hip: [-0.05, 0.84], lean: 8, hands: [0.14, 0.88, 0.36], feet: [0, 0.08, 0.12] },
      ],
    ]),
  },
  treadmill_run: {
    seconds: 0.8,
    view: 28,
    props: [{ type: 'treadmill' }],
    rig: { handsFrom: 'shoulder', elbows: [-1, -0.6, 0.15], knees: [1, 0, 0] },
    at: running,
  },

  arm_circles: {
    seconds: 2,
    view: 52,
    props: [],
    rig: { handsFrom: 'shoulder', elbows: [-0.5, -1, 0] },
    at: armCircles,
  },
  cat_cow: {
    seconds: 5,
    view: 18,
    props: [{ type: 'mat', from: -0.85, to: 0.6 }],
    rig: { handsFrom: 'floor', elbows: [-1, 0, 0.2], palms: [1, 0, 0] },
    at: through([
      [0, { ...kneeling, hands: [0.17, 0.06, 0.17], lean: 56, curl: 66, nod: 28 }],
      [0.12, { ...kneeling, hands: [0.17, 0.06, 0.17], lean: 56, curl: 66, nod: 28 }],
      [0.5, { ...kneeling, hands: [0.17, 0.06, 0.17], lean: 106, curl: -44, nod: -30 }],
      [0.62, { ...kneeling, hands: [0.17, 0.06, 0.17], lean: 106, curl: -44, nod: -30 }],
    ]),
  },
  child_pose: {
    seconds: 6,
    view: 24,
    props: [{ type: 'mat', from: -0.95, to: 0.65 }],
    rig: {
      handsFrom: 'floor',
      elbows: [-0.2, 0.3, 1],
      knees: [1, -0.3, 0],
      palms: [1, 0, 0],
    },
    at: through([
      [0, { ...kneeling, hands: [0.33, 0.06, 0.17] }],
      [
        0.4,
        {
          hip: [-0.545, 0.345],
          lean: 99,
          curl: 14,
          nod: -8,
          hands: [0.33, 0.06, 0.17],
          feet: [-0.64, 0.07, 0.1],
          toes: 180,
        },
      ],
      [
        0.75,
        {
          hip: [-0.55, 0.34],
          lean: 100,
          curl: 14,
          nod: -8,
          hands: [0.33, 0.06, 0.17],
          feet: [-0.64, 0.07, 0.1],
          toes: 180,
        },
      ],
    ]),
  },
  cobra: {
    seconds: 6,
    view: 20,
    props: [{ type: 'mat', from: -1.1, to: 0.75 }],
    rig: { handsFrom: 'floor', elbows: [-1, 0.6, 0.2], palms: [1, 0, 0] },
    at: through([
      [
        0,
        {
          hip: [-0.1, 0.12],
          lean: 90,
          nod: -8,
          hands: [0.24, 0.05, 0.23],
          feet: [-0.965, 0.08, 0.07],
          toes: 180,
        },
      ],
      [
        0.4,
        {
          hip: [-0.1, 0.12],
          lean: 74,
          curl: -46,
          nod: -14,
          hands: [0.24, 0.05, 0.23],
          feet: [-0.965, 0.08, 0.07],
          toes: 180,
        },
      ],
      [
        0.75,
        {
          hip: [-0.1, 0.12],
          lean: 74,
          curl: -48,
          nod: -16,
          hands: [0.24, 0.05, 0.23],
          feet: [-0.965, 0.08, 0.07],
          toes: 180,
        },
      ],
    ]),
  },
  hamstring_stretch: {
    seconds: 6,
    view: 26,
    props: [{ type: 'mat', from: -0.45, to: 1.1 }],
    rig: { handsFrom: 'floor', elbows: [-0.3, -0.3, 1] },
    at: through([
      [
        0,
        {
          hip: [0, 0.12],
          lean: 2,
          hands: [0.4, 0.27, 0.13],
          feet: [0.83, 0.1, 0.07],
          toes: 85,
        },
      ],
      [
        0.4,
        {
          hip: [0, 0.12],
          lean: 36,
          curl: 34,
          nod: 4,
          hands: [0.78, 0.23, 0.12],
          feet: [0.83, 0.1, 0.07],
          toes: 85,
        },
      ],
      [
        0.75,
        {
          hip: [0, 0.12],
          lean: 37,
          curl: 35,
          nod: 5,
          hands: [0.79, 0.23, 0.12],
          feet: [0.83, 0.1, 0.07],
          toes: 85,
        },
      ],
    ]),
  },
  knee_hug: {
    seconds: 6,
    view: 22,
    props: [{ type: 'mat', from: -0.85, to: 0.7 }],
    rig: { handsFrom: 'floor', elbows: [0, -0.3, 1], knees: [-1, 1, 0] },
    at: through([
      [0, { ...lying, hands: [-0.02, 0.4, 0.14], feet: [0.36, 0.42, 0.08], toes: 20 }],
      [
        0.4,
        {
          hip: [-0.01, 0.13],
          lean: -102,
          curl: 16,
          hands: [-0.05, 0.47, 0.14],
          feet: [0.17, 0.43, 0.08],
          toes: 20,
        },
      ],
      [
        0.75,
        {
          hip: [-0.01, 0.13],
          lean: -103,
          curl: 17,
          hands: [-0.06, 0.47, 0.14],
          feet: [0.15, 0.43, 0.08],
          toes: 20,
        },
      ],
    ]),
  },
};
