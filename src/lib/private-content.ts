// Private paper packs: past papers converted for private study, kept apart from the
// original content files in content/private/<subject file name>, which git ignores.
// A pack holds only papers; they are added to the subject of the same file name at import.

import type { ContentFile } from "./content-schema";

export interface PaperPack {
  /** The subject's content file name in content/, e.g. "igcse-0610-biology.json". */
  subjectFile: string;
  papers: ContentFile["papers"];
}

type PaperKey = { component: string; series: string; variant: string };
const sameKey = (a: PaperKey, b: PaperKey) =>
  a.component === b.component && a.series === b.series && a.variant === b.variant;

/** Adds or replaces one paper in a list, matched by component, series and variant. */
export function withPaper<P extends PaperKey>(papers: P[], paper: P): P[] {
  return [...papers.filter((p) => !sameKey(p, paper)), paper];
}

/** The subject with the pack's papers added (a pack paper replaces a public one with the same key). */
export function mergePrivatePapers<S extends { papers: PaperKey[] }>(
  subject: S,
  pack: { papers: PaperKey[] } | null,
): S {
  if (!pack) return subject;
  return { ...subject, papers: pack.papers.reduce((papers, paper) => withPaper(papers, paper), subject.papers) };
}
