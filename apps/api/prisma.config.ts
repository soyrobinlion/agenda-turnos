// Va en la raíz del proyecto de la API (junto a package.json), no dentro de /prisma.
// Formato de Prisma 7. Si usas una versión anterior, la URL se declara en el
// bloque datasource de schema.prisma: sigue la documentación de tu versión.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
