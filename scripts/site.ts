// data/*.yml 을 읽어 HTML 조각과 구조화 데이터를 만드는 함수 모음.
// build.ts(렌더 전)와 finish.ts(렌더 후)가 함께 쓴다.

import { parse } from "stdlib/yaml";

// ---------------------------------------------------------------- 자료형

export type StrandKey = "careers" | "ventures" | "transition" | "wider";
export type Lang = "en" | "ko";

interface Base {
  id: string;
  strand: StrandKey;
  year: number;
  date?: unknown;
  title: string;
}
export interface Article extends Base {
  group: "press" | "ssci" | "kci";
  role: "sole" | "first" | "corresponding" | "coauthor";
  title_en?: string;
  authors: string[];
  journal: string;
  journal_en?: string;
  volume?: number;
  issue?: number;
  pages?: string;
  doi?: string;
  index: string;
  award?: string;
  award_ko?: string;
  note?: string;
  finding?: string;
  finding_ko?: string;
  selected?: number;
}
export interface Link { label: string; label_ko?: string; url: string }
export interface Book extends Base {
  featured?: boolean;
  gloss?: string;
  original?: string;
  original_authors?: string[];
  original_publisher?: string;
  role: "translator" | "chapter" | "coauthor";
  contribution: string;
  contribution_ko: string;
  award?: string;
  award_ko?: string;
  publisher?: string;
  publisher_en?: string;
  isbn?: string;
  pages?: number;
  links?: Link[];
}
export interface Report extends Base {
  gloss: string;
  issuer: string;
  issuer_en: string;
  series?: string;
  role?: string;
  role_ko?: string;
  note?: string;
  link?: Link;
}
export interface Press {
  strand?: StrandKey;
  date: unknown; outlet: string; outlet_ko?: string; title: string; gloss: string;
  detail?: string; url?: string; book?: string;
}
export interface Video { date: unknown; youtube: string; channel: string; title: string; gloss: string }
// deno-lint-ignore no-explicit-any
export type Profile = Record<string, any>;

export interface Data {
  articles: Article[]; books: Book[]; reports: Report[];
  media: { columns: Press[]; coverage: Press[]; videos: Video[] };
  profile: Profile;
}

// ---------------------------------------------------------------- 읽기와 검사

const STRANDS: StrandKey[] = ["careers", "ventures", "transition", "wider"];

export function load(root = "."): Data {
  const y = (f: string) => parse(Deno.readTextFileSync(`${root}/data/${f}.yml`));
  const d = {
    articles: y("articles"), books: y("books"), reports: y("reports"),
    media: y("media"), profile: y("profile"),
  } as Data;

  const seen = new Set<string>();
  for (const w of [...d.articles, ...d.books, ...d.reports]) {
    if (!w.id || !w.title || !w.year) throw new Error(`data: id, title, year 가 필요합니다 → ${JSON.stringify(w).slice(0, 120)}`);
    if (seen.has(w.id)) throw new Error(`data: id 가 겹칩니다 → ${w.id}`);
    if (!STRANDS.includes(w.strand)) throw new Error(`data: strand 값을 확인하세요 → ${w.id}: ${w.strand}`);
    seen.add(w.id);
  }
  for (const p of [...d.media.columns, ...d.media.coverage]) {
    if (p.book && !seen.has(p.book)) throw new Error(`media.yml: 없는 책 id 입니다 → ${p.book}`);
    if (p.strand && !STRANDS.includes(p.strand)) throw new Error(`media.yml: strand 값을 확인하세요 → ${p.title}: ${p.strand}`);
  }
  return d;
}

export function counts(d: Data) {
  const published = d.articles.filter((a) => a.group !== "press");
  return {
    articles: published.length,
    press: d.articles.length - published.length,
    all: d.articles.length,
    ssci: published.filter((a) => a.group === "ssci").length,
    lead: published.filter((a) => a.role !== "coauthor").length,
    books: d.books.length,
    contributed: d.books.filter((b) => b.role !== "translator").length,
    honoured: d.books.filter((b) => b.award).length,
    reports: d.reports.length,
  };
}

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const inWords = (n: number) => NUMBERS[n] ?? String(n);

/** {articles} 같은 자리를 센 값으로 바꾼다. 영문에서는 작은 수를 낱말로 적는다. */
export function fill(text: string, d: Data, lang: Lang = "en"): string {
  const c = counts(d) as Record<string, number>;
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in c ? (lang === "en" ? inWords(c[k]) : String(c[k])) : m));
}

// ---------------------------------------------------------------- 글자 다루기

export const esc = (s: unknown) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const nb = (s: string) => `<span class="nb">${s}</span>`;

/** 도입·적용처럼 가운뎃점으로 묶인 말과 2026~2028 같은 기간이 줄 끝에서 갈라지지 않게 한다. 긴 말은 가운뎃점 뒤에서만 갈라지게 한다. */
const text = (s: string) =>
  esc(s).replace(/[가-힣A-Za-z]+(?:·[가-힣A-Za-z]+)+/g, (m) => (m.length <= 13 ? nb(m) : m.replace(/([가-힣A-Za-z]·)/g, (x) => nb(x))))
    .replace(/A-DeepTech|K-means|\d+[년월일]?[~–]\d+[년월일]?/g, nb);

