import { useState, type FormEvent, type DragEvent } from 'react';
import {
  useCollection,
  createDoc,
  updateDocument,
  deleteDocument,
  uploadImage,
} from '../hooks/useFirestore';
import type { Category } from '../types';

function slugify(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const emptyForm = {
  name: '',
  tagline: '',
  image: '',
};

export function CategoriesPage() {
  const { data: categories, loading, refresh } = useCollection<Category>('categories');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError(null);
    setUploadPct(0);
  };

  const startEdit = (c: Category) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      tagline: c.tagline || '',
      image: c.image || '',
    });
    setError(null);
  };

  const handleFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setError(null);
    try {
      const path = `categories/${Date.now()}-${file.name}`;
      const url = await uploadImage(file, path, setUploadPct);
      setForm((f) => ({ ...f, image: url }));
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

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name.trim(),
        slug: slugify(form.name),
        tagline: form.tagline.trim(),
        image: form.image,
      };

      if (editingId) {
        await updateDocument('categories', editingId, payload);
      } else {
        await createDoc('categories', {
          ...payload,
          productCount: 0,
          sortOrder: categories.length,
          isActive: true,
        });
      }
      resetForm();
      await refresh();
    } catch (err) {
      console.error(err);
      setError('Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Category) => {
    await updateDocument('categories', c.id, { isActive: !c.isActive });
    await refresh();
  };

  const onDelete = async (id: string) => {
    if (!confirm('Delete this category?')) return;
    await deleteDocument('categories', id);
    if (editingId === id) resetForm();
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
          <h2 className="page-header__title">Categories</h2>
          <p className="page-header__subtitle">{categories.length} categories</p>
        </div>
      </div>

      <div className="form-row" style={{ alignItems: 'start' }}>
        <form className="card" style={{ flex: 1 }} onSubmit={(e) => void onSubmit(e)}>
          <div className="card__header">
            <h3 className="card__title">{editingId ? 'Edit Category' : 'Add Category'}</h3>
            {editingId && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
          <div className="card__body">
            {error && <div className="login-card__error mb-md">{error}</div>}

            <div className="form-field">
              <label className="form-field__label">Name</label>
              <input
                className="form-input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-field__label">Tagline</label>
              <input
                className="form-input"
                value={form.tagline}
                onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
              />
            </div>

            <div className="form-field">
              <label className="form-field__label">Image</label>
              <div
                className={`image-uploader${dragging ? ' image-uploader--dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => document.getElementById('category-image-input')?.click()}
              >
                <p className="image-uploader__icon">⬆</p>
                <p className="image-uploader__text">Drag & drop an image, or click to browse</p>
                <p className="image-uploader__hint">PNG, JPG up to 5MB</p>
                <input
                  id="category-image-input"
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => void handleFile(e.target.files)}
                />
              </div>
              {uploadPct > 0 && (
                <div className="image-uploader__progress">
                  <div
                    className="image-uploader__progress-bar"
                    style={{ width: `${uploadPct}%` }}
                  />
                </div>
              )}
              {form.image && (
                <div className="image-uploader__preview" style={{ gridTemplateColumns: '120px' }}>
                  <div className="image-uploader__thumb">
                    <img src={form.image} alt="" />
                    <button
                      type="button"
                      className="image-uploader__thumb-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        setForm((f) => ({ ...f, image: '' }));
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Update Category' : 'Create'}
            </button>
          </div>
        </form>

        <div className="data-table-wrapper" style={{ flex: 2 }}>
          {categories.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state__title">No categories yet</p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Slug</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="table-product-cell">
                        <div className="table-thumb">
                          {c.image ? <img src={c.image} alt="" /> : c.name.charAt(0)}
                        </div>
                        <div>
                          <p className="table-product-cell__name">{c.name}</p>
                          <p className="table-product-cell__sku">{c.tagline}</p>
                        </div>
                      </div>
                    </td>
                    <td>{c.slug}</td>
                    <td>
                      <button
                        type="button"
                        className={`badge ${c.isActive ? 'badge--active' : 'badge--inactive'}`}
                        style={{ border: 'none', cursor: 'pointer' }}
                        onClick={() => void toggleActive(c)}
                      >
                        {c.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => startEdit(c)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm text-danger"
                          onClick={() => void onDelete(c.id)}
                        >
                          Delete
                        </button>
                      </div>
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
