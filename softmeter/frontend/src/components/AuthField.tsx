'use client';
import { useState } from 'react';

interface Props {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  minLength?: number;
  required?: boolean;
  autoFocus?: boolean;
  right?: React.ReactNode;
}

export default function AuthField({
  label,
  name,
  type = 'text',
  placeholder,
  autoComplete,
  minLength,
  required = true,
  autoFocus,
  right,
}: Props) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label
          htmlFor={name}
          className="block text-xs font-bold uppercase tracking-wider text-brand-on-surface"
          style={{ letterSpacing: '0.05em' }}
        >
          {label}
        </label>
        {right}
      </div>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={isPassword && show ? 'text' : type}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          placeholder={placeholder}
          className={`h-12 w-full rounded-xl border border-brand-outline-variant bg-brand-surface-container-high px-4 text-base text-brand-on-surface transition-all placeholder:text-brand-on-surface-variant/60 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/10 ${isPassword ? 'pr-12' : ''}`}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-brand-on-surface-variant hover:text-brand-primary"
            onClick={() => setShow((v) => !v)}
          >
            {show ? 'HIDE' : 'SHOW'}
          </button>
        )}
      </div>
    </div>
  );
}
