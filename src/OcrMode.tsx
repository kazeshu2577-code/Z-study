import {usePro} from './Mode'
export function OcrMode({
  precise,
  set,
  disabled,
}: {
  precise: boolean;
  set: (value: boolean) => void;
  disabled: boolean;
}) {
  if(!usePro())return <small>扫描页自动识别，已读取的页面优先使用缓存。</small>
  return (
    <div className="z-stack" style={{ gap: 4 }}>
      <label className="z-row" style={{ cursor: disabled ? 'default' : 'pointer' }}>
        <input type="checkbox" checked={precise} disabled={disabled} onChange={(e) => set(e.target.checked)} />
        扫描页公式精读（较慢）
      </label>
      <small className="muted">
        {precise
          ? '仅建议勾选公式密集的页段。需安装公式识别环境，首次识别可能较久。'
          : '默认快速读取，与智能目录共用本地缓存。复杂公式、上下标可能有误。'}
      </small>
    </div>
  );
}
