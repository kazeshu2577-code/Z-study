const fs = require('node:fs'),
  path = require('node:path');
function header(n) {
  const b = Buffer.alloc(44);
  b.write('RIFF');
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24);
  b.writeUInt32LE(48000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  return b;
}
function time(n) {
  return new Date(Math.floor(n / 48)).toISOString().slice(11, 23).replace('.', ',');
}
module.exports = (ipc, dialog, win) => {
  let dir = '',
    n = 0,
    i = 0;
  ipc.handle('audio4', async (e, op, p) => {
    if (e.sender !== win()?.webContents) throw Error('窗口已变更');
    if (op === 'begin') {
      if (dir) throw Error('已有导出任务');
      const pick = await dialog.showOpenDialog(win(), {
        title: '选择保存位置，将新建有声书子文件夹',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (pick.canceled) return '';
      dir = fs.mkdtempSync(path.join(pick.filePaths[0], 'Z-study-'));
      n = 0;
      i = 0;
      fs.writeFileSync(path.join(dir, '朗读.wav'), header(0));
      return dir;
    }
    if (!dir) throw Error('请先选择目录');
    const f = path.join(dir, '朗读.wav');
    if (op === 'append') {
      if (
        !(p.pcm instanceof Uint8Array) ||
        p.pcm.length > 16000000 ||
        p.pcm.length % 2 ||
        n + p.pcm.length > 4000000000
      )
        throw Error('音频长度超出 WAV 限制');
      const start = time(n);
      fs.appendFileSync(f, p.pcm);
      n += p.pcm.length;
      const fd = fs.openSync(f, 'r+');
      try {
        fs.writeSync(fd, header(n), 0, 44, 0);
      } finally {
        fs.closeSync(fd);
      }
      fs.appendFileSync(
        path.join(dir, '逐句字幕.srt'),
        ++i + '\r\n' + start + ' --> ' + time(n) + '\r\n' + String(p.text).slice(0, 300) + '\r\n\r\n',
      );
      if (p.chapter)
        fs.appendFileSync(path.join(dir, '章节.txt'), start + '　' + String(p.text).slice(0, 60) + '\r\n');
      return dir;
    }
    const saved = dir;
    dir = '';
    return saved;
  });
};
module.exports.header = header;
