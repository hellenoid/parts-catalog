# Встановлюємо змінні оточення
$env:NODE_OPTIONS = "--max-old-space-size=4096"
$env:MONGODB_URI = "mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0"
$env:SPREADSHEET_ID = "1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ"
$env:SERVICE_ACCOUNT_PATH = "./config/service-account.json"

# Запускаємо синхронізацію
ts-node scripts/improved-sync.ts 