import { useSyncExternalStore } from 'react';
import messages from './en.json';
type Language = 'en' | 'ru';
const key = 'rosenzu.language';
const listeners = new Set<() => void>();
let language: Language = localStorage.getItem(key) === 'ru' ? 'ru' : 'en';
function updateDocument() {
  document.documentElement.lang = language;
  document.title = language === 'ru' ? 'RosenZu — дорожные карты' : 'RosenZu — Roadmaps';
}
updateDocument();
export function setLanguage(next: Language) {
  localStorage.setItem(key, next);
  language = next;
  updateDocument();
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useLanguage() {
  return useSyncExternalStore(subscribe, () => language);
}
export function locale() {
  return language === 'en' ? 'en-US' : 'ru-RU';
}
export function tr(key: string) {
  return language === 'en' && Object.hasOwn(messages, key)
    ? messages[key as keyof typeof messages]
    : key;
}
