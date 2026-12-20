// Aplica las migraciones (en local PGlite o en DATABASE_URL). getDb() ya migra al conectar.
import { getDb } from "../src/db";
getDb()
  .then(() => {
    console.log("Migraciones aplicadas.");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
