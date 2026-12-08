import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Mail, RefreshCw } from 'lucide-react';
import {
  api,
  type ComposioStatus,
  type GmailStatus,
  type Me,
  type SettingsInfo,
} from '../lib/api';
import { Button, ErrorState, PageHeader, Panel, SkeletonRows, StatusDot } from '../components/ui';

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
    <div className="min-h-full">
      <div className="mx-auto w-full max-w-[760px] px-4 py-6 lg:px-8 lg:py-8">
        <PageHeader title="Settings" />

        {loading ? (
          <div className="mt-5">
            <SkeletonRows />
          </div>
        ) : error ? (
          <div className="mt-5">
            <ErrorState onRetry={retry} />
          </div>
        ) : (
          <div className="divide-y divide-subtle border-b border-subtle">
            <Panel
              title="Gmail"
              description="Connect a mailbox so new customer mail lands in Review automatically."
              actions={
                composio?.connected ? (
                  <span className="flex items-center gap-2 text-[12px] text-muted">
                    <StatusDot tone="ok" />
                    Connected
                  </span>
                ) : undefined
              }
            >
              {composio?.available ? (
                <>
                  {composio.connected ? (
                    <>
                      <p className="font-mono text-[14px] break-all text-ink">
                        {composio.email ?? 'Connected account'}
                      </p>
                      <p className="mt-1 text-[12px] text-muted">
                        {composio.watching
                          ? 'Watching for new mail. Each new message becomes a draft for review.'
                          : 'Connected. Inbox watching is not active yet — run Gmail connection again to finish.'}
                      </p>
                      {composio.trigger_error && (
                        <p className="mt-2 text-[12px] text-warn">{composio.trigger_error}</p>
                      )}
                    </>
                  ) : composio.scope_missing ? (
                    <>
                      <p className="flex items-center gap-2 text-[14px] text-ink">
                        <StatusDot tone="warn" />
                        Google signed in, but Gmail access was not granted
                      </p>
                      <p className="mt-1 text-[14px] leading-relaxed text-muted">
                        {composio.email ?? 'The account'} is connected for sign-in only. Google’s
                        consent screen lists each permission with its own checkbox, and all of them
                        start unchecked — the Gmail box has to be ticked or this app cannot read
                        mail. Revoke and connect again.
                      </p>
                    </>
                  ) : (
                    <p className="text-[14px] text-muted">
                      No mailbox connected. Google's consent screen appears once; no password is
                      stored here.
                    </p>
                  )}
                  {notice && <p className="mt-2 text-[14px] text-ink">{notice}</p>}
                  {actionError && (
                    <p role="alert" className="mt-2 text-[14px] text-ink">
                      {actionError}
                    </p>
                  )}
                  <div className="mt-3">
                    {composio.connected ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void disconnectGmail()}
                        loading={busy}
                      >
                        <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
                        Disconnect
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void connectGmail()}
                        loading={busy}
                      >
                        <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
                        {composio.scope_missing ? 'Reconnect Gmail' : 'Connect Gmail'}
                      </Button>
                    )}
                  </div>
                </>
              ) : legacyGmail ? (
                <>
                  <p className="text-[14px] text-muted">
                    {gmail?.connected ? (gmail.email ?? 'Connected') : 'No account connected'}
                  </p>
                  {actionError && <p className="mt-2 text-[14px] text-ink">{actionError}</p>}
                  <div className="mt-3">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void connectLegacyGmail()}
                      loading={busy}
                    >
                      Connect Gmail
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-[14px] text-muted">
                    Gmail is not configured on this deployment. Forward a customer email to your
                    address, or paste it on Review.
                  </p>
                  {info?.inbound_address ? (
                    <>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <p className="font-mono text-[14px] break-all text-ink">
                          {info.inbound_address}
                        </p>
                        <Button
                          variant="ghost"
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
                      </div>
                      <p className="mt-1 text-[12px] text-muted">
                        In Gmail: Settings → Forwarding → Add a forwarding address, confirm it, then
                        forward a message here.
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-[12px] text-muted">
                      Forwarding is not configured on this deployment. Paste works now.
                    </p>
                  )}
                </>
              )}
            </Panel>

            <Panel title="Account">
              {me?.email && (
                <p className="font-mono text-[14px] break-all text-muted">{me.email}</p>
              )}
              <div className="mt-3">
                <Button variant="secondary" size="sm" onClick={() => void onSignOut()}>
                  Log out
                </Button>
              </div>
            </Panel>

            {info && (
              <Panel title="Deployment">
                <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-[12px]">
                  <dt className="text-muted">Mode</dt>
                  <dd className="text-body">{info.demo_mode ? 'Demo (mock data)' : 'Live'}</dd>
                  <dt className="text-muted">Model</dt>
                  <dd className="font-mono break-all text-body">{info.model}</dd>
                  <dt className="text-muted">Knowledge</dt>
                  <dd className="text-body">
                    {info.vector_rag_available ? 'Vector search' : 'Keyword search'}
                  </dd>
                  <dt className="text-muted">Version</dt>
                  <dd className="font-mono text-body">{info.version}</dd>
                </dl>
              </Panel>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
