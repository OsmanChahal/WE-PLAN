import {
  CircleGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three';
import type { Gender } from '../../data/profile';
import type { ExerciseKey } from '../workout/library';
import { Body } from './body';
import { motions, type Motion } from './motions';
import { makeProp, type PropObject } from './props';
import { solve, type Vec } from './skeleton';

/** Everything that is drawn for one exercise. */
export class ExerciseScene {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(24, 1, 0.1, 30);
  private readonly body: Body;
  private readonly props: PropObject[];
  private readonly motion: Motion;
  private readonly corners: Vector3[];
  private aspect = 1;

  constructor(
    exercise: ExerciseKey,
    private readonly gender: Gender,
  ) {
    this.motion = motions[exercise];
    this.body = new Body(gender);
    this.props = this.motion.props.map(makeProp);
    this.scene.add(this.body.group, ...this.props.map((prop) => prop.group));

    this.scene.add(new HemisphereLight('#ffffff', '#b9bdf0', 2.1));
    const sun = new DirectionalLight('#fff4e4', 2.4);
    sun.position.set(1.6, 4, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 5;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, {
      left: -1.8,
      right: 1.8,
      top: 2.4,
      bottom: -1.4,
      near: 0.5,
      far: 9,
    });
    this.scene.add(sun);

    const floor = new Mesh(
      new CircleGeometry(4, 40),
      new ShadowMaterial({ opacity: 0.18 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = this.motion.props.some((prop) => prop.type === 'mat') ? 0.008 : 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.corners = this.measure();
    this.pose(0);
    this.look(0);
  }

  /** Everything the figure touches during the exercise, so it always fits the view. */
  private measure(): Vector3[] {
    const points: Vec[] = this.props.flatMap((prop) => prop.bounds);
    for (let i = 0; i < 16; i++) {
      const joints = solve(this.motion.at(i / 16), this.motion.rig, this.gender);
      const { head, pelvis } = joints;
      points.push(
        [head[0], head[1] + 0.15, head[2]],
        [head[0] + 0.14, head[1], head[2]],
        [head[0] - 0.14, head[1], head[2]],
        [pelvis[0], pelvis[1], pelvis[2] + 0.18],
        [pelvis[0], pelvis[1], pelvis[2] - 0.18],
        ...joints.hands.flatMap(([x, y, z]): Vec[] => [
          [x, y + 0.1, z],
          [x + 0.08, y - 0.04, z + 0.06],
          [x - 0.08, y - 0.04, z - 0.06],
        ]),
        ...joints.elbows,
        ...joints.knees,
        ...joints.feet.flatMap(([x, y, z], side): Vec[] => {
          const [toeX, toeY, toeZ] = joints.toeDirections[side as 0 | 1];
          return [
            [x + toeX * 0.18, y + toeY * 0.18, z + toeZ * 0.18],
            [x, Math.max(0, y - 0.08), z],
          ];
        }),
      );
    }
    return points.map((point) => new Vector3(...point));
  }

  pose(time: number): void {
    const joints = solve(this.motion.at(time), this.motion.rig, this.gender);
    this.body.update(joints, this.motion.rig);
    for (const prop of this.props) prop.update?.(joints, time);
  }

  /** Points the camera. `turn` is how far the person has dragged the view, in degrees. */
  look(turn: number): void {
    const yaw = ((this.motion.view + turn) * Math.PI) / 180;
    const pitch = 0.2;
    const direction = new Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize();
    const up = new Vector3().crossVectors(direction, right);
    const range = (axis: Vector3) => {
      const values = this.corners.map((corner) => corner.dot(axis));
      return [Math.min(...values), Math.max(...values)] as const;
    };
    const [left, rightmost] = range(right);
    const [bottom, top] = range(up);
    const [, nearest] = range(direction);
    const middle = new Vector3()
      .addScaledVector(right, (left + rightmost) / 2)
      .addScaledVector(up, (bottom + top) / 2);
    const half =
      Math.max((top - bottom) / 2, (rightmost - left) / 2 / this.aspect) * 1.08;
    const distance = half / Math.tan((this.camera.fov * Math.PI) / 360) + nearest;
    this.camera.aspect = this.aspect;
    this.camera.position.copy(middle).addScaledVector(direction, distance);
    this.camera.lookAt(middle);
    this.camera.updateProjectionMatrix();
  }

  setAspect(aspect: number): void {
    this.aspect = aspect;
  }

  draw(renderer: WebGLRenderer): void {
    renderer.render(this.scene, this.camera);
  }

  get seconds(): number {
    return this.motion.seconds;
  }

  dispose(): void {
    this.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const mesh = object as Mesh<BufferGeometry, Material>;
      mesh.geometry.dispose();
      mesh.material.dispose();
    });
  }
}

export function makeRenderer(canvas?: HTMLCanvasElement): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  return renderer;
}

// Phones allow only a few 3D views at once, so all still pictures share one.
let shared: WebGLRenderer | undefined;
const stills = new Map<string, string>();

/** A still picture of an exercise, as an image address. */
export function drawStill(exercise: ExerciseKey, gender: Gender): string {
  const name = `${exercise}-${gender}`;
  const known = stills.get(name);
  if (known) return known;
  const width = 320;
  const height = 240;
  shared ??= makeRenderer();
  shared.setSize(width, height, false);
  const scene = new ExerciseScene(exercise, gender);
  scene.setAspect(width / height);
  scene.pose(0.45);
  scene.look(0);
  scene.draw(shared);
  const picture = shared.domElement.toDataURL('image/png');
  scene.dispose();
  stills.set(name, picture);
  return picture;
}
