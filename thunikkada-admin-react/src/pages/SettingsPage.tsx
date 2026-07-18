import { useEffect, useState, type FormEvent } from 'react';
import { getSettings, saveSettings } from '../hooks/useFirestore';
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
  shippingCharge: 99,
  freeShippingAbove: 1499,
  taxRate: 0,
  currency: 'INR',
  maintenanceMode: false,
  announcementBar: '',
};

export function SettingsPage() {
  const [form, setForm] = useState<SiteSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [section, setSection] = useState<'general' | 'shipping' | 'announcement'>('general');

  useEffect(() => {
    void (async () => {
      try {
        const data = await getSettings();
        if (data) {
          setForm({
            ...DEFAULTS,
            ...data,
            socialLinks: { ...DEFAULTS.socialLinks, ...(data.socialLinks as object) },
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

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await saveSettings(form);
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
                <div className="form-field">
                  <label className="form-field__label">Shipping Charge (₹)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={form.shippingCharge}
                    onChange={(e) => set('shippingCharge', Number(e.target.value))}
                    min={0}
                  />
                </div>
                <div className="form-field">
                  <label className="form-field__label">Free Shipping Above (₹)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={form.freeShippingAbove}
                    onChange={(e) => set('freeShippingAbove', Number(e.target.value))}
                    min={0}
                  />
                </div>
                <div className="form-field">
                  <label className="form-field__label">Tax Rate (%)</label>
                  <input
                    type="number"
                    className="form-input"
                    value={form.taxRate}
                    onChange={(e) => set('taxRate', Number(e.target.value))}
                    min={0}
                  />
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
                    placeholder="Free shipping on orders above ₹1499"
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
