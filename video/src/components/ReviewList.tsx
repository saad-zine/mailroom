import { FONT, L, px } from '../theme';
import { EMAILS } from '../data';
import { Button, Dot, type Tone } from './Primitives';

function Tab({ children, active }: { children: string; active?: boolean }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        height: px(32),
        padding: `0 ${px(8)}px`,
        borderRadius: px(6),
        fontFamily: FONT.sans,
        fontSize: px(12),
        lineHeight: 1,
        color: active ? 'var(--text)' : 'var(--text-2)',
        background: active ? 'var(--selected)' : 'transparent',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </div>
  );
}

function Row({
  sender,
  subject,
  time,
  category,
  tone,
  rtl,
  border,
}: {
  sender: string;
  subject: string;
  time: string;
  category: string;
  tone: Tone;
  rtl?: boolean;
  border: boolean;
}) {
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        gap: px(12),
        height: L.row,
        padding: `0 ${px(16)}px`,
        borderBottom: border ? '1px solid rgba(255, 255, 255, 0.05)' : 'none',
      }}
    >
      <Dot tone={tone} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: px(8),
          }}
        >
          <span
            dir="auto"
            style={{
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontFamily: FONT.sans,
              fontSize: px(16),
              lineHeight: 1.25,
              fontWeight: 500,
              color: 'var(--text)',
            }}
          >
            {sender}
          </span>
          <span
            style={{
              flexShrink: 0,
              fontFamily: FONT.sans,
              fontSize: px(12),
              lineHeight: 1.2,
              color: 'var(--text-2)',
            }}
          >
            {time}
          </span>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: px(8),
            marginTop: px(3),
          }}
        >
          <span
            dir="auto"
            style={{
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontFamily: rtl ? FONT.arabic : FONT.sans,
              fontSize: px(14),
              lineHeight: 1.25,
              color: 'var(--text-2)',
            }}
          >
            {subject}
          </span>
          <span
            style={{
              flexShrink: 0,
              fontFamily: FONT.sans,
              fontSize: px(12),
              lineHeight: 1.2,
              color: 'var(--text-2)',
            }}
          >
            {category}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ReviewList({
  selectedFloat,
  approved,
}: {
  selectedFloat: number;
  approved: boolean;
}) {
  return (
    <section
      style={{
        width: L.list,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid var(--line)',
        background: 'var(--bg)',
      }}
      aria-label="Review list"
    >
      <div
        style={{
          flexShrink: 0,
          padding: `${px(12)}px ${px(16)}px`,
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: px(12),
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h1
              style={{
                fontFamily: FONT.sans,
                fontSize: px(20),
                lineHeight: 1.15,
                fontWeight: 600,
                letterSpacing: '-0.02em',
                color: 'var(--text)',
              }}
            >
              Review
            </h1>
            <p
              style={{
                marginTop: px(4),
                fontFamily: FONT.sans,
                fontSize: px(12),
                lineHeight: 1.4,
                color: 'var(--text-2)',
              }}
            >
              Synced 2 min ago
            </p>
          </div>
          <Button size="sm">Sync now</Button>
        </div>

        <div
          style={{
            marginTop: px(12),
            display: 'flex',
            alignItems: 'center',
            gap: px(4),
          }}
        >
          <Tab active>Needs review (3)</Tab>
          <Tab>Done</Tab>
          <div
            style={{
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              height: px(32),
              padding: `0 ${px(8)}px`,
              border: '1px solid #232323',
              borderRadius: px(8),
              fontFamily: FONT.sans,
              fontSize: px(12),
              lineHeight: 1,
              color: 'var(--text-2)',
              whiteSpace: 'nowrap',
            }}
          >
            All categories
          </div>
        </div>
      </div>

      <div style={{ position: 'relative', flex: 1, overflow: 'hidden' }}>
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: L.row,
            background: 'var(--selected)',
            transform: `translateY(${selectedFloat * L.row}px)`,
          }}
        />
        {EMAILS.map((email, index) => (
          <Row
            key={email.id}
            sender={email.sender}
            subject={email.subject}
            time={email.time}
            category={email.category}
            tone={index === 0 && approved ? 'ok' : 'warn'}
            rtl={email.rtl}
            border={index < EMAILS.length - 1}
          />
        ))}
      </div>

      <p
        style={{
          flexShrink: 0,
          borderTop: '1px solid var(--line)',
          padding: `${px(8)}px ${px(16)}px`,
          fontFamily: FONT.sans,
          fontSize: px(12),
          lineHeight: 1.4,
          color: 'var(--text-2)',
        }}
      >
        J / K move · A approve · R reject · E edit
      </p>
    </section>
  );
}
