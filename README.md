# kyusunchoi.github.io

최규선(Kyu-Sun Choi) 교수의 연구 홈페이지 소스입니다. [Quarto](https://quarto.org)로 만들었고, `main` 브랜치에 푸시하면 GitHub Actions가 렌더링하여 <https://kyusunchoi.github.io> 에 배포합니다. 배포에는 보통 2~3분이 걸립니다.

## 무엇을 고치면 되나

논문, 책, 보고서, 언론 자료는 `data` 폴더의 목록 파일에만 적습니다. 첫 화면의 책장, 각 페이지의 목록, 편수, 검색 엔진용 정보, `llms.txt` 는 이 목록에서 자동으로 만들어지므로 따로 고치지 않습니다.

| 하려는 일 | 고칠 파일 |
|---|---|
| 논문을 추가하거나 고친다 | `data/articles.yml` |
| 책을 추가하거나 고친다 | `data/books.yml` |
| 정책보고서를 추가하거나 고친다 | `data/reports.yml` |
| 칼럼, 언론 보도, 유튜브 영상을 추가한다 | `data/media.yml` |
| 직위, 소속, 첫 화면의 이력 요약, 경력, 수상, 전문 분야를 바꾼다 | `data/profile.yml` |
| 이력서를 고친다 | `cv.qmd` |
| 연구 소개글을 고친다 | `research.qmd` |
| 심사 중인 논문을 고친다 | `publications.qmd` |
| 메뉴와 모든 페이지 아래의 연락처를 바꾼다 | `_quarto.yml` |
| 없는 주소로 들어온 방문자에게 보이는 안내를 고친다 | `404.qmd` |
| 색, 글꼴, 배치를 바꾼다 | `theme.scss`, `_includes/fonts.html` |

각 목록 파일의 맨 위에 항목별 설명이 있습니다. 새 항목은 가장 가까운 기존 항목을 복사해서 고치는 방법이 쉽습니다. 필수 항목이 빠지거나 `id` 가 겹치면 렌더링이 멈추고 어느 항목인지 알려 줍니다.

직위나 소속이 바뀌면 `data/profile.yml` 과 `cv.qmd` 를 함께 고칩니다. 이메일이 바뀌면 `data/profile.yml` 과 `_quarto.yml` 을 함께 고칩니다.

### 새 논문을 추가하는 예

```yaml
- id: spp-2026                 # 주소와 표지 파일 이름으로 쓴다
  strand: careers              # careers | ventures | transition | wider
  group: ssci                  # press(게재 예정) | ssci | kci
  role: first                  # sole | first | corresponding | coauthor
  year: 2026
  date: 2026-05-11
  title: "How does career development support transform …"
  authors: [Kyu-Sun Choi, Ohsung Kwon]
  journal: Science and Public Policy
  index: SSCI
  doi: 10.1093/scipol/scag047
  finding: "초록에 근거한 한두 문장 요약(영문)"
```

게재 예정 논문이 출판되면 `group` 을 `ssci` 나 `kci` 로 바꾸고 권, 호, 쪽수, DOI를 적습니다.

## 표지 그림 넣기

표지 파일의 이름은 목록의 `id` 와 같습니다. 다음 명령이 큰 그림과 작은 그림을 함께 만듭니다. 논문 첫 쪽에 있는 이메일과 전화번호는 자동으로 가려집니다.

```
pip install pymupdf pillow
python scripts/make_cover.py "D:/자료/논문.pdf" spp-2026
python scripts/make_cover.py "D:/자료/보고서.pdf" krict-2026 --kind report
python scripts/make_cover.py "D:/자료/책표지.jpg" maestro-2026 --kind book
python scripts/make_cover.py "D:/자료/새사진.jpg" profile --kind portrait
```

마지막 명령은 첫 화면의 인물 사진(`images/profile.webp`)을 바꿉니다. 화면에 보이는 폭이 365픽셀이므로 폭이 800픽셀 이상인 원본을 쓰면 고해상도 화면에서도 선명합니다. 지금 사진의 원본은 `images/profile.png` 입니다.

표지 파일이 없으면 제목을 적은 표지가 자동으로 들어갑니다. 유튜브 썸네일은 `images/video/<영상 id>.webp` (640×360)에 넣습니다. 링크를 공유할 때 보이는 그림(`images/og.png`)은 `scripts/og.html` 에서 만들며, 다시 찍는 명령이 그 파일 안에 있습니다.

## 색을 쓰는 규칙

바탕, 글자, 선은 모두 회색조입니다. 색은 세 연구 주제에만 쓰며, 한 색은 어느 페이지에서나 같은 주제를 뜻합니다. 주제를 정하지 않은 항목은 짙은 회색으로 표시됩니다.

| 연구 주제 | `strand` 값 | 색 |
|---|---|---|
| 경력과 인적자본 | `careers` | 남색 `#24407c` |
| 스케일업과 벤처금융 | `ventures` | 벽돌색 `#b2431f` |
| 녹색·디지털 전환 | `transition` | 청록 `#0b706b` |
| 그 밖의 연구 | `wider` | 짙은 회색 `#454545` |

첫 화면의 '한눈에 보는 이력'은 바탕이 어두우므로 같은 색을 밝게 바꾼 값(`theme.scss` 맨 위의 `-lit`)을 씁니다. 그곳의 책등은 하나가 실적 한 건이며, 논문은 제1저자나 교신저자일 때 더 높고 게재 예정이면 테두리만 있습니다. 목록에 항목을 추가하면 숫자와 책등이 함께 늘어납니다.

목록 파일의 항목은 `strand` 값에 따라 색이 정해집니다. 이력서(`cv.qmd`)의 연구비, 과제, 발표에는 `[2026–2028]{.when .careers}` 처럼 주제 이름을 붙이면 작은 색 막대가 생깁니다. 색을 바꿀 때는 `theme.scss` 맨 위의 값을 고칩니다. 링크 미리보기 그림(`scripts/og.html`)과 아이콘(`images/favicon.svg`)에는 같은 색이 따로 적혀 있으므로 함께 고칩니다.

## 움직임

움직임은 세 가지뿐입니다. 첫 화면에서 세 연구 주제의 밑줄이 차례로 그어지고, 화면을 내리면 '한눈에 보는 이력'의 책등이 하나씩 놓이며, 다른 페이지로 옮길 때 두 화면이 짧게 겹칩니다. 앞의 두 가지는 한 번씩만 움직입니다. 기기에서 움직임을 줄이도록 설정한 방문자에게는 모두 멈춘 모습으로 보입니다. 시간과 순서는 `theme.scss` 의 '움직임' 부분에서 고칩니다.

## 이력서 인쇄

이력서 페이지의 'Print or save as PDF' 단추를 누르면 이름과 연락처로 시작하는 인쇄용 이력서가 나옵니다. 끝에는 `data` 폴더의 목록으로 만든 논문, 책, 보고서 목록이 붙으므로 따로 고칠 곳이 없습니다. 인쇄용 모양은 `theme.scss` 맨 아래의 `@media print` 에 있습니다.

## 미리 보기와 배포

```
quarto preview
```

[Quarto](https://quarto.org/docs/get-started/) 1.11.10에서 확인했으며, 배포 설정(`.github/workflows/publish.yml`)도 같은 판으로 고정했습니다.

이 폴더가 Dropbox 안에 있으면 동기화 프로그램이 `.quarto` 폴더를 잠가 미리 보기가 `os error 32` 로 멈출 수 있습니다. 그럴 때는 Dropbox 동기화를 잠시 멈추거나 폴더를 Dropbox 밖에 복사해서 실행합니다. 배포는 GitHub에서 렌더링하므로 이 문제와 관계가 없습니다.

```
git pull
git add .
git commit -m "Add paper"
git push
```

## 구조

| 위치 | 역할 |
|---|---|
| `data/*.yml` | 논문, 책, 보고서, 언론, 인물 정보의 원본 |
| `scripts/build.ts` | 렌더링 전에 목록을 읽어 `_generated` 폴더에 조각을 만든다 |
| `scripts/finish.ts` | 렌더링 후에 `llms.txt` 와 `llms-full.txt` 를 만들고, 사이트맵에서 `404.html` 을 뺀다 |
| `scripts/site.ts` | 두 스크립트가 함께 쓰는 함수 |
| `_extensions/part` | `{{< part 이름 >}}` 자리에 만들어진 조각을 넣는다 |
| `_includes` | 글꼴 주소와 표지 설명, 책등이 움직이기 시작하는 시점, 논문과 보고서를 주제별로 고르는 기능 |
| `references.bib` | `.qmd` 본문에서 `@키` 로 인용할 때 쓰는 서지정보. 논문 목록과는 연결되어 있지 않다 |

`_generated`, `_site`, `.quarto` 는 자동으로 만들어지는 폴더이므로 고치거나 커밋하지 않습니다.

## 검색 엔진과 AI가 읽는 정보

- 각 페이지에 schema.org 형식의 구조화 데이터가 들어갑니다. ORCID, Scopus, Web of Science 식별자를 적어 동명이인과 구별되게 합니다.
- `llms.txt` 는 요약을, `llms-full.txt` 는 전체 기록을 글로만 담습니다. 각 페이지의 글 판(`*.llms.md`)도 함께 만들어집니다.
- 이 파일들에는 사이트에 공개된 내용만 들어갑니다. 사람에게 보이지 않는 문구나 AI에게 내리는 지시는 넣지 않습니다. 그런 문구는 발견되면 신뢰를 잃게 하고, 검색 엔진의 제재 사유가 되기도 합니다.
- 전화번호, 주소, 생년월일, 계약 금액, 비공개 보고서는 어느 파일에도 적지 않습니다. 이 저장소는 공개되어 있습니다.
