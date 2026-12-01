import type { CSSProperties, Ref } from 'react';
import { FONT, px } from '../theme';
import type { Email } from '../data';
import { Button, Chip, Dot } from './Primitives';

export type PaneState = {
  emailOpacity: number;
  draftText: string;
  reveal: number;
  word?: string;
  wordBg?: number;
  edited: boolean;
  chips: number[];
  approved: boolean;
  actionsOpacity: number;
  editing: boolean;
  approvePressed: boolean;
  statusOpacity: number;
};

function Chars({
  text,
  from,
  to,
  reveal,
}: {
  text: string;
  from: number;
  to: number;
  reveal: number;
}) {
  const chars = Array.from(text.slice(from, to));
  return (
    <>
      {chars.map((char, index) => (
        <span key={from + index} style={{ opacity: from + index < reveal ? 1 : 0 }}>
          {char}
        </span>
      ))}
    </>
  );
}

function RevealText({
  text,
  reveal,
  word,
  wordBg = 0,
  wordRef,
}: {
  text: string;
  reveal: number;
  word?: string;
  wordBg?: number;
  wordRef?: Ref<HTMLSpanElement>;
}) {
  if (!word) {
    return <Chars text={text} from={0} to={text.length} reveal={reveal} />;
  }

  const start = text.indexOf(word);
  if (start < 0) {
    return <Chars text={text} from={0} to={text.length} reveal={reveal} />;
  }
  const end = start + word.length;

  return (
    <>
      <Chars text={text} from={0} to={start} reveal={reveal} />
      <span
        ref={wordRef}
        style={{
          borderRadius: px(2),
          background: `rgba(255, 255, 255, ${0.18 * wordBg})`,
        }}
      >
        <Chars text={text} from={start} to={end} reveal={reveal} />
      </span>
      <Chars text={text} from={end} to={text.length} reveal={reveal} />
    </>
  );
}

export function DetailPane({
  email,
  state,
  opacity,
  wordRef,
  approveRef,
}: {
  email: Email;
  state: PaneState;
  opacity: number;
  wordRef?: Ref<HTMLSpanElement>;
  approveRef?: Ref<HTMLDivElement>;
}) {
  const rtl = Boolean(email.rtl);
  const textAlign: CSSProperties['textAlign'] = rtl ? 'right' : 'left';

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity,
        overflow: 'hidden',
      }}
      aria-label="Draft detail"
    >
      <div
        style={{
          maxWidth: px(720),
          margin: '0 auto',
          padding: `${px(24)}px ${px(24)}px`,
        }}
      >
        <h2
          dir={rtl ? 'rtl' : 'ltr'}
          style={{
            fontFamily: rtl ? FONT.arabic : FONT.sans,
            fontSize: px(20),
            lineHeight: 1.3,
            fontWeight: 600,
            letterSpacing: rtl ? 0 : '-0.02em',
            color: 'var(--text)',
            textAlign,
          }}
        >
          {email.subject}
        </h2>

        <p
          style={{
            marginTop: px(4),
            fontFamily: FONT.sans,
            fontSize: px(12),
            lineHeight: 1.4,
            color: 'var(--text-2)',
            overflowWrap: 'break-word',
          }}
        >
          From {email.sender}{' '}
          <span style={{ fontFamily: FONT.mono }}>&lt;{email.address}&gt;</span> · {email.time}
        </p>

        <p
          dir={rtl ? 'rtl' : 'ltr'}
          style={{
            marginTop: px(24),
            fontFamily: rtl ? FONT.arabic : FONT.sans,
            fontSize: px(14),
            lineHeight: 1.75,
            color: '#d0d0d0',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'break-word',
            textAlign,
            opacity: state.emailOpacity,
          }}
        >
          {email.body}
        </p>

        <div style={{ marginTop: px(24), borderTop: '1px solid var(--line)', paddingTop: px(24) }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: px(12),
            }}
          >
            <h3
              style={{
                fontFamily: FONT.sans,
                fontSize: px(14),
                lineHeight: 1.2,
                fontWeight: 500,
                color: 'var(--text)',
              }}
            >
              Draft
            </h3>
            <span
              style={{
                fontFamily: FONT.sans,
                fontSize: px(12),
                lineHeight: 1.2,
                color: 'var(--text-2)',
                opacity: state.edited ? 1 : 0,
              }}
            >
              Edited
            </span>
          </div>

          <div
            dir={rtl ? 'rtl' : 'ltr'}
            style={{
              marginTop: px(8),
              minHeight: px(220),
              padding: px(12),
              border: `1px solid ${state.editing ? 'rgba(255, 255, 255, 0.3)' : '#232323'}`,
              boxShadow: state.editing ? '0 0 0 2px rgba(255, 255, 255, 0.06)' : 'none',
              borderRadius: px(8),
              fontFamily: rtl ? FONT.arabic : FONT.sans,
              fontSize: px(14),
              lineHeight: 1.6,
              color: state.approved ? 'var(--text-2)' : '#d0d0d0',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'break-word',
              textAlign,
            }}
          >
            <RevealText
              text={state.draftText}
              reveal={state.reveal}
              word={state.word}
              wordBg={state.wordBg}
              wordRef={wordRef}
            />
          </div>

          <div
            style={{
              height: px(20),
              marginTop: px(4),
              display: 'flex',
              alignItems: 'center',
              gap: px(6),
              opacity: state.statusOpacity,
            }}
          >
            {state.approved && (
              <>
                <Dot tone="ok" />
                <span
                  style={{
                    fontFamily: FONT.sans,
                    fontSize: px(12),
                    lineHeight: 1.2,
                    color: 'var(--text-2)',
                  }}
                >
                  Approved
                </span>
              </>
            )}
          </div>

          <div style={{ marginTop: px(24) }}>
            <h3
              style={{
                fontFamily: FONT.sans,
                fontSize: px(14),
                lineHeight: 1.2,
                fontWeight: 500,
                color: 'var(--text)',
                opacity: Math.max(state.chips[0] ?? 0, state.chips[1] ?? 0),
              }}
            >
              Sources
            </h3>
            <div
              style={{
                marginTop: px(8),
                display: 'flex',
                flexWrap: 'wrap',
                gap: px(8),
              }}
            >
              {email.sources.map((source, index) => {
                const p = state.chips[index] ?? 0;
                return (
                  <Chip
                    key={source}
                    style={{
                      opacity: p,
                      transform: `scale(${0.96 + 0.04 * p})`,
                      transformOrigin: 'left center',
                    }}
                  >
                    {source}
                  </Chip>
                );
              })}
            </div>
          </div>

          <div
            style={{
              marginTop: px(24),
              display: 'flex',
              flexWrap: 'wrap',
              gap: px(8),
              opacity: state.actionsOpacity,
            }}
          >
            <Button
              variant="primary"
              innerRef={approveRef}
              style={{ transform: `scale(${state.approvePressed ? 0.98 : 1})` }}
            >
              Approve
            </Button>
            <Button variant="ghost">Reject</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
