import { useEffect, useState } from 'react';
import { api, type RunStep, type Stats } from '../lib/api';
import { listRuns, type StoredRun } from '../lib/activity';
import { formatDateTime } from '../lib/utils';
import { Button, EmptyState, PageHeader, StatusDot, type StatusTone } from '../components/ui';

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
  const showSummary = stats !== null && stats.total_emails >= 10;

  return (
    <div className="min-h-full">
      <div className="mx-auto w-full max-w-[760px] px-4 py-6 lg:px-8 lg:py-8">
        <PageHeader title="Activity" />

        {showSummary && (
          <p className="mt-2 text-[14px] text-muted">
            {stats.total_emails} emails · {approvalPct}% approved
          </p>
        )}

        <div className="mt-6 border-t border-subtle">
          {runs.length === 0 ? (
            <EmptyState
              title="No activity yet."
              action={
                <Button variant="secondary" size="sm" onClick={onOpenReview}>
                  Review
                </Button>
              }
            />
          ) : (
            <ul>
              {runs.map((run) => {
                const open = expanded === run.run_id;
                const steps = visibleSteps(run.steps);
                return (
                  <li key={run.run_id} className="border-b border-subtle">
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : run.run_id)}
                      aria-expanded={open}
                      className="flex h-12 w-full cursor-pointer items-center gap-3 text-left transition-colors duration-150 hover:bg-hover focus-visible:ring-2 focus-visible:ring-azure/50 focus-visible:ring-inset focus-visible:outline-none"
                    >
                      <span className="w-[110px] shrink-0 truncate text-[12px] text-muted sm:w-[148px]">
                        {run.started_at ? formatDateTime(run.started_at) : '—'}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[16px] leading-5 font-medium text-ink">
                        {run.emails} {run.emails === 1 ? 'email' : 'emails'}
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-[12px] text-muted">
                        <StatusDot tone={runTone(run.status)} />
                        {runLabel(run.status)}
                      </span>
                    </button>

                    {open && (
                      <ol className="pb-3 sm:pl-[160px]">
                        {steps.length === 0 ? (
                          <li className="text-[14px] text-muted">No steps recorded.</li>
                        ) : (
                          steps.map((step) => (
                            <li
                              key={step.seq}
                              className="flex items-baseline gap-3 py-1 text-[14px]"
                            >
                              <span className="w-[72px] shrink-0 text-ink">
                                {STEP_LABELS[step.node] ?? 'Error'}
                              </span>
                              <span className="min-w-0 flex-1 text-muted">{step.detail}</span>
                              <span className="shrink-0 text-[12px] text-muted">
                                {step.status === 'failed' ? 'Failed' : ''}
                              </span>
                            </li>
                          ))
                        )}
                      </ol>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
