import { useMemo, useState, type FormEvent } from 'react';
import {
  useCollection,
  createDoc,
  updateDocument,
  deleteDocument,
} from '../hooks/useFirestore';
import { ImageUploader } from '../components/ImageUploader';
import { ProductCombobox } from '../components/ProductCombobox';
import { StarRatingInput, StarRatingDisplay } from '../components/StarRatingInput';
import type { Product, Review, ReviewSource } from '../types';

function formatDate(value: Date | string | undefined) {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

type SourceFilter = 'all' | ReviewSource;

const emptyForm = {
  productId: '',
  productName: '',
  authorName: '',
  rating: 5,
  title: '',
  comment: '',
  images: [] as string[],
  isApproved: true,
};

export function ReviewsPage() {
  const { data: reviews, loading, refresh } = useCollection<Review>('reviews');
  const { data: products } = useCollection<Product>('products');

  const [source, setSource] = useState<SourceFilter>('all');
  const [productFilter, setProductFilter] = useState('');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const setField = <K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const resetForm = () => {
    setForm(emptyForm);
    setError(null);
  };

  const filtered = useMemo(() => {
    let list = [...reviews].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );
    if (source !== 'all') list = list.filter((r) => (r.source || 'customer') === source);
    if (productFilter) list = list.filter((r) => r.productId === productFilter);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.authorName?.toLowerCase().includes(q) ||
          r.productName?.toLowerCase().includes(q) ||
          r.comment?.toLowerCase().includes(q) ||
          r.title?.toLowerCase().includes(q),
      );
    }
    return list;
  }, [reviews, source, productFilter, search]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: reviews.length };
    for (const r of reviews) {
      const s = r.source || 'customer';
      map[s] = (map[s] ?? 0) + 1;
    }
    return map;
  }, [reviews]);

  const onSelectProduct = (p: Product) => {
    setField('productId', p.id);
    setField('productName', p.name);
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.productId) {
      setError('Choose a product for this review.');
      return;
    }
    if (!form.authorName.trim()) {
      setError('Reviewer name is required.');
      return;
    }
    if (!form.comment.trim()) {
      setError('Review text is required.');
      return;
    }

    setSaving(true);
    try {
      await createDoc<Omit<Review, 'id' | 'createdAt' | 'updatedAt'>>('reviews', {
        productId: form.productId,
        productName: form.productName,
        userId: '',
        authorName: form.authorName.trim(),
        rating: Number(form.rating),
        title: form.title.trim(),
        comment: form.comment.trim(),
        images: form.images,
        source: 'manual',
        isApproved: form.isApproved,
      });
      resetForm();
      setShowForm(false);
      await refresh();
    } catch (err) {
      console.error(err);
      const code = (err as { code?: string })?.code;
      const message = err instanceof Error ? err.message : String(err);
      setError(code ? `Failed to save review: ${code}` : `Failed to save review: ${message}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleApproved = async (r: Review) => {
    await updateDocument('reviews', r.id, { isApproved: !r.isApproved });
    await refresh();
  };

  const onDelete = async (id: string) => {
    if (!confirm('Delete this review?')) return;
    setDeleting(id);
    try {
      await deleteDocument('reviews', id);
      await refresh();
    } finally {
      setDeleting(null);
    }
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
          <h2 className="page-header__title">Reviews</h2>
          <p className="page-header__subtitle">
            {reviews.length} reviews across your catalog
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
          >
            + Add Review
          </button>
        </div>
      </div>

      <div className="filter-tabs mb-md">
        {(['all', 'manual', 'customer'] as SourceFilter[]).map((s) => (
          <button
            key={s}
            type="button"
            className={`filter-tab${source === s ? ' filter-tab--active' : ''}`}
            onClick={() => setSource(s)}
          >
            {s}
            <span className="filter-tab__count">{counts[s] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="data-table-wrapper">
        <div className="data-table-toolbar">
          <div className="data-table-toolbar__left" style={{ flexWrap: 'wrap' }}>
            <div className="search-input">
              <span className="search-input__icon">⌕</span>
              <input
                className="search-input__field"
                placeholder="Search author, product, review…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="form-select"
              style={{ marginBottom: 0, minWidth: 180 }}
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
            >
              <option value="">All products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__title">No reviews found</p>
            <p className="empty-state__text">
              Add a manual review or wait for customers to submit theirs.
            </p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Reviewer</th>
                <th>Rating</th>
                <th>Review</th>
                <th>Source</th>
                <th>Status</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>
                    <p className="table-product-cell__name">{r.productName || '—'}</p>
                  </td>
                  <td>{r.authorName || '—'}</td>
                  <td>
                    <StarRatingDisplay value={r.rating} />
                  </td>
                  <td style={{ maxWidth: 320 }}>
                    {r.title && <p className="fw-600">{r.title}</p>}
                    <p className="text-muted text-sm" style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                    }}>
                      {r.comment}
                    </p>
                    {r.images?.length > 0 && (
                      <div className="review-thumb-row">
                        {r.images.slice(0, 4).map((url, i) => (
                          <img key={i} src={url} alt="" className="review-thumb-row__img" />
                        ))}
                        {r.images.length > 4 && (
                          <span className="text-muted text-sm">+{r.images.length - 4}</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${r.source === 'manual' ? 'badge--admin' : 'badge--customer'}`}>
                      {r.source || 'customer'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`badge ${r.isApproved ? 'badge--active' : 'badge--inactive'}`}
                      style={{ border: 'none', cursor: 'pointer' }}
                      onClick={() => void toggleApproved(r)}
                    >
                      {r.isApproved ? 'Approved' : 'Hidden'}
                    </button>
                  </td>
                  <td>
                    <span className="table-product-cell__sku">{formatDate(r.createdAt)}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm text-danger"
                      disabled={deleting === r.id}
                      onClick={() => void onDelete(r.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <div className="modal-overlay" onMouseDown={() => setShowForm(false)}>
          <div className="modal modal--lg" onMouseDown={(e) => e.stopPropagation()}>
            <form onSubmit={(e) => void onCreate(e)}>
              <div className="modal__header">
                <h3 className="modal__title">Add Review</h3>
                <button
                  type="button"
                  className="modal__close"
                  aria-label="Close"
                  onClick={() => setShowForm(false)}
                >
                  ×
                </button>
              </div>
              <div className="modal__body">
                {error && <div className="login-card__error mb-md">{error}</div>}

                <div className="form-field">
                  <label className="form-field__label">
                    Product <span className="form-field__required">*</span>
                  </label>
                  <ProductCombobox
                    products={products}
                    value={form.productName}
                    onSelect={onSelectProduct}
                  />
                </div>

                <div className="form-row">
                  <div className="form-field">
                    <label className="form-field__label">
                      Reviewer name <span className="form-field__required">*</span>
                    </label>
                    <input
                      className="form-input"
                      value={form.authorName}
                      onChange={(e) => setField('authorName', e.target.value)}
                      placeholder="e.g. Priya S."
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-field__label">Rating</label>
                    <StarRatingInput
                      value={form.rating}
                      onChange={(v) => setField('rating', v)}
                    />
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-field__label">Title (optional)</label>
                  <input
                    className="form-input"
                    value={form.title}
                    onChange={(e) => setField('title', e.target.value)}
                    placeholder="Great fit and quality"
                  />
                </div>

                <div className="form-field">
                  <label className="form-field__label">
                    Review <span className="form-field__required">*</span>
                  </label>
                  <textarea
                    className="form-textarea"
                    value={form.comment}
                    onChange={(e) => setField('comment', e.target.value)}
                    placeholder="What did the customer say about this product?"
                    required
                  />
                </div>

                <div className="form-field">
                  <label className="form-field__label">Photos (optional)</label>
                  <ImageUploader
                    preset="product"
                    folder="reviews"
                    multiple
                    images={form.images}
                    thumbAspect="1 / 1"
                    onChange={(urls) => setField('images', urls)}
                  />
                </div>

                <label className="toggle">
                  <input
                    type="checkbox"
                    className="toggle__input"
                    checked={form.isApproved}
                    onChange={(e) => setField('isApproved', e.target.checked)}
                  />
                  <span className="toggle__slider" />
                  <span className="toggle__label">
                    {form.isApproved ? 'Approved — visible on storefront' : 'Hidden from storefront'}
                  </span>
                </label>
              </div>
              <div className="modal__footer">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Add Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
