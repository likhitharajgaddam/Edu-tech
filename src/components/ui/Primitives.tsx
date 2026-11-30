import React, { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';

export const CodePathLogo: React.FC<{ collapsed?: boolean; light?: boolean }> = ({
  collapsed = false,
  light = false,
}) => (
  <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
    <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="8 7 3 12 8 17" />
        <polyline points="16 7 21 12 16 17" />
        <line x1="14" y1="5" x2="10" y2="19" />
      </svg>
    </span>
    {!collapsed && (
      <span
        className={`font-display text-base font-bold tracking-tight ${
          light ? 'text-white' : 'text-slate-900 dark:text-white'
        }`}
      >
        CodePath
      </span>
    )}
  </span>
);

type ButtonVariant = 'primary' | 'indigo' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLS: Record<ButtonVariant, string> = {
  primary:
    'bg-blue-600 text-white hover:bg-blue-700 border border-blue-600 shadow-xs',
  indigo:
    'bg-indigo-600 text-white hover:bg-indigo-700 border border-indigo-600 shadow-xs',
  secondary:
    'bg-white dark:bg-[#0D1322] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70',
  ghost:
    'bg-transparent text-slate-600 dark:text-slate-300 border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70',
  danger:
    'bg-rose-600 text-white hover:bg-rose-700 border border-rose-600',
};

const SIZE_CLS: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2 text-xs rounded-lg',
  lg: 'px-5 py-2.5 text-sm rounded-xl',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}) => (
  <button
    className={`inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/70 ${VARIANT_CLS[variant]} ${SIZE_CLS[size]} ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export const SurfaceCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
}> = ({ children, className = '', interactive = false }) => (
  <div className={`${interactive ? 'cp-card-interactive' : 'cp-card'} ${className}`}>{children}</div>
);

export const ProgressBar: React.FC<{
  value: number;
  className?: string;
  barClassName?: string;
}> = ({ value, className = '', barClassName = '' }) => {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={`h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ease-out ${
          barClassName || 'bg-gradient-to-r from-indigo-600 to-blue-500'
        }`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};

export const ProgressRing: React.FC<{
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  tone?: 'blue' | 'emerald' | 'rose' | 'indigo';
}> = ({ value, size = 104, strokeWidth = 8, label, tone = 'blue' }) => {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    tone === 'emerald'
      ? '#059669'
      : tone === 'rose'
      ? '#E11D48'
      : tone === 'indigo'
      ? '#4F46E5'
      : '#2563EB';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
        <span className="font-display text-lg font-bold text-slate-900 dark:text-white leading-none">
          {Math.round(clamped)}%
        </span>
        {label && <span className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">{label}</span>}
      </div>
    </div>
  );
};

export const CodeBlock: React.FC<{
  title?: string;
  language: string;
  code: string;
}> = ({ title, language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0B1120] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-800/90 bg-[#0F172A] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-semibold text-slate-200 truncate">{title || 'Code Example'}</span>
          <span className="text-[11px] font-mono text-slate-400 shrink-0">{language}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition-colors shrink-0"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-4 text-[12.5px] font-mono text-slate-100 overflow-x-auto leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 cp-page-enter">
      <div className="w-full max-w-md cp-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-24' }) => (
  <div className={`cp-card animate-pulse ${className}`} />
);
