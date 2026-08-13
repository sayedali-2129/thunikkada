import { useLayoutEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCollection, deleteDocument, updateDocument } from '../hooks/useFirestore';
import { exportProductsToExcel } from '../lib/excelExport';
import type { Product, Category } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function ProductsPage() {
  const navigate = useNavigate();
  const { data: products, loading: productsLoading, refresh } = useCollection<Product>('products');
  const { data: categories, loading: categoriesLoading } = useCollection<Category>('categories');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [deleting, setDeleting] = useState<string | null>(null);

  const loading = productsLoading || categoriesLoading;

  // Restore scroll position after products data finishes loading
  useLayoutEffect(() => {
    if (!loading) {
      const savedPos = sessionStorage.getItem('products_scroll_pos');
      if (savedPos) {
        window.scrollTo({ top: Number(savedPos), behavior: 'instant' });
      }
    }
  }, [loading]);

  const openEditProduct = (id: string) => {
    sessionStorage.setItem('products_scroll_pos', String(window.scrollY));
    navigate(`/products/${id}`);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = [...products];

    // Filter by Category if selected
    if (selectedCategory !== 'all') {
      list = list.filter(
        (p) =>
          p.categoryId === selectedCategory ||
          p.categoryName?.toLowerCase() === selectedCategory.toLowerCase() ||
          (p as any).category?.toLowerCase() === selectedCategory.toLowerCase(),
      );
    }

    // Filter by Search Query
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.slug?.toLowerCase().includes(q) ||
          p.categoryName?.toLowerCase().includes(q),
      );
    }

    // Newest first
    list.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime(),
    );
    return list;
  }, [products, search, selectedCategory]);

  const categoryLabel = useMemo(() => {
    if (selectedCategory === 'all') return 'All Categories';
    const cat = categories.find(
      (c) => c.id === selectedCategory || c.name === selectedCategory,
    );
    return cat ? cat.name : selectedCategory;
  }, [selectedCategory, categories]);

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this product?')) return;
    setDeleting(id);
    try {
      await deleteDocument('products', id);
      await refresh();
    } finally {
      setDeleting(null);
    }
  };

  const toggleActive = async (p: Product) => {
    await updateDocument('products', p.id, { isActive: !p.isActive });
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
          <h2 className="page-header__title">Products</h2>
          <p className="page-header__subtitle">{products.length} products in catalog</p>
        </div>
        <div className="page-header__actions" style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={filtered.length === 0}
            onClick={() => exportProductsToExcel(filtered, categoryLabel)}
          >
            📊 Export Excel (.xlsx)
          </button>
          <Link to="/products/new" className="btn btn--primary">
            + New Product
          </Link>
        </div>
      </div>

      <div className="data-table-wrapper">
        <div className="data-table-toolbar" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div className="search-input" style={{ flex: 1 }}>
            <span className="search-input__icon">⌕</span>
            <input
              className="search-input__field"
              placeholder="Search products…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ minWidth: 200 }}>
            <select
              className="form-input"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by Category"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state__title">No products found</p>
            <p className="empty-state__text">Create your first product to get started.</p>
            <Link to="/products/new" className="btn btn--primary">
              Add Product
            </Link>
          </div>
        ) : (
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr
                    key={p.id}
                    className="clickable-row"
                    onClick={() => openEditProduct(p.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div className="table-product-cell">
                        <div className="table-thumb">
                          {(() => {
                            const thumb =
                              p.colorVariants?.find((c) => c.isActive !== false)
                                ?.images?.[0] || p.images?.[0];
                            return thumb ? (
                              <img src={thumb} alt="" />
                            ) : (
                              p.name.charAt(0)
                            );
                          })()}
                        </div>
                        <div>
                          <p className="table-product-cell__name">{p.name}</p>
                          <p className="table-product-cell__sku">{p.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td>{p.categoryName || '—'}</td>
                    <td>{formatINR(p.price)}</td>
                    <td className={p.stock <= 5 ? 'text-danger' : ''}>{p.stock}</td>
                    <td>
                      <button
                        type="button"
                        className={`badge ${p.isActive ? 'badge--active' : 'badge--inactive'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleActive(p);
                        }}
                        style={{ cursor: 'pointer', border: 'none' }}
                      >
                        {p.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditProduct(p.id);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm text-danger"
                          disabled={deleting === p.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(p.id);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
