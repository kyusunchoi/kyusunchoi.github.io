-- {{< part 이름 >}} : scripts/build.ts 가 만든 _generated/이름.md 를 그 자리에 넣는다.
-- {{< include >}} 는 사전 스크립트보다 먼저 파일을 찾으므로, 새로 복제한 저장소나 GitHub Actions 에서는 쓸 수 없다.
return {
  ["part"] = function(args)
    local name = pandoc.utils.stringify(args[1])
    local path = (quarto.project.offset or ".") .. "/_generated/" .. name .. ".md"
    local file = io.open(path, "r")
    if not file then
      error("part: " .. path .. " 파일이 없습니다. quarto render 로 사이트 전체를 먼저 만드세요.")
    end
    local text = file:read("a")
    file:close()
    return quarto.utils.string_to_blocks(text)
  end
}
