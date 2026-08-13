import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  useCollection,
  useDocument,
  createDoc,
  updateDocument,
} from '../hooks/useFirestore';
import { ImageUploader } from '../components/ImageUploader';
import type { Category, ColorVariant, Order, Product } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}
import {
  deriveFromVariants,
  newColorVariant,
  newSizeVariant,
  sanitizeColorVariants,
} from '../lib/variants';
import { startDragAutoScroll, stopDragAutoScroll } from '../lib/dragAutoScroll';

function slugify(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Migrate legacy flat sizes/colors into nested colorVariants. */
function legacyToColorVariants(product: Product): ColorVariant[] {
  if (product.colorVariants?.length) {
    return product.colorVariants.map((c, i) =>
      newColorVariant({
        ...c,
        // Seed first colour with legacy product images if it has none
        images:
          c.images?.length
            ? c.images
            : i === 0
              ? product.images ?? []
              : [],
        sizes: c.sizes?.length ? c.sizes : [newSizeVariant()],
      }),
    );
  }

  const sizeLabels = product.sizes?.length ? product.sizes : ['M'];
  const colorLabels = product.colors?.length ? product.colors : ['Default'];
  const perStock = Math.ceil(
    Math.max(0, product.stock || 0) /
      Math.max(1, sizeLabels.length * colorLabels.length),
  );

  return colorLabels.map((color, i) =>
    newColorVariant({
      color,
      images: i === 0 ? product.images ?? [] : [],
      sizes: sizeLabels.map((size) =>
        newSizeVariant({
          size,
          price: product.price,
          originalPrice: product.originalPrice || product.price,
          stock: perStock,
        }),
      ),
    }),
  );
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Listing / card image = first enabled colour's first image. */
function listingImagesFromVariants(variants: ColorVariant[]): string[] {
  const firstActive = variants.find((c) => c.isActive !== false);
  if (firstActive?.images?.length) return firstActive.images;
  const any = variants.find((c) => c.images?.length);
  return any?.images ?? [];
}

const emptyForm = {
  name: '',
  slug: '',
  description: '',
  categoryId: '',
  categoryName: '',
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
  const { data: allOrders } = useCollection<Order>('orders');

  const [form, setForm] = useState(emptyForm);
  const [colorVariants, setColorVariants] = useState<ColorVariant[]>([
    newColorVariant({ color: 'Black', sizes: [newSizeVariant({ size: 'M' })] }),
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const productOrders = useMemo(() => {
    if (!isEdit || !id) return [];
    return allOrders
      .filter((o) => !o.isDeleted && o.items?.some((item) => item.productId === id))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }, [allOrders, isEdit, id]);

  const productStats = useMemo(() => {
    let unitsSold = 0;
    let totalRevenue = 0;
    for (const o of productOrders) {
      for (const item of o.items ?? []) {
        if (item.productId === id) {
          const qty = Number(item.quantity) || 0;
          unitsSold += qty;
          totalRevenue += (Number(item.price) || 0) * qty;
        }
      }
    }
    return { orderCount: productOrders.length, unitsSold, totalRevenue };
  }, [productOrders, id]);

  useEffect(() => {
    if (existing) {
      setForm({
        name: existing.name,
        slug: existing.slug,
        description: existing.description,
        categoryId: existing.categoryId,
        categoryName: existing.categoryName,
        tags: (existing.tags ?? []).join(', '),
        isFeatured: existing.isFeatured,
        isActive: existing.isActive,
        rating: existing.rating ?? 0,
        reviewCount: existing.reviewCount ?? 0,
      });
      setColorVariants(legacyToColorVariants(existing));
    }
  }, [existing]);

  const setField = <K extends keyof typeof emptyForm>(
    key: K,
    value: (typeof emptyForm)[K],
  ) => {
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

  const updateColor = (index: number, patch: Partial<ColorVariant>) => {
    setColorVariants((list) =>
      list.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    );
  };

  const updateSize = (
    colorIndex: number,
    sizeIndex: number,
    patch: Partial<ColorVariant['sizes'][number]>,
  ) => {
    setColorVariants((list) =>
      list.map((c, i) => {
        if (i !== colorIndex) return c;
        return {
          ...c,
          sizes: c.sizes.map((s, j) => (j === sizeIndex ? { ...s, ...patch } : s)),
        };
      }),
    );
  };

  const addColor = () => {
    setColorVariants((list) => [...list, newColorVariant({ color: '' })]);
  };

  const removeColor = (index: number) => {
    setColorVariants((list) =>
      list.length <= 1 ? list : list.filter((_, i) => i !== index),
    );
  };

  const [colorDragFrom, setColorDragFrom] = useState<number | null>(null);
  const [colorDropOver, setColorDropOver] = useState<number | null>(null);

  const endColorDrag = () => {
    setColorDragFrom(null);
    setColorDropOver(null);
    stopDragAutoScroll();
  };

  const onColorDrop = (to: number) => {
    if (colorDragFrom == null) return;
    setColorVariants((list) => moveItem(list, colorDragFrom, to));
    endColorDrag();
  };

  const addSize = (colorIndex: number) => {
    setColorVariants((list) =>
      list.map((c, i) => {
        if (i !== colorIndex) return c;
        const last = c.sizes[c.sizes.length - 1];
        return {
          ...c,
          sizes: [
            ...c.sizes,
            newSizeVariant({
              size: '',
              price: last?.price ?? 0,
              originalPrice: last?.originalPrice ?? last?.price ?? 0,
              purchasePrice: last?.purchasePrice ?? 0,
              stock: last?.stock ?? 0,
            }),
          ],
        };
      }),
    );
  };

  const removeSize = (colorIndex: number, sizeIndex: number) => {
    setColorVariants((list) =>
      list.map((c, i) => {
        if (i !== colorIndex) return c;
        if (c.sizes.length <= 1) return c;
        return { ...c, sizes: c.sizes.filter((_, j) => j !== sizeIndex) };
      }),
    );
  };

  const derived = deriveFromVariants(colorVariants);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) {
      setError('Name is required');
      return;
    }
    const cleaned = sanitizeColorVariants(colorVariants);
    if (!cleaned.length) {
      setError('Add at least one color with a size, price, and stock');
      return;
    }
    if (!cleaned.some((c) => c.isActive !== false)) {
      setError('Enable at least one color variant');
      return;
    }
    if (!listingImagesFromVariants(cleaned).length) {
      setError('Add at least one image to the first enabled colour');
      return;
    }
    for (const cv of cleaned) {
      for (const s of cv.sizes) {
        if (s.price <= 0) {
          setError(`Set a price for ${cv.color} / ${s.size}`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const aggregates = deriveFromVariants(cleaned);
      const payload = {
        name: form.name.trim(),
        slug: form.slug || slugify(form.name),
        description: form.description,
        price: aggregates.price,
        originalPrice: aggregates.originalPrice,
        categoryId: form.categoryId,
        categoryName: form.categoryName,
        images: listingImagesFromVariants(cleaned),
        stock: aggregates.stock,
        sizes: aggregates.sizes,
        colors: aggregates.colors,
        colorVariants: cleaned,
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
          <h2 className="page-header__title">
            {isEdit ? 'Edit Product' : 'New Product'}
          </h2>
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
            <div className="variant-section__head">
              <div>
                <label className="form-field__label">Color &amp; size variants</label>
                <p className="text-muted text-sm">
                  Drag colours by the handle to reorder. The first enabled
                  colour’s first image is used on product cards. Listing from ₹
                  {derived.price || 0} · active stock {derived.stock}
                </p>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={addColor}
              >
                + Add color
              </button>
            </div>

            <div className="variant-list">
              {colorVariants.map((cv, ci) => (
                <div
                  key={cv.id}
                  className={[
                    'variant-color',
                    cv.isActive === false ? 'variant-color--disabled' : '',
                    colorDragFrom === ci ? 'variant-color--dragging' : '',
                    colorDropOver === ci && colorDragFrom !== ci
                      ? 'variant-color--drop-target'
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onDragOver={(e) => {
                    if (colorDragFrom == null) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (colorDropOver !== ci) setColorDropOver(ci);
                  }}
                  onDragLeave={() => {
                    if (colorDropOver === ci) setColorDropOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    onColorDrop(ci);
                  }}
                >
                  <div className="variant-color__head">
                    {colorVariants.length > 1 && (
                      <button
                        type="button"
                        className="variant-color__handle"
                        aria-label={`Drag to reorder ${cv.color || 'colour'}`}
                        title="Drag to reorder"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(ci));
                          setColorDragFrom(ci);
                          startDragAutoScroll();
                        }}
                        onDragEnd={endColorDrag}
                      >
                        ⠿
                      </button>
                    )}
                    <div className="form-row variant-color__meta">
                      <div className="form-field">
                        <label className="form-field__label">Color name</label>
                        <input
                          className="form-input"
                          value={cv.color}
                          onChange={(e) =>
                            updateColor(ci, { color: e.target.value })
                          }
                          placeholder="Black"
                          required
                        />
                      </div>
                      <div className="form-field form-field--narrow">
                        <label className="form-field__label">Swatch</label>
                        <input
                          type="color"
                          className="form-input form-input--color"
                          value={cv.hex || '#000000'}
                          onChange={(e) =>
                            updateColor(ci, { hex: e.target.value })
                          }
                        />
                      </div>
                      <div className="form-field form-field--narrow">
                        <label className="form-field__label">Enabled</label>
                        <label className="toggle" style={{ marginTop: 6 }}>
                          <input
                            type="checkbox"
                            className="toggle__input"
                            checked={cv.isActive !== false}
                            onChange={(e) =>
                              updateColor(ci, { isActive: e.target.checked })
                            }
                          />
                          <span className="toggle__slider" />
                          <span className="toggle__label text-sm">
                            {cv.isActive !== false ? 'On' : 'Off'}
                          </span>
                        </label>
                      </div>
                    </div>
                    <div className="variant-color__actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm text-danger"
                        onClick={() => removeColor(ci)}
                        disabled={colorVariants.length <= 1}
                      >
                        Remove color
                      </button>
                    </div>
                  </div>

                  <div className="form-field mt-md">
                    <label className="form-field__label">
                      Images for this colour
                      {(() => {
                        const firstEnabled = colorVariants.findIndex(
                          (c) => c.isActive !== false,
                        );
                        return firstEnabled === ci ? ' (card uses 1st image)' : '';
                      })()}
                    </label>
                    <p className="text-muted text-sm" style={{ marginBottom: 8 }}>
                      Drag images by the handle to reorder. First image of the
                      first enabled colour appears on product cards.
                    </p>
                    <ImageUploader
                      preset="product"
                      folder="products"
                      multiple
                      images={cv.images ?? []}
                      thumbAspect="4 / 5"
                      onChange={(urls) => updateColor(ci, { images: urls })}
                    />
                  </div>

                  <div className="variant-sizes">
                    <div className="variant-sizes__labels">
                      <span>Size</span>
                      <span>Price (₹)</span>
                      <span>MRP (₹)</span>
                      <span>Purchase (₹)</span>
                      <span>Stock</span>
                      <span />
                    </div>
                    {cv.sizes.map((sv, si) => (
                      <div key={`${cv.id}-${si}`} className="variant-size-row">
                        <input
                          className="form-input"
                          value={sv.size}
                          onChange={(e) =>
                            updateSize(ci, si, { size: e.target.value })
                          }
                          placeholder="M"
                          required
                        />
                        <input
                          className="form-input"
                          inputMode="decimal"
                          placeholder="Price"
                          value={sv.price ? String(sv.price) : ''}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^\d.]/g, '');
                            updateSize(ci, si, {
                              price: raw === '' ? 0 : Number(raw),
                            });
                          }}
                        />
                        <input
                          className="form-input"
                          inputMode="decimal"
                          placeholder="MRP"
                          value={sv.originalPrice ? String(sv.originalPrice) : ''}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^\d.]/g, '');
                            updateSize(ci, si, {
                              originalPrice: raw === '' ? 0 : Number(raw),
                            });
                          }}
                        />
                        <input
                          className="form-input"
                          inputMode="decimal"
                          placeholder="Purchase"
                          value={sv.purchasePrice ? String(sv.purchasePrice) : ''}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^\d.]/g, '');
                            updateSize(ci, si, {
                              purchasePrice: raw === '' ? 0 : Number(raw),
                            });
                          }}
                        />
                        <input
                          className="form-input"
                          inputMode="decimal"
                          placeholder="Stock"
                          value={sv.stock ? String(sv.stock) : ''}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/\D/g, '');
                            updateSize(ci, si, {
                              stock: raw === '' ? 0 : Number(raw),
                            });
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => removeSize(ci, si)}
                          disabled={cv.sizes.length <= 1}
                          aria-label="Remove size"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => addSize(ci)}
                    >
                      + Add size
                    </button>
                  </div>
                </div>
              ))}
            </div>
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
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => navigate('/products')}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </div>
      </form>

      {isEdit && (
        <div className="card" style={{ marginTop: 24 }}>
          <div className="card__header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h3 className="card__title">📦 Product Orders ({productStats.orderCount})</h3>
              <p className="text-muted text-sm" style={{ marginTop: 4 }}>
                {productStats.unitsSold} units sold · Revenue: <span className="fw-600" style={{ color: 'var(--color-text)' }}>{formatINR(productStats.totalRevenue)}</span>
              </p>
            </div>
          </div>
          <div className="card__body" style={{ padding: 0 }}>
            {productOrders.length === 0 ? (
              <div className="empty-state" style={{ padding: 32 }}>
                <p className="empty-state__title">No orders yet</p>
                <p className="empty-state__text">Orders containing this product will show up here.</p>
              </div>
            ) : (
              <div className="data-table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Variant Purchased</th>
                      <th>Qty</th>
                      <th>Status</th>
                      <th className="text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productOrders.map((o) => {
                      const item = o.items?.find((i) => i.productId === id);
                      const qty = item?.quantity ?? 1;
                      const itemPrice = item?.price ?? 0;
                      return (
                        <tr
                          key={o.id}
                          className="clickable-row"
                          onClick={() => navigate(`/orders/${o.id}`)}
                          style={{ cursor: 'pointer' }}
                        >
                          <td>
                            <Link to={`/orders/${o.id}`} className="fw-600" onClick={(e) => e.stopPropagation()}>
                              {o.orderNumber || o.id}
                            </Link>
                            <p className="table-product-cell__sku">
                              {o.createdAt ? new Date(String(o.createdAt)).toLocaleString('en-IN') : '—'}
                            </p>
                          </td>
                          <td>
                            {o.userId ? (
                              <Link to={`/users/${o.userId}`} className="fw-600" onClick={(e) => e.stopPropagation()}>
                                {o.customer?.name || o.customerName || '—'}
                              </Link>
                            ) : (
                              <p className="fw-600">{o.customer?.name || o.customerName || '—'}</p>
                            )}
                            <p className="table-product-cell__sku">{o.customer?.phone || '—'}</p>
                          </td>
                          <td>
                            <span className="badge" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', textTransform: 'capitalize' }}>
                              {[item?.color, item?.size].filter(Boolean).join(' · ') || 'Default'}
                            </span>
                          </td>
                          <td>{qty}</td>
                          <td>
                            <span className={`badge badge--${o.status}`}>
                              {o.status}
                            </span>
                          </td>
                          <td className="text-right fw-600">
                            {formatINR(itemPrice * qty)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
