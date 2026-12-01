import { useLayoutEffect, useRef } from 'react';
import type { Point } from '../timing';
import { L } from '../theme';
import { DRAFT_AFTER, DRAFT_BEFORE, EMAILS, type Email } from '../data';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { ReviewList } from './ReviewList';
import { DetailPane, type PaneState } from './DetailPane';

export type ScreenProps = {
  emailOpacity: number;
  draftText: string;
  reveal: number;
  word?: string;
  wordBg: number;
  edited: boolean;
  chips: number[];
  approved: boolean;
  actionsOpacity: number;
  editing: boolean;
  approvePressed: boolean;
  statusOpacity: number;
  selectedFloat: number;
  paneOpacities: [number, number, number];
  onTargets?: (targets: { word: Point; approve: Point }) => void;
};

const fullState = (email: Email): PaneState => ({
  emailOpacity: 1,
  draftText: email.draft,
  reveal: email.draft.length,
  edited: false,
  chips: email.sources.map(() => 1),
  approved: false,
  actionsOpacity: 1,
  editing: false,
  approvePressed: false,
  statusOpacity: 0,
});

export function AppScreen({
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
  onTargets,
}: ScreenProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const approveRef = useRef<HTMLDivElement>(null);
  const lastTargets = useRef<{ word: Point; approve: Point } | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const wordNode = wordRef.current;
    const approveNode = approveRef.current;
    if (!root || !wordNode || !approveNode || !onTargets) return;

    const rootRect = root.getBoundingClientRect();
    const scale = rootRect.width / L.width || 1;
    const wordRect = wordNode.getBoundingClientRect();
    const approveRect = approveNode.getBoundingClientRect();

    const next = {
      word: {
        x: (wordRect.left + wordRect.width / 2 - rootRect.left) / scale,
        y: (wordRect.top + wordRect.height / 2 - rootRect.top) / scale,
      },
      approve: {
        x: (approveRect.left + approveRect.width / 2 - rootRect.left) / scale,
        y: (approveRect.top + approveRect.height / 2 - rootRect.top) / scale,
      },
    };

    const previous = lastTargets.current;
    const moved =
      !previous ||
      Math.abs(previous.word.x - next.word.x) > 1.5 ||
      Math.abs(previous.word.y - next.word.y) > 1.5 ||
      Math.abs(previous.approve.x - next.approve.x) > 1.5 ||
      Math.abs(previous.approve.y - next.approve.y) > 1.5;

    if (moved) {
      lastTargets.current = next;
      onTargets(next);
    }
    // Re-measure while the layout settles (fonts, first paint).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  const mainState: PaneState = {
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
  };

  return (
    <div
      ref={rootRef}
      style={{
        width: L.width,
        height: L.height,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg)',
        overflow: 'hidden',
      }}
    >
      <TopBar />
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <Sidebar />
        <ReviewList selectedFloat={selectedFloat} approved={approved} />
        <div style={{ position: 'relative', flex: 1, minWidth: 0, background: 'var(--bg)' }}>
          <DetailPane
            email={EMAILS[0]}
            state={mainState}
            opacity={paneOpacities[0]}
            wordRef={wordRef}
            approveRef={approveRef}
          />
          <DetailPane email={EMAILS[1]} state={fullState(EMAILS[1])} opacity={paneOpacities[1]} />
          <DetailPane email={EMAILS[2]} state={fullState(EMAILS[2])} opacity={paneOpacities[2]} />
        </div>
      </div>
    </div>
  );
}

export const INITIAL_SCREEN: ScreenProps = {
  emailOpacity: 0,
  draftText: DRAFT_BEFORE,
  reveal: 0,
  word: 'Friday',
  wordBg: 0,
  edited: false,
  chips: [0, 0],
  approved: false,
  actionsOpacity: 1,
  editing: false,
  approvePressed: false,
  statusOpacity: 0,
  selectedFloat: 0,
  paneOpacities: [1, 0, 0],
};

export { DRAFT_AFTER, DRAFT_BEFORE };
