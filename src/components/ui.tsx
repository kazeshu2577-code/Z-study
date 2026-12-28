/* 共享 UI 组件：Modal / ConfirmDialog / ToastHost / Switch / Segmented / EmptyState / Field 等 */

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../state/store';

export function classNames(...xs: Array<string | false | null | undefined>): string {
  return xs.filter(Boolean).join(' ');
}

/* ---------------- Modal ---------------- */

export interface ModalProps {
  open: boolean;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  onClose: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
  narrow?: boolean;
  className?: string;
  /** 点击遮罩是否关闭，默认 true */
  closeOnBackdrop?: boolean;
}

export function Modal({ open, title, subtitle, icon, onClose, children, footer, wide, narrow, className, closeOnBackdrop = true }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const content = (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose();
      }}
    >
      <div className={classNames('modal', wide && 'wide', narrow && 'narrow', className)} role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        {(title || subtitle || icon) && (
          <div className="modal-head">
            {icon && <div className="stat-icon" style={{ width: 38, height: 38, borderRadius: 11 }}>{icon}</div>}
            <div className="grow">
              {title && <h3>{title}</h3>}
              {subtitle && <div className="modal-sub">{subtitle}</div>}
            </div>
            <button className="icon-btn" onClick={onClose} title="关闭 (Esc)" aria-label="关闭">
              <X size={17} />
            </button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
  return createPortal(content, document.body);
}

/* ---------------- ConfirmDialog ---------------- */

export function ConfirmDialog({
  open,
  title,
  message,
  confirmText = '确定',
  cancelText = '取消',
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      narrow
      title={title}
      icon={<AlertTriangle size={18} />}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>{cancelText}</button>
          <button
            className={classNames('btn', danger ? 'danger' : 'primary')}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmText}
          </button>
        </>
      }
    >
      {message && <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.75 }}>{message}</div>}
    </Modal>
  );
}

/* ---------------- ToastHost ---------------- */

export function ToastHost() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismissToast);
  if (!toasts.length) return null;
  return createPortal(
    <div className="toast-host">
      {toasts.map((t) => (
        <div key={t.id} className={classNames('toast', t.kind)} onClick={() => dismiss(t.id)}>
          {t.kind === 'success' && <CheckCircle2 size={16} />}
          {t.kind === 'warning' && <AlertTriangle size={16} />}
          {t.kind === 'error' && <XCircle size={16} />}
          {t.kind === 'info' && <Info size={16} />}
          <span>{t.message}</span>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/* ---------------- Switch ---------------- */

export function Switch({
  checked,
  onChange,
  label,
  desc,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: React.ReactNode;
  desc?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="switch" style={disabled ? { opacity: 0.55 } : undefined}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
      {(label || desc) && (
        <span className="col" style={{ gap: 2 }}>
          {label && <span className="switch-label">{label}</span>}
          {desc && <span className="switch-desc">{desc}</span>}
        </span>
      )}
    </label>
  );
}

/* ---------------- Segmented ---------------- */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: Array<{ value: T; label: React.ReactNode; title?: string }>;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={classNames('seg', className)} role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" title={o.title} className={classNames(value === o.value && 'active')} onClick={() => onChange(o.value)} role="tab" aria-selected={value === o.value}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- EmptyState ---------------- */

export function EmptyState({
  icon,
  title,
  desc,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  desc?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <div className="empty-title">{title}</div>
      {desc && <div className="empty-desc">{desc}</div>}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}

/* ---------------- Field ---------------- */

export function Field({
  label,
  hint,
  children,
  style,
}: {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div className="field" style={style}>
      {label && <label>{label}</label>}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

/* ---------------- 简易确认 hook 风格的 popover 无 ---------------- */

/** 点击外部关闭的 ref 辅助 */
export function useOutsideClick<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onOutside]);
  return ref;
}
