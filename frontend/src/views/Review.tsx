import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { api, type Category, type Draft, type EmailItem, type RagChunk } from '../lib/api';
import { formatDateTime, formatRelativeTime, senderName } from '../lib/utils';
import { recordRun } from '../lib/activity';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  SkeletonRows,
  StatusDot,
  Toast,
  type StatusTone,
} from '../components/ui';
import { Avatar } from '../components/Avatar';
import { cn } from '../lib/utils';
import { ArrowLeft, Plus, RefreshCw } from 'lucide-react';

const CATEGORY_LABELS: Record<Category, string> = {
  product_enquiry: 'Product question',
  customer_complaint: 'Complaint',
  customer_feedback: 'Feedback',
  unrelated: 'Other',
};

const STATUS_LABELS: Record<Draft['status'], string> = {
  pending: 'Needs review',
  approved: 'Approved',
  rejected: 'Rejected',
  sent: 'Sent',
};

const STATUS_TONES: Record<Draft['status'], StatusTone> = {
  pending: 'warn',
  approved: 'ok',
  rejected: 'bad',
  sent: 'muted',
};

const TERMINAL = new Set(['completed', 'failed', 'error', 'cancelled']);

type Detail = { email: EmailItem; draft: Draft; rag: RagChunk[] };

function syncLabel(syncing: boolean, offline: boolean, lastSyncedAt: Date | null): string {
  if (syncing) return 'Processing…';
  if (offline) return 'Offline. Retrying…';
  if (!lastSyncedAt) return '';
  const minutes = Math.floor((Date.now() - lastSyncedAt.getTime()) / 60000);
  // This is when the queue was last loaded, not when an inbox was polled.
  // "Synced" claimed a Gmail sync that did not happen.
  if (minutes < 1) return 'Queue loaded just now';
  if (minutes < 60) return `Queue loaded ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Queue loaded ${hours} hr ago`;
  return `Queue loaded ${Math.floor(hours / 24)} d ago`;
}

