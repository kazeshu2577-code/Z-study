/* AI 助手配置（v1.1）：仅保存在本机 localStorage，不写入数据备份、不上传 */

export interface AiConfig {
  profile?: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

const KEY = 'qj-ai-config';

export const DEFAULT_AI_CONFIG: AiConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  apiKey: '',
};

export function loadProfile(id: string): AiConfig {
  const fallback =
    id === 'local' ? { baseUrl: 'http://127.0.0.1:11434/v1', model: '', apiKey: '' } : DEFAULT_AI_CONFIG;
  try {
    const config = JSON.parse(localStorage.getItem(KEY + '.' + id) || 'null');
    if (config?.baseUrl) return { profile: id, baseUrl: config.baseUrl, model: config.model, apiKey: '' };
  } catch {}
  if (id === 'main' && (loadAiConfig().profile || 'main') === 'main') return loadAiConfig();
  return { ...fallback, profile: id };
}
export function loadAiConfig(): AiConfig {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || 'null');
    return {
      profile: raw?.profile || 'main',
      baseUrl:
        typeof raw?.baseUrl === 'string' && raw.baseUrl.trim() ? raw.baseUrl : DEFAULT_AI_CONFIG.baseUrl,
      model: typeof raw?.model === 'string' && raw.model.trim() ? raw.model : DEFAULT_AI_CONFIG.model,
      apiKey: '',
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(cfg: AiConfig): void {
  try {
    const previous = loadAiConfig();
    const profile = cfg.profile || 'main';
    const snapshot = JSON.stringify({
      profile,
      baseUrl: cfg.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
      model: cfg.model.trim() || DEFAULT_AI_CONFIG.model,
      apiKey: '',
    });
    localStorage.setItem(KEY + '.' + (previous.profile || 'main'), JSON.stringify(previous));
    localStorage.setItem(KEY + '.' + profile, snapshot);
    localStorage.setItem(KEY, snapshot);
  } catch {
    /* ignore */
  }
}
