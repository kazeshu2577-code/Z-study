import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { MIN_SIZE, MAX_SIZE, sizePercent } from './model';
import { change } from './actions';
export default function Scale({ value, onSliding }: { value: number; onSliding?: (down: boolean) => void }) {
  const [draft, set] = useState<string>();
  const update = (v: number) => {
    const size = sizePercent(v);
    if (size !== value) change({ size });
  };
  return (
    <div
      className="whale-scale"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') e.stopPropagation();
      }}
    >
      <input
        type="range"
        onPointerDown={() => onSliding?.(true)}
        onPointerUp={() => onSliding?.(false)}
        onPointerCancel={() => onSliding?.(false)}
        onLostPointerCapture={() => onSliding?.(false)}
        aria-label="大肥鱼大小"
        aria-valuetext={value + '%'}
        min={MIN_SIZE}
        max={MAX_SIZE}
        step={1}
        value={value}
        onChange={(e) => update(+e.currentTarget.value)}
      />
      <label>
        <input
          aria-label="大小百分比"
          type="number"
          min={MIN_SIZE}
          max={MAX_SIZE}
          step={1}
          value={draft ?? value}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => set(e.currentTarget.value)}
          onBlur={() => {
            if (draft) update(+draft);
            set(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') set(undefined);
          }}
        />
        %
      </label>
      <button
        type="button"
        aria-label="恢复大小至 100%"
        title="恢复大小至 100%"
        onClick={() => change({ size: 100 })}
      >
        <RotateCcw size={14} />
      </button>
    </div>
  );
}