export function Review() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'review' | 'done'>('review');
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [body, setBody] = useState('');
  const [bodyDirty, setBodyDirty] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [expandedSource, setExpandedSource] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [offline, setOffline] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addSender, setAddSender] = useState('');
  const [addSubject, setAddSubject] = useState('');
  const [addBody, setAddBody] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await api.listDrafts('');
      setDrafts(res.drafts);
      setSelectedId((prev) =>
        prev && res.drafts.some((draft) => draft.id === prev)
          ? prev
          : (res.drafts.find((draft) => draft.status === 'pending') ?? res.drafts[0])?.id ?? null,
      );
      setError(null);
      setLastSyncedAt(new Date());
      setOffline(false);
    } catch {
      setError("Can't reach the server.");
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = () => {
    setLoading(true);
    setError(null);
    void load();
  };

  useEffect(() => {
    if (!offline) return;
    const timer = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(timer);
  }, [offline, load]);

  const pendingCount = useMemo(
    () => drafts.filter((draft) => draft.status === 'pending').length,
    [drafts],
  );

  const visible = useMemo(() => {
    const list = drafts.filter((draft) =>
      tab === 'review' ? draft.status === 'pending' : draft.status !== 'pending',
    );
    return category === 'all' ? list : list.filter((draft) => draft.category === category);
  }, [drafts, tab, category]);

  const listed = useMemo(
    () => (selectedId === null ? undefined : drafts.find((draft) => draft.id === selectedId)),
    [drafts, selectedId],
  );
  const detail = loaded && listed && loaded.draft.id === listed.id ? loaded : null;

  useEffect(() => {
    if (!listed) return;

    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    api
      .getEmail(listed.email_id)
      .then((res) => {
        if (cancelled) return;
        const nextDraft =
          res.draft && res.draft.id === listed.id ? res.draft : listed;
        setLoaded({ email: res.email, draft: nextDraft, rag: res.rag_context ?? [] });
        setBody(nextDraft.body);
        setBodyDirty(false);
        setRejectOpen(false);
        setRejectReason('');
        setExpandedSource(null);
      })
      .catch(() => {
        if (!cancelled) setDetailError("Can't reach the server.");
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [listed, detailVersion]);

  const saveEdits = useCallback(async () => {
    const draft = detail?.draft;
    if (!draft || draft.status !== 'pending' || !bodyDirty) return;
    try {
      const updated = await api.updateDraft(draft.id, body);
      setDrafts((prev) =>
        prev.map((entry) =>
          entry.id === updated.id && entry.status === 'pending' ? updated : entry,
        ),
      );
      setLoaded((prev) =>
        prev && prev.draft.status === 'pending' ? { ...prev, draft: updated } : prev,
      );
      setBodyDirty(false);
      showToast('Saved');
    } catch {
      showToast("Couldn't save. Try again.");
    }
  }, [body, bodyDirty, detail, showToast]);

  const approve = useCallback(async () => {
    const draft = detail?.draft;
    if (!draft || draft.status !== 'pending' || deciding) return;
    setDeciding(true);
    try {
      if (bodyDirty) {
        await api.updateDraft(draft.id, body);
        setBodyDirty(false);
      }
      const updated = await api.approveDraft(draft.id);
      setDrafts((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)));
      setLoaded((prev) => (prev ? { ...prev, draft: updated } : prev));
      showToast('Approved');
    } catch {
      showToast("Couldn't save. Try again.");
    } finally {
      setDeciding(false);
    }
  }, [body, bodyDirty, deciding, detail, showToast]);

  const reject = useCallback(async () => {
    const draft = detail?.draft;
    if (!draft || draft.status !== 'pending' || deciding) return;
    setDeciding(true);
    try {
      const updated = await api.rejectDraft(draft.id, rejectReason.trim());
      setDrafts((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)));
      setLoaded((prev) => (prev ? { ...prev, draft: updated } : prev));
      setRejectOpen(false);
      setRejectReason('');
      showToast('Rejected');
    } catch {
      showToast("Couldn't save. Try again.");
    } finally {
      setDeciding(false);
    }
  }, [deciding, detail, rejectReason, showToast]);

  const sync = useCallback(async () => {
    setSyncing(true);
    setOffline(false);
    try {
      const started = await api.startRun();
      let run = await api.getRun(started.run_id);
      for (let attempt = 0; attempt < 40 && !TERMINAL.has(run.status.toLowerCase()); attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        run = await api.getRun(started.run_id);
      }
      recordRun(run, started.jobs_processed ?? 0);
      if (run.status.toLowerCase() === 'failed') {
        showToast('Run failed — see Activity.');
      }
      await load();
    } catch {
      setOffline(true);
    } finally {
      setSyncing(false);
    }
  }, [load, showToast]);

  const addEmail = useCallback(async () => {
    const sender = addSender.trim();
    const body = addBody.trim();
    if (!sender.includes('@') || !body) {
      setAddError('Add a sender address and the message body.');
      return;
    }
    setAdding(true);
    setAddError(null);
    try {
      await api.addEmail({ sender, subject: addSubject.trim(), body });
      setAddOpen(false);
      setAddSender('');
      setAddSubject('');
      setAddBody('');
      setTab('review');
      showToast('Email added');
      void sync();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Couldn't add the email. Try again.");
    } finally {
      setAdding(false);
    }
  }, [addBody, addSender, addSubject, showToast, sync]);

  const copyReply = useCallback(async () => {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail.draft.body);
      showToast('Copied');
    } catch {
      showToast("Couldn't copy.");
    }
  }, [detail, showToast]);

  const openInMailApp = useCallback(() => {
    if (!detail) return;
    const subject = encodeURIComponent(`Re: ${detail.email.subject}`);
    const bodyText = encodeURIComponent(detail.draft.body);
    window.location.href = `mailto:${detail.email.sender}?subject=${subject}&body=${bodyText}`;
  }, [detail]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'j' || key === 'k') {
        if (visible.length === 0) return;
        event.preventDefault();
        const index = visible.findIndex((draft) => draft.id === selectedId);
        const next =
          key === 'j'
            ? Math.min(visible.length - 1, (index < 0 ? -1 : index) + 1)
            : Math.max(0, index < 0 ? 0 : index - 1);
        setSelectedId(visible[next].id);
        return;
      }
      if (key === 'a') {
        event.preventDefault();
        void approve();
      } else if (key === 'r') {
        if (detail?.draft.status !== 'pending') return;
        event.preventDefault();
        setRejectOpen(true);
      } else if (key === 'e') {
        if (detail?.draft.status !== 'pending') return;
        event.preventDefault();
        textareaRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [approve, detail, selectedId, visible]);

  const openDraft = (id: string) => {
    setSelectedId(id);
    setMobileOpen(true);
  };

  const changeTab = (next: 'review' | 'done') => {
    setTab(next);
    const list = drafts.filter((draft) =>
      next === 'review' ? draft.status === 'pending' : draft.status !== 'pending',
    );
    const filtered =
      category === 'all' ? list : list.filter((draft) => draft.category === category);
    setSelectedId(filtered[0]?.id ?? null);
    setMobileOpen(false);
  };

  const changeCategory = (next: Category | 'all') => {
    setCategory(next);
    const list = drafts.filter((draft) =>
      tab === 'review' ? draft.status === 'pending' : draft.status !== 'pending',
    );
    const filtered = next === 'all' ? list : list.filter((draft) => draft.category === next);
    setSelectedId(filtered[0]?.id ?? null);
    setMobileOpen(false);
  };

  const status = detail?.draft.status;
  const decided = status !== undefined && status !== 'pending';
  const replied = status === 'approved' || status === 'sent';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          'shrink-0 px-4 pt-6 lg:px-8',
          mobileOpen ? 'hidden lg:block' : 'block',
        )}
      >
        <PageHeader
          title="Review"
          description="Every draft waits for a human decision. Nothing is sent automatically."
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={() => void sync()} loading={syncing}>
                <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
                Process queue
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setAddError(null);
                  setAddOpen(true);
                }}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                Add email
              </Button>
            </>
          }
        />

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-subtle">
          <button
            type="button"
            onClick={() => changeTab('review')}
            aria-pressed={tab === 'review'}
            className={cn(
              '-mb-px flex h-9 cursor-pointer items-center gap-2 border-b-2 px-0.5 text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none',
              tab === 'review'
                ? 'border-azure font-medium text-ink'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            Needs review
            <span
              className={cn(
                'rounded border px-1.5 py-0.5 text-[11px] leading-3 font-medium',
                tab === 'review'
                  ? 'border-azure-line bg-azure-soft text-azure-ink'
                  : 'border-subtle bg-wash text-muted',
              )}
            >
              {pendingCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => changeTab('done')}
            aria-pressed={tab === 'done'}
            className={cn(
              '-mb-px flex h-9 cursor-pointer items-center gap-2 border-b-2 px-0.5 text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none',
              tab === 'done'
                ? 'border-azure font-medium text-ink'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            Done
          </button>

          <div className="ml-auto flex items-center gap-3 pb-2">
            <span className="hidden text-[12px] text-muted sm:inline">
              {syncLabel(syncing, offline, lastSyncedAt)}
            </span>
            <select
              value={category}
              onChange={(event) => changeCategory(event.target.value as Category | 'all')}
              aria-label="Category"
              className="h-8 cursor-pointer rounded-md border border-subtle bg-surface px-2 text-[12px] text-muted transition-colors duration-150 hover:border-border-strong focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none"
            >
              <option value="all">All categories</option>
              <option value="product_enquiry">Product question</option>
              <option value="customer_complaint">Complaint</option>
              <option value="customer_feedback">Feedback</option>
              <option value="unrelated">Other</option>
            </select>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <section
          className={cn(
            'w-full shrink-0 flex-col border-r border-subtle bg-surface lg:flex lg:w-[400px]',
            mobileOpen ? 'hidden lg:flex' : 'flex',
          )}
          aria-label="Review list"
        >
          <div className="flex h-8 shrink-0 items-center justify-between border-b border-subtle bg-wash/60 px-4 text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
            <span>{tab === 'review' ? 'Pending drafts' : 'Decided drafts'}</span>
            <span>{visible.length}</span>
          </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <SkeletonRows />
          ) : error && drafts.length === 0 ? (
            <ErrorState onRetry={retry} />
          ) : visible.length === 0 ? (
            <EmptyState
              title="Nothing to review."
              body="Paste a customer email to start."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAddError(null);
                    setAddOpen(true);
                  }}
                >
                  Add email
                </Button>
              }
            />
          ) : (
            <ul>
              {visible.map((draft) => {
                const active = selectedId === draft.id;
                return (
                  <li key={draft.id}>
                    <button
                      type="button"
                      onClick={() => openDraft(draft.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-start gap-3 border-b border-subtle px-4 py-3 text-left transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:ring-inset focus-visible:outline-none',
                        active
                          ? 'bg-azure-soft shadow-[inset_2px_0_0_var(--color-azure)]'
                          : 'hover:bg-hover',
                      )}
                    >
                      <Avatar seed={draft.sender} className="mt-0.5 h-8 w-8 rounded-[6px]" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[13px] leading-5 font-medium text-ink">
                            {senderName(draft.sender)}
                          </span>
                          <span className="shrink-0 text-[11px] leading-4 text-muted">
                            {formatRelativeTime(draft.created_at)}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-[13px] leading-5 text-muted">
                          {draft.subject}
                        </span>
                        <span className="mt-1.5 flex items-center gap-2">
                          <span className="rounded border border-subtle px-1.5 py-0.5 text-[11px] leading-3 text-muted">
                            {CATEGORY_LABELS[draft.category]}
                          </span>
                          <span className="flex items-center gap-1.5 text-[11px] leading-4 text-muted">
                            <StatusDot tone={STATUS_TONES[draft.status]} />
                            {STATUS_LABELS[draft.status]}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <p className="hidden h-8 shrink-0 items-center border-t border-subtle px-4 text-[11px] text-faint lg:flex">
          J / K move · A approve · R reject · E edit
        </p>
      </section>

      <section
        className={cn(
          'min-w-0 flex-1 flex-col bg-canvas lg:flex',
          mobileOpen ? 'flex' : 'hidden',
        )}
        aria-label="Draft detail"
      >
        {detailLoading && !detail && listed ? (
          <div className="px-4 py-6 lg:px-8">
            <SkeletonRows rows={4} />
          </div>
        ) : detailError && !detail ? (
          <ErrorState onRetry={() => setDetailVersion((value) => value + 1)} />
        ) : !detail ? (
          <div className="grid h-full place-items-center">
            <EmptyState title="Select a draft." body="Choose an email from the list." />
          </div>
        ) : (
          <div className="h-full overflow-y-auto">
            <div className="mx-auto w-full max-w-[860px] px-4 py-6 lg:px-8">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="mb-4 inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-[13px] text-muted transition-colors duration-150 hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none lg:hidden"
              >
                <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
                Back
              </button>

              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <span className="rounded border border-subtle bg-surface px-1.5 py-0.5 text-muted">
                  {CATEGORY_LABELS[detail.draft.category]}
                </span>
                <span className="flex items-center gap-1.5 text-muted">
                  <StatusDot tone={STATUS_TONES[detail.draft.status]} />
                  {STATUS_LABELS[detail.draft.status]}
                </span>
              </div>

              <h2 className="mt-2 text-[24px] leading-8 font-medium tracking-[-0.02em] text-ink">
                {detail.draft.subject}
              </h2>

              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] leading-5 text-muted">
                <Avatar seed={detail.email.sender} className="h-5 w-5 rounded-[4px]" />
                <span className="min-w-0 break-words">
                  From {senderName(detail.email.sender)}{' '}
                  <span className="font-mono break-all">&lt;{detail.email.sender}&gt;</span>
                </span>
                <span className="h-1 w-1 rounded-full bg-border-strong" aria-hidden="true" />
                <span>{formatDateTime(detail.email.received_at)}</span>
              </div>

              <Card className="mt-6 overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-subtle bg-wash/50 px-4 py-2.5">
                  <p className="text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
                    Message
                  </p>
                  <p className="text-[11px] text-faint">Original email</p>
                </div>
                <p className="px-4 py-4 text-[14px] leading-7 whitespace-pre-wrap break-words text-body">
                  {detail.email.body || detail.email.snippet}
                </p>
              </Card>

              <div className="mt-8">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h3 className="text-[16px] leading-6 font-medium text-ink">Draft reply</h3>
                    <p className="text-[12px] text-muted">
                      Edit before approving. The decision is recorded.
                    </p>
                  </div>
                  {bodyDirty && (
                    <span className="flex items-center gap-1.5 text-[11px] text-muted">
                      <StatusDot tone="warn" />
                      Unsaved edits
                    </span>
                  )}
                </div>
                <textarea
                  ref={textareaRef}
                  value={body}
                  readOnly={decided}
                  onChange={(event) => {
                    setBody(event.target.value);
                    setBodyDirty(true);
                  }}
                  onBlur={() => void saveEdits()}
                  onKeyDown={(event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                      event.preventDefault();
                      void approve();
                    }
                  }}
                  rows={10}
                  aria-label="Draft reply"
                  className="mt-3 min-h-[260px] w-full resize-y rounded-lg border border-subtle bg-surface px-3.5 py-3 text-[14px] leading-6 text-body transition-colors duration-150 placeholder:text-muted hover:border-border-strong focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none read-only:cursor-default read-only:bg-wash read-only:text-muted"
                  placeholder="Write the reply…"
                />

                {decided && (
                  <p className="mt-2 flex items-center gap-2 text-[12px] text-muted">
                    <StatusDot tone={STATUS_TONES[detail.draft.status]} />
                    {STATUS_LABELS[detail.draft.status]}
                    {detail.draft.decision_note ? ` — ${detail.draft.decision_note}` : ''}
                  </p>
                )}
              </div>

              <div className="mt-6 border-t border-subtle pt-5">
                <h3 className="text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
                  Sources
                </h3>
                {detail.rag.length === 0 ? (
                  <p className="mt-1 text-[13px] text-muted">No sources retrieved.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {detail.rag.map((chunk, index) => (
                      <div key={`${chunk.source}-${index}`} className="max-w-full">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSource(expandedSource === index ? null : index)
                          }
                          aria-expanded={expandedSource === index}
                          className="inline-flex h-8 max-w-full cursor-pointer items-center truncate rounded-md border border-subtle bg-surface px-3 text-[12px] text-muted transition-colors duration-150 hover:border-azure/40 hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
                        >
                          {chunk.source}
                        </button>
                        {expandedSource === index && (
                          <p className="mt-2 max-w-[68ch] rounded-md border border-subtle bg-wash px-3 py-2 text-[13px] leading-relaxed text-muted">
                            {chunk.chunk}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-subtle bg-canvas/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8">
                {!decided ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="primary" onClick={() => void approve()} loading={deciding}>
                        Approve
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setRejectOpen((value) => !value)}
                        disabled={deciding}
                      >
                        Reject
                      </Button>
                      <span className="ml-auto hidden items-center gap-1.5 text-[11px] text-faint sm:flex">
                        <kbd className="rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono">
                          ⌘ ↵
                        </kbd>
                        to approve
                      </span>
                    </div>
                    {rejectOpen && (
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={rejectReason}
                          onChange={(event) => setRejectReason(event.target.value)}
                          placeholder="Reason (optional)"
                          aria-label="Reason (optional)"
                          className="h-9 min-w-0 flex-1 rounded-md border border-subtle bg-surface px-3 text-[14px] text-ink transition-colors duration-150 placeholder:text-muted hover:border-border-strong focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none"
                        />
                        <Button variant="danger" onClick={() => void reject()} loading={deciding}>
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ) : replied ? (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => void copyReply()}>
                      Copy reply
                    </Button>
                    <Button variant="secondary" onClick={openInMailApp}>
                      Open in mail app
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </section>
      </div>

      {addOpen && (
        <Modal
          title="Add email"
          onClose={() => {
            if (!adding) setAddOpen(false);
          }}
        >
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-muted">
              Paste a customer email. It joins the queue like a synced one.
            </p>

            <label className="block text-[12px] text-muted">
              From
              <input
                type="email"
                value={addSender}
                onChange={(event) => setAddSender(event.target.value)}
                placeholder="customer@example.com"
                className="mt-1 h-9 w-full rounded-md border border-subtle bg-surface px-3 text-[14px] text-ink transition-colors duration-150 placeholder:text-muted hover:border-border-strong focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none"
              />
            </label>

            <label className="block text-[12px] text-muted">
              Subject
              <input
                value={addSubject}
                onChange={(event) => setAddSubject(event.target.value)}
                placeholder="Delivery times"
                className="mt-1 h-9 w-full rounded-md border border-subtle bg-surface px-3 text-[14px] text-ink transition-colors duration-150 placeholder:text-muted hover:border-border-strong focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none"
              />
            </label>

            <label className="block text-[12px] text-muted">
              Body
              <textarea
                value={addBody}
                onChange={(event) => setAddBody(event.target.value)}
                rows={6}
                placeholder="Paste the message here."
                className="mt-1 w-full resize-y rounded-md border border-subtle bg-surface px-3 py-2 text-[14px] leading-relaxed text-ink transition-colors duration-150 placeholder:text-muted hover:border-border-strong focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none"
              />
            </label>

            {addError && <p className="text-[12px] text-muted">{addError}</p>}

            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => setAddOpen(false)}
                disabled={adding}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void addEmail()} loading={adding}>
                Add to queue
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}
