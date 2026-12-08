import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { api, type RunStep, type Stats } from '../lib/api';
import { listRuns, type StoredRun } from '../lib/activity';
import { formatDateTime } from '../lib/utils';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  StatTile,
  StatusDot,
  type StatusTone,
} from '../components/ui';
import { cn } from '../lib/utils';

const STEP_LABELS: Record<string, string> = {
  categorize_email: 'Categorize',
  construct_rag_queries: 'Search',
  retrieve_from_rag: 'Search',
  email_writer: 'Draft',
  email_proofreader: 'Check',
  llm_usage: 'Usage',
};

function runTone(status: string): StatusTone {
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

function visibleSteps(steps: RunStep[]): RunStep[] {
  const seen = new Set<string>();
  return steps.filter((step) => {
    // A failed step is why the run stopped; never hide it behind the
    // four-step summary — that is exactly the detail a user needs.
    if (step.status === 'failed') return true;
    const label = STEP_LABELS[step.node];
    if (!label || seen.has(label)) return false;
    seen.add(label);
    return true;
  });
}

export function Activity({ onOpenReview }: { onOpenReview: () => void }) {
  const [runs] = useState<StoredRun[]>(listRuns);
  const [stats, setStats] = useState<Stats | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  const rate = stats?.approval_rate ?? 0;
  const approvalPct = Math.round(rate > 1 ? rate : rate * 100);
  const decisions = (stats?.approved ?? 0) + (stats?.rejected ?? 0);

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Activity"
        description="Every queue run and its steps. History is kept in this browser."
        actions={
          <Button variant="secondary" size="sm" onClick={onOpenReview}>
            Back to review
          </Button>
        }
      />

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Emails" value={stats ? stats.total_emails : '—'} hint="All time" />
        <StatTile label="Approved" value={stats ? stats.approved : '—'} hint="Drafts accepted" />
        <StatTile label="Rejected" value={stats ? stats.rejected : '—'} hint="Drafts declined" />
        <StatTile
          label="Approval rate"
          value={stats ? (decisions === 0 ? '—' : `${approvalPct}%`) : '—'}
          hint={stats ? (decisions === 0 ? 'No decisions yet' : `${decisions} decisions`) : 'Loading…'}
        />
      </div>

      <section className="mt-9">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[16px] leading-6 font-medium text-ink">Runs</h2>
            <p className="text-[13px] text-muted">
              {runs.length === 0
                ? 'No runs yet'
                : `${runs.length} ${runs.length === 1 ? 'run' : 'runs'} in this browser`}
            </p>
          </div>
        </div>

        <Card className="mt-3 overflow-hidden">
          {runs.length === 0 ? (
            <EmptyState
              title="No activity yet."
              body="Process the queue and every run will be listed here."
              action={
                <Button variant="secondary" size="sm" onClick={onOpenReview}>
                  Open review
                </Button>
              }
            />
          ) : (
            <table className="w-full table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-subtle bg-wash/60 text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
                  <th className="w-[190px] px-4 py-2 font-medium">Started</th>
                  <th className="px-4 py-2 font-medium">Run</th>
                  <th className="w-[110px] px-4 py-2 font-medium">Status</th>
                  <th className="w-[44px] px-2 py-2">
                    <span className="sr-only">Expand</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {runs.map((run) => {
                  const open = expanded === run.run_id;
                  const steps = visibleSteps(run.steps);
                  return (
                    <tr key={run.run_id} className="align-top">
                      <td colSpan={4} className="p-0">
                        <button
                          type="button"
                          onClick={() => setExpanded(open ? null : run.run_id)}
                          aria-expanded={open}
                          className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 text-left transition-colors duration-150 hover:bg-hover focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:ring-inset focus-visible:outline-none"
                        >
                          <span className="w-[174px] shrink-0 truncate text-[12px] text-muted">
                            {run.started_at ? formatDateTime(run.started_at) : '—'}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                            {run.emails} {run.emails === 1 ? 'email' : 'emails'}
                          </span>
                          <span className="flex w-[90px] shrink-0 items-center gap-2 text-[12px] text-muted">
                            <StatusDot tone={runTone(run.status)} />
                            {runLabel(run.status)}
                          </span>
                          <ChevronDown
                            size={16}
                            strokeWidth={1.5}
                            aria-hidden="true"
                            className={cn(
                              'shrink-0 text-faint transition-transform duration-150',
                              open && 'rotate-180',
                            )}
                          />
                        </button>

                        {open && (
                          <div className="border-t border-subtle bg-wash/40 px-4 py-3">
                            {steps.length === 0 ? (
                              <p className="text-[13px] text-muted">No steps recorded.</p>
                            ) : (
                              <ol className="space-y-2">
                                {steps.map((step) => (
                                  <li
                                    key={step.seq}
                                    className="grid gap-1 text-[13px] sm:grid-cols-[110px_1fr] sm:gap-3"
                                  >
                                    <span className="flex items-center gap-2 font-medium text-ink">
                                      <StatusDot
                                        tone={step.status === 'failed' ? 'bad' : 'muted'}
                                      />
                                      {STEP_LABELS[step.node] ?? 'Error'}
                                    </span>
                                    <span className="min-w-0 break-words text-muted">
                                      {step.detail}
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      </section>
    </div>
  );
}
