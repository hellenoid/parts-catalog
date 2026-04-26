# Скрипт для завантаження свіжих змін з GitHub
# Використання: .\scripts\pull.ps1 або npm run pull

Write-Host "Перевірка статусу репозиторію..." -ForegroundColor Cyan
git status

Write-Host "`nЗавантаження змін з GitHub..." -ForegroundColor Cyan
git pull origin main

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n✓ Оновлення успішно завершено!" -ForegroundColor Green
} else {
    Write-Host "`n✗ Помилка під час оновлення" -ForegroundColor Red
    exit $LASTEXITCODE
}
