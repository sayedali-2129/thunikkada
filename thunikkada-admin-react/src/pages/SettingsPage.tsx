import { useEffect, useState, type FormEvent } from 'react';
import { getSettings, saveSettings } from '../hooks/useFirestore';
import { ImageUploader } from '../components/ImageUploader';
import type { SiteSettings } from '../types';

const DEFAULTS: SiteSettings = {
  siteName: 'Thunikada',
  tagline: 'Premium everyday essentials',
  description: '',
  email: '',
  phone: '',
  whatsappNumber: '',
  address: '',
  socialLinks: {
    instagram: '',
    facebook: '',
    twitter: '',
    youtube: '',
  },
  shippingCharge: 0,
  freeShippingAbove: 0,
  taxRate: 0,
  currency: 'INR',
  maintenanceMode: false,
  announcementBar: '',
  bundleOffers: [],
};

export function SettingsPage() {
  const [form, setForm] = useState<SiteSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [section, setSection] = useState<'general' | 'shipping' | 'announcement' | 'offers'>('general');

  useEffect(() => {
    void (async () => {
      try {
        const data = await getSettings();
        if (data) {
          // Migrate old single-offer format to array
          let offers = Array.isArray(data.bundleOffers) ? data.bundleOffers : [];
          if (
            offers.length === 0 &&
            data.bundleOfferEnabled &&
            data.bundleEligiblePrice &&
            data.bundleCount &&
            data.bundlePrice
          ) {
            offers = [
              {
                enabled: true,
                eligiblePrice: Number(data.bundleEligiblePrice),
                count: Number(data.bundleCount),
                price: Number(data.bundlePrice),
              },
            ];
          }
          setForm({
            ...DEFAULTS,
            ...data,
            socialLinks: { ...DEFAULTS.socialLinks, ...(data.socialLinks as object) },
            bundleOffers: offers,
          } as SiteSettings);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const set = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
  };

  const updateOffer = (index: number, field: string, value: number | boolean | string) => {
    setForm((f) => {
      const offers = [...f.bundleOffers];
      offers[index] = { ...offers[index], [field]: value };
      return { ...f, bundleOffers: offers };
    });
  };

  const addOffer = () => {
    setForm((f) => ({
      ...f,
      bundleOffers: [
        ...f.bundleOffers,
        { enabled: true, eligiblePrice: 0, count: 3, price: 0, image: '', eyebrow: '', title: '', subtitle: '' },
      ],
    }));
  };

  const removeOffer = (index: number) => {
    setForm((f) => ({
      ...f,
      bundleOffers: f.bundleOffers.filter((_, i) => i !== index),
    }));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await saveSettings({
        ...form,
        taxRate: 0,
        shippingCharge: 0,
        freeShippingAbove: 0,
      });
      setMessage('Settings saved');
    } catch (err) {
      console.error(err);
      setMessage('Failed to save settings');
    } finally {
      setSaving(false);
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
          <h2 className="page-header__title">Settings</h2>
          <p className="page-header__subtitle">Shop info, shipping & WhatsApp</p>
        </div>
      </div>

      <div className="settings-grid">
        <nav className="settings-nav card" style={{ padding: 8 }}>
          {(
            [
              ['general', 'General'],
              ['shipping', 'Shipping'],
              ['announcement', 'Announcement'],
              ['offers', 'Bundle Offers'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`settings-nav__item${section === key ? ' settings-nav__item--active' : ''}`}
              onClick={() => setSection(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        <form className="card" onSubmit={(e) => void onSubmit(e)}>
          <div className="card__body">
            {message && <p className="mb-lg text-success">{message}</p>}

            {section === 'general' && (
              <>
                <div className="form-row">
                  <div className="form-field">
                    <label className="form-field__label">Site Name</label>
                    <input className="form-input" value={form.siteName} onChange={(e) => set('siteName', e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-field__label">Tagline</label>
                    <input className="form-input" value={form.tagline} onChange={(e) => set('tagline', e.target.value)} />
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-field__label">Description</label>
                  <textarea className="form-textarea" value={form.description} onChange={(e) => set('description', e.target.value)} />
                </div>
                <div className="form-row">
                  <div className="form-field">
                    <label className="form-field__label">Email</label>
                    <input className="form-input" value={form.email} onChange={(e) => set('email', e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label className="form-field__label">Phone</label>
                    <input className="form-input" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-field__label">WhatsApp Number</label>
                  <input
                    className="form-input"
                    value={form.whatsappNumber}
                    onChange={(e) => set('whatsappNumber', e.target.value)}
                    placeholder="919876543210"
                  />
                  <p className="form-field__hint">Country code + number, no + or spaces</p>
                </div>
                <div className="form-field">
                  <label className="form-field__label">Address</label>
                  <textarea className="form-textarea" value={form.address} onChange={(e) => set('address', e.target.value)} />
                </div>
              </>
            )}

            {section === 'shipping' && (
              <div className="form-row">
                <div className="form-field" style={{ gridColumn: '1 / -1' }}>
                  <label className="form-field__label">Delivery</label>
                  <p className="form-field__hint">
                    Free delivery on all orders. Shipping charges are not applied at checkout.
                  </p>
                </div>
                <div className="form-field">
                  <label className="form-field__label">Tax / GST</label>
                  <p className="form-field__hint" style={{ marginBottom: 8 }}>
                    Product prices are GST-inclusive. Extra tax is not added at checkout.
                  </p>
                  <input type="number" className="form-input" value={0} disabled min={0} />
                </div>
              </div>
            )}

            {section === 'announcement' && (
              <>
                <div className="form-field">
                  <label className="form-field__label">Announcement Bar Text</label>
                  <input
                    className="form-input"
                    value={form.announcementBar}
                    onChange={(e) => set('announcementBar', e.target.value)}
                    placeholder="Free delivery on all orders"
                  />
                </div>
                <label className="toggle">
                  <input
                    type="checkbox"
                    className="toggle__input"
                    checked={form.maintenanceMode}
                    onChange={(e) => set('maintenanceMode', e.target.checked)}
                  />
                  <span className="toggle__slider" />
                  <span className="toggle__label">Maintenance Mode</span>
                </label>
              </>
            )}

            {section === 'offers' && (
              <>
                <p className="form-field__hint" style={{ marginBottom: 16 }}>
                  Create multiple bundle deals. Each offer targets products at a specific price point.
                </p>

                {form.bundleOffers.map((offer, idx) => (
                  <div
                    key={idx}
                    className="card"
                    style={{
                      padding: 16,
                      marginBottom: 16,
                      border: '1px solid var(--clr-border, #e5e7eb)',
                      opacity: offer.enabled ? 1 : 0.6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                      <label className="toggle" style={{ margin: 0 }}>
                        <input
                          type="checkbox"
                          className="toggle__input"
                          checked={offer.enabled}
                          onChange={(e) => updateOffer(idx, 'enabled', e.target.checked)}
                        />
                        <span className="toggle__slider" />
                        <span className="toggle__label" style={{ fontWeight: 600 }}>Offer {idx + 1}</span>
                      </label>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm text-danger"
                        onClick={() => removeOffer(idx)}
                      >
                        Remove
                      </button>
                    </div>

                    <div className="form-field" style={{ marginBottom: 12 }}>
                      <label className="form-field__label">Eligible Product Price (₹)</label>
                      <input
                        type="number"
                        className="form-input"
                        value={offer.eligiblePrice || ''}
                        onChange={(e) => updateOffer(idx, 'eligiblePrice', Number(e.target.value))}
                        placeholder="399"
                        min={0}
                      />
                      <p className="form-field__hint">Products at this exact price qualify</p>
                    </div>

                    <div className="form-row">
                      <div className="form-field">
                        <label className="form-field__label">Items per Bundle</label>
                        <input
                          type="number"
                          className="form-input"
                          value={offer.count || ''}
                          onChange={(e) => updateOffer(idx, 'count', Number(e.target.value))}
                          placeholder="3"
                          min={2}
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-field__label">Bundle Price (₹)</label>
                        <input
                          type="number"
                          className="form-input"
                          value={offer.price || ''}
                          onChange={(e) => updateOffer(idx, 'price', Number(e.target.value))}
                          placeholder="1000"
                          min={0}
                        />
                      </div>
                    </div>

                    {offer.eligiblePrice > 0 && offer.count > 1 && offer.price > 0 && (
                      <div style={{ background: 'var(--clr-success-light, #f0fdf4)', padding: 12, borderRadius: 8, marginTop: 8 }}>
                        <p style={{ fontWeight: 600, fontSize: 14 }}>
                          Buy {offer.count} items @ ₹{offer.eligiblePrice} each for ₹{offer.price}
                        </p>
                        <p style={{ fontSize: 13, marginTop: 4, opacity: 0.7 }}>
                          Save ₹{offer.eligiblePrice * offer.count - offer.price} per bundle
                        </p>
                      </div>
                    )}

                    <div className="form-field" style={{ marginTop: 12 }}>
                      <label className="form-field__label">Banner Eyebrow Tag (Optional)</label>
                      <input
                        type="text"
                        className="form-input"
                        value={offer.eyebrow ?? ''}
                        onChange={(e) => updateOffer(idx, 'eyebrow', e.target.value)}
                        placeholder="e.g. 🎁 BUNDLE DEAL (leave empty to hide)"
                      />
                    </div>

                    <div className="form-field" style={{ marginTop: 12 }}>
                      <label className="form-field__label">Banner Overlay Title (Optional)</label>
                      <input
                        type="text"
                        className="form-input"
                        value={offer.title ?? ''}
                        onChange={(e) => updateOffer(idx, 'title', e.target.value)}
                        placeholder="e.g. 2 FOR ₹999 (leave empty to hide)"
                      />
                    </div>

                    <div className="form-field" style={{ marginTop: 12 }}>
                      <label className="form-field__label">Banner Overlay Subtitle (Optional)</label>
                      <input
                        type="text"
                        className="form-input"
                        value={offer.subtitle ?? ''}
                        onChange={(e) => updateOffer(idx, 'subtitle', e.target.value)}
                        placeholder="e.g. On all ₹599 products (leave empty to hide)"
                      />
                    </div>

                    <div className="form-field" style={{ marginTop: 12 }}>
                      <label className="form-field__label">Banner Image</label>
                      <ImageUploader
                        preset="promo"
                        folder="bundle-offers"
                        images={offer.image ? [offer.image] : []}
                        onChange={(urls) => {
                          setForm((f) => {
                            const offers = [...f.bundleOffers];
                            offers[idx] = { ...offers[idx], image: urls[0] || '' };
                            return { ...f, bundleOffers: offers };
                          });
                        }}
                      />
                      <p className="form-field__hint">Displayed on homepage as a banner</p>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={addOffer}
                  style={{ width: '100%' }}
                >
                  + Add Bundle Offer
                </button>
              </>
            )}

            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save Settings'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
