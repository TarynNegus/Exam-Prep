// Usage: npm run content:import [file.json ...]
// With no arguments every JSON file in /content is imported. Each subject also gets
// the papers in its private pack, content/private/<same file name>, if there is one.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { importContent } from "../src/lib/import-content";
import { mergePrivatePapers, type PaperPack } from "../src/lib/private-content";

async function main() {
  const dir = join(__dirname, "..", "content");
  const files = process.argv.slice(2).length
    ? process.argv.slice(2)
    : readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => join(dir, f));

  const db = new PrismaClient();
  try {
    for (const file of files) {
      console.log(`Importing ${file}…`);
      const packPath = join(dir, "private", basename(file));
      const pack: PaperPack | null = existsSync(packPath) ? JSON.parse(readFileSync(packPath, "utf8")) : null;
      if (pack) console.log(`  with ${pack.papers.length} private paper(s) from ${packPath}`);
      const subject = mergePrivatePapers(JSON.parse(readFileSync(file, "utf8")), pack);
      const summary = await importContent(db, subject);
      console.log(`Imported ${summary.subject}: ${summary.topics} topics, ${summary.parts} question parts`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
