import type { GroupedData, Participant } from './types'

/** Finds the entry of a participant in a grouped list; returns the group name and the entry */
export function findEntry<T extends Participant>(data: GroupedData<T> | undefined, p: Participant): [string, T] | undefined {
  for (const [group, entries] of Object.entries(data ?? {})) {
    const entry = entries.find((e) => e.StartNumber === p.StartNumber)
    if (entry)
      return [group, entry]
  }
  return undefined
}
