import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle } from 'lucide-react';

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: {
  breadcrumb?: string;
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#e0e0e0] pb-5 mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-block w-4 h-[2px] bg-[#b7472a] shrink-0" aria-hidden="true" />
            <p className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#505050]">{eyebrow}</p>
          </div>
        )}
        <h1 className="font-display text-[22px] sm:text-2xl font-bold tracking-[-0.03em] text-[#212121] leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-[13px] text-[#505050] mt-1 max-w-3xl leading-relaxed">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 flex-wrap min-w-0 max-w-full sm:shrink-0">{actions}</div>
      )}
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  form,
  disabled = false,
  className = '',
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  form?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type={type}
      form={form}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-[7px] text-xs font-bold rounded-[7px] bg-[#b7472a] text-white hover:bg-[#963820] active:translate-y-[0.5px] transition-[background-color,transform] duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b7472a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7f5f2] ${className}`}
    >
      {children}
    </button>
  );
}

export function AccentButton({
  children,
  onClick,
  type = 'button',
  form,
  disabled = false,
  className = '',
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  form?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type={type}
      form={form}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-[7px] text-xs font-bold rounded-[7px] bg-[#212121] text-white hover:bg-[#35322e] active:translate-y-[0.5px] transition-[background-color,transform] duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b7472a] ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 px-3 py-[7px] text-xs font-semibold rounded-[7px] border border-[#d6d3cf] bg-white text-[#212121] hover:bg-[#eeece9] hover:border-[#b3b1ae] transition-[background-color,border-color] duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b7472a]/30 ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-[6px] text-xs font-semibold rounded-[7px] text-[#505050] hover:text-[#b7472a] hover:bg-[#eeece9] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b7472a]/30 ${className}`}
    >
      {children}
    </button>
  );
}

export function StatusText({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'positive' | 'warning' | 'danger' | 'neutral' | 'info';
}) {
  const colors = {
    positive: 'text-[#2f684e] font-semibold',
    warning: 'text-[#8a6128] font-semibold',
    danger: 'text-[#9a2f2a] font-semibold',
    info: 'text-[#465f6e] font-semibold',
    neutral: 'text-[#505050] font-medium',
  };
  return <span className={`text-xs whitespace-nowrap ${colors[tone]}`}>{label}</span>;
}

export function statusToneForStage(stage: string): 'positive' | 'warning' | 'danger' | 'neutral' | 'info' {
  if (stage === 'Won' || stage === 'Approved' || stage === 'Accepted' || stage === 'Active' || stage === 'Healthy' || stage === 'Completed' || stage === 'Verified') return 'positive';
  if (stage === 'Lost' || stage === 'Rejected' || stage === 'At Risk' || stage === 'Critical' || stage === 'Terminated' || stage === 'Expired' || stage === 'Cancelled') return 'danger';
  if (stage === 'Negotiation' || stage === 'In Review' || stage === 'Internal Review' || stage === 'Revision Requested' || stage === 'Watch' || stage === 'Waiting' || stage === 'High' || stage === 'Needs Update' || stage === 'Conditional Go') return 'warning';
  if (stage === 'Proposal Submitted' || stage === 'Discovery' || stage === 'Solution Design' || stage === 'In Progress' || stage === 'In Delivery' || stage === 'Opportunity' || stage === 'Observed') return 'info';
  return 'neutral';
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="border border-dashed border-[#d4d0cb] rounded-[9px] py-12 px-6 text-center bg-white">
      <h3 className="font-display text-sm font-bold text-[#212121]">{title}</h3>
      <p className="text-xs text-[#505050] mt-1.5 max-w-md mx-auto leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-4">
          <PrimaryButton onClick={onAction}>{actionLabel}</PrimaryButton>
        </div>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#171615]/40 backdrop-blur-[2px] p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxWidth} max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2.5rem)] flex flex-col bg-white border border-[#e0e0e0] rounded-[11px] shadow-[0_22px_54px_rgba(23,22,21,0.22)] overflow-hidden rf-enter`}>
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#e0e0e0] bg-[#faf9f7] shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-bold tracking-[-0.02em] text-[#212121]">{title}</h2>
            {subtitle && <p className="text-xs text-[#505050] mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 -mr-1 rounded-[7px] text-[#505050] hover:text-[#212121] hover:bg-[#eeece9] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 flex-1 min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        {danger && <AlertTriangle className="w-5 h-5 text-[#9a2f2a] shrink-0 mt-0.5" />}
        <p className="text-[13px] text-[#505050] leading-relaxed">{message}</p>
      </div>
      <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-[#e0e0e0]">
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-3.5 py-[7px] text-xs font-bold rounded-[7px] cursor-pointer transition-colors ${
            danger
              ? 'bg-[#9a2f2a] text-white hover:bg-[#7f2521]'
              : 'bg-[#b7472a] text-white hover:bg-[#963820]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-semibold text-[#212121]">
        {label}
        {required && <span className="text-[#9a2f2a] ml-0.5">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-[#6e6c69]">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full px-3 py-2 text-xs bg-[#faf9f7] border border-[#d6d3cf] rounded-[7px] text-[#212121] font-medium placeholder:text-[#6e6c69] placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#b3b1ae] focus:ring-[3px] focus:ring-[#b7472a]/[0.08] transition-[background-color,border-color,box-shadow]';

export const selectCls =
  'w-full px-3 py-2 text-xs bg-[#faf9f7] border border-[#d6d3cf] rounded-[7px] text-[#212121] font-medium focus:outline-none focus:bg-white focus:border-[#b3b1ae] focus:ring-[3px] focus:ring-[#b7472a]/[0.08] transition-[background-color,border-color,box-shadow]';

export const textareaCls =
  'w-full px-3 py-2 text-xs bg-[#faf9f7] border border-[#d6d3cf] rounded-[7px] text-[#212121] font-medium placeholder:text-[#6e6c69] placeholder:font-normal focus:outline-none focus:bg-white focus:border-[#b3b1ae] focus:ring-[3px] focus:ring-[#b7472a]/[0.08] transition-[background-color,border-color,box-shadow] min-h-[84px]';

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f7f5f2] text-[#212121] flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-[#e0e0e0] bg-white rounded-[9px] p-6 shadow-[0_10px_24px_rgba(23,22,21,0.09)]">
            <h1 className="font-display text-lg font-bold mb-2">Application Error</h1>
            <p className="text-xs text-[#505050] mb-4 break-words">{this.state.message}</p>
            <PrimaryButton onClick={() => window.location.reload()}>Reload Workspace</PrimaryButton>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-semibold rounded-[7px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b7472a]/30';
  const sizeCls = size === 'sm' ? 'px-2.5 py-[5px] text-[11.5px]' : 'px-3.5 py-[7px] text-xs';
  const variantCls =
    variant === 'primary'
      ? 'bg-[#b7472a] text-white border border-[#b7472a] hover:bg-[#963820]'
      : variant === 'ghost'
        ? 'bg-transparent text-[#505050] border border-transparent hover:bg-[#eeece9] hover:text-[#b7472a]'
        : 'bg-white text-[#212121] border border-[#e0e0e0] hover:bg-[#eeece9] hover:border-[#b3b1ae]';
  return (
    <button type={type} className={`${base} ${sizeCls} ${variantCls} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Input({
  className = '',
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${inputCls} ${className}`} {...rest} />;
}

export function Select({
  className = '',
  children,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${selectCls} ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({
  className = '',
  ...rest
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${textareaCls} ${className}`} {...rest} />;
}
