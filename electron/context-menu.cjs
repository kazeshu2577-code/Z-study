'use strict';

/**
 * 生成右键菜单模板（纯函数，不依赖 electron，便于测试）。
 * main.cjs 在 webContents 的 context-menu 事件里用 Menu.buildFromTemplate 弹出。
 *
 * - 可编辑输入框（笔记正文/标题/搜索框等）：撤销、重做、剪切、复制、粘贴、全选
 * - 只读区域里选中的文字（预览、阅读器文本层等）：复制
 * - 图片：复制图片
 */
function buildContextMenuTemplate(params) {
  const p = params || {};
  const ef = p.editFlags || {};
  const can = (key, fallback) => (ef[key] === undefined ? fallback : !!ef[key]);
  const hasSelection = !!(p.selectionText && String(p.selectionText).trim());
  const items = [];

  if (p.isEditable) {
    items.push(
      { role: 'undo', label: '撤销', enabled: can('canUndo', true) },
      { role: 'redo', label: '重做', enabled: can('canRedo', true) },
      { type: 'separator' },
      { role: 'cut', label: '剪切', enabled: hasSelection && can('canCut', true) },
      { role: 'copy', label: '复制', enabled: hasSelection && can('canCopy', true) },
      { role: 'paste', label: '粘贴', enabled: can('canPaste', true) },
      { type: 'separator' },
      { role: 'selectAll', label: '全选', enabled: can('canSelectAll', true) },
    );
  } else if (hasSelection) {
    items.push({ role: 'copy', label: '复制', enabled: true });
  }

  if (p.hasImageContents) {
    if (items.length) items.push({ type: 'separator' });
    items.push({ role: 'copyImage', label: '复制图片' });
  }

  return items;
}

module.exports = { buildContextMenuTemplate };
