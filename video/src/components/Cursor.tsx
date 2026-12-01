import { clickScale, contentToScreen, curveAt, progress, ringAt, type Camera, type Point } from '../timing';

const START: Point = { x: 1500, y: 560 };
const FALLBACK_WORD: Point = { x: 1510, y: 625 };
const FALLBACK_APPROVE: Point = { x: 900, y: 1030 };

const CLICK_WORD = 7.42;
const CLICK_APPROVE = 9.55;

function CursorArrow({ scale }: { scale: number }) {
  return (
    <svg
      width={28}
      height={28}
      viewBox="0 0 28 28"
      style={{
        position: 'absolute',
        left: -4,
        top: -2,
        transform: `scale(${scale})`,
        transformOrigin: '4px 2px',
        overflow: 'visible',
      }}
    >
      <path
        d="M4 2 L4 22.5 L9.4 17.8 L12.7 25.4 L16.7 23.6 L13.4 16.2 L21 16.2 Z"
        fill="#ffffff"
        stroke="#0a0a0a"
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Ring({
  at,
  seconds,
  camera,
  point,
}: {
  at: number;
  seconds: number;
  camera: Camera;
  point: Point;
}) {
  const { p, visible } = ringAt(seconds, at);
  if (!visible) return null;
  const screen = contentToScreen(point, camera);
  const size = 18 + 46 * p;
  return (
    <div
      style={{
        position: 'absolute',
        left: screen.x - size / 2,
        top: screen.y - size / 2,
        width: size,
        height: size,
        borderRadius: '50%',
        border: '1px solid rgba(255, 255, 255, 0.85)',
        opacity: 1 - p,
      }}
    />
  );
}

export function Cursor({
  seconds,
  camera,
  targets,
}: {
  seconds: number;
  camera: Camera;
  targets: { word: Point; approve: Point } | null;
}) {
  const word = targets?.word ?? FALLBACK_WORD;
  const approve = targets?.approve ?? FALLBACK_APPROVE;

  let position: Point = START;
  if (seconds >= 6.5 && seconds < 7.35) {
    position = curveAt(START, word, progress(seconds, 6.5, 7.35), 80);
  } else if (seconds >= 7.35 && seconds < 8.65) {
    position = word;
  } else if (seconds >= 8.65 && seconds < 9.45) {
    position = curveAt(word, approve, progress(seconds, 8.65, 9.45), -70);
  } else if (seconds >= 9.45 && seconds < 10.3) {
    position = approve;
  } else if (seconds >= 10.3 && seconds < 11.1) {
    position = curveAt(approve, START, progress(seconds, 10.3, 11.1), 60);
  }

  const screen = contentToScreen(position, camera);
  const scale = clickScale(seconds, CLICK_WORD) * clickScale(seconds, CLICK_APPROVE);

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: screen.x,
          top: screen.y,
          width: 0,
          height: 0,
        }}
      >
        <CursorArrow scale={scale} />
      </div>
      <Ring at={CLICK_WORD} seconds={seconds} camera={camera} point={word} />
      <Ring at={CLICK_APPROVE} seconds={seconds} camera={camera} point={approve} />
    </>
  );
}
