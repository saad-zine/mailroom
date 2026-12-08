import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCheck,
  Gauge,
  Inbox,
  Mail,
  type LucideIcon,
} from 'lucide-react';
import {
  api,
  type ComposioStatus,
  type Draft,
  type KbDoc,
  type SettingsInfo,
  type Stats,
} from '../lib/api';
import { listRuns, type StoredRun } from '../lib/activity';
import { formatRelativeTime, senderName } from '../lib/utils';
import type { View } from '../App';
import { Avatar } from '../components/Avatar';
import {
  Button,
  Card,
  ErrorState,
  PageHeader,
  Skeleton,
  StatTile,
  StatusDot,
} from '../components/ui';

const CATEGORY_LABELS: Record<Draft['category'], string> = {
  product_enquiry: 'Product question',
  customer_complaint: 'Complaint',
  customer_feedback: 'Feedback',
  unrelated: 'Other',
};

function runTone(status: string): 'ok' | 'bad' | 'muted' {
  const value = status.toLowerCase();
  if (value === 'completed' || value === 'done' || value === 'success') return 'ok';
  if (value === 'failed' || value === 'error' || value === 'cancelled') return 'bad';
  return 'muted';
}

function runLabel(status: string): string {
  const value = status.toLowerCase();
  if (value === 'completed' || value === 'done' || value === 'success') return 'Done';
  if (value === 'failed' || value === 'error' || value === 'cancelled') return 'Failed';
  return status;
}

