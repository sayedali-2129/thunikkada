import { useState, type FormEvent } from 'react';
import {
  useCollection,
  createDoc,
  updateDocument,
  deleteDocument,
} from '../hooks/useFirestore';
import type { Coupon, CouponType } from '../types';

export function CouponsPage() {
  const { data: coupons, loading, refresh } = useCollection<Coupon>('coupons');
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [type, setType] = useState<CouponType>('percentage');
  const [value, setValue] = useState(10);
  const [minSubtotal, setMinSubtotal] = useState(0);
  const [saving, setSaving] = useState(false);

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSaving(true);
    try {
      await createDoc('coupons', {
        code: code.trim().toUpperCase(),
        label: label || code.trim().toUpperCase(),
        type,
        value: Number(value),
        minSubtotal: Number(minSubtotal),
        maxDiscount: type === 'percentage' ? 500 : Number(value),
        maxUses: 100,
        usedCount: 0,
        expiresAt: null,
        isActive: true,
      });
      setCode('');
      setLabel('');
      await refresh();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Coupon) => {
    await updateDocument('coupons', c.id, { isActive: !c.isActive });
    await refresh();
  };

  const onDelete = async (id: string) => {
    if (!confirm('Delete this coupon?')) return;
    await deleteDocument('coupons', id);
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
          <h2 className="page-header__title">Coupons</h2>
          <p className="page-header__subtitle">{coupons.length} discount codes</p>
        </div>
      </div>

      <div className="form-row" style={{ alignItems: 'start' }}>
        <form className="card" style={{ flex: 1 }} onSubmit={(e) => void onCreate(e)}>
          <div className="card__header">
            <h3 className="card__title">New Coupon</h3>
          </div>
          <div className="card__body">
            <div className="form-field">
              <label className="form-field__label">Code</label>
              <input className="form-input" value={code} onChange={(e) => setCode(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-field__label">Label</label>
              <input className="form-input" value={label} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div className="form-row">
              <div className="form-field">
                <label className="form-field__label">Type</label>
                <select className="form-select" value={type} onChange={(e) => setType(e.target.value as CouponType)}>
                  <option value="percentage">Percentage</option>
                  <option value="fixed">Fixed</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-field__label">Value</label>
                <input type="number" className="form-input" value={value} onChange={(e) => setValue(Number(e.target.value))} min={0} />
              </div>
            </div>
            <div className="form-field">
              <label className="form-field__label">Min Subtotal (₹)</label>
              <input type="number" className="form-input" value={minSubtotal} onChange={(e) => setMinSubtotal(Number(e.target.value))} min={0} />
            </div>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Create'}
            </button>
          </div>
        </form>

        <div className="data-table-wrapper" style={{ flex: 2 }}>
          {coupons.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state__title">No coupons</p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th>Uses</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <p className="fw-600">{c.code}</p>
                      <p className="table-product-cell__sku">{c.label}</p>
                    </td>
                    <td>
                      {c.type === 'percentage' ? `${c.value}%` : `₹${c.value}`}
                    </td>
                    <td>
                      {c.usedCount}/{c.maxUses || '∞'}
                    </td>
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
                      <button type="button" className="btn btn--ghost btn--sm text-danger" onClick={() => void onDelete(c.id)}>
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
