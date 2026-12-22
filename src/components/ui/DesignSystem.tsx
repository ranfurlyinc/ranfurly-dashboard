import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Minus,
  Search,
  X,
} from 'lucide-react';
import type { PeriodDelta, TimelineEvent } from '../../lib/crm-logic';
import { formatShortDate } from '../../lib/crm-logic';
import { Modal, PrimaryButton, SecondaryButton, AccentButton, StatusText, inputCls } from './Primitives';

/**
 * Official RanFurly Systems wordmark logo extracted directly from https://www.ranfurly.us/
 * Uses original unmodified transparent PNGs:
 * - light surface: /brand/ranfurly-logo-light.png (dark forest green wordmark)
 * - dark surface: /brand/ranfurly-logo-dark.png (white wordmark)
 */
export function RanFurlyLogo({
  variant = 'light',
  height = 24,
  className = '',
}: {
  variant?: 'light' | 'dark';
  height?: number;
  className?: string;
}) {
  const src = variant === 'dark' ? '/brand/ranfurly-logo-dark.png' : '/brand/ranfurly-logo-light.png';
  return (
    <img
      src={src}
      alt="ranfurly"
      style={{ height: `${height}px`, width: 'auto' }}
      className={`block object-contain select-none shrink-0 ${className}`}
      draggable={false}
    />
  );
}

/**
 * Compatibility export using official RanFurly logo mark
 */
export function BrandMark({ size = 24, variant = 'light' }: { size?: number; variant?: 'light' | 'dark' }) {
  return <RanFurlyLogo variant={variant} height={Math.max(18, Math.round(size * 0.85))} />;
}

