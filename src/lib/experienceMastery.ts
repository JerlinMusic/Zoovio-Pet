/** UI context checks; these do not grant any clinical access. */
export type MasterySelection = { id: string; scope: string };
export function resolveMasterySelection(selection: MasterySelection | null, scope: string): string {
  return selection?.scope === scope ? selection.id : '';
}
export function findCurrentHistoryEntry<T extends {key:string;petId:string}>(
  item: {key:string;petId:string}, activePetId:string, entries:readonly T[]
): T | undefined {
  if (!activePetId || !item.key || item.petId !== activePetId) return;
  return entries.find(entry => entry.key === item.key && entry.petId === activePetId);
}
