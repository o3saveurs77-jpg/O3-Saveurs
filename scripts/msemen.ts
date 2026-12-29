/**
 * Met les msemen en vente — `npm run db:msemen`.
 *
 *   npm run db:msemen -- --dry-run   # simulation, aucune écriture
 *   npm run db:msemen
 *
 * Crée la famille « Msemen » et les plats de `Carte_Msemen_O3_Saveurs.pdf`,
 * décrits dans `lib/menu.ts`. **Création seulement** : un msemen déjà en base
 * n'est pas touché, le restaurant a pu en changer le prix ou la photo.
 *
 * ⚠️ Les allergènes sont déduits du nom et des photos, pas des recettes : à
 * faire confirmer par le restaurant avant la mise en vente.
 */

import { PrismaClient } from "@prisma/client";
import { cats, items } from "../lib/menu";
import type { Allergen } from "../lib/types";

const prisma = new PrismaClient();
const DRY = process.argv.includes("--dry-run");
const FAMILLE = "msemen";

const cents = (euros: number) => Math.round(euros * 100);

/** Pâte de blé, souvent beurrée : commun à tous. */
const PATE: Allergen[] = ["gluten", "lait"];

/** Allergènes de la garniture, en plus de la pâte. */
const GARNITURE: Record<string, Allergen[]> = {
  "msemen-omelette-fromage": ["oeufs"],
  "msemen-omelette-fromage-jambon": ["oeufs"],
  "msemen-omelette-saumon": ["oeufs", "poissons"],
  "msemen-thon-epice": ["poissons"],
  "msemen-pastrami": ["moutarde"],
  "msemen-poulet-bbq": ["celeri", "moutarde"],
  "msemen-choco-banane": ["soja", "fruits_a_coque"],
  "msemen-amlou-kunafa": ["fruits_a_coque", "arachides"],
  "msemen-pistache-dubai": ["fruits_a_coque", "sesame", "soja"],
  "msemen-composer": ["poissons"],
};

async function main() {
  console.log(DRY ? "🔍 Simulation — aucune écriture\n" : "✍️  Mise en vente des msemen\n");

  const cat = cats.find((c) => c.id === FAMILLE);
  const plats = items.filter((d) => d.cat === FAMILLE);
  if (!cat || plats.length === 0) throw new Error("Les msemen ont disparu de lib/menu.ts");

  const position = cats.indexOf(cat);
  const [famille, existants, dernier] = await Promise.all([
    prisma.category.findUnique({ where: { slug: FAMILLE } }),
    prisma.dish.findMany({ where: { id: { in: plats.map((d) => d.id) } }, select: { id: true } }),
    prisma.dish.aggregate({ _max: { position: true } }),
  ]);
  const dejaLa = new Set(existants.map((d) => d.id));
  const aCreer = plats.filter((d) => !dejaLa.has(d.id));
  const rang = (dernier._max.position ?? 0) + 1;

  console.log(famille ? "= famille déjà en base" : `📂 famille « ${cat.label} » en position ${position}`);
  for (const d of plats) {
    const etat = dejaLa.has(d.id) ? "= déjà en base  " : "+ à créer       ";
    console.log(`${etat} ${d.name.padEnd(36)} ${(d.price ?? 0).toFixed(2)} €`);
  }
  if (DRY) return console.log("\n✅ Simulation terminée.");

  // D'un bloc : une carte à moitié créée serait déjà en vente.
  await prisma.$transaction([
    ...(famille
      ? []
      : [
          prisma.category.updateMany({
            where: { position: { gte: position } },
            data: { position: { increment: 1 } },
          }),
          prisma.category.create({
            data: { slug: FAMILLE, label: cat.label, script: cat.script, position },
          }),
        ]),
    ...aCreer.map((d, i) =>
      prisma.dish.create({
        data: {
          id: d.id,
          cat: d.cat,
          name: d.name,
          desc: d.desc,
          priceCents: d.price === null ? null : cents(d.price),
          badge: d.badge,
          photo: d.photo,
          tags: JSON.stringify(d.tags),
          options: JSON.stringify(
            d.options.map((o) => ({
              ...o,
              choices: o.choices.map((c) => ({
                l: c.l,
                ...(c.price ? { priceCents: cents(c.price) } : {}),
              })),
            })),
          ),
          allergens: JSON.stringify([...PATE, ...(GARNITURE[d.id] ?? [])]),
          vatRateBp: d.vatRateBp ?? 1000,
          position: rang + i,
        },
      }),
    ),
  ]);

  console.log(`\n✅ ${aCreer.length} msemen créé(s).`);
}

main()
  .catch((e) => {
    console.error("❌ échec :", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
