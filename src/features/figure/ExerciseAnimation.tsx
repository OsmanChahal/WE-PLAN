import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../components/ui';
import type { Gender } from '../../data/profile';
import type { ExerciseKey } from '../workout/library';
import type { ExerciseScene } from './scene';

// The 3D code is large, so it is loaded only when an exercise is shown.
const loadScene = () => import('./scene');

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A man or woman showing the exercise. Dragging sideways turns the view. */
export function ExerciseAnimation({
  exercise,
  gender,
  className,
}: {
  exercise: ExerciseKey;
  gender: Gender;
  className?: string;
}) {
  const { t } = useTranslation(['app', 'exercises']);
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(() => !prefersStill());
  const state = useRef({ playing, turn: 0, clock: 0 });
  const redraw = useRef<() => void>(undefined);

  useEffect(() => {
    state.current.playing = playing;
    redraw.current?.();
  }, [playing]);

  useEffect(() => {
    const container = box.current;
    if (!container) return;
    let stopped = false;
    let cleanUp: (() => void) | undefined;

    const start = async () => {
      const { ExerciseScene, makeRenderer } = await loadScene();
      if (stopped) return;
      // A new canvas each time, because a closed 3D view cannot be opened again.
      const canvas = document.createElement('canvas');
      canvas.className = 'absolute inset-0 size-full';
      canvas.setAttribute('aria-hidden', 'true');
      const renderer = makeRenderer(canvas);
      const scene: ExerciseScene = new ExerciseScene(exercise, gender);
      container.prepend(canvas);

      let frame = 0;
      let last: number | undefined;
      const draw = (now: number) => {
        frame = 0;
        const { current } = state;
        if (current.playing && last !== undefined) {
          // A long pause, such as a hidden app, must not make the figure jump.
          current.clock += Math.min(now - last, 100) / 1000 / scene.seconds;
        }
        last = now;
        scene.pose(current.clock % 1);
        scene.look(current.turn);
        scene.draw(renderer);
        if (current.playing) request();
        else last = undefined;
      };
      const request = () => {
        frame ||= requestAnimationFrame(draw);
      };
      const resize = () => {
        const { clientWidth: width, clientHeight: height } = container;
        if (!width || !height) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height, false);
        scene.setAspect(width / height);
        request();
      };
      const watcher = new ResizeObserver(resize);
      watcher.observe(container);
      redraw.current = request;
      resize();

      cleanUp = () => {
        cancelAnimationFrame(frame);
        watcher.disconnect();
        redraw.current = undefined;
        scene.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      };
    };

    start().catch((error: unknown) => {
      console.error(error);
      if (!stopped) setFailed(true);
    });
    return () => {
      stopped = true;
      cleanUp?.();
    };
  }, [exercise, gender]);

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.buttons === 0) return;
    state.current.turn -= event.movementX * 0.6;
    redraw.current?.();
  };

  const name = t(`exercises:${exercise}.name`);
  return (
    <div
      ref={box}
      onPointerMove={drag}
      className={cx(
        'relative touch-pan-y overflow-hidden rounded-[2rem] bg-brand-soft select-none',
        className,
      )}
    >
      {failed ? (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-muted">
          {t('workout.noAnimation')}
        </p>
      ) : (
        <>
          <span role="img" aria-label={t('workout.animation', { name })} />
          <button
            type="button"
            aria-label={t(playing ? 'workout.pause' : 'workout.play')}
            onClick={() => setPlaying(!playing)}
            className="absolute end-3 bottom-3 grid size-12 place-items-center rounded-full bg-page/85 text-ink"
          >
            {playing ? (
              <Pause className="size-5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="size-5 fill-current" aria-hidden="true" />
            )}
          </button>
        </>
      )}
    </div>
  );
}

/** A still picture, drawn when it scrolls into view. */
export function ExerciseThumb({
  exercise,
  gender,
  className,
}: {
  exercise: ExerciseKey;
  gender: Gender;
  className?: string;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const [picture, setPicture] = useState<string>();

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let stopped = false;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watcher.disconnect();
        loadScene()
          .then(({ drawStill }) => {
            if (!stopped) setPicture(drawStill(exercise, gender));
          })
          // The name of the exercise is always next to it.
          .catch((error: unknown) => console.error(error));
      },
      { rootMargin: '200px' },
    );
    watcher.observe(element);
    return () => {
      stopped = true;
      watcher.disconnect();
    };
  }, [exercise, gender]);

  return (
    <span
      ref={box}
      aria-hidden="true"
      className={cx('block overflow-hidden rounded-2xl bg-brand-soft', className)}
    >
      {picture && <img src={picture} alt="" className="size-full object-contain" />}
    </span>
  );
}
