// Adds a reviewed draft paper to its subject file, or to the subject's private pack
// (content/private/<subject file>) if the draft was converted with --private.
// npm run content:merge -- content/drafts/0610-june-2024-22.json
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { contentFileSchema } from "../src/lib/content-schema";
import { mergePrivatePapers, withPaper, type PaperPack } from "../src/lib/private-content";

const draftPath = process.argv[2];
if (!draftPath) {
  console.error("Usage: npm run content:merge -- <draft.json>");
  process.exit(1);
}

const draft = JSON.parse(readFileSync(draftPath, "utf8"));
const subjectPath = join("content", draft.subjectFile);
const subject = JSON.parse(readFileSync(subjectPath, "utf8"));
const packPath = join("content", "private", draft.subjectFile);
const pack: PaperPack = existsSync(packPath)
  ? JSON.parse(readFileSync(packPath, "utf8"))
  : { subjectFile: draft.subjectFile, papers: [] };

// Validate the subject as it will be imported: public papers, private papers and this draft.
const target = draft.private ? { ...pack, papers: withPaper(pack.papers, draft.paper) } : null;
const updated = draft.private ? subject : { ...subject, papers: withPaper(subject.papers, draft.paper) };
const result = contentFileSchema.safeParse(mergePrivatePapers(updated, target ?? pack));
if (!result.success) {
  console.error("The draft has problems to fix first:");
  for (const issue of result.error.issues) console.error(`  - ${issue.message}`);
  process.exit(1);
}

if (target) {
  mkdirSync(join("content", "private"), { recursive: true });
  writeFileSync(packPath, JSON.stringify(target, null, 2) + "\n");
} else {
  writeFileSync(subjectPath, JSON.stringify(updated, null, 2) + "\n");
}
unlinkSync(draftPath);
console.log(`Added ${draft.paper.title} to ${target ? packPath : subjectPath}. Run npm run content:import to load it.`);
