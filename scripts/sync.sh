#!/bin/bash

# Встановлюємо змінні оточення
export NODE_OPTIONS="--max-old-space-size=4096"
export MONGODB_URI="mongodb+srv://your-mongodb-uri"
export SPREADSHEET_ID="1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ"
export SERVICE_ACCOUNT_PATH="./service-account.json"

# Запускаємо синхронізацію
ts-node scripts/improved-sync.ts 