/** DOI가 길어 줄이 바뀔 때 빗금 뒤나 마침표 앞에서만 갈라지게 한다. */
const doiText = (s: string) => esc(s).replace(/\//g, "/<wbr>").replace(/\./g, "<wbr>.");

const HANGUL = /[가-힣]/;
const mostlyKorean = (s: string) => (s.match(/[가-힣]/g)?.length ?? 0) > s.replace(/\s/g, "").length * 0.3;

/** 영문 쪽에 섞인 한글 구간에 lang="ko" 를 붙인다. 글꼴 선택과 낱말 줄바꿈, 화면낭독에 필요하다. */
function mark(s: string): string {
  if (!HANGUL.test(s)) return text(s);
  if (mostlyKorean(s)) return `<span lang="ko">${text(s)}</span>`;
  return esc(s).replace(/[「『가-힣](?:[가-힣\s·,:~0-9「」『』-]*[가-힣」』])?/g, (m) => `<span lang="ko">${m}</span>`);
}
const langOf = (s: string) => (mostlyKorean(s) ? ' lang="ko"' : ' lang="en"');

export function iso(d: unknown): string | undefined {
  if (d === undefined || d === null) return undefined;
  return d instanceof Date ? d.toISOString().slice(0, 10) : String(d);
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function showDate(d: unknown, lang: Lang): string {
  const [y, m, day] = (iso(d) ?? "").split("-").map(Number);
  if (lang === "ko") return `${y}년${m ? ` ${m}월` : ""}${day ? ` ${day}일` : ""}`;
  return `${day ? `${day} ` : ""}${m ? `${MONTHS[m - 1]} ` : ""}${y}`;
}
const stamp = (d: unknown) => `${iso(d)}`;
const byNewest = (a: { date?: unknown; year?: number }, b: { date?: unknown; year?: number }) =>
  (iso(b.date) ?? `${b.year}`).localeCompare(iso(a.date) ?? `${a.year}`);

const ME = new Set(["Kyu-Sun Choi", "최규선"]);
const authors = (list: string[]) =>
  list.map((n) => (ME.has(n) ? `<strong class="nb">${mark(n)}</strong>` : mark(n))).join(", ");

// ---------------------------------------------------------------- 표지

/** WebP 머리글에서 크기를 읽는다. width/height 를 적어 두면 그림이 늦게 떠도 글이 밀리지 않는다. */
function webpSize(path: string): [number, number] {
  const b = Deno.readFileSync(path);
  const v = new DataView(b.buffer);
  const tag = new TextDecoder().decode(b.slice(12, 16));
  if (tag === "VP8 ") return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
  if (tag === "VP8L") {
    const n = v.getUint32(21, true);
    return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1];
  }
  return [(v.getUint32(24, true) & 0xffffff) + 1, (v.getUint32(27, true) & 0xffffff) + 1];
}

export const coverPath = (id: string, small = false) => `images/covers/${small ? "sm/" : ""}${id}.webp`;
const exists = (p: string) => { try { Deno.statSync(p); return true; } catch { return false; } };

function cover(w: { id: string; title: string }, venue: string, opt: { small?: boolean; eager?: boolean } = {}): string {
  const p = coverPath(w.id, opt.small);
  if (!exists(p)) {
    const short = w.title.split(/: |\? /)[0];
    venue = venue.match(/\(([A-Z]{3,})\)/)?.[1] ?? venue;
    return `<span class="cover cover-type" aria-hidden="true"><span class="cover-type-title"${langOf(short)}>${esc(short)}</span> <span class="cover-type-venue"${langOf(venue)}>${esc(venue)}</span></span>`;
  }
  const [iw, ih] = webpSize(p);
  const wide = iw > ih * 1.2 ? " cover-wide" : "";
  return `<img class="cover${wide}" src="${p}" width="${iw}" height="${ih}" alt="" ${opt.eager ? "" : 'loading="lazy" '}decoding="async">`;
}

// ---------------------------------------------------------------- 서가

type Work = { kind: "article" | "book" | "report"; id: string; strand: StrandKey; year: number; date?: unknown; title: string; en: string; venue: string; tile?: string; page: string };

export function works(d: Data): Work[] {
  return [
    ...d.articles.map((a): Work => ({ kind: "article", ...pick(a), en: a.title_en ?? a.title, venue: a.journal, page: "publications.html" })),
    ...d.books.map((b): Work => ({ kind: "book", ...pick(b), en: b.original ?? b.gloss ?? b.title, venue: b.publisher ?? "", page: "books.html" })),
    ...d.reports.map((r): Work => ({ kind: "report", ...pick(r), en: r.gloss, venue: r.issuer, tile: r.issuer_en, page: "reports.html" })),
  ];
}
const pick = (w: Base) => ({ id: w.id, strand: w.strand, year: w.year, date: w.date, title: w.title });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function workLink(w: Work, lang: Lang): string {
  const title = lang === "ko" ? w.title : w.en;
  const label = `${title}. ${w.venue ? `${w.venue}, ` : ""}${w.year}`;
  return `<a class="work work-${w.kind}" href="${w.page}#${w.id}" aria-label="${esc(label)}">${cover(w, w.tile ?? w.venue, { small: true })}<span class="cap" aria-hidden="true"><span class="cap-title">${mark(title)}</span> <span class="cap-venue">${mark(w.venue)}${w.venue ? ", " : ""}${w.year}</span></span></a>`;
}

export function shelves(d: Data, lang: Lang): string {
  const all = works(d).sort(byNewest);
  const parts = STRANDS.map((key) => {
    const s = d.profile.strands[key];
    const items = all.filter((w) => w.strand === key);
    const n = (k: Work["kind"]) => items.filter((w) => w.kind === k).length;
    const tally = lang === "ko"
      ? [n("article") && `논문 ${n("article")}편`, n("book") && `책 ${n("book")}권`, n("report") && `보고서 ${n("report")}편`]
      : [n("article") && plural(n("article"), "article", "articles"), n("book") && plural(n("book"), "book", "books"), n("report") && plural(n("report"), "report", "reports")];
    const more = key === "wider" ? "" : lang === "ko" ? "" : ` <a href="research.html#${key}">About this strand</a>`;
    return `<section class="shelf strand-${key}" id="${key}" aria-labelledby="${key}-name">
<div class="shelf-head">
<h3 id="${key}-name">${esc(lang === "ko" ? s.name_ko : s.name)}</h3>
<p>${esc(lang === "ko" ? s.question_ko : s.question)}</p>
<p class="shelf-tally">${tally.filter(Boolean).join(", ")}.${more}</p>
</div>
<ol class="shelf-row" aria-label="${esc(lang === "ko" ? `${s.name_ko} 표지 목록` : `Covers: ${s.name}`)}">
${items.map((w) => `<li>${workLink(w, lang)}</li>`).join("\n")}
</ol>
</section>`;
  });
  return parts.join("\n");
}

// ---------------------------------------------------------------- 첫 화면

const PROFILE_LINKS = (p: Profile, lang: Lang): Link[] => [
  { label: lang === "ko" ? "이메일" : "Email", url: `mailto:${p.email}` },
  { label: "Google Scholar", url: `https://scholar.google.com/citations?user=${p.ids.scholar}&hl=en` },
  { label: "ORCID", url: `https://orcid.org/${p.ids.orcid}` },
];

export function hero(d: Data, lang: Lang): string {
  const p = d.profile, s = p.strands;
  const strand = (k: StrandKey, phrase: string) => `<a class="thread strand-${k}" href="#${k}">${text(phrase)}</a>`;
  const thesis = lang === "ko"
    ? `약속은 왜 실행으로 이어지지 못하는가. ${strand("careers", "과학기술인의 경력")}, ${strand("ventures", "벤처의 스케일업")}, ${strand("transition", "녹색·디지털 전환")}에서 그 까닭을 연구합니다.`
    : `I study why stated commitment so often fails to become realized action: ${strand("careers", s.careers.phrase)}, ${strand("ventures", s.ventures.phrase)}, and ${strand("transition", s.transition.phrase)}.`;
  const role = lang === "ko"
    ? `${p.job.org_ko} ${p.job.unit_ko} ${p.job.title_ko}`
    : `${p.job.title}, ${p.job.unit}, ${p.job.org}`;
  const h1 = lang === "ko"
    ? `<h1><span class="name">${p.name_ko}</span> <span class="name" lang="en">${esc(p.name)}</span></h1>`
    : `<h1><span class="name">${esc(p.name)}</span> <span class="name" lang="ko">${p.name_ko}</span></h1>`;
  const method = lang === "ko"
    ? "국가 패널조사와 기업 공시자료를 바탕으로 구조방정식 모형과 퍼지셋 질적비교분석(fsQCA) 등을 써서 실증 연구합니다."
    : "The work is empirical and quantitative, built on national panel surveys, firm-level disclosure data, and configurational methods.";
  const links = [
    ...PROFILE_LINKS(p, lang),
    lang === "ko" ? { label: "영문 이력서(CV)", url: "cv.html" } : { label: "CV", url: "cv.html" },
  ];
  const [w, h] = webpSize(p.photo);
  // quarto-title-block 이 없으면 Quarto 가 첫 h1 을 본문 밖으로 옮긴다.
  return `<header class="hero quarto-title-block">
<div class="hero-name">
${h1}
<p class="hero-role">${esc(role)}</p>
</div>
<img class="portrait" src="${p.photo}" width="${w}" height="${h}" alt="${lang === "ko" ? "최규선 연구교수 사진" : "Portrait of Kyu-Sun Choi"}" fetchpriority="high">
<div class="hero-text">
<p class="hero-thesis">${thesis}</p>
<p class="hero-method">${esc(method)}</p>
<ul class="link-row">${links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join("")}</ul>
</div>
</header>`;
}

export function shelfIntro(d: Data, lang: Lang): string {
  const c = counts(d);
  return lang === "ko"
    ? `<div class="section-head"><h2 id="work">연구 주제별로 꽂은 책장</h2>
<p>논문 ${c.all}편(게재 예정 ${c.press}편 포함), 책 ${c.books}권, 공개 정책보고서 ${c.reports}편입니다. <span class="on-hover">표지에 커서를 올리면 제목이 보입니다.</span> 표지를 누르면 자세한 서지정보로 이동합니다.</p></div>
<a class="skip-covers visually-hidden-focusable" href="#findings">표지 목록 건너뛰기</a>`
    : `<div class="section-head"><h2 id="work">The work, shelved by research strand</h2>
<p>${c.all} journal articles (${inWords(c.press)} in press), ${inWords(c.books)} books and ${c.reports} public policy reports. <span class="on-hover">Point to a cover to see its title.</span> Open a cover for the full record.</p></div>
<a class="skip-covers visually-hidden-focusable" href="#findings">Skip the covers</a>`;
}

export function featuredBook(d: Data, lang: Lang): string {
  const b = d.books.find((x) => x.featured);
  if (!b) return "";
  const links = (b.links ?? []).map((l, i) => `<li><a${i === 0 ? ' class="first"' : ""} href="${esc(l.url)}">${esc(lang === "ko" ? l.label_ko ?? l.label : l.label)}</a></li>`).join("");
  const by = (b.original_authors ?? []).join(", ");
  const text = lang === "ko"
    ? `<p>${esc(by)}의 <cite lang="en">${esc(b.original)}</cite>(${b.original_publisher})를 옮기고 쓴 한국어판입니다. ${showDate(b.date, "ko")} ${b.publisher}에서 펴냈고, 아산나눔재단이 후원했습니다.</p>
<p>아주대학교 대학원의 딥테크 창업 교과목 <span lang="en">${nb("A-DeepTech")} Venture Lab</span>이 이 책을 교재로 씁니다. 24단계를 직접 따라 해 볼 수 있는 실습 자료는 별도 사이트에 있습니다.</p>`
    : `<p>I translated and wrote the Korean edition of <cite>${esc(b.original)}</cite> by ${esc(by)} (${b.original_publisher}). ${b.publisher_en} published it on ${showDate(b.date, "en")} with support from the Asan Nanum Foundation.</p>
<p>It is the core text of ${nb("A-DeepTech")} Venture Lab, the graduate deep-tech entrepreneurship course I teach at Ajou University. Worksheets and exercises for each of the 24 steps are on the companion site.</p>`;
  const [main, sub] = b.title.split(": ");
  return `<section class="feature band strand-${b.strand}" aria-labelledby="feature-name">
<div class="feature-inner">
<a class="stand" href="books.html#${b.id}" aria-label="${esc(b.title)}">${cover(b, b.publisher ?? "")}</a>
<div class="feature-text">
<h2 id="feature-name" lang="ko">${esc(main)}</h2>
<p class="feature-sub" lang="ko">${esc(sub ?? "")}</p>
${text}
<ul class="link-row">${links}</ul>
</div>
</div>
</section>`;
}

const ROLE = {
  en: { sole: "Sole author", first: "First author", corresponding: "Corresponding author", coauthor: "" },
  ko: { sole: "단독 저자", first: "제1저자", corresponding: "교신저자", coauthor: "" },
};

const where = (a: Article) =>
  `${a.volume ? ` ${a.volume}${a.issue ? `(${a.issue})` : ""}` : ""}${a.pages ? `${a.volume ? "," : ""} ${a.pages}` : ""}`;

/** 요약이 붙은 논문. 연구 쪽에서는 이어서, 첫 화면에서는 연구 주제별로 묶어서 보여 준다. */
export function findings(d: Data, choose: (a: Article) => boolean, lang: Lang = "en", byStrand = false): string {
  const ko = lang === "ko", level = byStrand ? 4 : 3;
  const list = d.articles.filter((a) => (ko ? a.finding_ko : a.finding) && choose(a))
    .sort((a, b) => (a.selected ?? 99) - (b.selected ?? 99) || byNewest(a, b));
  const entry = (a: Article) => {
    const status = a.group === "press" ? (ko ? "게재 예정" : "in press") : a.year;
    const award = ko ? a.award_ko : a.award;
    return `<article class="finding strand-${a.strand}">
<a class="stand" href="publications.html#${a.id}" tabindex="-1" aria-hidden="true">${cover(a, a.journal)}</a>
<div>
<h${level}><a href="publications.html#${a.id}">${mark(ko ? a.title : a.title_en ?? a.title)}</a></h${level}>
<p class="venue"><cite>${mark(a.journal)}</cite>, ${status}${a.group === "ssci" ? ", SSCI" : ""}</p>
<p>${text((ko ? a.finding_ko : a.finding)!)}</p>${award ? `\n<p class="award">${text(award)}</p>` : ""}
</div>
</article>`;
  };
  if (!byStrand) return `<div class="findings">\n${list.map(entry).join("\n")}\n</div>`;
  return `<div class="findings by-strand">
${STRANDS.filter((k) => list.some((a) => a.strand === k)).map((k) => {
    const s = d.profile.strands[k];
    return `<section class="finding-group strand-${k}" aria-labelledby="found-${k}">
<h3 class="sign" id="found-${k}">${esc(ko ? s.name_ko : s.name)}</h3>
${list.filter((a) => a.strand === k).map(entry).join("\n")}
</section>`;
  }).join("\n")}
</div>`;
}

/** 논문 쪽 첫머리의 편수. 데이터에서 센다. */
export function publicationTally(d: Data): string {
  const c = counts(d);
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const { scholar, orcid, scopus, wos } = d.profile.ids;
  return `${c.articles} peer-reviewed articles are published, ${c.lead} of them with Choi as first or corresponding author.${c.press ? ` ${cap(inWords(c.press))} more ${c.press === 1 ? "has" : "have"} been accepted.` : ""} The record is also indexed at [Google Scholar](https://scholar.google.com/citations?user=${scholar}&hl=en), [ORCID](https://orcid.org/${orcid}) (${orcid}), Scopus (author ID ${scopus}) and Web of Science (${wos}).`;
}

export function path(d: Data, lang: Lang): string {
  const now = lang === "ko" ? "현재" : "present";
  // deno-lint-ignore no-explicit-any
  return `<ol class="path">${d.profile.path.map((s: any) => `
<li style="--span:${s.span}"><p class="path-when">${s.from}–${s.to === "present" ? now : s.to}</p>
<p class="path-org">${esc(lang === "ko" ? s.org_ko : s.org)}</p>
<p class="path-did">${esc(lang === "ko" ? s.did_ko : s.did)}</p></li>`).join("")}
</ol>`;
}

type Counted = "articles" | "reports" | "books";

/** 실적 한 건을 책등 하나로 그린다. 논문은 제1·교신·단독 저자일 때 더 높고, 게재 예정이면 테두리만 있다. */
function spines(d: Data, kind: Counted): string {
  const due = (w: Base) => kind === "articles" && (w as Article).group === "press";
  const less = (w: Base) => kind === "articles" && (w as Article).role === "coauthor";
  let n = 0;
  return STRANDS.map((key) => {
    const run = (d[kind] as Base[]).filter((w) => w.strand === key)
      .sort((a, b) => Number(due(a)) - Number(due(b)) || Number(less(a)) - Number(less(b)) || byNewest(a, b));
    if (!run.length) return "";
    const first = n;
    n += run.length;
    return `<span class="run strand-${key}" style="--n:${first}">${run.map((w, i) => `<i${due(w) ? ' class="due"' : less(w) ? ' class="less"' : ""} style="--n:${first + i}"></i>`).join("")}</span>`;
  }).join("");
}

/** 첫 화면의 '한눈에 보는 이력'. 아래 책장을 멀리서 본 모습으로 편수를 보여 주고, 나머지 이력을 잇는다. */
export function glance(d: Data, lang: Lang): string {
  const ko = lang === "ko", s = d.profile.strands, c = counts(d) as Record<string, number>;
  // deno-lint-ignore no-explicit-any
  const list = (ko ? d.profile.facts_ko : d.profile.facts) as any[];
  const title = esc(d.books.find((b) => b.original)?.original ?? "");
  const say = (t: string) => {
    const x = fill(t, d, lang), html = mark(x[0].toUpperCase() + x.slice(1));
    return title ? html.replace(title, `<cite>${title}</cite>`) : html;
  };
  const most = Math.max(d.articles.length, d.reports.length, d.books.length);
  return `<section class="glance" aria-labelledby="at-a-glance">
<div class="plate">
<div class="glance-head">
<h2 id="at-a-glance">${ko ? "한눈에 보는 이력" : "At a glance"}</h2>
<ul class="keys" aria-label="${ko ? "연구 주제" : "Research strands"}">${STRANDS.map((k) => `<li class="strand-${k}"><a href="#${k}">${text(ko ? s[k].name_ko : s[k].name)}</a></li>`).join("")}</ul>
</div>
<dl class="tallies" style="--most:${most}">
${list.filter((f) => f.count).map((f) => `<div class="tally tally-${f.count}">
<dt><a href="${f.href}">${esc(f.term)}</a></dt>
<dd class="count">${c[f.count]}${f.unit ? `<span class="unit">${esc(f.unit)}</span>` : ""}</dd>
<dd class="spines" aria-hidden="true">${spines(d, f.count)}</dd>
<dd>${say(f.text)}</dd>
</div>`).join("\n")}
</dl>
</div>
<dl class="facts">
${list.filter((f) => !f.count).map((f) => `<div><dt>${esc(f.term)}</dt><dd class="fact-lead"><a href="${f.href}">${mark(f.lead)}</a></dd><dd>${say(f.text)}</dd></div>`).join("\n")}
</dl>
</section>`;
}

export function videos(d: Data, lang: Lang, level = 3): string {
  return `<div class="videos">
${[...d.media.videos].sort(byNewest).map((v) => `<article class="video">
<a class="still" href="https://www.youtube.com/watch?v=${v.youtube}" tabindex="-1" aria-hidden="true"><img src="images/video/${v.youtube}.webp" width="640" height="360" alt="" loading="lazy" decoding="async"><span class="play" aria-hidden="true"></span></a>
<h${level}${langOf(v.title)}><a href="https://www.youtube.com/watch?v=${v.youtube}">${text(v.title)}</a></h${level}>
${lang === "ko" ? "" : `<p class="gloss">${esc(v.gloss)}</p>\n`}<p class="venue">${esc(v.channel)}, <time datetime="${stamp(v.date)}">${showDate(v.date, lang)}</time></p>
</article>`).join("\n")}
</div>`;
}

// ---------------------------------------------------------------- 논문 쪽

function articleEntry(a: Article, level: number): string {
  const url = a.doi ? `https://doi.org/${a.doi}` : undefined;
  const title = url ? `<a href="${url}">${text(a.title)}</a>` : text(a.title);
  const thumb = cover(a, a.journal);
  const tail = [
    a.group === "press" ? undefined : a.index.replace("우수등재", "excellent accredited journal").replace("등재후보", "candidate journal"),
    ROLE.en[a.role] || undefined,
  ].filter(Boolean).join(". ");
  return `<article class="entry strand-${a.strand}" id="${a.id}">
${url ? `<a class="stand" href="${url}" tabindex="-1" aria-hidden="true">${thumb}</a>` : `<span class="stand">${thumb}</span>`}
<div class="entry-body">
<h${level}${langOf(a.title)}>${title}</h${level}>${a.title_en ? `\n<p class="gloss" lang="en">${text(a.title_en)}</p>` : ""}
<p class="byline">${authors(a.authors)}</p>
<p class="venue"><cite>${mark(a.journal)}</cite>${a.journal_en ? ` (${esc(a.journal_en)})` : ""}${text(where(a))}, ${a.group === "press" ? "in press" : `<time datetime="${iso(a.date) ?? a.year}">${a.year}</time>`}.${tail ? ` ${tail}.` : ""}</p>${a.finding ? `\n<p class="says">${esc(a.finding)}</p>` : ""}${a.award ? `\n<p class="award">${esc(a.award)}${a.award_ko ? `. <span lang="ko">${text(a.award_ko)}</span>` : ""}</p>` : ""}${a.note ? `\n<p class="note">${esc(a.note)}</p>` : ""}${url ? `\n<p class="links"><a href="${url}">doi:${doiText(a.doi!)}</a></p>` : ""}
</div>
</article>`;
}

/** 최신 연도부터 늘어놓고, 같은 해 안에서는 제1·교신·단독 저자 논문을 먼저 둔다. */
const byYearLeadFirst = (a: Article, b: Article) =>
  b.year - a.year || Number(a.role === "coauthor") - Number(b.role === "coauthor") || byNewest(a, b);

export const articleList = (d: Data, choose: (a: Article) => boolean, level = 3) =>
  `<div class="entries">\n${d.articles.filter(choose).sort(byYearLeadFirst).map((a) => articleEntry(a, level)).join("\n")}\n</div>`;

/** 연구 주제의 색을 알려 주는 표. filter 를 켜면 주제를 골라 볼 수 있다(_includes/site.html). */
export function legend(d: Data, keys: StrandKey[], filter = false): string {
  const s = d.profile.strands;
  return `<ul class="legend${filter ? " legend-filter" : ""}" aria-label="Research strands">${STRANDS.filter((k) => keys.includes(k)).map((k) => `<li class="strand-${k}"><span class="sign">${esc(s[k].name)}</span></li>`).join("")}</ul>`;
}

// ---------------------------------------------------------------- 책 쪽

function bookEntry(b: Book): string {
  const [main, sub] = b.title.split(": ");
  const made = [
    b.publisher ? `${mark(b.publisher)}${b.publisher_en ? ` (${esc(b.publisher_en)})` : ""}` : undefined,
    b.date ? `<time datetime="${stamp(b.date)}">${showDate(b.date, "en")}</time>` : String(b.year),
    b.pages ? `${b.pages} pages` : undefined,
    b.isbn ? `<span class="nb">ISBN ${b.isbn}</span>` : undefined,
  ].filter(Boolean).join(", ");
  const from = b.original
    ? `<p class="gloss" lang="en">Korean edition of <cite>${esc(b.original)}</cite> (${b.original_publisher}) by ${esc((b.original_authors ?? []).join(", "))}</p>`
    : b.gloss ? `<p class="gloss" lang="en">${esc(b.gloss)}</p>` : "";
  return `<article class="book strand-${b.strand}${b.featured ? " book-featured" : ""}" id="${b.id}">
<div class="stand">${cover(b, b.publisher ?? "", { eager: b.featured })}</div>
<div class="book-body">
<h2 lang="ko">${text(main)}</h2>${sub ? `\n<p class="book-sub" lang="ko">${text(sub)}</p>` : ""}
${from}
<p>${mark(b.contribution)}${/[.」)]$/.test(b.contribution) ? "" : "."}</p>${b.award ? `\n<p class="award">${esc(b.award)}</p>` : ""}
<p class="venue">${made}</p>
${b.links?.length ? `<ul class="link-row">${b.links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join("")}</ul>` : ""}
</div>
</article>`;
}
export const bookList = (d: Data) => `<div class="books">\n${d.books.map(bookEntry).join("\n")}\n</div>`;

// ---------------------------------------------------------------- 보고서 쪽

function reportEntry(r: Report, year = ""): string {
  const thumb = cover(r, r.issuer_en);
  return `<article class="report strand-${r.strand}" id="${r.id}" data-year="${r.year}">${year}
${r.link ? `<a class="stand" href="${esc(r.link.url)}" tabindex="-1" aria-hidden="true">${thumb}</a>` : `<span class="stand">${thumb}</span>`}
<h3 lang="ko">${r.link ? `<a href="${esc(r.link.url)}">${text(r.title)}</a>` : text(r.title)}</h3>
<p class="gloss" lang="en">${esc(r.gloss)}</p>
<p class="venue"><span lang="ko">${esc(r.issuer)}</span>, ${esc(r.issuer_en)}${r.series ? `. ${mark(r.series)}` : ""}, ${iso(r.date) ? showDate(iso(r.date)!.slice(0, 7), "en") : r.year}${r.role ? `. ${mark(r.role)}` : ""}.</p>${r.note ? `\n<p class="note">${esc(r.note)}</p>` : ""}
${r.link ? `<p class="links"><a href="${esc(r.link.url)}">${esc(r.link.label)}</a></p>` : ""}
</article>`;
}
export function reportList(d: Data): string {
  let last = 0;
  const entries = [...d.reports].sort((a, b) => b.year - a.year).map((r) => {
    const year = r.year === last ? "" : `\n<h2 class="report-year" id="y${r.year}" data-year="${r.year}">${r.year}</h2>`;
    last = r.year;
    return reportEntry(r, year);
  });
  return `<div class="reports">\n${entries.join("\n")}\n</div>`;
}

// ---------------------------------------------------------------- 이력서 쪽

/**
 * 이력서 맨 위의 연락처와 인쇄 단추. 종이에는 단추 대신 이름과 연락처를 적은 머리글이 나온다.
 * llms-hidden-content 로 감싼 부분은 글 판(cv.llms.md)에 들어가지 않는다. 같은 내용이 되풀이되기 때문이다.
 */
export function cvHead(d: Data): string {
  const p = d.profile, now = new Date();
  return `<div class="cv-links">
<ul class="link-row">${PROFILE_LINKS(p, "en").map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join("")}</ul>
<div class="llms-hidden-content"><button type="button" onclick="print()">Print or save as PDF</button></div>
</div>
<div class="llms-hidden-content"><div class="print-only cv-name">
<p>${esc(p.name)} <span lang="ko">${p.name_ko}</span></p>
<p>${esc([p.job.title, p.job.unit, p.job.org, p.job.place].join(", "))}</p>
<p>${[p.email, p.site.replace("https://", ""), `ORCID ${p.ids.orcid}`].join(", ")}</p>
<p>Curriculum vitae, ${MONTHS[now.getMonth()]} ${now.getFullYear()}</p>
</div></div>`;
}

/** 인쇄한 이력서의 끝에 붙는 논문, 책, 보고서 목록. 화면에서는 같은 내용이 각 쪽에 있으므로 보이지 않는다. */
export function cvRecord(d: Data): string {
  const end = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
  const named = (title: string, gloss?: string) => (gloss ? `${mark(title)} [${text(gloss)}].` : mark(end(title)));
  const list = (items: (string | undefined)[][]) => `<ol>\n${items.map((x) => `<li>${x.filter(Boolean).join(" ")}</li>`).join("\n")}\n</ol>`;
  const article = (a: Article) => [
    `${authors(a.authors)} (${a.group === "press" ? "in press" : a.year}).`,
    named(a.title, a.title_en),
    `<cite>${mark(a.journal)}</cite>${a.journal_en ? ` (${esc(a.journal_en)})` : ""}${text(where(a))}.`,
    ROLE.en[a.role] && `${ROLE.en[a.role]}.`,
    a.award && esc(end(a.award)),
    a.doi && `<span class="doi">https://doi.org/${doiText(a.doi)}</span>`,
  ];
  const articles = (group: Article["group"]) => list(d.articles.filter((a) => a.group === group).sort(byYearLeadFirst).map(article));
  const book = (b: Book) => [
    named(b.title, b.original ? undefined : b.gloss),
    b.original && `Korean edition of <cite>${esc(b.original)}</cite> (${b.original_publisher}) by ${esc((b.original_authors ?? []).join(", "))}.`,
    `${b.publisher ? `${mark(b.publisher)}${b.publisher_en ? ` (${esc(b.publisher_en)})` : ""}, ` : ""}${b.year}.`,
    b.isbn && `<span class="nb">ISBN ${b.isbn}.</span>`,
    mark(end(b.contribution)),
    b.award && esc(end(b.award)),
  ];
  const report = (r: Report) => [
    named(r.title, r.gloss),
    `${mark(r.issuer)} (${esc(r.issuer_en)})${r.series ? `, ${mark(r.series)}` : ""}, ${r.year}.`,
    r.role && mark(end(r.role)),
  ];
  return `<section class="print-only cv-record">
<h2>Journal articles</h2>
<h3>Accepted for publication</h3>
${articles("press")}
<h3>International journals (SSCI)</h3>
${articles("ssci")}
<h3>Domestic journals (KCI)</h3>
${articles("kci")}
<h2>Books</h2>
${list(d.books.map(book))}
<h2>Policy reports</h2>
${list([...d.reports].sort((a, b) => b.year - a.year).map(report))}
</section>
`;
}

// ---------------------------------------------------------------- 언론 쪽

function pressEntry(p: Press, d: Data): string {
  const book = p.book ? d.books.find((b) => b.id === p.book) : undefined;
  const strand = p.strand ?? book?.strand ?? "wider";
  const clip = book
    ? cover(book, "", { small: true })
    : `<span class="clip"><span class="clip-name"${langOf(p.outlet_ko ?? p.outlet)}>${esc(p.outlet_ko ?? p.outlet)}</span><span class="clip-title" lang="ko">${esc(p.title.replace(/^\[[^\]]*\]\s*(\(\d+\)\s*)?/, ""))}</span></span>`;
  return `<article class="press strand-${strand}">
${p.url ? `<a class="press-thumb" href="${esc(p.url)}" tabindex="-1" aria-hidden="true">${clip}</a>` : `<span class="press-thumb" aria-hidden="true">${clip}</span>`}
<div>
<h3 lang="ko">${p.url ? `<a href="${esc(p.url)}">${esc(p.title)}</a>` : esc(p.title)}</h3>
<p class="gloss" lang="en">${esc(p.gloss)}</p>
<p class="venue">${mark(p.outlet)}${p.outlet_ko ? ` (<span lang="ko">${esc(p.outlet_ko)}</span>)` : ""}, <time datetime="${stamp(p.date)}">${showDate(p.date, "en")}</time>${p.detail ? `. ${esc(p.detail)}` : ""}</p>
</div>
</article>`;
}
export const pressList = (d: Data, kind: "columns" | "coverage") =>
  `<div class="presses">\n${[...d.media[kind]].sort(byNewest).map((p) => pressEntry(p, d)).join("\n")}\n</div>`;

// ---------------------------------------------------------------- 구조화 데이터(JSON-LD)

const PERSON = (p: Profile) => `${p.site}/#person`;
const isbn = (s: string) => s.replace(/-/g, "");

function person(d: Data) {
  const p = d.profile;
  return {
    "@type": "Person",
    "@id": PERSON(p),
    name: p.name,
    alternateName: [p.name_ko, ...p.also_written_as],
    givenName: "Kyu-Sun",
    familyName: "Choi",
    honorificSuffix: p.degree,
    jobTitle: [p.job.title, p.job.title_ko],
    description: p.summary,
    disambiguatingDescription: p.disambiguation,
    url: `${p.site}/`,
    image: `${p.site}/${p.photo}`,
    email: `mailto:${p.email}`,
    worksFor: {
      "@type": "CollegeOrUniversity", name: p.job.org, alternateName: p.job.org_ko, url: p.job.org_url, sameAs: p.job.org_ids,
      department: { "@type": "Organization", name: p.job.unit, alternateName: p.job.unit_ko },
    },
    workLocation: { "@type": "Place", name: p.job.place },
    // deno-lint-ignore no-explicit-any
    alumniOf: p.education.map((e: any) => ({ "@type": "CollegeOrUniversity", name: e.org })),
    // deno-lint-ignore no-explicit-any
    hasCredential: p.education.map((e: any) => ({
      "@type": "EducationalOccupationalCredential", credentialCategory: "degree", name: `${e.degree}, ${e.field}`,
      dateCreated: String(e.year), recognizedBy: { "@type": "CollegeOrUniversity", name: e.org },
    })),
    knowsAbout: p.knows_about,
    knowsLanguage: ["ko", "en"],
    award: p.awards,
    identifier: [
      { "@type": "PropertyValue", propertyID: "ORCID", value: p.ids.orcid, url: `https://orcid.org/${p.ids.orcid}` },
      { "@type": "PropertyValue", propertyID: "Scopus Author ID", value: p.ids.scopus },
      { "@type": "PropertyValue", propertyID: "Web of Science ResearcherID", value: p.ids.wos },
    ],
    sameAs: [
      `https://orcid.org/${p.ids.orcid}`,
      `https://scholar.google.com/citations?user=${p.ids.scholar}`,
      `https://www.scopus.com/authid/detail.uri?authorId=${p.ids.scopus}`,
      `https://www.webofscience.com/wos/author/record/${p.ids.wos}`,
    ],
  };
}
const me = (p: Profile) => ({ "@type": "Person", "@id": PERSON(p), name: p.name, url: `${p.site}/` });
const by = (list: string[], p: Profile) => list.map((n) => (ME.has(n) ? me(p) : { "@type": "Person", name: n }));

function articleLd(a: Article, p: Profile) {
  const periodical = { "@type": "Periodical", name: a.journal, ...(a.journal_en ? { alternateName: a.journal_en } : {}) };
  const volume = a.volume ? { "@type": "PublicationVolume", volumeNumber: String(a.volume), isPartOf: periodical } : periodical;
  const issue = a.issue ? { "@type": "PublicationIssue", issueNumber: String(a.issue), isPartOf: volume } : volume;
  const image = coverPath(a.id);
  return {
    "@type": "ScholarlyArticle",
    "@id": `${p.site}/publications.html#${a.id}`,
    name: a.title, headline: a.title,
    ...(a.title_en ? { alternativeHeadline: a.title_en } : {}),
    author: by(a.authors, p),
    ...(a.group === "press" ? { creativeWorkStatus: "In press" } : { datePublished: iso(a.date) ?? String(a.year) }),
    isPartOf: issue,
    ...(a.pages ? { pagination: a.pages } : {}),
    inLanguage: mostlyKorean(a.title) ? "ko" : "en",
    about: p.strands[a.strand].name,
    ...(a.finding ? { abstract: a.finding } : {}),
    ...(a.award ? { award: a.award } : {}),
    ...(a.doi ? {
      url: `https://doi.org/${a.doi}`, sameAs: `https://doi.org/${a.doi}`,
      identifier: { "@type": "PropertyValue", propertyID: "DOI", value: a.doi },
    } : { url: `${p.site}/publications.html#${a.id}` }),
    ...(exists(image) ? { image: `${p.site}/${image}` } : {}),
  };
}
function bookLd(b: Book, p: Profile) {
  return {
    "@type": "Book",
    "@id": `${p.site}/books.html#${b.id}`,
    name: b.title,
    ...(b.gloss ? { alternateName: b.gloss } : {}),
    ...(b.role === "translator"
      ? {
        author: (b.original_authors ?? []).map((n) => ({ "@type": "Person", name: n })), translator: me(p),
        translationOfWork: { "@type": "Book", name: b.original, inLanguage: "en", publisher: { "@type": "Organization", name: b.original_publisher } },
      }
      : { contributor: me(p) }),
    description: b.original ? `Korean edition of ${b.original}. ${b.contribution}` : b.contribution,
    datePublished: iso(b.date) ?? String(b.year),
    inLanguage: "ko",
    about: p.strands[b.strand].name,
    ...(b.isbn ? { isbn: isbn(b.isbn) } : {}),
    ...(b.pages ? { numberOfPages: b.pages } : {}),
    ...(b.publisher ? { publisher: { "@type": "Organization", name: b.publisher, ...(b.publisher_en ? { alternateName: b.publisher_en } : {}) } } : {}),
    ...(b.award ? { award: b.award } : {}),
    image: `${p.site}/${coverPath(b.id)}`,
    url: `${p.site}/books.html#${b.id}`,
    ...(b.links?.length ? { sameAs: b.links.filter((l) => !/24steps/.test(l.url)).map((l) => l.url) } : {}),
  };
}
function reportLd(r: Report, p: Profile) {
  const image = coverPath(r.id);
  return {
    "@type": "Report",
    "@id": `${p.site}/reports.html#${r.id}`,
    name: r.title, alternateName: r.gloss,
    ...(/author|investigator|fellow|analysis/i.test(r.role ?? "") ? { author: me(p) } : { contributor: me(p) }),
    publisher: { "@type": "Organization", name: r.issuer, alternateName: r.issuer_en },
    datePublished: iso(r.date) ?? String(r.year),
    ...(r.series ? { reportNumber: r.series } : {}),
    inLanguage: "ko",
    about: p.strands[r.strand].name,
    url: r.link?.url ?? `${p.site}/reports.html#${r.id}`,
    ...(exists(image) ? { image: `${p.site}/${image}` } : {}),
  };
}

const list = (items: unknown[]) => ({
  "@type": "ItemList", numberOfItems: items.length,
  itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, item })),
});

