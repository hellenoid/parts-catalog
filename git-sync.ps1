param (
  [Parameter(Mandatory = $true)]
  [string]$Message
)

$ErrorActionPreference = "Stop"

# 1. Перевірка гілки
$branch = git branch --show-current
if ($branch -ne "main") {
  Write-Host "❌ Ти не в main (зараз: $branch)" -ForegroundColor Red
  exit 1
}

# 2. Перевірка змін
$hasChanges = git status --porcelain
if ($hasChanges) {
  Write-Host "📦 Є незакомічені зміни — роблю stash"
  git stash push -m "auto-stash before sync"
  $stashed = $true
}

Write-Host "📌 Status"
git status

Write-Host "➕ Add"
git add .

Write-Host "📝 Commit"
git commit -m "$Message"

Write-Host "🔄 Fetch"
git fetch origin

Write-Host "🔀 Merge origin/main (--no-ff)"
git merge --no-ff origin/main

Write-Host "🚀 Push"
git push origin main

if ($stashed) {
  Write-Host "📤 Повертаю stash"
  git stash pop
}

Write-Host "✅ Sync complete" -ForegroundColor Green
