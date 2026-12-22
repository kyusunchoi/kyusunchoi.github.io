// 렌더 뒤에 실행된다(_quarto.yml 의 post-render). AI와 검색 도구가 읽는 글 파일을 만든다.
// 담기는 내용은 모두 사이트에 보이는 내용이다. 사람에게 숨긴 문구나 AI에게 내리는 지시는 넣지 않는다.

import { llmsFull, llmsTxt, load } from "./site.ts";

const out = Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") ?? "_site";
const d = load();

// 첫 화면 두 쪽의 창 제목에서 이름이 되풀이되는 꼬리를 뗀다.
for (const page of ["index", "ko"]) {
  const file = `${out}/${page}.html`;
  try {
    const html = Deno.readTextFileSync(file);
    Deno.writeTextFileSync(file, html.replace(/(<title>[^<]*?) [–-] Kyu-Sun Choi \(최규선\)<\/title>/, "$1</title>"));
  } catch { /* 한 쪽만 렌더링했을 때 */ }
}

// 없는 주소의 안내 화면은 검색 엔진에 알리는 쪽 목록에서 뺀다.
try {
  const map = Deno.readTextFileSync(`${out}/sitemap.xml`);
  Deno.writeTextFileSync(`${out}/sitemap.xml`, map.replace(/\s*<url>\s*<loc>[^<]*\/404\.html<\/loc>[\s\S]*?<\/url>/, ""));
} catch { /* 한 쪽만 렌더링했을 때 */ }

Deno.writeTextFileSync(`${out}/llms.txt`, llmsTxt(d));
Deno.writeTextFileSync(`${out}/llms-full.txt`, llmsFull(d));
