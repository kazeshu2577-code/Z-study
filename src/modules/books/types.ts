/* 电子书模块 · 内部共享类型与常量（不改动公共 types.ts） */

import type { BookFormat, Highlight } from '../../types';

export type ReaderTheme = 'light' | 'sepia' | 'dark';
export type SidebarTab = 'toc' | 'bookmarks' | 'highlights';

/** 统一目录节点（PDF outline / EPUB toc / Markdown 标题） */
export interface OutlineNode {
  id: string;
  label: string;
  /** 可传给对应引擎跳转的位置：PDF=页码字符串，EPUB=href/cfi，MD='h:索引' */
  location: string;
  children?: OutlineNode[];
}

/** 引擎向 ReaderView 汇报的当前位置 */
export interface ReaderLocation {
  /** 持久化位置：PDF=页码，EPUB=CFI，TXT/MD=滚动百分比小数 */
  location: string;
  /** 0..1 */
  percent: number;
  /** 简短位置文案：第 12 页 / 第 3 节 / 约 42% */
  label: string;
  page?: number;
  totalPages?: number;
  /** 当前章节（可选） */
  chapter?: string;
}

/** 侧栏点击后发给引擎的跳转请求 */
export interface JumpRequest {
  token: number;
  location: string;
  highlightId?: string;
}

export interface HighlightDraft {
  text: string;
  color: string;
  location: string;
  rects?: number[][];
  note?: string;
}

export interface BookMetaDraft {
  title?: string;
  author?: string;
}

/** 引擎统一 props */
export interface EngineProps {
  chrome: ReaderChromeProps;
  book: import('../../types').Book;
  initialLocation?: string;
  highlights: Highlight[];
  jump: JumpRequest | null;
  /** 阅读底色（用于 EPUB iframe 主题 / 文字阅读器） */
  readerTheme: ReaderTheme;
  onLocation: (loc: ReaderLocation) => void;
  onOutline: (items: OutlineNode[]) => void;
  onAddHighlight: (draft: HighlightDraft) => void;
  onCover?: (dataUrl: string) => void;
  onMeta?: (meta: BookMetaDraft) => void;
  /** 朗读所选 / 本页文字（TTS；失败/空文本由 ReaderView 统一提示） */
  onSpeakText: (text: string, origin?: string) => void;
  /** 翻译所选 / 本页文字并打开翻译面板 */
  onTranslateText: (text: string, origin?: string) => void;
}

/** ReaderView 提供给顶部工具栏 / 侧栏的通用 chrome */
export interface ReaderChromeProps {
  book: import('../../types').Book;
  onBack: () => void;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  onSidebarTab: (tab: SidebarTab) => void;
  onAddBookmark: () => void;
  onEditMeta: () => void;
  readerTheme: ReaderTheme;
  onCycleTheme: () => void;
  chapter?: string;
}

export const HIGHLIGHT_COLORS: Array<{ key: string; name: string; value: string }> = [
  { key: 'amber', name: '琥珀', value: '#f0c64f' },
  { key: 'mint', name: '青竹', value: '#7fd0b0' },
  { key: 'sky', name: '远山', value: '#86b3e8' },
  { key: 'rose', name: '绯桃', value: '#ee9fae' },
];

export const DEFAULT_HIGHLIGHT_COLOR = HIGHLIGHT_COLORS[0].value;

export const FORMAT_META: Record<BookFormat, { label: string; long: string; hint: string }> = {
  pdf: { label: 'PDF', long: 'PDF 文档', hint: '分页阅读 · 高亮 · 朗读/翻译 · 目录/书签' },
  epub: { label: 'EPUB', long: 'EPUB 电子书', hint: '流式排版 · 章节跳转 · 高亮 · 朗读/翻译' },
  txt: { label: 'TXT', long: '纯文本', hint: '纯文本阅读 · 书签与摘录 · 朗读/翻译' },
  md: { label: 'MD', long: 'Markdown', hint: '渲染排版 · 标题目录 · 朗读/翻译' },
};

export const READER_THEME_LABEL: Record<ReaderTheme, string> = {
  light: '纸白',
  sepia: '护眼',
  dark: '夜间',
};

export const READER_THEME_ORDER: ReaderTheme[] = ['light', 'sepia', 'dark'];

/** 阅读位置 / 高亮摘录在侧栏中的位置文案 */
export function locationCaption(book: import('../../types').Book, location: string): string {
  if (book.format === 'pdf') {
    const p = parseInt(location, 10);
    return Number.isFinite(p) && p > 0 ? `第 ${p} 页` : 'PDF 页面';
  }
  if (book.format === 'epub') return '书内位置';
  const n = Number.parseFloat(location);
  return Number.isFinite(n) ? `约 ${Math.round(Math.max(0, Math.min(1, n)) * 100)}%` : '文档位置';
}

export type { BookFormat };
