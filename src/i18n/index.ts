import { zhCN } from './zh-CN';

export type Locale = 'zh-CN';

const dictionaries = {
  'zh-CN': zhCN,
};

let currentLocale: Locale = 'zh-CN';

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function t() {
  return dictionaries[currentLocale];
}
