// 預設類別語意 key 清單——單一來源,AddBookModal/EditBookModal 的下拉選項、
// formatCategory 顯示映射都從這裡取,不再各自重複宣告。順序即下拉顯示順序。
export const CATEGORY_KEYS = ['fiction', 'essay', 'psychology', 'design', 'business', 'history', 'other']

// 顯示層 category 映射:值命中預設 key → 走 i18n;非預設 key(= 使用者自訂原字串)→ 原樣顯示。
export function formatCategory(value, t) {
  return CATEGORY_KEYS.includes(value) ? t(`category.${value}`) : value
}
