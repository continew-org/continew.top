#!/usr/bin/env bash
# 仅由 Deploy 在本仓 main 的独占并发组调用；分区清单来自 gen-docs-sources.mjs。
set -euo pipefail

# clone --branch 对分支优先；对附注标签比对解引用后的提交，而不是标签对象。
remote_head() {
  local url=$1 ref=$2
  git ls-remote --exit-code "$url" "refs/heads/$ref" "refs/tags/$ref" "refs/tags/$ref^{}" |
    awk -v head="refs/heads/$ref" -v tag="refs/tags/$ref" '
      $2 == head { h=$1 } $2 == tag { t=$1 } $2 == tag "^{}" { p=$1 }
      END { print h ? h : (p ? p : t) }'
}

# 没有官网 SHA（含旧格式）、沿用缓存的缺行及探测失败，都不能判定为无变化。
needs_build() {
  # 只有发布后自检成功才会消费 pending；SHA 相同也不能证明上次同步已完成。
  [[ ! -e "$pending" ]] || return 0
  [[ -f "$baseline" ]] && grep -Fxq -- "@site=$GITHUB_SHA" "$baseline" || return 0
  local dir source sha
  while IFS='=' read -r dir source; do
    if ! sha=$(remote_head "https://github.com/continew-org/${source%@*}.git" "${source##*@}") || [[ -z "$sha" ]]; then
      printf '::warning::无法探测 %s，重新构建\n' "$source" >&2
      return 0
    fi
    grep -Fxq -- "$dir=$sha" "$baseline" || return 0
  done < "$sources"
  return 1
}

# 返回成功必须已取到完整 docs 树，或 Git 明确给出「该 ref 没有 docs」。
# 失败的 tar 只会留在 .new，绝不会成为可读缓存。处于 if 条件的函数须显式传播每条失败。
fetch_snapshot() {
  local checkout=$1 url=$2 ref=$3 staged=$4 entry
  git clone --depth 1 --filter=blob:none --sparse --branch "$ref" -- "$url" "$checkout" >&2 || return 1
  git -C "$checkout" sparse-checkout set docs >&2 || return 1
  entry=$(git -C "$checkout" ls-tree HEAD -- docs) || return 1
  if [[ -z "$entry" ]]; then
    : > "$staged" || return 1  # 空文件是已确认无 docs 的标记，不是可用于故障兜底的文档。
  else
    [[ "$entry" == '040000 tree '* && -d "$checkout/docs" && ! -L "$checkout/docs" ]] || return 1
    git -C "$checkout" diff --quiet HEAD -- docs || return 1
    # 以 Git 的文件清单归档，不把漏检出的文件当作不存在；gzip 校验也能识别截断的缓存。
    git -C "$checkout" ls-tree -rz --name-only HEAD:docs |
      tar -C "$checkout/docs" --null --no-recursion -czf - -T - > "$staged" || return 1
  fi
  git -C "$checkout" rev-parse --verify HEAD
}

# 旧版直接 cp 的目录没有完成标记。若稀疏检出失败但已取得 Git 树，可用它验证旧目录
# （包括缺文件及多余文件）并封存；完全离线且没有可证明完整的快照时宁可停止。
seal_legacy_snapshot() (
  local legacy=$1 work=$2 staged=$3 dir=$4 checkout tree actual old=''
  [[ -d "$legacy" && ! -L "$legacy" ]] || return 1
  if [[ -f "$baseline" ]]; then old=$(awk -F= -v key="$dir" '$1 == key {print $2; exit}' "$baseline"); fi
  for checkout in "$work"/try-*; do
    local gitdir="$checkout/.git"
    tree=$(git --git-dir="$gitdir" rev-parse --verify 'HEAD:docs' 2>/dev/null) || continue
    local -a index=(git -C "$legacy" --git-dir="$gitdir" --work-tree=. -c core.sparseCheckout=false -c core.autocrlf=false)
    export GIT_INDEX_FILE="$work/legacy.index"
    "${index[@]}" add --force --all -- . && actual=$("${index[@]}" write-tree) || return 1
    if [[ "$actual" != "$tree" && "$old" =~ ^[0-9a-f]{40}$ ]]; then
      # 新 HEAD 的 docs 已变时，旧目录仍可与上次实际上线的提交相符。只为迁移取一次树。
      git --git-dir="$gitdir" fetch --depth=1 --filter=blob:none origin "$old" >&2 || return 1
      tree=$(git --git-dir="$gitdir" rev-parse --verify "$old:docs") || return 1
    fi
    if [[ "$actual" == "$tree" ]]; then
      tar -C "$legacy" -czf - . > "$staged" || return 1
      return 0
    fi
    return 1
  done
  return 1
)