export function jsonLd(d: Data, page: "home" | "ko" | "publications" | "books" | "reports" | "media" | "cv" | "research"): string {
  const p = d.profile;
  const today = new Date().toISOString().slice(0, 10);
  const site = {
    "@type": "WebSite", "@id": `${p.site}/#website`, url: `${p.site}/`, name: `${p.name} (${p.name_ko})`,
    inLanguage: ["en", "ko"], publisher: { "@id": PERSON(p) }, about: { "@id": PERSON(p) },
  };
  const pageUrl = page === "home" ? `${p.site}/` : `${p.site}/${page}.html`;
  let graph: unknown[];
  if (page === "home" || page === "ko") {
    graph = [
      site,
      {
        "@type": "ProfilePage", "@id": `${pageUrl}#page`, url: pageUrl,
        name: page === "ko" ? `${p.name_ko} (${p.name})` : `${p.name} (${p.name_ko})`,
        inLanguage: page === "ko" ? "ko" : "en", dateModified: today, isPartOf: { "@id": `${p.site}/#website` },
        mainEntity: { "@id": PERSON(p) },
        significantLink: ["publications", "books", "reports", "media", "cv"].map((x) => `${p.site}/${x}.html`),
      },
      person(d),
    ];
  } else {
    const names = { publications: "Publications", books: "Books", reports: "Policy reports", media: "Media", cv: "Curriculum vitae", research: "Research" };
    const entity = {
      publications: () => list(d.articles.map((a) => articleLd(a, p))),
      books: () => list(d.books.map((b) => bookLd(b, p))),
      reports: () => list(d.reports.map((r) => reportLd(r, p))),
      media: () => list([
        ...d.media.columns.filter((x) => x.url).map((x) => ({ "@type": "NewsArticle", headline: x.title, alternativeHeadline: x.gloss, author: me(p), datePublished: iso(x.date), publisher: { "@type": "Organization", name: x.outlet }, inLanguage: "ko", url: x.url })),
        ...d.media.coverage.filter((x) => x.url).map((x) => ({ "@type": "NewsArticle", headline: x.title, alternativeHeadline: x.gloss, description: x.detail, mentions: me(p), datePublished: iso(x.date), publisher: { "@type": "Organization", name: x.outlet }, inLanguage: "ko", url: x.url })),
        ...d.media.videos.map((v) => ({ "@type": "VideoObject", name: v.title, alternateName: v.gloss, description: v.gloss, uploadDate: iso(v.date), thumbnailUrl: `https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg`, url: `https://www.youtube.com/watch?v=${v.youtube}`, embedUrl: `https://www.youtube.com/embed/${v.youtube}`, inLanguage: "ko", about: me(p) })),
      ]),
      cv: () => ({ "@id": PERSON(p) }),
      research: () => ({ "@id": PERSON(p) }),
    }[page]();
    graph = [
      site,
      {
        "@type": page === "cv" || page === "research" ? "WebPage" : "CollectionPage",
        "@id": `${pageUrl}#page`, url: pageUrl, name: `${names[page]}, ${p.name} (${p.name_ko})`,
        inLanguage: "en", dateModified: today, isPartOf: { "@id": `${p.site}/#website` }, about: { "@id": PERSON(p) }, mainEntity: entity,
      },
      page === "cv" || page === "research" ? person(d) : { ...me(p), alternateName: p.name_ko, sameAs: `https://orcid.org/${p.ids.orcid}` },
    ];
  }
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  const alternates = page === "home" || page === "ko"
    ? `<link rel="alternate" hreflang="en" href="${p.site}/">\n<link rel="alternate" hreflang="ko" href="${p.site}/ko.html">\n<link rel="alternate" hreflang="x-default" href="${p.site}/">\n`
    : "";
  return `<link rel="canonical" href="${pageUrl}">\n${alternates}<link rel="alternate" type="text/plain" title="Plain-text profile" href="${p.site}/llms.txt">\n<script type="application/ld+json">${json}</script>\n`;
}

