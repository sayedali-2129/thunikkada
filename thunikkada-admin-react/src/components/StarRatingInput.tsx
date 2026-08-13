import { useState } from 'react';

interface StarRatingInputProps {
  value: number;
  onChange: (value: number) => void;
  size?: number;
}

export function StarRatingInput({ value, onChange, size = 22 }: StarRatingInputProps) {
  const [hover, setHover] = useState<number | null>(null);
  const active = hover ?? value;

  return (
    <div className="star-picker" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} star${star > 1 ? 's' : ''}`}
          className={`star-picker__star${star <= active ? ' star-picker__star--filled' : ''}`}
          style={{ fontSize: size }}
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(null)}
          onClick={() => onChange(star)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

/** Static (read-only) star display for tables/cards. */
export function StarRatingDisplay({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <div className="star-display" style={{ fontSize: size }} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span
          key={star}
          className={`star-display__star${star <= Math.round(value) ? ' star-display__star--filled' : ''}`}
        >
          ★
        </span>
      ))}
    </div>
  );
}
