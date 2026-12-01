import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { useState } from 'react';
import { AppScreen, DRAFT_AFTER, DRAFT_BEFORE, INITIAL_SCREEN, type ScreenProps } from './components/AppScreen';
import { Cursor } from './components/Cursor';
import { cameraAt, progress, EASE, type Point } from './timing';
import './styles/tokens.css';
import './styles/global.css';

const clamp = {
  extrapolateLeft: 'clamp' as const,
  extrapolateRight: 'clamp' as const,
};

export function Hero() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = frame / fps;

  const [targets, setTargets] = useState<{ word: Point; approve: Point } | null>(null);

  const camera = cameraAt(seconds);

  const emailOpacity = interpolate(seconds, [1.2, 2.6], [0, 1], {
    ...clamp,
    easing: EASE,
  });

  const typed = Math.round(
    interpolate(seconds, [4.2, 6.0], [0, DRAFT_BEFORE.length], clamp),
  );

  const replaced = seconds >= 7.55;
  const draftText = replaced ? DRAFT_AFTER : DRAFT_BEFORE;
  const reveal = replaced ? DRAFT_AFTER.length : typed;
  const word = replaced ? 'Thursday' : 'Friday';

  const wordBg = replaced
    ? interpolate(seconds, [7.55, 7.9], [1, 0], clamp)
    : interpolate(seconds, [7.42, 7.52], [0, 1], clamp);

  const edited = seconds >= 7.9;

  const chips = [
    interpolate(seconds, [6.0, 6.08], [0, 1], { ...clamp, easing: EASE }),
    interpolate(seconds, [6.04, 6.12], [0, 1], { ...clamp, easing: EASE }),
  ];

  const approved = seconds >= 9.65;
  const editing = seconds >= 7.42 && seconds < 8.05;
  const approvePressed = seconds >= 9.55 && seconds < 9.68;
  const statusOpacity = interpolate(seconds, [9.65, 9.8], [0, 1], clamp);
  const actionsOpacity = 1 - progress(seconds, 10.1, 10.35);

  const selectedFloat =
    progress(seconds, 11.65, 11.95) + progress(seconds, 12.45, 12.75);

  const paneOpacities: [number, number, number] = [
    1 - progress(seconds, 11.65, 11.95),
    progress(seconds, 11.65, 11.95) * (1 - progress(seconds, 12.45, 12.75)),
    progress(seconds, 12.45, 12.75),
  ];

  const fadeOut = progress(seconds, 14.05, 14.4);
  const fadeIn = progress(seconds, 14.2, 14.55);

  const screenProps: ScreenProps = {
    emailOpacity,
    draftText,
    reveal,
    word,
    wordBg,
    edited,
    chips,
    approved,
    actionsOpacity,
    editing,
    approvePressed,
    statusOpacity,
    selectedFloat,
    paneOpacities,
    onTargets: setTargets,
  };

  return (
    <AbsoluteFill style={{ background: 'var(--bg)', overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          width: 1920,
          height: 1200,
          transformOrigin: '0 0',
          transform: `translate(${960 - camera.x * camera.s}px, ${
            600 - camera.y * camera.s
          }px) scale(${camera.s})`,
        }}
      >
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - fadeOut }}>
          <AppScreen {...screenProps} />
        </div>
        <div style={{ position: 'absolute', inset: 0, opacity: fadeIn }}>
          <AppScreen {...INITIAL_SCREEN} />
        </div>
      </div>

      <Cursor seconds={seconds} camera={camera} targets={targets} />
    </AbsoluteFill>
  );
}
