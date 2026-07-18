import { useState, type FormEvent, type DragEvent } from 'react';
import {
  useCollection,
  createDoc,
  updateDocument,
  deleteDocument,
  uploadImage,
} from '../hooks/useFirestore';
import type { Banner, BannerPosition } from '../types';

const PRESET_BG = [
  '#1a1a2e',
  '#ff4d2d',
  '#0f766e',
  '#1d4ed8',
  '#7c3aed',
  '#b45309',
  '#111827',
  '#be123c',
];

export function BannersPage() {
  const { data: banners, loading, refresh } = useCollection<Banner>('banners');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [link, setLink] = useState('/products');
  const [position, setPosition] = useState<BannerPosition>('hero');
  const [image, setImage] = useState('');
  const [bgColor, setBgColor] = useState('#1a1a2e');
  const [textColor, setTextColor] = useState('#ffffff');
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setTitle('');
    setSubtitle('');
    setLink('/products');
    setPosition('hero');
    setImage('');
    setBgColor('#1a1a2e');
    setTextColor('#ffffff');
    setError(null);
  };

  const handleFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setError(null);
    try {
      const url = await uploadImage(file, `banners/${Date.now()}-${file.name}`, setUploadPct);
      setImage(url);
    } catch (err) {
      console.error(err);
      setError('Image upload failed. Check Firebase Storage rules.');
    } finally {
      setUploadPct(0);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files);
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await createDoc('banners', {
        title: title.trim(),
        subtitle,
        image,
        link: link || '/products',
        position,
        bgColor,
        textColor,
        startDate: null,
        endDate: null,
        sortOrder: banners.length,
        isActive: true,
      });
      reset();
      await refresh();
    } catch (err) {
      console.error(err);
      setError('Failed to save banner');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (b: Banner) => {
    await updateDocument('banners', b.id, { isActive: !b.isActive });
    await refresh();
  };

  const onDelete = async (id: string) => {
    if (!confirm('Delete this banner?')) return;
    await deleteDocument('banners', id);
    await refresh();
  };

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
          <h2 className="page-header__title">Banners</h2>
          <p className="page-header__subtitle">
            Hero = homepage top · Promo = mid-page tiles · Announcement = top marquee
          </p>
        </div>
      </div>

      <div className="form-row" style={{ alignItems: 'start' }}>
        <form className="card" style={{ flex: 1 }} onSubmit={(e) => void onCreate(e)}>
          <div className="card__header">
            <h3 className="card__title">New Banner</h3>
          </div>
          <div className="card__body">
            {error && <div className="login-card__error mb-md">{error}</div>}
            <div className="form-field">
              <label className="form-field__label">Title</label>
              <input className="form-input" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-field__label">Subtitle</label>
              <input className="form-input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-field__label">Link</label>
              <input className="form-input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="/products" />
            </div>
            <div className="form-field">
              <label className="form-field__label">Position</label>
              <select className="form-select" value={position} onChange={(e) => setPosition(e.target.value as BannerPosition)}>
                <option value="hero">Hero (homepage top)</option>
                <option value="promo">Promo (mid-page tiles)</option>
                <option value="announcement">Announcement (top bar)</option>
              </select>
            </div>

            {(position === 'promo' || position === 'hero') && (
              <div className="form-field">
                <label className="form-field__label">Card colors</label>
                <div className="form-row">
                  <div>
                    <p className="form-field__hint mb-sm">Background</p>
                    <div className="flex items-center gap-sm">
                      <input
                        type="color"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        aria-label="Background color"
                        style={{
                          width: 44,
                          height: 36,
                          padding: 0,
                          border: '1px solid var(--color-border)',
                          borderRadius: 8,
                          cursor: 'pointer',
                          background: 'transparent',
                        }}
                      />
                      <input
                        className="form-input"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        placeholder="#1a1a2e"
                        style={{ maxWidth: 120 }}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="form-field__hint mb-sm">Text</p>
                    <div className="flex items-center gap-sm">
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        aria-label="Text color"
                        style={{
                          width: 44,
                          height: 36,
                          padding: 0,
                          border: '1px solid var(--color-border)',
                          borderRadius: 8,
                          cursor: 'pointer',
                          background: 'transparent',
                        }}
                      />
                      <input
                        className="form-input"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        placeholder="#ffffff"
                        style={{ maxWidth: 120 }}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex gap-xs mt-sm" style={{ flexWrap: 'wrap' }}>
                  {PRESET_BG.map((c) => (
                    <button
                      key={c}
                      type="button"
                      title={c}
                      onClick={() => setBgColor(c)}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: c,
                        border: bgColor === c ? '2px solid var(--color-accent)' : '1px solid rgba(0,0,0,0.15)',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                  ))}
                </div>
                <div
                  className="mt-md"
                  style={{
                    borderRadius: 12,
                    padding: '16px 18px',
                    background: bgColor,
                    color: textColor,
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <p style={{ fontSize: 12, opacity: 0.8, margin: 0 }}>Preview</p>
                  <p style={{ fontWeight: 700, fontSize: 16, margin: '4px 0 0' }}>
                    {title || 'Promo title'}
                  </p>
                  <p style={{ fontSize: 13, opacity: 0.85, margin: '2px 0 0' }}>
                    {subtitle || 'Subtitle text'}
                  </p>
                </div>
              </div>
            )}

            <div className="form-field">
              <label className="form-field__label">Image</label>
              <p className="form-field__hint" style={{ marginBottom: 8 }}>
                {position === 'hero' &&
                  'Recommended: 1600 × 900 px (16:9) or 1200 × 1500 px (portrait). JPG/WebP, under 500 KB.'}
                {position === 'promo' &&
                  'Recommended: 1200 × 600 px (2:1). JPG/WebP, under 400 KB.'}
                {position === 'announcement' &&
                  'Optional for announcement (text is used in the top bar). If uploading: 1600 × 200 px.'}
              </p>
              <div
                className={`image-uploader${dragging ? ' image-uploader--dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => document.getElementById('banner-image-input')?.click()}
              >
                <p className="image-uploader__icon">⬆</p>
                <p className="image-uploader__text">Drag & drop or click to upload</p>
                <p className="image-uploader__hint">
                  {position === 'hero'
                    ? 'Ideal 1600×900 (landscape) or 1200×1500 (portrait)'
                    : position === 'promo'
                      ? 'Ideal 1200×600'
                      : 'Ideal 1600×200 (optional)'}
                </p>
                <input
                  id="banner-image-input"
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => void handleFile(e.target.files)}
                />
              </div>
              {uploadPct > 0 && (
                <div className="image-uploader__progress">
                  <div className="image-uploader__progress-bar" style={{ width: `${uploadPct}%` }} />
                </div>
              )}
              {image && (
                <div className="image-uploader__preview" style={{ gridTemplateColumns: '120px' }}>
                  <div className="image-uploader__thumb">
                    <img src={image} alt="" />
                    <button
                      type="button"
                      className="image-uploader__thumb-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        setImage('');
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Create'}
            </button>
          </div>
        </form>

        <div className="data-table-wrapper" style={{ flex: 2 }}>
          {banners.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state__title">No banners</p>
              <p className="empty-state__text">Create a hero or promo banner to show on the homepage.</p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Banner</th>
                  <th>Position</th>
                  <th>Color</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {banners.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <div className="table-product-cell">
                        <div className="table-thumb">
                          {b.image ? <img src={b.image} alt="" /> : b.title.charAt(0)}
                        </div>
                        <div>
                          <p className="table-product-cell__name">{b.title}</p>
                          <p className="table-product-cell__sku">{b.subtitle || b.link}</p>
                        </div>
                      </div>
                    </td>
                    <td>{b.position}</td>
                    <td>
                      <span
                        title={b.bgColor || '#1a1a2e'}
                        style={{
                          display: 'inline-block',
                          width: 22,
                          height: 22,
                          borderRadius: 6,
                          background: b.bgColor || '#1a1a2e',
                          border: '1px solid rgba(0,0,0,0.12)',
                          verticalAlign: 'middle',
                        }}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`badge ${b.isActive ? 'badge--active' : 'badge--inactive'}`}
                        style={{ border: 'none', cursor: 'pointer' }}
                        onClick={() => void toggleActive(b)}
                      >
                        {b.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td>
                      <button type="button" className="btn btn--ghost btn--sm text-danger" onClick={() => void onDelete(b.id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
