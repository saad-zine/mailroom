import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, FileText, RefreshCw, Upload } from 'lucide-react';
import { api, type KbDoc, type SettingsInfo } from '../lib/api';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Menu,
  Modal,
  PageHeader,
  SkeletonRows,
  StatTile,
  StatusDot,
  Toast,
} from '../components/ui';

function addedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function KnowledgeBase() {
  const [docs, setDocs] = useState<KbDoc[]>([]);
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadingName, setUploadingName] = useState<string | null>(null);
  const [reindexing, setReindexing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | null>(null);
  const dragDepth = useRef(0);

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
      const [res, settings] = await Promise.all([api.listKb(), api.settings().catch(() => null)]);
      setDocs(res.docs);
      if (settings) setInfo(settings);
      setError(null);
    } catch {
      setError("Can't reach the server.");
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

  const onFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!/\.(txt|md)$/i.test(file.name)) {
        showToast('Only .txt and .md files can be added.');
        return;
      }
      setUploading(true);
      setUploadingName(file.name);
      try {
        await api.uploadKb(file);
        setDialogOpen(false);
        await load();
        showToast('Added');
      } catch {
        showToast("Couldn't add the document.");
      } finally {
        setUploading(false);
        setUploadingName(null);
        if (fileRef.current) fileRef.current.value = '';
      }
    },
    [load, showToast],
  );

  useEffect(() => {
    const onDragEnter = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
    };
    const onDragLeave = () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.files.length) return;
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      void onFile(event.dataTransfer.files[0]);
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [onFile]);

  const reindex = async () => {
    setReindexing(true);
    try {
      await api.reindexKb();
      await load();
      showToast('Re-indexed');
    } catch {
      showToast("Couldn't re-index.");
    } finally {
      setReindexing(false);
    }
  };

  const remove = async (doc: KbDoc) => {
    if (!window.confirm(`Remove ${doc.name}?`)) return;
    setDeletingId(doc.id);
    try {
      await api.deleteKb(doc.id);
      setDocs((prev) => prev.filter((entry) => entry.id !== doc.id));
      showToast('Removed');
    } catch {
      showToast("Couldn't remove the document.");
    } finally {
      setDeletingId(null);
    }
  };

  const chunks = docs.reduce((sum, doc) => sum + doc.chunks, 0);

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Knowledge"
        description="Documents your drafts can cite. Every source is listed with the reply."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void reindex()}
              loading={reindexing}
            >
              <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
              Re-index
            </Button>
            <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
              Add document
            </Button>
          </>
        }
      />

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <StatTile
          icon={<FileText size={18} strokeWidth={1.5} />}
          label="Documents"
          value={loading ? '—' : docs.length}
          hint="Plain text and Markdown"
        />
        <StatTile
          icon={<BookOpen size={18} strokeWidth={1.5} />}
          label="Chunks"
          value={loading ? '—' : chunks}
          hint="Retrievable passages"
        />
        <StatTile
          icon={<RefreshCw size={18} strokeWidth={1.5} />}
          label="Search"
          value={
            loading
              ? '—'
              : info
                ? info.vector_rag_available
                  ? 'Vector'
                  : 'Keyword'
                : 'Unknown'
          }
          hint={reindexing ? 'Re-indexing…' : 'How drafts retrieve sources'}
        />
      </div>

      <section className="mt-9">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[16px] leading-6 font-medium text-ink">Documents</h2>
            <p className="text-[13px] text-muted">
              {loading ? 'Loading…' : `${docs.length} ${docs.length === 1 ? 'document' : 'documents'}`}
              {reindexing ? ' · Re-indexing…' : ''}
            </p>
          </div>
          <p className="hidden text-[12px] text-faint sm:block">
            Drop a .txt or .md file anywhere to add it.
          </p>
        </div>

        <Card className="mt-3 overflow-hidden">
          {loading ? (
            <SkeletonRows rows={4} />
          ) : error && docs.length === 0 ? (
            <ErrorState onRetry={retry} />
          ) : docs.length === 0 && !uploading ? (
            <EmptyState
              icon={<BookOpen size={20} strokeWidth={1.5} />}
              title="No documents yet."
              body="Add FAQs, policies, or product guides so drafts can cite them."
              action={
                <Button variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>
                  Add document
                </Button>
              }
            />
          ) : (
            <table className="w-full table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-subtle bg-wash/60 text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
                  <th className="px-4 py-2 font-medium">Document</th>
                  <th className="hidden w-[110px] px-4 py-2 font-medium sm:table-cell">Chunks</th>
                  <th className="hidden w-[110px] px-4 py-2 font-medium md:table-cell">Added</th>
                  <th className="w-[120px] px-4 py-2 font-medium">Status</th>
                  <th className="w-[52px] px-2 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {uploadingName && (
                  <tr className="h-12 text-[13px]">
                    <td className="px-4">
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText
                          size={16}
                          strokeWidth={1.5}
                          className="shrink-0 text-faint"
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-ink">{uploadingName}</span>
                      </span>
                    </td>
                    <td className="hidden px-4 text-muted sm:table-cell">—</td>
                    <td className="hidden px-4 text-muted md:table-cell">—</td>
                    <td className="px-4">
                      <span className="flex items-center gap-2 text-[12px] text-muted">
                        <StatusDot tone="warn" />
                        Indexing…
                      </span>
                    </td>
                    <td />
                  </tr>
                )}
                {docs.map((doc) => (
                  <tr key={doc.id} className="h-12 text-[13px]">
                    <td className="px-4">
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText
                          size={16}
                          strokeWidth={1.5}
                          className="shrink-0 text-faint"
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-ink">{doc.name}</span>
                      </span>
                    </td>
                    <td className="hidden px-4 text-muted sm:table-cell">{doc.chunks}</td>
                    <td className="hidden px-4 text-muted md:table-cell">
                      {addedDate(doc.created_at)}
                    </td>
                    <td className="px-4">
                      <span className="flex items-center gap-2 text-[12px] text-muted">
                        <StatusDot tone={deletingId === doc.id ? 'warn' : 'ok'} />
                        {deletingId === doc.id ? 'Removing…' : 'Indexed'}
                      </span>
                    </td>
                    <td className="px-2">
                      <div className="flex justify-end">
                        <Menu
                          label={`Actions for ${doc.name}`}
                          items={[
                            {
                              label: 'Remove',
                              danger: true,
                              onSelect: () => void remove(doc),
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </section>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center border-2 border-dashed border-azure/50 bg-canvas/80">
          <p className="rounded-lg border border-azure-line bg-surface px-4 py-2 text-[14px] font-medium text-ink shadow-pop">
            Drop to add
          </p>
        </div>
      )}

      {dialogOpen && (
        <Modal
          title="Add document"
          description="Plain text (.txt) or Markdown (.md)."
          onClose={() => {
            if (!uploading) setDialogOpen(false);
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            className="hidden"
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex w-full cursor-pointer flex-col items-center rounded-lg border border-dashed border-border-strong bg-wash/40 px-4 py-9 text-center transition-colors duration-150 hover:border-azure/50 hover:bg-azure-soft/50 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
          >
            <Upload size={20} strokeWidth={1.5} className="text-muted" aria-hidden="true" />
            <span className="mt-2 text-[13px] font-medium text-ink">
              {uploading ? `Indexing ${uploadingName ?? 'file'}…` : 'Choose a file'}
            </span>
            <span className="mt-0.5 text-[12px] text-muted">Up to the model's context limit</span>
          </button>
          <p className="mt-3 text-[12px] leading-5 text-muted">
            The document is chunked and stored in your workspace. It never leaves the account.
          </p>
        </Modal>
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}
