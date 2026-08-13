import { useEffect, useMemo, useRef, useState } from 'react';
import type { Product } from '../types';

interface ProductComboboxProps {
  products: Product[];
  value: string;
  onSelect: (product: Product) => void;
  placeholder?: string;
}

/** Searchable product picker — falls back gracefully to a plain filtered list. */
export function ProductCombobox({
  products,
  value,
  onSelect,
  placeholder = 'Search products…',
}: ProductComboboxProps) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => setQuery(value), [value]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? products
      : products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.slug?.toLowerCase().includes(q) ||
            p.categoryName?.toLowerCase().includes(q),
        );
    return list.slice(0, 30);
  }, [products, query]);

  return (
    <div className="product-combobox" ref={rootRef}>
      <div className="search-input">
        <span className="search-input__icon">⌕</span>
        <input
          className="search-input__field"
          style={{ minWidth: 0, width: '100%' }}
          placeholder={placeholder}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
        />
      </div>

      {open && (
        <div className="product-combobox__menu">
          {filtered.length === 0 ? (
            <p className="product-combobox__empty">No products found</p>
          ) : (
            filtered.map((p) => (
              <button
                key={p.id}
                type="button"
                className="product-combobox__option"
                onClick={() => {
                  onSelect(p);
                  setQuery(p.name);
                  setOpen(false);
                }}
              >
                <div className="table-thumb">
                  {(() => {
                    const thumb =
                      p.colorVariants?.find((c) => c.isActive !== false)?.images?.[0] ||
                      p.images?.[0];
                    return thumb ? <img src={thumb} alt="" /> : p.name.charAt(0);
                  })()}
                </div>
                <div>
                  <p className="table-product-cell__name">{p.name}</p>
                  <p className="table-product-cell__sku">{p.categoryName || p.slug}</p>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
