import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Check, Copy, Mail, RefreshCw } from 'lucide-react';
import {
  api,
  type ComposioStatus,
  type GmailStatus,
  type Me,
  type SettingsInfo,
} from '../lib/api';
import {
  Button,
  ErrorState,
  PageHeader,
  SettingsRow,
  SettingsSection,
  SkeletonRows,
  StatusDot,
} from '../components/ui';
import { applyTheme, currentTheme, subscribeTheme, type Theme } from '../lib/theme';
import { cn } from '../lib/utils';

const THEME_OPTIONS: Array<{ id: Theme; label: string }> = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

function ThemeControl() {
  const theme = useSyncExternalStore(subscribeTheme, currentTheme);

  return (
    <div
      role="group"
      aria-label="Theme"
      className="inline-flex rounded-md border border-subtle bg-wash p-0.5"
    >
      {THEME_OPTIONS.map((option) => {
        const active = theme === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => applyTheme(option.id)}
            className={cn(
              'h-7 min-w-[64px] cursor-pointer rounded-[5px] px-2.5 text-[12px] font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none',
              active
                ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                : 'text-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Settings({ onSignOut }: { onSignOut: () => void | Promise<void> }) {
  // Legacy self-host Gmail (credentials.json on the server). Hosted Gmail goes
  // through Composio, which does not need our own Google OAuth client.
  const legacyGmail = Boolean(import.meta.env.VITE_GMAIL_OAUTH);
  const [gmail, setGmail] = useState<GmailStatus | null>(null);
  const [composio, setComposio] = useState<ComposioStatus | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [gmailStatus, profile, settingsInfo] = await Promise.all([
        legacyGmail
          ? api.gmailStatus()
          : Promise.resolve({
              connected: false,
              email: null,
              last_sync_at: null,
              watch_expires_at: null,
              scopes: [],
            }),
        api.me(),
        api.settings(),
      ]);
      setGmail(gmailStatus);
      setMe(profile);
      setInfo(settingsInfo);
      let connection: ComposioStatus = {
        available: false,
        connected: false,
        email: null,
      };
      if (settingsInfo.composio) {
        try {
          connection = await api.composioStatus();
        } catch {
          // A failed status read is not "connected" — say nothing more.
          connection = { available: true, connected: false, email: null };
        }
      }
      setComposio(connection);
      setError(null);
    } catch {
      setError("Can't reach the server.");
    } finally {
      setLoading(false);
    }
  }, [legacyGmail]);

  // Returning from Composio's consent screen. The query parameters alone are
  // not proof of ownership, so the backend re-reads the stored account from
  // Composio before the UI shows "Connected". A fresh load already refreshed
  // the status, so only the notice is set here.
  const [returned] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('status') === 'success'
      && Boolean(params.get('connected_account_id'));
  });

  useEffect(() => {
    load();
  }, [load]);

  // The status read above already asked Composio for the account state, so
  // this only confirms the watch is running and clears the callback params.
  useEffect(() => {
    if (!returned) return;
    api
      .composioVerify()
      .then((result) => {
        setComposio(result);
        setNotice(result.connected
          ? (result.watching
              ? 'Gmail connected. New mail now lands in Review.'
              : 'Gmail connected, but inbox watching did not start. Try again.')
          : "Gmail is not connected yet. Run the connection again.");
      })
      .catch(() =>
        setActionError("Couldn't confirm the Gmail connection. Try again."))
      .finally(() => {
        const params = new URLSearchParams(window.location.search);
        params.delete('status');
        params.delete('connected_account_id');
        const query = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${query ? `?${query}` : ''}`,
        );
      });
  }, [returned]);

  const retry = () => {
    setLoading(true);
    setError(null);
    load();
  };

  const connectGmail = async () => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const { url } = await api.composioConnect();
      window.location.href = url;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Can't connect Gmail. Try again.");
      setBusy(false);
    }
  };

  const disconnectGmail = async () => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await api.composioDisconnect();
      setComposio(await api.composioStatus());
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Can't disconnect Gmail. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const connectLegacyGmail = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const { url } = await api.gmailConnect();
      window.location.href = url;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Can't connect Gmail. Try again.");
      setBusy(false);
    }
  };

  const copyAddress = async () => {
    if (!info?.inbound_address) return;
    try {
      await navigator.clipboard.writeText(info.inbound_address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setActionError('Copy failed. Select the address and copy it.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Settings"
        description="Manage your mailbox, account, and deployment."
      />

      {loading ? (
        <div className="mt-8">
          <SkeletonRows rows={5} />
        </div>
      ) : error ? (
        <div className="mt-8 rounded-lg border border-subtle bg-surface">
          <ErrorState onRetry={retry} />
        </div>
      ) : (
        <>
          <SettingsSection
            title="Gmail"
            description="Connect a mailbox so new customer mail lands in Review automatically. Google access is managed by Composio; message content passes through Composio to this workspace."
            className="mt-8"
          >
            {composio?.available ? (
              composio.connected ? (
                <>
                  <SettingsRow
                    label="Connection"
                    description="The mailbox is authorised. Every new message becomes a draft for review."
                  >
                    <span className="flex items-center gap-2 text-[12px] text-muted">
                      <StatusDot tone="ok" />
                      Connected
                    </span>
                  </SettingsRow>
                  <SettingsRow label="Mailbox">
                    <span className="block max-w-full font-mono text-[13px] break-all text-ink">
                      {composio.email ?? 'Connected account'}
                    </span>
                  </SettingsRow>
                  <SettingsRow
                    label="Watching"
                    description={
                      composio.watching
                        ? 'New mail is read as it arrives.'
                        : 'Inbox watching is not active yet. Run the connection again to finish.'
                    }
                  >
                    <span className="flex items-center gap-2 text-[12px] text-muted">
                      <StatusDot tone={composio.watching ? 'ok' : 'warn'} />
                      {composio.watching ? 'Active' : 'Not active'}
                    </span>
                  </SettingsRow>
                  {composio.trigger_error && (
                    <SettingsRow label="Last trigger error" stacked>
                      <p className="rounded-md border border-warn/30 bg-warn/[0.06] px-3 py-2 text-[12px] leading-5 text-ink">
                        {composio.trigger_error}
                      </p>
                    </SettingsRow>
                  )}
                  {notice && (
                    <SettingsRow label="Result" stacked>
                      <p className="text-[13px] text-ink">{notice}</p>
                    </SettingsRow>
                  )}
                  {actionError && (
                    <SettingsRow label="Something went wrong" stacked>
                      <p role="alert" className="text-[13px] text-ink">
                        {actionError}
                      </p>
                    </SettingsRow>
                  )}
                  <SettingsRow
                    label="Disconnect"
                    description="Revokes the grant and stops new mail from arriving."
                  >
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void disconnectGmail()}
                      loading={busy}
                    >
                      <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
                      Disconnect
                    </Button>
                  </SettingsRow>
                </>
              ) : composio.scope_missing ? (
                <SettingsRow
                  label="Google signed in, but Gmail access was not granted"
                  description={`${composio.email ?? 'The account'} is connected for sign-in only. Google's consent screen lists each permission with its own checkbox, and all of them start unchecked — the Gmail box has to be ticked or this app cannot read mail.`}
                  stacked
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void connectGmail()}
                      loading={busy}
                    >
                      <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
                      Reconnect Gmail
                    </Button>
                    {actionError && <p className="text-[12px] text-bad">{actionError}</p>}
                  </div>
                </SettingsRow>
              ) : (
                <SettingsRow
                  label="No mailbox connected"
                  description="Google's consent screen appears once. No password is stored here."
                >
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void connectGmail()}
                    loading={busy}
                  >
                    <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
                    Connect Gmail
                  </Button>
                </SettingsRow>
              )
            ) : legacyGmail ? (
              <SettingsRow
                label={gmail?.connected ? (gmail.email ?? 'Gmail connected') : 'Gmail'}
                description={
                  gmail?.connected
                    ? 'Authorised through the self-hosted OAuth client.'
                    : 'Authorised through the self-hosted OAuth client.'
                }
              >
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void connectLegacyGmail()}
                  loading={busy}
                >
                  Connect Gmail
                </Button>
              </SettingsRow>
            ) : (
              <SettingsRow
                label="Gmail is not configured on this deployment"
                description="Forward a customer email to your address, or paste it on Review. Both use the same workflow."
              />
            )}

            {actionError && composio?.connected && (
              <SettingsRow label="Last action" stacked>
                <p role="alert" className="text-[13px] text-ink">
                  {actionError}
                </p>
              </SettingsRow>
            )}
            {notice && composio?.connected && (
              <SettingsRow label="Result" stacked>
                <p className="text-[13px] text-ink">{notice}</p>
              </SettingsRow>
            )}
          </SettingsSection>

          {info?.inbound_address && (
            <SettingsSection
              title="Forwarding"
              description="Forward a customer message here when Gmail is not connected."
            >
              <SettingsRow
                label="Inbound address"
                description="In Gmail: Settings → Forwarding → Add a forwarding address, confirm it, then forward a message here."
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="max-w-[260px] font-mono text-[13px] break-all text-ink">
                    {info.inbound_address}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void copyAddress()}
                    aria-label="Copy forwarding address"
                  >
                    {copied ? (
                      <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </span>
              </SettingsRow>
            </SettingsSection>
          )}

          <SettingsSection title="Appearance" description="Saved in this browser.">
            <SettingsRow
              label="Theme"
              description="Dark is the default. Light returns the white field."
            >
              <ThemeControl />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Account">
            <SettingsRow
              label="Email"
              description={me?.authenticated ? 'Verified by Supabase Auth.' : 'Local workspace.'}
            >
              <span className="block max-w-full font-mono text-[13px] break-all text-muted">
                {me?.email ?? '—'}
              </span>
            </SettingsRow>
            <SettingsRow
              label="Session"
              description="Signing out returns you to the public page."
            >
              <Button variant="secondary" size="sm" onClick={() => void onSignOut()}>
                Log out
              </Button>
            </SettingsRow>
          </SettingsSection>

          {info && (
            <SettingsSection
              title="Deployment"
              description="Read-only values reported by the API."
            >
              <SettingsRow label="Mode">
                <span className="text-[13px] text-body">
                  {info.demo_mode ? 'Demo (mock data)' : 'Live'}
                </span>
              </SettingsRow>
              <SettingsRow label="Model">
                <span className="block max-w-full font-mono text-[13px] break-all text-body">
                  {info.model}
                </span>
              </SettingsRow>
              <SettingsRow label="Knowledge">
                <span className="text-[13px] text-body">
                  {info.vector_rag_available ? 'Vector search' : 'Keyword search'}
                </span>
              </SettingsRow>
              <SettingsRow label="Version">
                <span className="font-mono text-[13px] text-body">{info.version}</span>
              </SettingsRow>
            </SettingsSection>
          )}
        </>
      )}
    </div>
  );
}