// ---------------------------------------------------------------- llms.txt

const cite = (a: Article) =>
  `${a.authors.join(", ")} (${a.group === "press" ? `in press, ${a.year}` : a.year}). ${a.title}${/[?!.]$/.test(a.title) ? "" : "."}${a.title_en ? ` [${a.title_en}]` : ""} ${a.journal}${a.journal_en ? ` (${a.journal_en})` : ""}${where(a)}.${a.doi ? ` https://doi.org/${a.doi}` : ""}`;

const pressLine = (x: Press) => `- ${iso(x.date)}, ${x.outlet}: ${x.title} [${x.gloss}]${x.detail ? `. ${x.detail}.` : ""}${x.url ? ` ${x.url}` : ""}`;

function llmsHead(d: Data): string {
  const p = d.profile;
  return `# ${p.name} (${p.name_ko})

> ${p.summary}

${p.disambiguation}

Counts below are computed from the records on this site; the author role of every article is given in the publications file. Last built ${new Date().toISOString().slice(0, 10)}.

## Key facts

${// deno-lint-ignore no-explicit-any
    (p.facts as any[]).map((f) => `- ${f.term}: ${f.count ? `${(counts(d) as Record<string, number>)[f.count]};` : `${f.lead},`} ${fill(f.text, d)}`).join("\n")}
- Education: ${// deno-lint-ignore no-explicit-any
    p.education.map((e: any) => `${e.degree} in ${e.field}, ${e.org}, ${e.year}`).join("; ")}
- Career: ${// deno-lint-ignore no-explicit-any
    p.path.map((s: any) => `${s.from}–${s.to} ${s.org}${s.short !== s.org.split(" ")[0] ? ` (${s.short})` : ""}, ${s.did.replace(/^[A-Z](?=[a-z])/, (c: string) => c.toLowerCase())}`).join("; ")}
- Expertise: ${p.knows_about.join(", ")}
- Languages: Korean, English

## Identifiers

- ORCID: https://orcid.org/${p.ids.orcid}
- Google Scholar: https://scholar.google.com/citations?user=${p.ids.scholar}
- Scopus Author ID: ${p.ids.scopus}
- Web of Science ResearcherID: ${p.ids.wos}
- Email: ${p.email}
- Names used in publications: ${[p.name, p.name_ko, ...p.also_written_as].join(" / ")}
`;
}

