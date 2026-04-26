# PowerShell скрипт для автоматичного оновлення версії
# Використання: .\update-version.ps1 [patch|minor|major|auto]

param(
    [string]$ChangeType = "auto"
)

# Функція для визначення типу змін автоматично
function Detect-ChangeType {
    Write-Host "Аналізуючи зміни для визначення типу оновлення..." -ForegroundColor Yellow
    
    try {
        # Перевіряємо чи є зміни в основних файлах
        $changedFiles = git diff --name-only HEAD~1 HEAD
        
        if ($changedFiles -match "(app/|components/|api/)") {
            # Перевіряємо чи є нові файли
            if ($changedFiles -match "^app/.*\.tsx?$|^components/.*\.tsx?$") {
                return "minor"  # Нові компоненти або сторінки
            } else {
                return "patch"  # Зміни в існуючих файлах
            }
        } else {
            return "patch"  # За замовчуванням patch
        }
    } catch {
        Write-Host "Не вдалося проаналізувати зміни, використовую patch" -ForegroundColor Red
        return "patch"
    }
}

# Отримуємо тип оновлення
if ($ChangeType -eq "auto") {
    $ChangeType = Detect-ChangeType
}

Write-Host "Тип оновлення: $ChangeType" -ForegroundColor Green

# Оновлюємо версію
switch ($ChangeType) {
    "patch" {
        Write-Host "Оновлення patch версії..." -ForegroundColor Blue
        npm run update-version
    }
    "minor" {
        Write-Host "Оновлення minor версії..." -ForegroundColor Blue
        npm run update-minor
    }
    "major" {
        Write-Host "Оновлення major версії..." -ForegroundColor Blue
        npm run update-major
    }
    default {
        Write-Host "Невідомий тип: $ChangeType" -ForegroundColor Red
        Write-Host "Використання: .\update-version.ps1 [patch|minor|major|auto]" -ForegroundColor Yellow
        exit 1
    }
}

# Отримуємо нову версію
$newVersion = npm run get-version --silent
Write-Host "Нова версія: $newVersion" -ForegroundColor Green

# Комітимо зміни
git add package.json
git commit -m "Auto-update version to $newVersion [skip ci]"
git push origin main

Write-Host "✅ Версія оновлена до $newVersion та запушена на GitHub" -ForegroundColor Green
