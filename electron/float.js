const el = (s) => document.querySelector(s),
  area = el('textarea');
area.value = localStorage.getItem('z4.float') || '';
area.oninput = () => {
  localStorage.setItem('z4.float', area.value);
  el('small').innerText = '本机草稿';
};
const duration = el('#minutes');
duration.value = String(Math.min(180, Math.max(1, Number(localStorage.getItem('z4.floatMinutes')) || 25)));
const minutes = () => Math.min(180, Math.max(1, Math.round(+duration.value || 25)));
duration.onchange = () => {
  duration.value = String(minutes());
  localStorage.setItem('z4.floatMinutes', duration.value);
  el('#reset').click();
};
let remaining = minutes() * 60,
  end = 0;
function tick() {
  if (end) remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  if (!remaining && end) {
    window.jot.finish(minutes()).then((ok) => {
      el('small').innerText = ok ? '本次专注已计入学习记录' : '未能记录，请打开主窗口';
    });
    end = 0;
    el('#toggle').innerText = '已完成';
  }
  el('b').innerText = [Math.floor(remaining / 60), remaining % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
}
el('#toggle').onclick = () => {
  if (!remaining) el('#reset').click();
  duration.disabled = true;
  end = end ? 0 : Date.now() + remaining * 1000;
  el('#toggle').innerText = end ? '暂停' : '继续';
};
el('#reset').onclick = () => {
  remaining = minutes() * 60;
  duration.disabled = false;
  end = 0;
  el('#toggle').innerText = '开始专注';
  tick();
};
setInterval(tick, 500);
el('#save').onclick = async () => {
  if (await window.jot.save(area.value)) {
    area.value = '';
    area.oninput();
    el('small').innerText = '已发送到笔记';
  }
};
