import { useEffect, useState } from 'react';
import { api, type GmailStatus, type Me, type SettingsInfo } from '../lib/api';
import { formatDateTime } from '../lib/utils';
import { Button, ErrorState, PageHeader, SkeletonRows } from '../components/ui';

export function Settings({ onSignOut }: { onSignOut: () => void | Promise<void> }) {
  // Gmail API is a self-host/personal mode in the v1 roadmap, behind a flag.
  // Public workspaces use paste/forward intake. Only show the OAuth control
  // when the deployment actually has a Google client, so no one clicks a
  // button that can only return 503.
  const gmailAvailable = Boolean(import.meta.env.VITE_GMAIL_OAUTH);
  const [gmail, setGmail] = useState<GmailStatus | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gmailNotice] = useState<string | null>(() => {
    const result = new URLSearchParams(window.location.search).get('gmail');
    if (result === 'connected') return 'Gmail connected.';
    if (result === 'error') return "Couldn't connect Gmail. Try again.";
    return null;
  });

  const load = () => {
    const requests: [Promise<GmailStatus>, Promise<Me>, Promise<SettingsInfo>] = [
      gmailAvailable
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
    ];
    Promise.all(requests)
      .then(([gmailStatus, profile, settingsInfo]) => {
        setGmail(gmailStatus);
        setMe(profile);
        setInfo(settingsInfo);
        setError(null);
      })
      .catch(() => setError("Can't reach the server."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const retry = () => {
    setLoading(true);
    setError(null);
    load();
  };

  const connectGmail = async () => {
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

  const disconnectGmail = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api.gmailDisconnect();
      setGmail(await api.gmailStatus());
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Can't disconnect Gmail. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full">
      <div className="max-w-[720px] px-4 py-6 lg:px-6 lg:py-8">
        <PageHeader title="Settings" />

        {loading ? (
          <div className="mt-6 border-t border-border">
            <SkeletonRows />
          </div>
        ) : error ? (
          <div className="mt-6 border-t border-border">
            <ErrorState onRetry={retry} />
          </div>
        ) : (
          <div className="mt-6 divide-y divide-border border-t border-border">
            <section className="py-6">
              <h2 className="text-[16px] font-medium text-ink">Email</h2>
              {gmailAvailable ? (
                <>
                  <p className="mt-1 text-[14px] text-muted">
                    {gmail?.connected ? (gmail.email ?? 'Connected') : 'No account connected'}
                  </p>
                  {gmail?.connected && gmail.last_sync_at && (
                    <p className="mt-1 text-[12px] text-muted">
                      Last synced {formatDateTime(gmail.last_sync_at)}
                    </p>
                  )}
                  {gmailNotice && <p className="mt-2 text-[14px] text-muted">{gmailNotice}</p>}
                  {actionError && <p className="mt-2 text-[14px] text-ink">{actionError}</p>}
                  <div className="mt-3">
                    {gmail?.connected ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void disconnectGmail()}
                        loading={busy}
                      >
                        Disconnect
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void connectGmail()}
                        loading={busy}
                      >
                        Connect Gmail
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-1 text-[14px] text-muted">
                    Forward a customer email to your address, or paste it on Review.
                  </p>
                  {info?.inbound_address ? (
                    <>
                      <p className="mt-2 font-mono text-[14px] break-all text-ink">
                        {info.inbound_address}
                      </p>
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
            </section>

            <section className="py-6">
              <h2 className="text-[16px] font-medium text-ink">Account</h2>
              {me?.email && <p className="mt-1 text-[14px] text-muted">{me.email}</p>}
              <div className="mt-3">
                <Button variant="secondary" size="sm" onClick={() => void onSignOut()}>
                  Log out
                </Button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
