import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCollection, deleteDocument, updateDocument } from '../hooks/useFirestore';
import type { Product } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function ProductsPage() {
  const { data: products, loading, refresh } = useCollection<Product>('products');
  const [search, setSearch] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.categoryName?.toLowerCase().includes(q),
    );
  }, [products, search]);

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
        <div className="page-header__actions">
          <Link to="/products/new" className="btn btn--primary">
            + New Product
          </Link>
        </div>
      </div>

      <div className="data-table-wrapper">
        <div className="data-table-toolbar">
          <div className="search-input">
            <span className="search-input__icon">⌕</span>
            <input
              className="search-input__field"
              placeholder="Search products…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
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
                <tr key={p.id}>
                  <td>
                    <div className="table-product-cell">
                      <div className="table-thumb">
                        {p.images?.[0] ? <img src={p.images[0]} alt="" /> : p.name.charAt(0)}
                      </div>
                      <div>
                        <p className="table-product-cell__name">{p.name}</p>
                        <p className="table-product-cell__sku">{p.sku}</p>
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
                      onClick={() => void toggleActive(p)}
                      style={{ cursor: 'pointer', border: 'none' }}
                    >
                      {p.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td>
                    <div className="actions-cell">
                      <Link to={`/products/${p.id}`} className="btn btn--ghost btn--sm">
                        Edit
                      </Link>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm text-danger"
                        disabled={deleting === p.id}
                        onClick={() => void handleDelete(p.id)}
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
  );
}
