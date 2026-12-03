import type { MenuItem } from './types';

/** Separator between note tags and custom text on a line's `notes`. */
const SEP = ' · ';

/** One-tap notes the cashier can add to an item, by kind of item. */
export function quickNotes(item: MenuItem): string[] {
  if (item.kind === 'bowl') return ['Less rice', 'Sauce on the side', 'No sauce'];
  if (item.id === 'fries-overload') return ['No bacon', 'No cheese sauce', 'Less fries', 'Sauce on the side'];
  if (item.kind === 'fries') return ['Less fries', 'No salt', 'No dip'];
  if (item.kind === 'slushie') return ['Less ice', 'Less sweet', 'No topping'];
  if (item.kind === 'cookie') return ['Warm it up'];
  return [];
}

/** The separate parts of a line's notes (one-tap tags and any custom text). */
export function noteTags(notes: string | undefined): string[] {
  return (notes ?? '')
    .split(SEP)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Add the tag if it is not there, remove it if it is. Other tags and custom text stay. */
export function toggleNote(notes: string | undefined, tag: string): string | undefined {
  const tags = noteTags(notes);
  const next = tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
  return next.length ? next.join(SEP) : undefined;
}

/** Replace the custom (typed) part of the notes, keeping the one-tap tags of this item. */
export function setCustomNote(notes: string | undefined, custom: string, quick: string[]): string | undefined {
  const tags = noteTags(notes).filter((t) => quick.includes(t));
  const text = custom.replace(/\s+/g, ' ').trim().slice(0, 80);
  const next = text ? [...tags, text] : tags;
  return next.length ? next.join(SEP) : undefined;
}

/** The typed part of the notes (everything that is not a one-tap tag). */
export function customNote(notes: string | undefined, quick: string[]): string {
  return noteTags(notes)
    .filter((t) => !quick.includes(t))
    .join(SEP);
}
