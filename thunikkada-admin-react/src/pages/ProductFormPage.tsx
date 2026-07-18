import { useEffect, useState, type FormEvent, type DragEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  useCollection,
  useDocument,
  createDoc,
  updateDocument,
  uploadImage,
} from '../hooks/useFirestore';
import type { Category, Product } from '../types';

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
  slug: '',
  description: '',
  price: 0,
  originalPrice: 0,
  categoryId: '',
  categoryName: '',
  images: [] as string[],
  stock: 0,
  sku: '',
  sizes: '' as string,
  colors: '' as string,
  tags: '' as string,
  isFeatured: false,
  isActive: true,
  rating: 0,
  reviewCount: 0,
};

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id) && id !== 'new';
  const navigate = useNavigate();
  const { data: existing, loading: docLoading } = useDocument<Product>(
    'products',
    isEdit ? id : undefined,
  );
  const { data: categories } = useCollection<Category>('categories');

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (existing) {
      setForm({
        name: existing.name,
        slug: existing.slug,
        description: existing.description,
        price: existing.price,
        originalPrice: existing.originalPrice,
        categoryId: existing.categoryId,
        categoryName: existing.categoryName,
        images: existing.images ?? [],
        stock: existing.stock,
        sku: existing.sku,
        sizes: (existing.sizes ?? []).join(', '),
        colors: (existing.colors ?? []).join(', '),
        tags: (existing.tags ?? []).join(', '),
        isFeatured: existing.isFeatured,
        isActive: existing.isActive,
        rating: existing.rating ?? 0,
        reviewCount: existing.reviewCount ?? 0,
      });
    }
  }, [existing]);

  const setField = <K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) => {
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'name' && !isEdit) {
        next.slug = slugify(String(value));
      }
      return next;
    });
  };

  const onCategoryChange = (categoryId: string) => {
    const cat = categories.find((c) => c.id === categoryId);
    setForm((f) => ({
      ...f,
      categoryId,
      categoryName: cat?.name ?? '',
    }));
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const path = `products/${Date.now()}-${file.name}`;
      try {
        const url = await uploadImage(file, path, setUploadPct);
        setForm((f) => ({ ...f, images: [...f.images, url] }));
      } catch (err) {
        console.error(err);
        setError('Image upload failed');
      } finally {
        setUploadPct(0);
      }
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const removeImage = (url: string) => {
    setForm((f) => ({ ...f, images: f.images.filter((i) => i !== url) }));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) {
      setError('Name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug || slugify(form.name),
        description: form.description,
        price: Number(form.price),
        originalPrice: Number(form.originalPrice),
        categoryId: form.categoryId,
        categoryName: form.categoryName,
        images: form.images,
        stock: Number(form.stock),
        sku: form.sku,
        sizes: form.sizes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        colors: form.colors
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        tags: form.tags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isFeatured: form.isFeatured,
        isActive: form.isActive,
        rating: Number(form.rating),
        reviewCount: Number(form.reviewCount),
      };

      if (isEdit && id) {
        await updateDocument('products', id, payload);
      } else {
        await createDoc('products', payload);
      }
      navigate('/products');
    } catch (err) {
      console.error(err);
      setError('Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  if (isEdit && docLoading) {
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
          <h2 className="page-header__title">{isEdit ? 'Edit Product' : 'New Product'}</h2>
        </div>
      </div>

      <form className="card" onSubmit={(e) => void onSubmit(e)}>
        <div className="card__body">
          {error && <div className="login-card__error mb-lg">{error}</div>}

          <div className="form-row">
            <div className="form-field">
              <label className="form-field__label">
                Name <span className="form-field__required">*</span>
              </label>
              <input
                className="form-input"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-field__label">Slug</label>
              <input
                className="form-input"
                value={form.slug}
                onChange={(e) => setField('slug', e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-field__label">Description</label>
            <textarea
              className="form-textarea"
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
            />
          </div>

          <div className="form-row">
            <div className="form-field">
              <label className="form-field__label">Price (₹)</label>
              <input
                type="number"
                className="form-input"
                value={form.price}
                onChange={(e) => setField('price', Number(e.target.value))}
                min={0}
              />
            </div>
            <div className="form-field">
              <label className="form-field__label">Original Price (₹)</label>
              <input
                type="number"
                className="form-input"
                value={form.originalPrice}
                onChange={(e) => setField('originalPrice', Number(e.target.value))}
                min={0}
              />
            </div>
            <div className="form-field">
              <label className="form-field__label">Stock</label>
              <input
                type="number"
                className="form-input"
                value={form.stock}
                onChange={(e) => setField('stock', Number(e.target.value))}
                min={0}
              />
            </div>
            <div className="form-field">
              <label className="form-field__label">SKU</label>
              <input
                className="form-input"
                value={form.sku}
                onChange={(e) => setField('sku', e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label className="form-field__label">Category</label>
              <select
                className="form-select"
                value={form.categoryId}
                onChange={(e) => onCategoryChange(e.target.value)}
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-field__label">Sizes (comma-separated)</label>
              <input
                className="form-input"
                value={form.sizes}
                onChange={(e) => setField('sizes', e.target.value)}
                placeholder="S, M, L, XL"
              />
            </div>
            <div className="form-field">
              <label className="form-field__label">Colors (comma-separated)</label>
              <input
                className="form-input"
                value={form.colors}
                onChange={(e) => setField('colors', e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="form-field__label">Tags (comma-separated)</label>
              <input
                className="form-input"
                value={form.tags}
                onChange={(e) => setField('tags', e.target.value)}
                placeholder="new, bestseller"
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-field__label">Images</label>
            <div
              className={`image-uploader${dragging ? ' image-uploader--dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => document.getElementById('product-image-input')?.click()}
            >
              <p className="image-uploader__icon">⬆</p>
              <p className="image-uploader__text">Drag & drop images, or click to browse</p>
              <p className="image-uploader__hint">PNG, JPG up to 5MB</p>
              <input
                id="product-image-input"
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </div>
            {uploadPct > 0 && (
              <div className="image-uploader__progress">
                <div className="image-uploader__progress-bar" style={{ width: `${uploadPct}%` }} />
              </div>
            )}
            {form.images.length > 0 && (
              <div className="image-uploader__preview">
                {form.images.map((url) => (
                  <div key={url} className="image-uploader__thumb">
                    <img src={url} alt="" />
                    <button
                      type="button"
                      className="image-uploader__thumb-remove"
                      onClick={() => removeImage(url)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form-row">
            <label className="toggle">
              <input
                type="checkbox"
                className="toggle__input"
                checked={form.isFeatured}
                onChange={(e) => setField('isFeatured', e.target.checked)}
              />
              <span className="toggle__slider" />
              <span className="toggle__label">Featured</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                className="toggle__input"
                checked={form.isActive}
                onChange={(e) => setField('isActive', e.target.checked)}
              />
              <span className="toggle__slider" />
              <span className="toggle__label">Active</span>
            </label>
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn--secondary" onClick={() => navigate('/products')}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
