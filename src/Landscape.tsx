import banner from './assets/moon-bridge.png';
import { api } from './lib/api';
import { read4 } from './lib/jobs4';
import { memo, useState, useEffect } from 'react';
export const Landscape = memo(function Landscape({ done }: { done: boolean }) {
  const [weather, Set] = useState(document.documentElement.dataset.weather || '');
  const geo = read4<string>('geo', '');
  useEffect(() => {
    let disposed = false;
    const refresh = () => {
      if (!geo) return;
      const pair = geo.split(',').map(Number);
      api()
        .sky4(pair[0], pair[1])
        .then((s) => {
          if (!disposed) Set(s);
        })
        .catch(() => {});
    };
    refresh();
    const timer = setInterval(refresh, 3600000);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [geo]);
  return (
    <>
      <img
        className="land4 moon42"
        src={banner}
        alt=""
        style={{ objectFit: 'cover', objectPosition: '63% 56%', filter: done ? 'saturate(1.12)' : 'none' }}
      />
      <div
        className="land4"
        style={{
          background:
            'linear-gradient(90deg,rgba(10,27,51,.72),rgba(13,36,62,.54) 32%,transparent 61%,transparent 79%,rgba(12,28,51,.34))',
        }}
      />
      <svg className="land4" viewBox="0 0 1200 248" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        {weather === '雨' &&
          Array.from({ length: 125 }, (_, i) => (
            <path
              key={i}
              stroke="#efffff"
              opacity=".3"
              d={'M' + (530 + ((i * 97) % 700)) + ' ' + ((i * 53) % 248) + 'l-4 9'}
            />
          ))}
        {weather === '雾' && <path fill="#cce1dc" opacity=".35" d="M340 67Q640 160 1200 68V185H340Z" />}
      </svg>
      {geo && (
        <a
          href="https://open-meteo.com/"
          target="_blank"
          rel="noreferrer"
          style={{ position: 'absolute', right: 20, bottom: 9, color: '#eee', fontSize: 10 }}
        >
          Open-Meteo
        </a>
      )}
    </>
  );
});
