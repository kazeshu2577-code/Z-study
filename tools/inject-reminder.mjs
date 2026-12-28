// 向测试数据注入一条即将到点的提醒（用于验证后台调度）；用法: node tools/inject-reminder.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const file = path.join(process.cwd(), 'build', 'test-profile', 'data', 'data.json');
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const due = Date.now() + 8000;
d.reminders = (d.reminders || []).filter((r) => r.id !== 'r_test_notify');
d.reminders.push({
  id: 'r_test_notify',
  title: '测试提醒 · 后台通知',
  note: '这条提醒应当在应用运行中自动触发。',
  dueAt: due,
  repeat: 'none',
  kind: 'task',
  createdAt: Date.now(),
});
d.updatedAt = Date.now();
fs.writeFileSync(file, JSON.stringify(d));
console.log('injected due at', new Date(due).toLocaleTimeString(), 'in', file);
