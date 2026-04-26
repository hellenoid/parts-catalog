#!/bin/bash

# Скрипт для автоматичного оновлення версії на основі типу змін
# Використання: ./update-version.sh [patch|minor|major|auto]

set -e

# Функція для визначення типу змін автоматично
detect_change_type() {
    echo "Аналізуючи зміни для визначення типу оновлення..."
    
    # Перевіряємо чи є зміни в основних файлах
    if git diff --name-only HEAD~1 HEAD | grep -E "(app/|components/|api/)" | grep -v "package.json" | head -1 > /dev/null; then
        # Перевіряємо чи є нові файли
        if git diff --name-only HEAD~1 HEAD | grep -E "^app/.*\.tsx?$|^components/.*\.tsx?$" | head -1 > /dev/null; then
            echo "minor"  # Нові компоненти або сторінки
        else
            echo "patch"  # Зміни в існуючих файлах
        fi
    else
        echo "patch"  # За замовчуванням patch
    fi
}

# Отримуємо тип оновлення
CHANGE_TYPE=${1:-auto}

if [ "$CHANGE_TYPE" = "auto" ]; then
    CHANGE_TYPE=$(detect_change_type)
fi

echo "Тип оновлення: $CHANGE_TYPE"

# Оновлюємо версію
case $CHANGE_TYPE in
    patch)
        echo "Оновлення patch версії..."
        npm run update-version
        ;;
    minor)
        echo "Оновлення minor версії..."
        npm run update-minor
        ;;
    major)
        echo "Оновлення major версії..."
        npm run update-major
        ;;
    *)
        echo "Невідомий тип: $CHANGE_TYPE"
        echo "Використання: $0 [patch|minor|major|auto]"
        exit 1
        ;;
esac

# Отримуємо нову версію
NEW_VERSION=$(npm run get-version --silent)
echo "Нова версія: $NEW_VERSION"

# Комітимо зміни
git add package.json
git commit -m "Auto-update version to $NEW_VERSION [skip ci]"
git push origin main

echo "✅ Версія оновлена до $NEW_VERSION та запушена на GitHub"
