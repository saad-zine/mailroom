import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type KbDoc } from '../lib/api';
import {
  Button,
  EmptyState,
  ErrorState,
  Menu,
  Modal,
  PageHeader,
  SkeletonRows,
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
      const res = await api.listKb();
      setDocs(res.docs);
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

  return (
    <div className="min-h-full">
      <div className="mx-auto w-full max-w-[760px] px-4 py-6 lg:px-8 lg:py-8">
        <PageHeader
          title="Knowledge"
          description="Documents Mailroom uses to answer. Every draft cites them."
          actions={
            <>
              <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
                Add document
              </Button>
              <Menu
                label="Knowledge actions"
                items={[{ label: 'Re-index all', onSelect: () => void reindex() }]}
              />
            </>
          }
        />

        {reindexing && <p className="mt-4 text-[12px] text-muted">Re-indexing…</p>}

        <div className="mt-6 border-t border-subtle">
          {loading ? (
            <SkeletonRows />
          ) : error && docs.length === 0 ? (
            <ErrorState onRetry={retry} />
          ) : docs.length === 0 && !uploading ? (
            <EmptyState
              title="No documents yet."
              body="Add FAQs, policies or product guides so drafts can cite them."
              action={
                <Button variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>
                  Add document
                </Button>
              }
            />
          ) : (
            <ul>
              {uploadingName && (
                <li className="flex h-12 items-center gap-3 border-b border-subtle">
                  <span className="min-w-0 flex-1 truncate text-[16px] leading-5 font-medium text-ink">
                    {uploadingName}
                  </span>
                  <span className="flex items-center gap-2 text-[12px] text-muted">
                    <StatusDot tone="warn" />
                    Indexing…
                  </span>
                </li>
              )}
              {docs.map((doc) => (
                <li
                  key={doc.id}
                  className="flex h-12 items-center gap-3 border-b border-subtle"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] leading-5 font-medium text-ink">
                      {doc.name}
                    </span>
                    <span className="block text-[12px] leading-4 text-muted">
                      {doc.chunks} {doc.chunks === 1 ? 'chunk' : 'chunks'} · Added{' '}
                      {addedDate(doc.created_at)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-[12px] text-muted">
                    <StatusDot tone="ok" />
                    Indexed
                  </span>
                  <Menu
                    label={`Actions for ${doc.name}`}
                    items={[
                      {
                        label: 'Remove',
                        onSelect: () => void remove(doc),
                      },
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        {deletingId && <p className="mt-3 text-[12px] text-muted">Removing…</p>}
      </div>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center border-2 border-dashed border-white/40 bg-canvas/80">
          <p className="text-[16px] text-ink">Drop to add</p>
        </div>
      )}

      {dialogOpen && (
        <Modal title="Add document" onClose={() => setDialogOpen(false)}>
          <p className="text-[14px] text-muted">Plain text (.txt) or Markdown (.md).</p>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            className="hidden"
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
          <div className="mt-4">
            <Button
              variant="primary"
              size="sm"
              loading={uploading}
              onClick={() => fileRef.current?.click()}
            >
              Choose file
            </Button>
          </div>
        </Modal>
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}