# 先提取到空目录；即使 tar 截断，也不把半套文件覆盖到工作区或 last-good。
install_snapshot() {
  local archive=$1 dest=$2 work=$3
  mkdir -- "$work/ready"
  tar -xzf - -C "$work/ready" < "$archive"
  mkdir -p -- "$(dirname -- "$dest")"
  if [[ -e "$dest" ]]; then mv -- "$dest" "$work/skeleton"; fi
  mv -- "$work/ready" "$dest"
}

assemble_source() {
  local dir=$1 source=$2 work=$3 archive staged sha attempt
  # 这些值会构成缓存路径及工作区路径；不接受绝对路径、空段或点段。
  [[ "$dir" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*(/[a-zA-Z0-9][a-zA-Z0-9._-]*)*$ ]] || return 1
  archive="$cache/$dir.tar.gz"
  staged="$archive.new"
  mkdir -p -- "$(dirname -- "$archive")"
  for attempt in 1 2 3; do
    if sha=$(fetch_snapshot "$work/try-$attempt" "https://github.com/continew-org/${source%@*}.git" "${source##*@}" "$staged"); then
      if [[ -s "$staged" ]]; then
        install_snapshot "$staged" "content/docs/$dir" "$work"
      else
        printf '%s 确无 docs/，保留官网骨架\n' "$dir"
      fi
      # .new 与正式文件同目录；被中断时旧快照仍完整，下次运行复用同一暂存名。
      mv -fT -- "$staged" "$archive"
      printf '%s=%s\n' "$dir" "$sha" >> "$pending"
      return 0
    fi
    printf '%s 拉取未完成（%s/3）\n' "$dir" "$attempt" >&2
    if (( attempt < 3 )); then sleep "$((attempt * 2))"; fi
  done

  local cached="$archive"
  if [[ ! -e "$archive" ]] && seal_legacy_snapshot "$cache/$dir" "$work" "$staged" "$dir"; then
    cached="$staged"
  fi
  if [[ ! -s "$cached" ]]; then
    printf '::error::%s 拉取失败且无已验证的完整缓存，停止部署\n' "$dir" >&2
    return 1
  fi
  install_snapshot "$cached" "content/docs/$dir" "$work"
  if [[ "$cached" == "$staged" ]]; then mv -fT -- "$staged" "$archive"; fi
  printf '::warning::%s 沿用上次完整文档，下一次定时部署会重试\n' "$dir" >&2
}

main() {
  local sources="${RUNNER_TEMP:?}/docs-sources.env" cache="${HOME:?}/.cache/continew-docs"
  local baseline="$cache/upstream-sha.env" pending="$cache/upstream-sha.new" dir source
  [[ -s "$sources" && ${GITHUB_SHA:?} =~ ^[0-9a-f]{40}$ ]]
  case "$1" in
    probe)
      if needs_build; then printf 'changed=true\n'; else printf 'changed=false\n'; fi ;;
    assemble)
      mkdir -p -- "$cache"
      printf '@site=%s\n' "$GITHUB_SHA" > "$pending"
      while IFS='=' read -r dir source; do (
        work=$(mktemp -d -- "$RUNNER_TEMP/docs.XXXXXXXX")
        trap 'rm -rf -- "$work"' EXIT
        assemble_source "$dir" "$source" "$work"
      ); done < "$sources" ;;
    record)
      # 单一原子替换。即使全用缓存也提交仅含官网 SHA 的基线，不保留旧分区的成功状态。
      grep -Fxq -- "@site=$GITHUB_SHA" "$pending"
      mv -fT -- "$pending" "$baseline" ;;
    *) printf '用法：%s probe|assemble|record\n' "$0" >&2; return 2 ;;
  esac
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then main "$@"; fi