export function Breadcrumbs({
  items,
}: {
  items: { label: string; onClick?: () => void }[];
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && <ChevronRight className="w-3 h-3 text-[#88a98e] shrink-0" />}
            {item.onClick && !isLast ? (
              <button
                type="button"
                onClick={item.onClick}
                className="text-[#53615a] hover:text-[#174c3b] font-medium transition-colors truncate cursor-pointer"
              >
                {item.label}
              </button>
            ) : (
              <span className={isLast ? 'text-[#15231f] font-semibold truncate' : 'text-[#68766e] truncate'}>
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

const AVATAR_TONES = [
  'bg-[#edf4e8] text-[#174c3b] border-[#dbe8d6]',
  'bg-[#edf3f5] text-[#466b74] border-[#d2dfe3]',
  'bg-[#f8f4e9] text-[#806c42] border-[#e7dfc9]',
  'bg-[#f3f1f7] text-[#5e4c73] border-[#dfd9e8]',
  'bg-[#eef3ed] text-[#344b39] border-[#c9d8c7]',
];

export function UserAvatar({
  initials,
  name,
  size = 'sm',
}: {
  initials: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const safeInitials = typeof initials === 'string' && initials.trim() ? initials.trim() : 'RF';
  const hashSource = typeof name === 'string' && name.trim() ? name.trim() : safeInitials;
  const hash = hashSource
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
  const dims =
    size === 'xs'
      ? 'w-5 h-5 text-[10px]'
      : size === 'md'
        ? 'w-8 h-8 text-xs'
        : 'w-6 h-6 text-[10px]';
  return (
    <span
      title={typeof name === 'string' ? name : undefined}
      className={`inline-flex items-center justify-center rounded-[7px] border font-bold shrink-0 select-none ${dims} ${tone}`}
    >
      {safeInitials.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'positive' | 'warning' | 'danger' | 'info' | 'neutral';
}) {
  const map = {
    positive: 'text-[#174c3b] font-semibold',
    warning: 'text-[#806c42] font-semibold',
    danger: 'text-[#9a3c35] font-semibold',
    info: 'text-[#466b74] font-semibold',
    neutral: 'text-[#53615a] font-medium',
  };
  return (
    <span className={`inline-flex items-center text-[11px] whitespace-nowrap ${map[tone]}`}>
      {label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const tone =
    priority === 'Critical' || priority === 'High'
      ? 'danger'
      : priority === 'Medium'
        ? 'warning'
        : 'neutral';
  return <StatusBadge label={priority} tone={tone} />;
}

export function MetricCard({
  label,
  value,
  context,
  delta,
  progressPct,
  onClick,
}: {
  label: string;
  value: string;
  context: string;
  delta?: PeriodDelta;
  progressPct?: number;
  onClick?: () => void;
}) {
  const hasRealDelta = delta && delta.percentChange !== null;
  const content = (
    <div className="flex flex-col h-full justify-between text-left">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.03em] sm:tracking-[0.06em] text-[#526158] leading-snug">
          {label}
        </span>
        {hasRealDelta ? (
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums shrink-0 ${
              delta.direction === 'up'
                ? 'text-[#174c3b]'
                : delta.direction === 'down'
                  ? 'text-[#9a3c35]'
                  : 'text-[#53615a]'
            }`}
          >
            {delta.direction === 'up' ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : delta.direction === 'down' ? (
              <ArrowDownRight className="w-3 h-3" />
            ) : (
              <Minus className="w-3 h-3" />
            )}
            {delta.percentChange! > 0 ? `+${delta.percentChange}%` : `${delta.percentChange}%`}
          </span>
        ) : null}
      </div>

      <p className="font-display text-[24px] sm:text-[26px] font-bold text-[#15231f] mt-2.5 tracking-[-0.03em] leading-none tabular-nums">
        {value}
      </p>

      <div className="mt-3 space-y-1.5">
        {typeof progressPct === 'number' && (
          <div className="h-[3px] w-full bg-[#e4ebe4] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#174c3b] rounded-full transition-[width] duration-300"
              style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
            />
          </div>
        )}
        <p className="text-[11px] font-medium text-[#68766e] truncate tabular-nums">{context}</p>
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full h-full p-4 sm:p-[18px] bg-white hover:bg-[#f8fbf7] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#174c3b]/40"
      >
        {content}
      </button>
    );
  }
  return <div className="p-4 sm:p-[18px] h-full bg-white">{content}</div>;
}

export function ChartContainer({
  title,
  subtitle,
  actionLabel,
  onAction,
  legend,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  legend?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`border border-[#dce5dc] border-t-2 border-t-[#c9d8c7] rounded-[9px] bg-white flex flex-col hover:border-[#adc39f] transition-colors duration-150 ${className}`}>
      <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-[13.5px] font-bold text-[#15231f] tracking-[-0.01em]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] font-medium text-[#68766e] mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#174c3b] hover:text-[#52733f] transition-colors shrink-0 cursor-pointer"
          >
            <span>{actionLabel}</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        )}
      </div>
      <div className="px-5 pb-4 flex-1 flex flex-col">{children}</div>
      {legend && (
        <div className="px-5 py-2.5 border-t border-[#dfe6e1] bg-[#fbfcfb] rounded-b-[9px] flex items-center flex-wrap gap-4 text-[11px] font-medium text-[#53615a]">
          {legend}
        </div>
      )}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-3.5 h-3.5 text-[#68766e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputCls} pl-8`}
      />
    </div>
  );
}

export function FilterBar({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 pb-4 border-b border-[#dfe6e1] mb-5 ${className}`}>
      {children}
    </div>
  );
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  className?: string;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  emptyMessage = 'No records match the current filters.',
  onRowClick,
}: {
  rows: T[];
  columns: DataTableColumn<T>[];
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-[#dfe6e1] bg-[#f3f5f1] text-[#526158]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`py-2.5 px-4 text-[11px] font-bold uppercase tracking-[0.06em] whitespace-nowrap ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                } ${col.className || ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#dfe6e1] bg-white">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-10 text-center text-[#68766e]">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors duration-100 ${
                  onRowClick ? 'cursor-pointer hover:bg-[#eef3ed]/65' : 'hover:bg-[#f5f7f5]'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-2.5 px-4 text-[#15231f] ${
                      col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                    } ${col.className || ''}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function ActivityTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return <p className="text-xs text-[#68766e] py-8 text-center">No activity logged yet.</p>;
  }
  return (
    <ol className="relative space-y-0">
      {events.map((event, idx) => {
        const isLast = idx === events.length - 1;
        return (
          <li key={event.id} className="relative flex gap-3 pb-4 last:pb-0">
            {!isLast && (
              <span
                aria-hidden="true"
                className="absolute left-[11px] top-6 bottom-0 w-px bg-[#dfe6e1]"
              />
            )}
            <div className="relative z-10 mt-0.5">
              <UserAvatar initials={event.actorInitials} name={event.actorName} size="sm" />
            </div>
            <div className="min-w-0 flex-1 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#15231f] leading-snug">
                  <span className="font-semibold">{event.title}</span>
                  <span className="text-[#88a98e] mx-1.5">·</span>
                  <span className="text-[#344b39] font-medium">{event.entityName}</span>
                </p>
                <p className="text-[11px] text-[#68766e] mt-0.5 truncate">
                  {event.actorName} · {event.detail}
                </p>
              </div>
              <span className="text-[11px] font-medium text-[#68766e] whitespace-nowrap shrink-0 tabular-nums">
                {formatShortDate(event.timestamp)}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4">
      <div className="h-7 w-56 bg-[#e4ebe4] rounded-[7px] animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#dfe6e1] border border-[#dce5dc] rounded-[9px] overflow-hidden">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-[104px] bg-white animate-pulse" />
        ))}
      </div>
      <div className="h-72 bg-white border border-[#dce5dc] rounded-[9px] animate-pulse" />
    </div>
  );
}

export function SideDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  widthClass = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  widthClass?: string;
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
      className="fixed inset-0 z-[70] flex justify-end bg-[#0b251c]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${widthClass} h-[100dvh] bg-white border-l border-[#dce5dc] shadow-[0_22px_54px_rgba(11,37,28,0.22)] flex flex-col rf-enter`}>
        <div className="px-5 py-4 border-b border-[#dfe6e1] bg-[#fbfcfb] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-bold text-[#15231f] tracking-[-0.02em]">{title}</h2>
            {subtitle && <p className="text-xs text-[#53615a] mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 -mr-1 rounded-[7px] text-[#53615a] hover:text-[#15231f] hover:bg-[#eef3ed] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#dfe6e1] bg-[#fbfcfb] flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export function DetailPanel({
  title,
  items,
}: {
  title: string;
  items: { label: string; value: React.ReactNode }[];
}) {
  return (
    <div className="border border-[#dce5dc] rounded-[9px] bg-white p-4">
      <h3 className="font-display text-xs font-bold uppercase tracking-[0.06em] text-[#526158] mb-3">{title}</h3>
      <dl className="space-y-2.5 text-xs">
        {items.map((item) => (
          <div key={item.label} className="flex items-start justify-between gap-3">
            <dt className="text-[#53615a]">{item.label}</dt>
            <dd className="text-[#15231f] font-medium text-right tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 pb-5 border-b border-[#dfe6e1] last:border-b-0 last:pb-0">
      <div>
        <h3 className="font-display text-xs font-bold text-[#15231f]">{title}</h3>
        {description && <p className="text-[11px] text-[#68766e] mt-0.5">{description}</p>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>
    </div>
  );
}

export function DocumentPreview({
  title,
  code,
  meta,
  children,
}: {
  title: string;
  code: string;
  meta: string;
  children: React.ReactNode;
}) {
  return (
    <article className="print-sheet border border-[#dce5dc] rounded-[9px] bg-white overflow-hidden">
      <div className="px-6 py-5 border-b border-[#dfe6e1] bg-[#fbfcfb] flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-medium text-[#68766e]">{code}</p>
          <h2 className="font-display text-lg font-bold text-[#15231f] mt-1 tracking-[-0.02em]">{title}</h2>
          <p className="text-xs text-[#53615a] mt-1">{meta}</p>
        </div>
        <RanFurlyLogo variant="light" height={24} />
      </div>
      <div className="px-6 py-5 text-xs text-[#344b39] leading-relaxed space-y-4">{children}</div>
    </article>
  );
}

/**
 * Interactive RanFurly Brand & Design System Reference Modal
 * Mirrors the exact live tokens extracted from https://www.ranfurly.us/
 */
export function DesignSystemModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const surfaces = [
    { name: 'Paper (Canvas)', hex: '#f5f7f5', usage: 'Main app background' },
    { name: 'White (Surface)', hex: '#ffffff', usage: 'Cards, tables, sidebar, modals' },
    { name: 'Soft Sage', hex: '#eef3ed', usage: 'Active tint & hero surface' },
    { name: 'Neutral Band', hex: '#f3f5f1', usage: 'Table headers & subtle bars' },
    { name: 'Line', hex: '#dfe6e1', usage: 'Hairline dividers' },
    { name: 'Card Border', hex: '#dce5dc', usage: 'Inputs & card frames' },
  ];
  const accents = [
    { name: 'RanFurly Green', hex: '#174c3b', usage: 'Primary brand, buttons, active nav' },
    { name: 'Forest Deep', hex: '#0b3024', usage: 'Contrast headers & dark logo context' },
    { name: 'RanFurly Lime', hex: '#c9ee73', usage: 'Sparse CTA & highlight accent' },
    { name: 'Ink', hex: '#15231f', usage: 'Primary headings & body text' },
    { name: 'Muted', hex: '#53615a', usage: 'Secondary labels & descriptions' },
    { name: 'Warning / Error', hex: '#806c42', usage: 'Semantic alert (#9a3c35 error)' },
  ];
  const pillars = [
    { name: 'Software', hex: '#86ae58' },
    { name: 'AI & Auto', hex: '#83b9a5' },
    { name: 'Cloud', hex: '#82a7d0' },
    { name: 'Security', hex: '#bb9c7e' },
    { name: 'Quality', hex: '#b59dc9' },
  ];

  const sampleEvents: TimelineEvent[] = [
    {
      id: 'ds-1',
      title: 'Proposal Approved',
      entityName: 'Solaris Grid Infrastructure',
      actorName: 'Claire Bennett',
      actorInitials: 'CB',
      detail: 'Commercial margin approved for $164,000 submission',
      timestamp: '2026-12-19T14:20:00Z',
      category: 'Audit',
      tone: 'positive',
    },
    {
      id: 'ds-2',
      title: 'Discovery Scheduled',
      entityName: 'Meridian Logistics',
      actorName: 'Daniel Okafor',
      actorInitials: 'DO',
      detail: 'Technical architecture walkthrough · Video Call',
      timestamp: '2026-12-18T10:00:00Z',
      category: 'Meeting',
      tone: 'warning',
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="RanFurly Design System"
      subtitle="Extracted directly from https://www.ranfurly.us/ — light enterprise CRM specification."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-8">
        <section>
          <div className="flex items-baseline justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#15231f]">01. Official ranfurly.us Palette</h3>
            <span className="text-[11px] font-medium text-[#68766e]">Extracted :root CSS tokens</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {surfaces.map((s) => (
              <div key={s.name} className="border border-[#dce5dc] rounded-[9px] overflow-hidden bg-white">
                <div className="h-11 border-b border-[#dfe6e1]" style={{ backgroundColor: s.hex }} />
                <div className="p-2.5">
                  <p className="text-[11px] font-bold text-[#15231f]">{s.name}</p>
                  <p className="font-mono text-[10px] text-[#53615a] mt-0.5">{s.hex}</p>
                  <p className="text-[10px] text-[#68766e] mt-1 leading-snug">{s.usage}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 mt-3">
            {accents.map((a) => (
              <div key={a.name} className="border border-[#dce5dc] rounded-[9px] overflow-hidden bg-white">
                <div className="h-8 border-b border-[#dfe6e1]" style={{ backgroundColor: a.hex }} />
                <div className="p-2.5">
                  <p className="text-[11px] font-bold text-[#15231f] truncate">{a.name}</p>
                  <p className="font-mono text-[10px] text-[#53615a] mt-0.5">{a.hex}</p>
                  <p className="text-[10px] text-[#68766e] mt-1 leading-snug">{a.usage}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 pt-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#526158]">Chart Pillars:</span>
            {pillars.map((p) => (
              <span key={p.name} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#53615a]">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: p.hex }} />
                {p.name} <span className="font-mono text-[10px] text-[#68766e]">{p.hex}</span>
              </span>
            ))}
          </div>
        </section>

        <section className="border-t border-[#dfe6e1] pt-6">
          <h3 className="font-display text-sm font-bold text-[#15231f] mb-3">02. Typography Scale (Montserrat)</h3>
          <div className="border border-[#dce5dc] rounded-[9px] divide-y divide-[#dfe6e1] bg-white">
            <div className="px-4 py-3 flex items-baseline justify-between gap-4">
              <span className="font-display text-2xl font-bold tracking-[-0.03em] text-[#15231f]">Executive Dashboard</span>
              <span className="font-mono text-[11px] text-[#68766e] shrink-0">Montserrat · 24px / 700</span>
            </div>
            <div className="px-4 py-3 flex items-baseline justify-between gap-4">
              <span className="font-display text-[15px] font-bold tracking-[-0.02em] text-[#15231f]">Sales Pipeline Progression</span>
              <span className="font-mono text-[11px] text-[#68766e] shrink-0">Montserrat · 15px / 700</span>
            </div>
            <div className="px-4 py-3 flex items-baseline justify-between gap-4">
              <span className="text-[13px] font-medium text-[#53615a]">Custom software, AI-enabled workflows, and dependable cloud infrastructure.</span>
              <span className="font-mono text-[11px] text-[#68766e] shrink-0">Montserrat · 13px / 500</span>
            </div>
            <div className="px-4 py-3 flex items-baseline justify-between gap-4">
              <span className="font-display text-xl font-bold tabular-nums text-[#15231f]">$779,400.00 · 63.5%</span>
              <span className="font-mono text-[11px] text-[#68766e] shrink-0">Montserrat · Tabular</span>
            </div>
          </div>
        </section>

        <section className="border-t border-[#dfe6e1] pt-6 grid md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="font-display text-sm font-bold text-[#15231f]">03. Brand Marks &amp; Controls</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="border border-[#dce5dc] rounded-[9px] bg-white p-3 flex items-center justify-center">
                <RanFurlyLogo variant="light" height={24} />
              </div>
              <div className="border border-[#0b3024] rounded-[9px] bg-[#0b3024] p-3 flex items-center justify-center">
                <RanFurlyLogo variant="dark" height={24} />
              </div>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              <PrimaryButton>New Opportunity</PrimaryButton>
              <AccentButton>Discuss Project</AccentButton>
              <SecondaryButton>Export</SecondaryButton>
            </div>
            <div className="flex items-center flex-wrap gap-4 border border-[#dce5dc] rounded-[9px] p-3 bg-[#fbfcfb]">
              <StatusText label="Won" tone="positive" />
              <span className="text-[#c9d8c7]">·</span>
              <StatusText label="Negotiation" tone="warning" />
              <span className="text-[#c9d8c7]">·</span>
              <StatusText label="Overdue" tone="danger" />
              <span className="text-[#c9d8c7]">·</span>
              <StatusText label="Discovery" tone="info" />
              <span className="text-[#c9d8c7]">·</span>
              <StatusText label="Researching" tone="neutral" />
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-bold text-[#15231f] mb-3">04. Activity Timeline Primitive</h3>
            <div className="border border-[#dce5dc] rounded-[9px] p-4 bg-white">
              <ActivityTimeline events={sampleEvents} />
            </div>
          </div>
        </section>
      </div>
    </Modal>
  );
}
