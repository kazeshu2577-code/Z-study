import { api } from './lib/api';
import { useState } from 'react';
import { read4, write4 } from './lib/jobs4';
const init = {
  accent: '',
  radius: 16,
  density: 20,
  glass: 96,
  blur: 4,
  font: '系统',
  weather: '晴',
  motion: true,
};
export function style4(a = read4('style', init)) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries({
    radius: a.radius + 'px',
    pad: a.density + 'px',
    glass: a.glass + '%',
    blur: a.blur + 'px',
    accent: a.accent,
    font: a.font === '宋体' ? 'SimSun,serif' : a.font === '等线' ? 'DengXian,sans-serif' : '',
  }))
    root.style.setProperty('--custom-' + k, v);
  const shell = document.querySelector<HTMLElement>('.app-shell');
  if (shell) shell.style.setProperty('--accent', a.accent);
  root.dataset.weather = a.weather;
  root.dataset.motion = String(a.motion);
}
export function Appearance4() {
  const [coord, F] = useState(read4('geo', '')),
    [report, D] = useState('');
  async function weather() {
    if (!coord.trim()) {
      write4('geo', '');
      D('已停用天气同步');
      return;
    }
    const pair = coord
      .trim()
      .split(/[,， ]+/)
      .map(Number);
    if (pair.length !== 2 || !pair.every(Number.isFinite)) return D('请输入城市纬度、经度');
    try {
      D('正在获取…');
      const s = await api().sky4(pair[0], pair[1]);
      write4('geo', pair.map((x) => x.toFixed(1)).join(','));
      apply({ weather: s });
      D('已开启，首页每小时刷新');
    } catch {
      D('获取失败，保留原设置');
    }
  }
  const [a, A] = useState(read4('style', init));
  function apply(p: Partial<typeof init>) {
    const b = { ...a, ...p };
    A(b);
    write4('style', b);
    style4(b);
  }
  return (
    <details>
      <summary>外观细调</summary>
      <div className="style4">
        <label>
          强调色{' '}
          <input
            type="color"
            value={a.accent || '#287a69'}
            onChange={(e) => apply({ accent: e.target.value })}
          />
        </label>
        {(
          [
            ['radius', '圆角', 4, 26],
            ['density', '卡片留白', 12, 30],
            ['glass', '不透明度', 68, 100],
            ['blur', '毛玻璃', 0, 18],
          ] as const
        ).map(([k, l, m, n]) => (
          <label key={k}>
            {l}　{a[k]}
            <input
              type="range"
              min={m}
              max={n}
              value={a[k]}
              onChange={(e) => apply({ [k]: +e.target.value })}
            />
          </label>
        ))}
        <label>
          正文字体{' '}
          <select value={a.font} onChange={(e) => apply({ font: e.target.value })}>
            {['系统', '宋体', '等线'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          首页天气{' '}
          <select value={a.weather} onChange={(e) => apply({ weather: e.target.value })}>
            {['晴', '雨', '雾'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={a.motion} onChange={(e) => apply({ motion: e.target.checked })} />{' '}
          动效
        </label>
        <button className="btn" onClick={() => apply(init)}>
          恢复细调默认值
        </button>
      </div>
      <p>可选天气联动 · 仅向 Open-Meteo 发送保留一位小数的城市纬度和经度。清空并保存即可停用。</p>
      <div className="z-row">
        <input
          className="input"
          style={{ maxWidth: 210 }}
          placeholder="纬度,经度"
          value={coord}
          onChange={(e) => F(e.target.value)}
        />
        <button className="btn sm" onClick={weather}>
          保存天气联动
        </button>
        <small>{report}</small>
      </div>
    </details>
  );
}
