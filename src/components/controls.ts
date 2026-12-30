export const INPUT_CLASS =
  'w-full min-h-9 rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-400';

/** Fixed order, checked for color-blind separation on the panel surface. Limits compare to 3 plans. */
export const COMPARE_COLORS = ['#3987e5', '#d95926', '#199e70'] as const;

export function downloadJson(filename: string, json: string): void {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
