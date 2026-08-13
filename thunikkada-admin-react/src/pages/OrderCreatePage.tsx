import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCollection, usePaginatedCollection, createDoc } from '../hooks/useFirestore';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { adjustOrderStock } from '../lib/stockManager';
import type { AppUser, CartItem, Coupon, OrderStatus, Product } from '../types';

function formatINR(n: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

function generateOrderNumber(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `TH-ADM${rand}`;
}

export function OrderCreatePage() {
  const navigate = useNavigate();
  const { data: users, loading: usersLoading } = useCollection<AppUser>('users');
  const {
    data: products,
    loading: productsLoading,
    loadingMore,
    hasMore,
    loadMore,
  } = usePaginatedCollection<Product>('products', 10);
  const { data: coupons } = useCollection<Coupon>('coupons');

  // Customer State
  const [customerType, setCustomerType] = useState<'existing' | 'new'>('existing');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [customerState, setCustomerState] = useState('Kerala');
  const [customerPincode, setCustomerPincode] = useState('');
  const [customerLandmark, setCustomerLandmark] = useState('');

  // Item Picker State
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [itemQty, setItemQty] = useState<number>(1);

  // Product Combobox Search & Lazy Loading State
  const [productSearch, setProductSearch] = useState('');
  const [visibleProductCount, setVisibleProductCount] = useState(10);
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState(false);

  // Close dropdown on click outside
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.product-combobox-wrapper')) {
        setIsProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Line Items List
  const [orderItems, setOrderItems] = useState<CartItem[]>([]);

  // Payment & Status State
  const [manualDiscount, setManualDiscount] = useState<number>(0);
  const [selectedCouponId, setSelectedCouponId] = useState<string>('');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('confirmed');
  const [paymentMethod, setPaymentMethod] = useState<string>('cod');
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'paid'>('pending');
  const [adminNote, setAdminNote] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Handle Existing User Select
  const handleSelectUser = (userId: string) => {
    setSelectedUserId(userId);
    const u = users.find((x) => x.id === userId);
    if (u) {
      setCustomerName(u.displayName || u.name || '');
      setCustomerPhone(u.phoneNumber || u.phone || '');
      setCustomerEmail(u.email || '');
      const addr = u.addresses?.find((a) => a.isDefault) || u.addresses?.[0];
      if (addr) {
        setCustomerAddress(addr.street || addr.address || '');
        setCustomerCity(addr.city || '');
        setCustomerState(addr.state || 'Kerala');
        setCustomerPincode(addr.pincode || '');
        setCustomerLandmark(addr.landmark || '');
      } else {
        setCustomerAddress('');
        setCustomerCity('');
        setCustomerState('Kerala');
        setCustomerPincode('');
        setCustomerLandmark('');
      }
    }
  };

  // Product helper variables
  const selectedProduct = useMemo(() => {
    return products.find((p) => p.id === selectedProductId) || null;
  }, [products, selectedProductId]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q),
    );
  }, [products, productSearch]);

  const visibleProducts = useMemo(() => {
    return filteredProducts.slice(0, visibleProductCount);
  }, [filteredProducts, visibleProductCount]);

  const colorVariants = useMemo(() => {
    return selectedProduct?.colorVariants?.filter((c) => c.isActive !== false) ?? [];
  }, [selectedProduct]);

  const activeColor = selectedColor || colorVariants[0]?.color || '';

  const selectedColorVariant = useMemo(() => {
    if (!colorVariants.length) return null;
    return colorVariants.find((c) => c.color.toLowerCase() === activeColor.toLowerCase()) || colorVariants[0];
  }, [colorVariants, activeColor]);

  const sizeOptions = useMemo(() => {
    return selectedColorVariant?.sizes ?? [];
  }, [selectedColorVariant]);

  const activeSize = selectedSize || sizeOptions[0]?.size || '';

  const selectedSizeVariant = useMemo(() => {
    if (!sizeOptions.length) return null;
    return sizeOptions.find((s) => s.size.toLowerCase() === activeSize.toLowerCase()) || sizeOptions[0];
  }, [sizeOptions, activeSize]);

  // Add Item to Order
  const handleAddItem = () => {
    if (!selectedProduct) return;
    const color = selectedColorVariant?.color || activeColor || 'Default';
    const size = selectedSizeVariant?.size || activeSize || 'Free';
    const price = selectedSizeVariant?.price || selectedProduct.price || 0;
    const thumb = selectedColorVariant?.images?.[0] || selectedProduct.images?.[0] || '';
    const cartItemId = `${selectedProduct.id}::${color}::${size}`;

    const existingIndex = orderItems.findIndex(
      (i) => i.id === cartItemId || (i.productId === selectedProduct.id && i.color === color && i.size === size),
    );

    if (existingIndex > -1) {
      const updated = [...orderItems];
      updated[existingIndex].quantity += itemQty;
      setOrderItems(updated);
    } else {
      const newItem: CartItem = {
        id: cartItemId,
        productId: selectedProduct.id,
        name: selectedProduct.name,
        image: thumb,
        color,
        size,
        price,
        quantity: itemQty,
      };
      setOrderItems([...orderItems, newItem]);
    }

    setItemQty(1);
  };

  const handleRemoveItem = (index: number) => {
    setOrderItems(orderItems.filter((_, i) => i !== index));
  };

  const handleUpdateQty = (index: number, newQty: number) => {
    if (newQty < 1) return;
    const updated = [...orderItems];
    updated[index].quantity = newQty;
    setOrderItems(updated);
  };

  // Pricing calculations
  const subtotal = useMemo(() => {
    return orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [orderItems]);

  const selectedCoupon = useMemo(() => {
    return coupons.find((c) => c.id === selectedCouponId) || null;
  }, [coupons, selectedCouponId]);

  const computedDiscount = useMemo(() => {
    if (manualDiscount > 0) return Math.min(manualDiscount, subtotal);
    if (!selectedCoupon) return 0;
    if (subtotal < (selectedCoupon.minSubtotal || 0)) return 0;
    if (selectedCoupon.type === 'percentage' || (selectedCoupon.type as string) === 'percent') {
      return Math.min(Math.round((subtotal * selectedCoupon.value) / 100), subtotal);
    }
    return Math.min(selectedCoupon.value, subtotal);
  }, [manualDiscount, selectedCoupon, subtotal]);

  const grandTotal = Math.max(0, subtotal - computedDiscount);

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      setErrorMsg('Please enter customer name');
      return;
    }
    if (!customerPhone.trim()) {
      setErrorMsg('Please enter customer phone number');
      return;
    }
    if (!customerAddress.trim() || !customerCity.trim() || !customerPincode.trim()) {
      setErrorMsg('Please enter complete delivery address, city, and pincode');
      return;
    }
    if (orderItems.length === 0) {
      setErrorMsg('Please add at least one product to the order');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const orderNumber = generateOrderNumber();
      const orderData = {
        orderNumber,
        userId: customerType === 'existing' ? selectedUserId : '',
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customer: {
          name: customerName.trim(),
          email: customerEmail.trim(),
          phone: customerPhone.trim(),
          address: customerAddress.trim(),
          city: customerCity.trim(),
          state: customerState.trim() || 'Kerala',
          pincode: customerPincode.trim(),
          landmark: customerLandmark.trim(),
        },
        items: orderItems,
        priceSummary: {
          subtotal,
          discount: computedDiscount,
          couponCode: selectedCoupon?.code || '',
          couponDiscount: computedDiscount,
          shipping: 0,
          tax: 0,
          total: grandTotal,
        },
        status: orderStatus,
        paymentMethod,
        paymentStatus,
        trackingNumber: '',
        trackingUrl: '',
        notes: adminNote.trim()
          ? [{ id: String(Date.now()), text: adminNote.trim(), author: 'Admin', createdAt: new Date().toISOString() }]
          : [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const docId = await createDoc('orders', orderData, orderNumber);

      // Deduct stock if order confirmed/processing/shipped/delivered
      if (orderStatus !== 'cancelled' && orderStatus !== 'pending') {
        await adjustOrderStock({ id: docId, ...orderData } as any, 'deduct');
      }

      // Update customer stats if existing user
      if (customerType === 'existing' && selectedUserId) {
        const userRef = doc(db, 'users', selectedUserId);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const uData = userSnap.data();
          await updateDoc(userRef, {
            orderCount: Number(uData.orderCount ?? 0) + 1,
            totalSpent: Number(uData.totalSpent ?? 0) + grandTotal,
            lastConfirmedOrderId: docId,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      navigate(`/orders/${docId}`);
    } catch (err: any) {
      console.error('Failed to create order:', err);
      setErrorMsg(err.message || 'Failed to create order');
      setSubmitting(false);
    }
  };

  if (usersLoading || productsLoading) {
    return (
      <div className="spinner-container">
        <div className="spinner" />
        <p className="spinner-label">Loading catalog &amp; users…</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header__left">
          <h2 className="page-header__title">Create New Order</h2>
          <p className="page-header__subtitle">Manually create an order for existing or new customers</p>
        </div>
        <div className="page-header__actions">
          <button type="button" className="btn btn--ghost" onClick={() => navigate('/orders')}>
            Cancel
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="alert alert--danger mb-md" style={{ background: '#fee2e2', color: '#b91c1c', padding: 12, borderRadius: 8 }}>
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="grid-2-col" style={{ gap: '1.5rem', alignItems: 'start' }}>
          {/* Left Column: Customer Details & Items */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Card 1: Customer Selection */}
            <div className="card" style={{ padding: 20 }}>
              <h3 className="card__title mb-md" style={{ fontSize: 16, fontWeight: 700 }}>
                1. Customer Details
              </h3>

              {/* Customer Type Segmented Toggle */}
              <div className="filter-tabs mb-md" style={{ display: 'inline-flex' }}>
                <button
                  type="button"
                  className={`filter-tab${customerType === 'existing' ? ' filter-tab--active' : ''}`}
                  onClick={() => setCustomerType('existing')}
                >
                  👥 Existing User
                </button>
                <button
                  type="button"
                  className={`filter-tab${customerType === 'new' ? ' filter-tab--active' : ''}`}
                  onClick={() => {
                    setCustomerType('new');
                    setSelectedUserId('');
                    setCustomerName('');
                    setCustomerPhone('');
                    setCustomerEmail('');
                    setCustomerAddress('');
                    setCustomerCity('');
                    setCustomerState('Kerala');
                    setCustomerPincode('');
                    setCustomerLandmark('');
                  }}
                >
                  ➕ New User
                </button>
              </div>

              {customerType === 'existing' && (
                <div className="form-field mb-md">
                  <label className="form-field__label">Select Registered User *</label>
                  <select
                    className="form-select"
                    value={selectedUserId}
                    onChange={(e) => handleSelectUser(e.target.value)}
                  >
                    <option value="">-- Choose User --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.displayName || u.name || 'Unnamed User'} ({u.phoneNumber || u.phone || u.email || u.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-row">
                <div className="form-field">
                  <label className="form-field__label">Customer Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Full Name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-field__label">Phone Number *</label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="9876543210"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-field mb-md">
                <label className="form-field__label">Email Address (Optional)</label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="customer@example.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </div>

              <div className="form-field mb-md">
                <label className="form-field__label">Street Address *</label>
                <textarea
                  className="form-input"
                  rows={2}
                  placeholder="House name, street, locality"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label className="form-field__label">City / Town *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Kochi"
                    value={customerCity}
                    onChange={(e) => setCustomerCity(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-field__label">State *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Kerala"
                    value={customerState}
                    onChange={(e) => setCustomerState(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-field__label">Pincode *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="682001"
                    value={customerPincode}
                    onChange={(e) => setCustomerPincode(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Card 2: Add Products */}
            <div className="card" style={{ padding: 20 }}>
              <h3 className="card__title mb-md" style={{ fontSize: 16, fontWeight: 700 }}>
                2. Order Products
              </h3>

              {/* Product Selector with Image, Search & Lazy Loading 10 items */}
              <div className="form-field mb-md product-combobox-wrapper" style={{ position: 'relative' }}>
                <label className="form-field__label">Select Product *</label>

                {selectedProduct ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div className="table-thumb" style={{ width: 44, height: 44, borderRadius: 6, flexShrink: 0 }}>
                        {selectedProduct.images?.[0] ? (
                          <img
                            src={selectedProduct.images[0]}
                            alt=""
                            style={{ objectFit: 'cover', width: '100%', height: '100%', borderRadius: 6 }}
                          />
                        ) : (
                          selectedProduct.name.charAt(0)
                        )}
                      </div>
                      <div>
                        <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: 'var(--color-text)' }}>
                          {selectedProduct.name}
                        </p>
                        <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {selectedProduct.categoryName || 'Catalog Item'} · {formatINR(selectedProduct.price)} · Stock: {selectedProduct.stock ?? 0}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setSelectedProductId('');
                        setSelectedColor('');
                        setSelectedSize('');
                        setIsProductDropdownOpen(true);
                      }}
                    >
                      Change Product 🔄
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="search-input">
                      <span className="search-input__icon">⌕</span>
                      <input
                        type="text"
                        className="search-input__field"
                        placeholder="Search product by name or category..."
                        value={productSearch}
                        onFocus={() => setIsProductDropdownOpen(true)}
                        onChange={(e) => {
                          setProductSearch(e.target.value);
                          setVisibleProductCount(10);
                          setIsProductDropdownOpen(true);
                        }}
                      />
                    </div>

                    {isProductDropdownOpen && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          right: 0,
                          zIndex: 100,
                          background: '#ffffff',
                          border: '1px solid var(--color-border)',
                          borderRadius: 8,
                          boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
                          marginTop: 4,
                          maxHeight: 380,
                          overflowY: 'auto',
                        }}
                      >
                        {visibleProducts.length === 0 ? (
                          <div style={{ padding: 16, textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 14 }}>
                            No products found matching "{productSearch}"
                          </div>
                        ) : (
                          <div>
                            {visibleProducts.map((p) => {
                              const thumb = p.colorVariants?.find((c) => c.isActive !== false)?.images?.[0] || p.images?.[0];
                              return (
                                <div
                                  key={p.id}
                                  onClick={() => {
                                    setSelectedProductId(p.id);
                                    setSelectedColor('');
                                    setSelectedSize('');
                                    setIsProductDropdownOpen(false);
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '10px 14px',
                                    borderBottom: '1px solid #f1f5f9',
                                    cursor: 'pointer',
                                    transition: 'background 0.15s ease',
                                  }}
                                  onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                                  onMouseLeave={(e) => (e.currentTarget.style.background = '#ffffff')}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <div className="table-thumb" style={{ width: 40, height: 40, borderRadius: 6, flexShrink: 0 }}>
                                      {thumb ? (
                                        <img
                                          src={thumb}
                                          alt=""
                                          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }}
                                        />
                                      ) : (
                                        p.name.charAt(0)
                                      )}
                                    </div>
                                    <div>
                                      <p style={{ margin: 0, fontWeight: 600, fontSize: 13, color: 'var(--color-text)' }}>
                                        {p.name}
                                      </p>
                                      <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                                        {p.categoryName || 'Catalog'} · Stock: {p.stock ?? 0}
                                      </span>
                                    </div>
                                  </div>
                                  <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
                                    <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-primary)' }}>
                                      {formatINR(p.price)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}

                            {(hasMore || filteredProducts.length > visibleProducts.length) && (
                              <div style={{ padding: 10, textAlign: 'center', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--sm"
                                  style={{ width: '100%', fontWeight: 600 }}
                                  disabled={loadingMore}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (visibleProductCount < filteredProducts.length) {
                                      setVisibleProductCount((prev) => prev + 10);
                                    } else if (hasMore) {
                                      void loadMore();
                                      setVisibleProductCount((prev) => prev + 10);
                                    }
                                  }}
                                >
                                  {loadingMore
                                    ? '⏳ Fetching 10 items from Firebase...'
                                    : `⬇ Load 10 More Products (Showing ${visibleProducts.length} of ${products.length}${hasMore ? '+' : ''})`}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {selectedProduct && (
                <div style={{ background: '#f8fafc', padding: 14, borderRadius: 8, marginBottom: 16, border: '1px solid #e2e8f0' }}>
                  <div className="form-row" style={{ alignItems: 'flex-end' }}>
                    {colorVariants.length > 0 && (
                      <div className="form-field">
                        <label className="form-field__label">Color Variant</label>
                        <select
                          className="form-select"
                          value={activeColor}
                          onChange={(e) => {
                            setSelectedColor(e.target.value);
                            setSelectedSize('');
                          }}
                        >
                          {colorVariants.map((c) => (
                            <option key={c.color} value={c.color}>
                              {c.color}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {sizeOptions.length > 0 && (
                      <div className="form-field">
                        <label className="form-field__label">Size &amp; Stock</label>
                        <select
                          className="form-select"
                          value={activeSize}
                          onChange={(e) => setSelectedSize(e.target.value)}
                        >
                          {sizeOptions.map((s) => (
                            <option key={s.size} value={s.size}>
                              Size {s.size} (Stock: {s.stock ?? 0}) — {formatINR(s.price || selectedProduct.price)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="form-field" style={{ maxWidth: 100 }}>
                      <label className="form-field__label">Qty</label>
                      <input
                        type="number"
                        className="form-input"
                        min={1}
                        value={itemQty}
                        onChange={(e) => setItemQty(Math.max(1, Number(e.target.value)))}
                      />
                    </div>

                    <div>
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={handleAddItem}
                      >
                        + Add Item
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Added Line Items Table */}
              {orderItems.length === 0 ? (
                <div className="empty-state" style={{ padding: '24px 16px' }}>
                  <p className="empty-state__title" style={{ fontSize: 14 }}>No products added yet</p>
                  <p className="empty-state__text" style={{ fontSize: 13 }}>Select a product from the dropdown above to add to this order.</p>
                </div>
              ) : (
                <div className="data-table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Variant</th>
                        <th>Price</th>
                        <th>Qty</th>
                        <th className="text-right">Subtotal</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {orderItems.map((item, idx) => (
                        <tr key={idx}>
                          <td>
                            <div className="table-product-cell">
                              <div className="table-thumb">
                                {item.image ? <img src={item.image} alt="" /> : item.name.charAt(0)}
                              </div>
                              <span className="fw-600">{item.name}</span>
                            </div>
                          </td>
                          <td>
                            <span className="badge" style={{ background: '#f1f5f9', border: '1px solid #cbd5e1' }}>
                              {[item.color, item.size].filter(Boolean).join(' · ') || 'Default'}
                            </span>
                          </td>
                          <td>{formatINR(item.price)}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                style={{ padding: '2px 8px' }}
                                onClick={() => handleUpdateQty(idx, item.quantity - 1)}
                              >
                                -
                              </button>
                              <span className="fw-600">{item.quantity}</span>
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                style={{ padding: '2px 8px' }}
                                onClick={() => handleUpdateQty(idx, item.quantity + 1)}
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="text-right fw-600">
                            {formatINR(item.price * item.quantity)}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm text-danger"
                              onClick={() => handleRemoveItem(idx)}
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Summary, Payment & Status */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div className="card" style={{ padding: 20 }}>
              <h3 className="card__title mb-md" style={{ fontSize: 16, fontWeight: 700 }}>
                3. Order &amp; Payment Options
              </h3>

              <div className="form-field mb-md">
                <label className="form-field__label">Order Status</label>
                <select
                  className="form-select"
                  value={orderStatus}
                  onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                >
                  <option value="confirmed">Confirmed (Reserve Stock)</option>
                  <option value="pending">Pending</option>
                  <option value="processing">Processing</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                </select>
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label className="form-field__label">Payment Method</label>
                  <select
                    className="form-select"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="cod">Cash on Delivery (COD)</option>
                    <option value="whatsapp">WhatsApp Order</option>
                    <option value="upi">UPI / GPay / PhonePe</option>
                    <option value="cash">Direct Cash</option>
                    <option value="online">Online Payment</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-field__label">Payment Status</label>
                  <select
                    className="form-select"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as 'pending' | 'paid')}
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
              </div>

              <div className="form-field mb-md">
                <label className="form-field__label">Apply Coupon (Optional)</label>
                <select
                  className="form-select"
                  value={selectedCouponId}
                  onChange={(e) => {
                    setSelectedCouponId(e.target.value);
                    setManualDiscount(0);
                  }}
                >
                  <option value="">-- No Coupon --</option>
                  {coupons.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — ({c.type === 'percent' ? `${c.value}% off` : `₹${c.value} off`})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field mb-md">
                <label className="form-field__label">Or Manual Discount (₹)</label>
                <input
                  type="number"
                  className="form-input"
                  placeholder="0"
                  min={0}
                  value={manualDiscount || ''}
                  onChange={(e) => {
                    setManualDiscount(Number(e.target.value) || 0);
                    setSelectedCouponId('');
                  }}
                />
              </div>

              <div className="form-field mb-md">
                <label className="form-field__label">Admin Note (Optional)</label>
                <textarea
                  className="form-input"
                  rows={2}
                  placeholder="Internal note for this order..."
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                />
              </div>

              {/* Order Calculations Summary */}
              <div style={{ background: '#f8fafc', padding: 16, borderRadius: 10, border: '1px solid #e2e8f0', marginTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 14 }}>
                  <span className="text-muted">Subtotal ({orderItems.reduce((s, i) => s + i.quantity, 0)} items):</span>
                  <span className="fw-600">{formatINR(subtotal)}</span>
                </div>

                {computedDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 14, color: '#b45309' }}>
                    <span>Discount:</span>
                    <span className="fw-600">- {formatINR(computedDiscount)}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: 14 }}>
                  <span className="text-muted">Shipping:</span>
                  <span className="fw-600 text-success">FREE</span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '2px solid #cbd5e1',
                    paddingTop: 12,
                    fontSize: 16,
                  }}
                >
                  <span className="fw-700">Grand Total:</span>
                  <span className="fw-700" style={{ fontSize: 20, color: 'var(--color-primary)' }}>
                    {formatINR(grandTotal)}
                  </span>
                </div>
              </div>

              <div className="mt-md">
                <button
                  type="submit"
                  className="btn btn--primary"
                  style={{ width: '100%', padding: '12px', fontSize: 15, fontWeight: 700 }}
                  disabled={submitting || orderItems.length === 0}
                >
                  {submitting ? 'Creating Order...' : '🛍 Place Order'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
