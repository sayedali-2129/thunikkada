import { useState, type FormEvent } from 'react';
import {
  useCollection,
  createDoc,
  updateDocument,
  deleteDocument,
} from '../hooks/useFirestore';

type Short = {
  id: string;
  title: string;
  youtubeUrl: string;
  sortOrder: number;
  isActive: boolean;
};

function extractVideoId(url: string): string {
  // Handle: youtube.com/shorts/ID, youtu.be/ID, youtube.com/watch?v=ID, youtube.com/embed/ID
  const patterns = [
    /shorts\/([a-zA-Z0-9_-]+)/,
    /youtu\.be\/([a-zA-Z0-9_-]+)/,
    /[?&]v=([a-zA-Z0-9_-]+)/,
    /embed\/([a-zA-Z0-9_-]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return '';
}

export function ShortsPage() {
  const { data: shorts, loading, refresh } = useCollection<Short>('shorts');
  const [title, setTitle] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setTitle('');
    setYoutubeUrl('');
    setError(null);
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    const url = youtubeUrl.trim();
    if (!url) return;
    
    const videoId = extractVideoId(url);
    if (!videoId) {
      setError('Invalid YouTube URL');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await createDoc('shorts', {
        title: title.trim(),
        youtubeUrl: url,
        sortOrder: shorts.length,
        isActive: true,
      });
      reset();
      await refresh();
    } catch (err) {
      console.error(err);
      setError('Failed to save short');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (s: Short) => {
    await updateDocument('shorts', s.id, { isActive: !s.isActive });
    await refresh();
  };

  const onDelete = async (id: string) => {
    if (!confirm('Delete this short?')) return;
    await deleteDocument('shorts', id);
    await refresh();
  };

  const videoId = extractVideoId(youtubeUrl);

  if (loading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header__left">
          <h2 className="page-header__title">Shorts</h2>
          <p className="page-header__subtitle">
            Manage YouTube Shorts shown on the app
          </p>
        </div>
      </div>

      <div className="form-row" style={{ alignItems: 'start' }}>
        <form className="card" style={{ flex: 1 }} onSubmit={(e) => void onCreate(e)}>
          <div className="card__header">
            <h3 className="card__title">New Short</h3>
          </div>
          <div className="card__body">
            {error && <div className="login-card__error mb-md">{error}</div>}
            <div className="form-field">
              <label className="form-field__label">Title (Optional)</label>
              <input className="form-input" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-field__label">YouTube URL</label>
              <input className="form-input" value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} required placeholder="https://youtube.com/shorts/..." />
            </div>

            {videoId && (
              <div className="form-field">
                <label className="form-field__label">Preview</label>
                <div style={{ width: 180, height: 320, borderRadius: 8, overflow: 'hidden', backgroundColor: '#000' }}>
                  <iframe
                    width="180"
                    height="320"
                    src={`https://www.youtube.com/embed/${videoId}`}
                    title="YouTube video player"
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </div>
            )}

            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Create'}
            </button>
          </div>
        </form>

        <div className="data-table-wrapper" style={{ flex: 2 }}>
          {shorts.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state__title">No shorts</p>
              <p className="empty-state__text">Add a YouTube Short to display in the app.</p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Preview</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shorts.map((s) => {
                  const sVid = extractVideoId(s.youtubeUrl);
                  return (
                    <tr key={s.id}>
                      <td>
                        {sVid ? (
                          <div style={{ width: 45, height: 80, borderRadius: 4, overflow: 'hidden', backgroundColor: '#000' }}>
                            <iframe
                              width="45"
                              height="80"
                              src={`https://www.youtube.com/embed/${sVid}`}
                              title={s.title}
                              frameBorder="0"
                              style={{ pointerEvents: 'none' }}
                            />
                          </div>
                        ) : (
                          <div style={{ width: 45, height: 80, borderRadius: 4, backgroundColor: '#eee', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: '#999' }}>
                            N/A
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="table-product-cell">
                          <div>
                            <p className="table-product-cell__name">{s.title || 'Untitled'}</p>
                            <p className="table-product-cell__sku">{s.youtubeUrl}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`badge ${s.isActive ? 'badge--active' : 'badge--inactive'}`}
                          style={{ border: 'none', cursor: 'pointer' }}
                          onClick={() => void toggleActive(s)}
                        >
                          {s.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td>
                        <button type="button" className="btn btn--ghost btn--sm text-danger" onClick={() => void onDelete(s.id)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
