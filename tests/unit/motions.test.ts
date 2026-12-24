import { describe, expect, it } from 'vitest';
import { motions } from '../../src/features/figure/motions';
import {
  add,
  bones,
  length,
  solve,
  subtract,
  type Vec,
} from '../../src/features/figure/skeleton';
import { exerciseKeys } from '../../src/features/workout/library';

const moments = Array.from({ length: 41 }, (_, i) => i / 40);

describe.each(exerciseKeys)('%s', (key) => {
  const motion = motions[key];

  it.each(['male', 'female'] as const)(
    'keeps hands and feet where they belong (%s)',
    (gender) => {
      const problems: string[] = [];
      for (const time of moments) {
        const pose = motion.at(time);
        const joints = solve(pose, motion.rig, gender);
        for (const side of [0, 1] as const) {
          const name = side ? 'right' : 'left';
          const missedFoot = length(subtract(pose.feet[side], joints.feet[side]));
          if (missedFoot > 0.02) {
            problems.push(`${time}: ${name} foot is ${missedFoot.toFixed(3)} m short`);
          }
          if (motion.rig.handsFrom === 'floor') {
            const missedHand = length(subtract(pose.hands[side], joints.hands[side]));
            if (missedHand > 0.03) {
              problems.push(`${time}: ${name} hand is ${missedHand.toFixed(3)} m short`);
            }
          }
          const toeEnd: Vec = add(joints.feet[side], joints.toeDirections[side], 0.13);
          const points = {
            hand: joints.hands[side],
            elbow: joints.elbows[side],
            knee: joints.knees[side],
            foot: joints.feet[side],
            toes: toeEnd,
          };
          for (const [part, point] of Object.entries(points)) {
            if (point[1] < -0.005) {
              problems.push(
                `${time}: ${name} ${part} is ${(-point[1]).toFixed(3)} m under the floor`,
              );
            }
          }
        }
        if (joints.head[1] < 0.08) problems.push(`${time}: head is in the floor`);
        if (joints.pelvis[1] < 0.09) problems.push(`${time}: hips are in the floor`);
      }
      expect([...new Set(problems)]).toEqual([]);
    },
  );

  it('moves without jumps, and its end meets its beginning', () => {
    const interval = 1 / 200;
    const step = interval / motion.seconds;
    let fastest = 0;
    for (let time = 0; time < 1; time += step) {
      const a = solve(motion.at(time), motion.rig, 'male');
      const b = solve(motion.at((time + step) % 1), motion.rig, 'male');
      for (const part of ['hands', 'elbows', 'knees', 'feet'] as const) {
        for (const side of [0, 1] as const) {
          const distance = length(subtract(a[part][side], b[part][side]));
          fastest = Math.max(fastest, distance / interval);
        }
      }
    }
    // Metres per second. A limb that flips over in one frame would reach 20 or more.
    expect(fastest).toBeLessThan(6);
  });
});

it('never stretches a bone', () => {
  for (const key of exerciseKeys) {
    const { at, rig } = motions[key];
    const joints = solve(at(0.5), rig, 'female');
    for (const side of [0, 1] as const) {
      expect(length(subtract(joints.shoulders[side], joints.elbows[side]))).toBeCloseTo(
        bones.upperArm,
        3,
      );
      expect(length(subtract(joints.hips[side], joints.knees[side]))).toBeCloseTo(
        bones.thigh,
        3,
      );
    }
  }
});