export function llmsTxt(d: Data): string {
  const p = d.profile, u = p.site;
  return `${llmsHead(d)}
## Selected findings

${d.articles.filter((a) => a.selected).sort((a, b) => a.selected! - b.selected!).map((a) => `- [${a.title_en ?? a.title}](${a.doi ? `https://doi.org/${a.doi}` : `${u}/publications.html#${a.id}`}) (${a.journal}, ${a.year}): ${a.finding}${a.award ? ` ${a.award}.` : ""}`).join("\n")}

## Awards

${p.awards.map((a: string) => `- ${a}`).join("\n")}

## Books

${d.books.map((b) => `- ${b.title}${b.original ? `. Korean edition of ${b.original} (${b.original_publisher})` : b.gloss ? ` [${b.gloss}]` : ""}. ${b.publisher_en ? `${b.publisher_en}, ` : ""}${b.year}. ${b.contribution}${/[.]$/.test(b.contribution) ? "" : "."}${b.award ? ` ${b.award}.` : ""}`).join("\n")}

## Pages

- [About](${u}/index.llms.md): profile, body of work by research strand, career path, key facts
- [Research](${u}/research.llms.md): the research question, three strands, findings, and a note on method
- [Publications](${u}/publications.llms.md): all journal articles with English titles, DOIs and author roles
- [Books](${u}/books.llms.md): books and chapters with ISBNs
- [Policy reports](${u}/reports.llms.md): public reports with links to the originals
- [Media](${u}/media.llms.md): op-eds, press coverage and video
- [CV](${u}/cv.llms.md): positions, education, grants, projects, awards, teaching, service
- [한국어 소개](${u}/ko.llms.md): Korean-language profile

## Optional

- [Full record in one file](${u}/llms-full.txt): every article, book, report and media item, plus the full CV
- [Companion site to the Korean edition of Disciplined Entrepreneurship for Climate and Energy Ventures](https://24steps4cev.com)
`;
}

