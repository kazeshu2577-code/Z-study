/* 设置模块内部通用控件：分区容器、设置行、开关行、滑块行 */

import type { ReactNode } from 'react';
import { classNames, Switch } from '../../components/ui';
import { cssVars } from './helpers';

/* ---------------- 分区 ---------------- */

export function SettingsSection({
  id,
  icon,
  title,
  desc,
  extra,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  desc?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={`qj-sec-${id}`} className="qj-sec" aria-labelledby={`qj-sec-title-${id}`}>
      <div className="qj-sec-head">
        <span className="qj-sec-icon" aria-hidden>
          {icon}
        </span>
        <div className="grow" style={{ minWidth: 0 }}>
          <h3 className="qj-sec-title" id={`qj-sec-title-${id}`}>
            {title}
          </h3>
          {desc && <div className="qj-sec-desc">{desc}</div>}
        </div>
        {extra}
      </div>
      <div className="qj-sec-body">{children}</div>
    </section>
  );
}

/* ---------------- 设置行（label 左 / 控件右） ---------------- */

export function SettingRow({
  icon,
  label,
  desc,
  children,
  className,
}: {
  icon?: ReactNode;
  label: ReactNode;
  desc?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={classNames('qj-row', className)}>
      {icon && (
        <span className="qj-row-icon" aria-hidden>
          {icon}
        </span>
      )}
      <div className="qj-row-text">
        <div className="qj-row-label">{label}</div>
        {desc && <div className="qj-row-desc">{desc}</div>}
      </div>
      {children && <div className="qj-row-ctl">{children}</div>}
    </div>
  );
}

/* ---------------- 开关行 ---------------- */

export function ToggleRow({
  icon,
  label,
  desc,
  checked,
  onChange,
  disabled,
}: {
  icon?: ReactNode;
  label: ReactNode;
  desc?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <SettingRow icon={icon} label={label} desc={desc}>
      <Switch checked={checked} onChange={onChange} disabled={disabled} />
    </SettingRow>
  );
}

/* ---------------- 滑块行 ---------------- */

export function RangeRow({
  label,
  value,
  min,
  max,
  step,
  display,
  hint,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  hint?: ReactNode;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const safe = Math.min(max, Math.max(min, value));
  const pct = max > min ? ((safe - min) / (max - min)) * 100 : 0;
  return (
    <div className={classNames('qj-range', disabled && 'is-disabled')}>
      <div className="qj-range-head">
        <span className="qj-range-label">{label}</span>
        <span className="qj-range-val">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={safe}
        disabled={disabled}
        aria-label={label}
        style={cssVars({ '--qj-fill': `${pct.toFixed(2)}%` })}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <div className="qj-range-hint">{hint}</div>}
    </div>
  );
}
