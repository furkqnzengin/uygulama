// .env dosyasını diğer modüllerden önce yükler (index.ts'de ilk import olmalı).
import fs from "node:fs";

if (fs.existsSync(".env")) {
  process.loadEnvFile(".env");
}
