import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type BufferGeometry,
} from 'three';
import { face } from './body';
import type { Prop } from './motions';
import { add, length, normalize, subtract, type Joints, type Vec } from './skeleton';

/** Weights and machines. `update` moves the parts that follow the hands or feet. */
export interface PropObject {
  group: Group;
  /** Corners that the camera has to keep in view. */
  bounds: Vec[];
  update?: (joints: Joints, time: number) => void;
}

const steel = () =>
  new MeshStandardMaterial({ color: '#aab0cf', roughness: 0.35, metalness: 0.3 });
const dark = () => new MeshStandardMaterial({ color: '#343a66', roughness: 0.6 });
const pad = () => new MeshStandardMaterial({ color: '#4b5390', roughness: 0.8 });
const accent = () => new MeshStandardMaterial({ color: '#ffc93c', roughness: 0.7 });

function mesh(
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  [x, y, z]: Vec = [0, 0, 0],
): Mesh {
  const result = new Mesh(geometry, material);
  result.position.set(x, y, z);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}

const box = (size: Vec, at: Vec, material = dark()) =>
  mesh(new BoxGeometry(...size), material, at);

/** A rod along x, so that `face` can point it anywhere. */
function rod(size: number, radius: number, material = steel()): Mesh {
  const geometry = new CylinderGeometry(radius, radius, size, 14);
  geometry.rotateZ(Math.PI / 2);
  return mesh(geometry, material);
}

function between(object: Mesh, from: Vec, to: Vec): void {
  const line = subtract(to, from);
  face(object, add(from, line, 0.5), line, [0, 1, 0.01]);
  object.matrix.scale(new Vector3(length(line), 1, 1));
}

function dumbbell(): Group {
  const group = new Group();
  group.add(rod(0.2, 0.013));
  for (const side of [-1, 1]) {
    const plate = rod(0.055, 0.045, dark());
    plate.position.x = side * 0.085;
    const ring = rod(0.012, 0.047, accent());
    ring.position.x = side * 0.062;
    group.add(plate, ring);
  }
  return group;
}

/** The middle of a closed hand, a little beyond the wrist. */
function grip(joints: Joints, side: 0 | 1): Vec {
  const direction = normalize(subtract(joints.hands[side], joints.elbows[side]));
  return add(joints.hands[side], direction, 0.05);
}

