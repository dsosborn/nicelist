const KEY = "nicelist-active-list";

export function rememberActiveList(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Private browsing can block storage. The open list still works for this visit.
  }
}

export function pickActiveList(lists: { id: string; isChild: boolean }[]) {
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem(KEY);
  } catch {
    remembered = null;
  }
  if (remembered && lists.some((item) => item.id === remembered)) return remembered;
  return (lists.find((item) => !item.isChild) ?? lists[0])?.id ?? null;
}
