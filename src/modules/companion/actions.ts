import { useApp } from '../../state/store';
import { prefs, type Pref } from './model';
export function change(value: Partial<Pref>) {
  useApp.getState().updateData((data) => {
    data.settings.companion = { ...prefs(data.settings.companion), ...value };
  });
}
export function summon(kind: 'reset' | 'hello' | 'show' = 'show') {
  change({ enabled: true, docked: 'none', ...(kind === 'reset' ? { x: undefined, y: undefined } : {}) });
  requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('whale:summon', { detail: kind })));
}
