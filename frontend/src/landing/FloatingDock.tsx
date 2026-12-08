import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { LogoLockup } from '../components/Logo';

const DRAG_THRESHOLD = 6;
const EDGE_MARGIN = 8;

type NavItem = {
  href: string;
  label: string;
};

type FloatingDockProps = {
  items: NavItem[];
  active: string;
  onNavigate: (href: string) => void;
  actions?: ReactNode;
  scrolled?: boolean;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  startOffsetX: number;
  startOffsetY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  active: boolean;
};

export default function FloatingDock({
  items,
  active,
  onNavigate,
  actions,
  scrolled = false,
}: FloatingDockProps) {
  const pillRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const finishDrag = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      if (drag.active) {
        // Free-drag is a playful touch: whatever direction the pill is pulled,
        // it always eases back beside the logo once released.
        setDragging(false);
        setOffset({ x: 0, y: 0 });

        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }

      if (pillRef.current?.hasPointerCapture(event.pointerId)) {
        pillRef.current.releasePointerCapture(event.pointerId);
      }
      dragRef.current = null;
    };

    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.active) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        drag.active = true;
        setDragging(true);
        pillRef.current?.setPointerCapture(event.pointerId);
      }

      event.preventDefault();
      setOffset({
        x: Math.max(drag.minX, Math.min(drag.maxX, drag.startOffsetX + dx)),
        y: Math.max(drag.minY, Math.min(drag.maxY, drag.startOffsetY + dy)),
      });
    };

    const onPointerUp = (event: PointerEvent) => finishDrag(event);
    const onPointerCancel = (event: PointerEvent) => finishDrag(event);

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (scrolled) return;
    if (event.button !== 0 || !event.isPrimary) return;
    const pill = pillRef.current;
    if (!pill) return;

    const rect = pill.getBoundingClientRect();
    const matrix = getComputedStyle(pill).transform;
    const parsed = matrix === 'none' ? null : new DOMMatrixReadOnly(matrix);
    const currentX = parsed?.m41 ?? 0;
    const currentY = parsed?.m42 ?? 0;
    const layoutLeft = rect.left - currentX;
    const layoutTop = rect.top - currentY;

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffsetX: currentX,
      startOffsetY: currentY,
      minX: EDGE_MARGIN - layoutLeft,
      maxX: window.innerWidth - layoutLeft - rect.width - EDGE_MARGIN,
      minY: EDGE_MARGIN - layoutTop,
      maxY: window.innerHeight - layoutTop - rect.height - EDGE_MARGIN,
      active: false,
    };
  };

  const style = {
    '--dock-x': `${offset.x}px`,
    '--dock-y': `${offset.y}px`,
  } as CSSProperties;

  return (
    <div className={`lp-dock${dragging ? ' is-dragging' : ''}${scrolled ? ' is-scrolled' : ''}`} style={style}>
      <span className="lp-sr-only" role="status" aria-live="polite">
        Navigation docked at the top.
      </span>

      <div className="lp-dock-row">
        <a
          className="lp-dock-brand"
          href="#top"
          aria-label="Mailroom home"
          draggable={false}
          onClick={() => onNavigate('#top')}
        >
          <LogoLockup markClassName="text-azure" wordClassName="text-ink" />
        </a>

        <nav
          ref={pillRef}
          className="lp-dock-shell lp-dock-nav"
          aria-label="Main"
          onPointerDown={onPointerDown}
          onClickCapture={(event) => {
            if (!suppressClickRef.current) return;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <span
            className="lp-dock-grip"
            role="img"
            aria-label="Drag to move the navigation"
            title="Drag to move — it eases back when released"
          >
            <span aria-hidden="true" className="lp-grip-dots">
              {Array.from({ length: 6 }, (_, index) => (
                <i key={index} />
              ))}
            </span>
          </span>
          {items.map((item) => (
            <a
              key={item.href}
              href={item.href}
              draggable={false}
              className={`lp-dock-item${active === item.href ? ' is-active' : ''}`}
              onClick={() => onNavigate(item.href)}
            >
              <span className="lp-dock-dot" aria-hidden="true" />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        {actions}
      </div>
    </div>
  );
}