export function makeProp(prop: Prop): PropObject {
  const group = new Group();
  switch (prop.type) {
    case 'mat': {
      const size = prop.to - prop.from;
      group.add(
        box(
          [size, 0.014, 0.72],
          [prop.from + size / 2, 0.0, 0],
          new MeshStandardMaterial({ color: '#8f98ff', roughness: 0.95 }),
        ),
      );
      return {
        group,
        bounds: [
          [prop.from, 0, 0.36],
          [prop.to, 0, 0.36],
          [prop.from, 0, -0.36],
          [prop.to, 0, -0.36],
        ],
      };
    }
    case 'dumbbells': {
      const pair = [dumbbell(), dumbbell()] as const;
      group.add(...pair);
      const axis: Vec = prop.axis === 'x' ? [1, 0, 0] : [0, 0, 1];
      return {
        group,
        bounds: [],
        update: (joints) => {
          for (const side of [0, 1] as const) {
            face(pair[side], grip(joints, side), axis, [0, 1, 0]);
          }
        },
      };
    }
    case 'goblet': {
      const weight = dumbbell();
      weight.scale.setScalar(1.25);
      const holder = new Group();
      holder.add(weight);
      group.add(holder);
      return {
        group,
        bounds: [],
        update: (joints) => {
          const middle = add(
            grip(joints, 0),
            subtract(grip(joints, 1), grip(joints, 0)),
            0.5,
          );
          face(
            holder,
            add(middle, joints.chestFront, 0.01),
            joints.chestUp,
            joints.chestFront,
          );
        },
      };
    }
    case 'band': {
      const band = rod(1, 0.012, new MeshStandardMaterial({ color: '#e54d6b' }));
      group.add(band);
      return {
        group,
        bounds: [],
        update: (joints) => between(band, grip(joints, 0), grip(joints, 1)),
      };
    }
    case 'bench': {
      const size = prop.to - prop.from;
      const middle = prop.from + size / 2;
      group.add(box([size, 0.08, prop.width], [middle, 0.405, 0], pad()));
      for (const x of [prop.from + 0.07, prop.to - 0.07]) {
        group.add(box([0.05, 0.37, prop.width * 0.8], [x, 0.185, 0]));
      }
      return {
        group,
        bounds: [
          [prop.from, 0, prop.width / 2],
          [prop.from, 0.45, -prop.width / 2],
        ],
      };
    }
    case 'bar': {
      const bar = rod(1.5, 0.018);
      bar.rotation.y = Math.PI / 2;
      bar.position.y = prop.height + 0.045;
      group.add(bar);
      for (const z of [-0.75, 0.75]) {
        group.add(box([0.06, prop.height + 0.08, 0.06], [0, prop.height / 2 + 0.03, z]));
        group.add(box([0.6, 0.04, 0.08], [0, 0.02, z]));
      }
      return {
        group,
        bounds: [
          [0, prop.height + 0.1, -0.75],
          [0, prop.height + 0.1, 0.75],
          [0.3, 0, 0.75],
          [-0.3, 0, -0.75],
        ],
      };
    }
    case 'wall': {
      const paint = new MeshStandardMaterial({ color: '#c9cdf5', roughness: 0.95 });
      group.add(box([0.06, 1.7, 1.5], [prop.at - 0.03, 0.85, 0], paint));
      return {
        group,
        bounds: [
          [prop.at, 1.7, -0.75],
          [prop.at, 0, 0.75],
        ],
      };
    }
    case 'pulldown': {
      const bar = rod(0.95, 0.016);
      const cable = rod(1, 0.006, dark());
      group.add(bar, cable);
      group.add(box([0.36, 0.08, 0.4], [-0.02, 0.44, 0], pad()));
      group.add(box([0.08, 0.4, 0.08], [-0.02, 0.2, 0]));
      group.add(box([0.1, 2.1, 0.34], [0.8, 1.05, 0]));
      group.add(box([0.8, 0.08, 0.1], [0.45, 2.1, 0]));
      group.add(box([1.1, 0.04, 0.12], [0.3, 0.02, 0]));
      return {
        group,
        bounds: [
          [0.85, 0, -0.2],
          [0.85, 2.14, 0.2],
        ],
        update: (joints) => {
          const left = grip(joints, 0);
          const right = grip(joints, 1);
          const middle = add(left, subtract(right, left), 0.5);
          face(bar, middle, [0, 0, 1], [0, 1, 0]);
          between(cable, middle, [0.12, 2.07, 0]);
        },
      };
    }
    case 'leg-press': {
      const plate = box([0.05, 0.42, 0.5], [0, 0, 0], accent());
      const slide = rod(1, 0.025);
      group.add(plate, slide);
      const back = box([0.09, 0.8, 0.42], [-0.36, 0.63, 0], pad());
      back.rotation.z = 0.93;
      group.add(back);
      group.add(box([0.36, 0.09, 0.42], [0.02, 0.27, 0], pad()));
      group.add(box([0.12, 0.3, 0.3], [-0.05, 0.13, 0]));
      group.add(box([1.8, 0.05, 0.16], [0.35, 0.025, 0]));
      group.add(box([0.08, 1.15, 0.12], [1.2, 0.57, 0]));
      for (const z of [-0.29, 0.29]) {
        const handle = rod(0.16, 0.016);
        handle.position.set(0.1, 0.37, z);
        group.add(handle);
      }
      return {
        group,
        bounds: [
          [1.24, 1.2, 0],
          [1.24, 0, 0.1],
          [-0.7, 0, 0],
        ],
        update: (joints) => {
          const [left, right] = joints.feet;
          const middle = add(left, subtract(right, left), 0.5);
          const toes = joints.toeDirections[0];
          const away: Vec = [toes[1], -toes[0], 0];
          const center = add(add(middle, away, 0.11), toes, 0.05);
          face(plate, center, away, toes);
          between(slide, center, [1.2, 1.12, 0]);
        },
      };
    }
    case 'treadmill': {
      group.add(box([1.5, 0.12, 0.62], [0, 0.1, 0]));
      group.add(
        box(
          [1.4, 0.02, 0.48],
          [0, 0.17, 0],
          new MeshStandardMaterial({ color: '#1b1f3d', roughness: 0.9 }),
        ),
      );
      const stripes = Array.from({ length: 5 }, () =>
        box([0.03, 0.004, 0.44], [0, 0.181, 0], accent()),
      );
      group.add(...stripes);
      for (const z of [-0.3, 0.3]) {
        const post = box([0.05, 1, 0.05], [0.72, 0.6, z], steel());
        post.rotation.z = -0.12;
        group.add(post);
        group.add(box([0.36, 0.04, 0.04], [0.62, 1.02, z], steel()));
      }
      group.add(box([0.08, 0.24, 0.62], [0.8, 1.16, 0]));
      return {
        group,
        bounds: [
          [-0.75, 0, 0.31],
          [0.86, 1.28, -0.31],
          [0.75, 0, 0.31],
        ],
        // The belt moves as fast as the feet that stand on it.
        update: (_joints, time) => {
          const speed = 0.6 / 0.42;
          stripes.forEach((stripe, i) => {
            const travelled = (time * speed + i * 0.28) % 1.4;
            stripe.position.x = 0.68 - travelled;
          });
        },
      };
    }
  }
}
