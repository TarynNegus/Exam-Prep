import { describe, expect, it } from "vitest";
import { figureSchema } from "@/lib/content-schema";
import { mergePrivatePapers, withPaper } from "@/lib/private-content";

const paper = (component: string, series: string, variant: string, title = `${series} ${variant}`) => ({
  component,
  series,
  variant,
  title,
});

describe("private paper packs", () => {
  const subject = { name: "Biology", papers: [paper("2", "Sample", "A"), paper("4", "Sample", "A")] };

  it("adds a pack's papers to the subject", () => {
    const merged = mergePrivatePapers(subject, { papers: [paper("2", "June 2024", "22")] });
    expect(merged.papers.map((p) => `${p.component}/${p.series}/${p.variant}`)).toEqual([
      "2/Sample/A",
      "4/Sample/A",
      "2/June 2024/22",
    ]);
    expect(merged.name).toBe("Biology");
  });

  it("leaves the subject as it is with no pack, and keeps the original papers untouched", () => {
    expect(mergePrivatePapers(subject, null)).toBe(subject);
    mergePrivatePapers(subject, { papers: [paper("2", "June 2024", "22")] });
    expect(subject.papers).toHaveLength(2);
  });

  it("replaces a paper with the same component, series and variant", () => {
    const papers = withPaper([paper("2", "June 2024", "22", "old")], paper("2", "June 2024", "22", "new"));
    expect(papers.map((p) => p.title)).toEqual(["new"]);
  });
});

describe("figure sources", () => {
  const figure = (src: string) => figureSchema.safeParse({ src, alt: "A diagram" }).success;

  it("accepts files in public/figures and embedded images", () => {
    expect(figure("0625/circuit-1.svg")).toBe(true);
    expect(figure("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
  });

  it("rejects other URLs and embedded non-images", () => {
    expect(figure("https://example.com/a.png")).toBe(false);
    expect(figure("data:text/html;base64,PGgxPg==")).toBe(false);
    expect(figure("../secret.png")).toBe(false);
  });
});