export function Dashboard({
  email,
  onNavigate,
}: {
  email: string | null;
  onNavigate: (view: View) => void;
}) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [docs, setDocs] = useState<KbDoc[]>([]);
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [composio, setComposio] = useState<ComposioStatus | null>(null);
  const [composioError, setComposioError] = useState(false);
  const [runs] = useState<StoredRun[]>(listRuns);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    const [statsResult, draftsResult, kbResult, settingsResult] = await Promise.allSettled([
      api.stats(),
      api.listDrafts(''),
      api.listKb(),
      api.settings(),
    ]);

    if (statsResult.status === 'fulfilled') setStats(statsResult.value);
    if (draftsResult.status === 'fulfilled') setDrafts(draftsResult.value.drafts);
    if (kbResult.status === 'fulfilled') setDocs(kbResult.value.docs);
    if (settingsResult.status === 'fulfilled') setInfo(settingsResult.value);

    if (statsResult.status === 'rejected' && draftsResult.status === 'rejected') {
      setError(true);
      setLoading(false);
      return;
    }

    const settingsInfo =
      settingsResult.status === 'fulfilled' ? settingsResult.value : null;
    if (settingsInfo?.composio) {
      try {
        setComposio(await api.composioStatus());
        setComposioError(false);
      } catch {
        setComposioError(true);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = () => {
    setLoading(true);
    setError(false);
    void load();
  };

  const pending = drafts.filter((draft) => draft.status === 'pending');
  const pendingCount = stats?.pending_drafts ?? pending.length;
  const approved = stats?.approved ?? drafts.filter((d) => d.status === 'approved' || d.status === 'sent').length;
  const rejected = stats?.rejected ?? drafts.filter((d) => d.status === 'rejected').length;
  const decisions = approved + rejected;
  const rawRate = stats?.approval_rate ?? 0;
  const rate = rawRate > 1 ? Math.round(rawRate) : Math.round(rawRate * 100);
  const chunks = docs.reduce((sum, doc) => sum + doc.chunks, 0);

  const queue = [...pending]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  const recentRuns = runs.slice(0, 4);
  const recentDocs = docs.slice(0, 4);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Overview"
        description="Your support inbox, drafts, and knowledge at a glance."
        meta={
          <span className="flex min-w-0 items-center gap-2 text-[12px] text-muted">
            <Avatar seed={email} className="h-4 w-4 rounded-[3px]" />
            <span className="truncate">{email ?? 'Signed in'}</span>
            <span className="h-1 w-1 rounded-full bg-border-strong" aria-hidden="true" />
            <span>Human approval on</span>
          </span>
        }
      />

      {loading ? (
        <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="grid content-start gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-[96px] w-full rounded-lg" />
            ))}
          </div>
          <Skeleton className="min-h-[304px] w-full rounded-lg" />
        </div>
      ) : error ? (
        <Card className="mt-8">
          <ErrorState onRetry={retry} />
        </Card>
      ) : (
        <>
          <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
            <div className="grid content-start gap-4 grid-cols-2">
              <StatTile
                icon={<Inbox size={18} strokeWidth={1.5} />}
                label="To review"
                value={pendingCount}
                hint={pendingCount === 1 ? '1 draft waiting' : `${pendingCount} drafts waiting`}
                onClick={() => onNavigate('review')}
              />
              <StatTile
                icon={<CheckCheck size={18} strokeWidth={1.5} />}
                label="Approved"
                value={approved}
                hint="All time"
              />
              <StatTile
                icon={<Gauge size={18} strokeWidth={1.5} />}
                label="Approval rate"
                value={decisions === 0 ? '—' : `${rate}%`}
                hint={decisions === 0 ? 'No decisions yet' : `${decisions} decisions`}
              />
              <StatTile
                icon={<BookOpen size={18} strokeWidth={1.5} />}
                label="Knowledge"
                value={docs.length}
                hint={`${chunks} ${chunks === 1 ? 'chunk' : 'chunks'} indexed`}
                onClick={() => onNavigate('knowledge')}
              />
            </div>

            <MailboxPanel
              info={info}
              status={composio}
              failed={composioError}
              onOpenSettings={() => onNavigate('settings')}
            />
          </div>

          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[16px] leading-6 font-medium text-ink">Review queue</h2>
                <p className="text-[13px] text-muted">
                  Drafts waiting for a human decision. Nothing is sent automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('review')}
                className="flex h-8 cursor-pointer items-center gap-1 rounded-md text-[13px] font-medium text-azure-ink transition-colors duration-150 hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
              >
                View all
                <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            <Card className="mt-3 overflow-hidden">
              {queue.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                  <p className="text-[14px] font-medium text-ink">Nothing to review.</p>
                  <p className="mt-1 text-[13px] text-muted">
                    New mail becomes a draft here; you decide what happens next.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    onClick={() => onNavigate('review')}
                  >
                    Add an email
                  </Button>
                </div>
              ) : (
                <table className="w-full table-fixed border-collapse text-left">
                  <thead>
                    <tr className="border-b border-subtle bg-wash/60 text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
                      <th className="w-[30%] px-4 py-2 font-medium">From</th>
                      <th className="px-4 py-2 font-medium">Subject</th>
                      <th className="hidden w-[18%] px-4 py-2 font-medium md:table-cell">
                        Category
                      </th>
                      <th className="w-[14%] px-4 py-2 text-right font-medium">Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-subtle">
                    {queue.map((draft) => (
                      <tr
                        key={draft.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`Open draft: ${draft.subject}`}
                        onClick={() => onNavigate('review')}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onNavigate('review');
                          }
                        }}
                        className="h-11 cursor-pointer text-[13px] transition-colors duration-150 hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                      >
                        <td className="px-4">
                          <span className="flex min-w-0 items-center gap-2">
                            <Avatar seed={draft.sender} className="h-5 w-5 rounded-[4px]" />
                            <span className="truncate text-ink">{senderName(draft.sender)}</span>
                          </span>
                        </td>
                        <td className="truncate px-4 text-body">{draft.subject}</td>
                        <td className="hidden truncate px-4 text-muted md:table-cell">
                          {CATEGORY_LABELS[draft.category]}
                        </td>
                        <td className="px-4 text-right text-muted">
                          {formatRelativeTime(draft.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </section>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <section>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-[16px] leading-6 font-medium text-ink">Recent activity</h2>
                  <p className="text-[13px] text-muted">Runs recorded in this browser.</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('activity')}
                  className="flex h-8 cursor-pointer items-center gap-1 rounded-md text-[13px] font-medium text-azure-ink transition-colors duration-150 hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
                >
                  View all
                  <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
              <Card className="mt-3 overflow-hidden">
                {recentRuns.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-[13px] text-muted">No runs recorded yet.</p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-3"
                      onClick={() => onNavigate('review')}
                    >
                      Process the queue
                    </Button>
                  </div>
                ) : (
                  <ul className="divide-y divide-subtle">
                    {recentRuns.map((run) => (
                      <li key={run.run_id} className="flex h-11 items-center gap-3 px-4 text-[13px]">
                        <StatusDot tone={runTone(run.status)} />
                        <span className="min-w-0 flex-1 truncate text-ink">
                          {run.emails} {run.emails === 1 ? 'email' : 'emails'}
                        </span>
                        <span className="shrink-0 text-[12px] text-muted">
                          {run.started_at ? formatRelativeTime(run.started_at) : '—'}
                        </span>
                        <span className="w-14 shrink-0 text-right text-[12px] text-muted">
                          {runLabel(run.status)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </section>

            <section>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-[16px] leading-6 font-medium text-ink">Knowledge</h2>
                  <p className="text-[13px] text-muted">Documents your drafts can cite.</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('knowledge')}
                  className="flex h-8 cursor-pointer items-center gap-1 rounded-md text-[13px] font-medium text-azure-ink transition-colors duration-150 hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
                >
                  Manage
                  <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
              <Card className="mt-3 overflow-hidden">
                {recentDocs.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <p className="text-[13px] text-muted">No documents yet.</p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-3"
                      onClick={() => onNavigate('knowledge')}
                    >
                      Add a document
                    </Button>
                  </div>
                ) : (
                  <ul className="divide-y divide-subtle">
                    {recentDocs.map((doc) => (
                      <li key={doc.id} className="flex h-11 items-center gap-3 px-4 text-[13px]">
                        <BookOpen
                          size={16}
                          strokeWidth={1.5}
                          className="shrink-0 text-faint"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate text-ink">{doc.name}</span>
                        <span className="shrink-0 text-[12px] text-muted">
                          {doc.chunks} {doc.chunks === 1 ? 'chunk' : 'chunks'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function MailboxIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-subtle bg-surface text-muted">
      <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
    </span>
  );
}

function MailboxPanel({
  info,
  status,
  failed,
  onOpenSettings,
}: {
  info: SettingsInfo | null;
  status: ComposioStatus | null;
  failed: boolean;
  onOpenSettings: () => void;
}) {
  let title = 'Mailbox';
  let detail = 'Checking the connection…';
  let tone: 'ok' | 'warn' | 'muted' = 'muted';
  let action: ReactNode = null;

  if (failed) {
    title = 'Mailbox status unavailable';
    detail = "Couldn't read the connection from the server.";
  } else if (info && !info.composio) {
    title = 'No mailbox connected';
    detail = 'Paste an email, or forward one to your address. Gmail intake is not configured here.';
    action = (
      <Button variant="secondary" size="sm" onClick={onOpenSettings}>
        See intake options
      </Button>
    );
  } else if (status && !status.available) {
    title = 'Gmail not configured';
    detail = 'This deployment has no Gmail integration. Paste or forward works now.';
    action = (
      <Button variant="secondary" size="sm" onClick={onOpenSettings}>
        See intake options
      </Button>
    );
  } else if (status?.scope_missing) {
    title = 'Gmail access missing';
    detail = `${status.email ?? 'The account'} signed in, but Google did not grant Gmail access.`;
    tone = 'warn';
    action = (
      <Button variant="secondary" size="sm" onClick={onOpenSettings}>
        Fix the connection
      </Button>
    );
  } else if (status?.connected) {
    title = status.email ?? 'Gmail connected';
    detail = status.watching
      ? 'Watching for new mail. Each message becomes a draft for review.'
      : 'Connected. Inbox watching is not active yet.';
    tone = 'ok';
    action = (
      <Button variant="secondary" size="sm" onClick={onOpenSettings}>
        Manage connection
      </Button>
    );
  } else if (status) {
    title = 'No mailbox connected';
    detail = "Connect Gmail once; the consent screen is the only step.";
    action = (
      <Button variant="secondary" size="sm" onClick={onOpenSettings}>
        Connect Gmail
      </Button>
    );
  }

  return (
    <Card className="dot-field relative flex min-h-[304px] items-center justify-center p-6">
      <div className="w-full max-w-[380px] rounded-lg border border-subtle bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex items-center gap-3">
          <MailboxIcon icon={Mail} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-ink">{title}</p>
            <p className="text-[11px] tracking-[0.06em] text-muted uppercase">Gmail intake</p>
          </div>
          <StatusDot tone={tone} className="ml-auto" />
        </div>

        <p className="mt-3 min-h-[40px] text-[12px] leading-5 text-muted">{detail}</p>

        <div className="mt-1 flex items-center justify-between border-t border-subtle pt-3">
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-7 cursor-pointer rounded-md text-[12px] font-medium text-azure-ink transition-colors duration-150 hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
          >
            Settings
          </button>
          {action}
        </div>
      </div>
    </Card>
  );
}
