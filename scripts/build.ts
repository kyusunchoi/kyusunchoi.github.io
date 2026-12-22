// 렌더 전에 실행된다(_quarto.yml 의 pre-render). data/*.yml → _generated/*
// 직접 고칠 파일은 data/*.yml 과 *.qmd 이고, _generated 안의 파일은 고치지 않는다.

import { ensureDirSync } from "stdlib/fs";
import {
  articleList, bookList, cvHead, cvRecord, featuredBook, findings, glance, hero, jsonLd, legend, load, path,
  pressList, publicationTally, reportList, shelfIntro, shelves, type StrandKey, videos,
} from "./site.ts";

const OUT = "_generated";
ensureDirSync(OUT);

/** 내용이 달라졌을 때만 쓴다. 미리보기가 같은 파일을 두고 계속 다시 그리는 일을 막는다. */
function write(name: string, text: string) {
  const file = `${OUT}/${name}`;
  let old = "";
  try { old = Deno.readTextFileSync(file); } catch { /* 처음 만드는 파일 */ }
  if (old !== text) Deno.writeTextFileSync(file, text);
}
const block = (name: string, html: string) => write(`${name}.md`, "```{=html}\n" + html + "\n```\n");

const d = load();

for (const lang of ["en", "ko"] as const) {
  block(`hero-${lang}`, hero(d, lang));
  block(`shelves-${lang}`, `<section class="shelves band" aria-labelledby="work">\n${shelfIntro(d, lang)}\n${shelves(d, lang)}\n</section>`);
  block(`book-${lang}`, featuredBook(d, lang));
  block(`path-${lang}`, path(d, lang));
  block(`glance-${lang}`, glance(d, lang));
  block(`videos-${lang}`, videos(d, lang));
  block(`findings-home-${lang}`, findings(d, (a) => a.selected !== undefined, lang, true));
}

for (const s of ["careers", "ventures", "transition", "wider"] as const) {
  block(`findings-${s}`, findings(d, (a) => a.strand === s));
}

write("publication-tally.md", publicationTally(d) + "\n");
const used = (list: { strand?: StrandKey }[]) => [...new Set(list.map((w) => w.strand))].filter((k) => k !== undefined);
block("legend-publications", legend(d, used(d.articles), true));
block("legend-reports", legend(d, used(d.reports), true));
block("legend-books", legend(d, used(d.books)));
block("legend-media", legend(d, used([...d.media.columns, ...d.media.coverage])));
block("legend-cv", legend(d, ["careers", "ventures", "transition"]));
block("articles-press", articleList(d, (a) => a.group === "press"));
block("articles-ssci", articleList(d, (a) => a.group === "ssci"));
const years = [...new Set(d.articles.filter((a) => a.group === "kci").map((a) => a.year))].sort((a, b) => b - a);
write(
  "articles-kci.md",
  years.map((y) => `### ${y} {#kci-${y}}\n\n\`\`\`{=html}\n${articleList(d, (a) => a.group === "kci" && a.year === y, 4)}\n\`\`\`\n`).join("\n"),
);
block("books", bookList(d));
block("reports", reportList(d));
block("columns", pressList(d, "columns"));
block("coverage", pressList(d, "coverage"));
block("cv-head", cvHead(d));
write("cv-record.html", cvRecord(d));

for (const page of ["home", "ko", "publications", "books", "reports", "media", "cv", "research"] as const) {
  write(`head-${page}.html`, jsonLd(d, page));
}

const missing = [...d.articles, ...d.books, ...d.reports].filter((w) => {
  try { Deno.statSync(`images/covers/${w.id}.webp`); return false; } catch { return true; }
});
console.log(`data: 논문 ${d.articles.length}, 책 ${d.books.length}, 보고서 ${d.reports.length}`);
if (missing.length) console.log(`표지 그림이 없어 제목으로 만든 표지를 쓰는 항목: ${missing.map((w) => w.id).join(", ")}`);
