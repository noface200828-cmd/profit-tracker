// Uso: npm run db:seed        -> configuración base (tiendas, proveedores, gastos)
//      npm run db:seed -- demo -> además, datos de ejemplo (tazas, pedidos DE/IT)
import { seedBase, seedDemo } from "../src/lib/server/seed";

async function main() {
  if (process.argv.includes("demo")) {
    const r = await seedDemo();
    console.log(`Datos de ejemplo creados: ${r.orders} pedidos, ${r.supplierCosts} costes de Printify.`);
  } else {
    await seedBase();
    console.log("Configuración base creada (proveedores y tiendas de STORES).");
  }
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
