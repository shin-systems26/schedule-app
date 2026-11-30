import { WEEKDAYS, periodsFor } from './response-model.js?v=easy-input-1';
// Only a weekly pattern is reusable. Event-specific exceptions never leave the event.
export function cleanWeekly(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('曜日設定の形式が正しくありません。');
  const result = {};
  for (const day of WEEKDAYS) for (const period of periodsFor(day)) {
    const key = `${day}_${period.id}`;
    if (Object.hasOwn(value, key)) {
      if (!['yes', 'no', 'maybe'].includes(value[key])) throw Error('曜日設定に不正な回答があります。');
      result[key] = value[key];
    }
  }
  return result;
}
export function questionKey(title) {
  const value = String(title).normalize('NFKC').replace(/\s/g, '');
  if (['オンライン','オンラインでやる場合'].includes(value)) return 'online';
  if (['環境人間キャンパス','環境人間キャンパスでやる場合'].includes(value)) return 'env';
  if (['工学キャンパス','工学キャンパスでやる場合','姫路工学キャンパスでやる場合'].includes(value)) return 'eng';
  return `title:${value}`;
}
export function makeTemplate(groups, drafts) {
  return { version: 1, groups: groups.map(g => ({ title: g.title, weekly: cleanWeekly(drafts.get(g.id).weekly) })) };
}
export function matchTemplate(template, groups) {
  if (template?.version !== 1 || !Array.isArray(template.groups) || template.groups.length > 50) throw Error('保存された曜日設定を読み込めません。');
  const matches = new Map();
  for (const g of groups) {
    const key = questionKey(g.title);
    const sources = template.groups.filter(s => typeof s?.title === 'string' && questionKey(s.title) === key);
    // Ambiguous or renamed questions must not receive a guessed answer.
    if (sources.length === 1 && groups.filter(x => questionKey(x.title) === key).length === 1) matches.set(g.id, cleanWeekly(sources[0].weekly));
  }
  return matches;
}