/** 본문 .qmd 에서 머리글과 Quarto 표기를 걷어 내고 읽을 글만 남긴다. */
function plain(qmd: string): string {
  return qmd.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
    .replace(/^\{\{<.*>\}\}\s*$/gm, "").replace(/^:::.*$/gm, "")
    .replace(/\[([^\]]+)\]\{\.[^}]*\}/g, "$1").replace(/\{[.#][^}]*\}/g, "")
    .replace(/^(#+) /gm, "#$1 ").replace(/\n{3,}/g, "\n\n").trim();
}

export function llmsFull(d: Data, root = "."): string {
  const p = d.profile, u = p.site;
  const read = (f: string) => plain(Deno.readTextFileSync(`${root}/${f}`));
  return `${llmsHead(d)}
## Research

${read("research.qmd")}

## Journal articles (${d.articles.length})

${[...d.articles].sort(byNewest).map((a) => `- ${cite(a)} ${[a.index, ROLE.en[a.role] || "Co-author", p.strands[a.strand].name].join("; ")}.${a.award ? ` ${a.award}.` : ""}${a.note ? ` ${a.note}` : ""}${a.finding ? `\n  Finding: ${a.finding}` : ""}`).join("\n")}

## Books (${d.books.length})

${d.books.map((b) => `- ${b.title}${b.original ? ` [Korean edition of ${b.original}, ${b.original_publisher}, by ${(b.original_authors ?? []).join(", ")}]` : b.gloss ? ` [${b.gloss}]` : ""}. ${b.publisher ? `${b.publisher}${b.publisher_en ? ` (${b.publisher_en})` : ""}, ` : ""}${iso(b.date) ?? b.year}.${b.isbn ? ` ISBN ${b.isbn}.` : ""} ${b.contribution}${/[.]$/.test(b.contribution) ? "" : "."}${b.award ? ` ${b.award}.` : ""} ${u}/books.html#${b.id}`).join("\n")}

## Public policy reports (${d.reports.length})

${d.reports.map((r) => `- ${r.title} [${r.gloss}]. ${r.issuer} (${r.issuer_en})${r.series ? `, ${r.series}` : ""}, ${iso(r.date) ?? r.year}.${r.role ? ` ${r.role}.` : ""}${r.note ? ` ${r.note}` : ""}${r.link ? ` ${r.link.url}` : ""}`).join("\n")}

## Op-eds and columns

${d.media.columns.map(pressLine).join("\n")}

## Press coverage

${d.media.coverage.map(pressLine).join("\n")}

## Video

${d.media.videos.map((v) => `- ${iso(v.date)}, ${v.channel}: ${v.title} [${v.gloss}] https://www.youtube.com/watch?v=${v.youtube}`).join("\n")}

## Curriculum vitae

${read("cv.qmd")}
`;
}
