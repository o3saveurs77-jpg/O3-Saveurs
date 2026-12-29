import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { MsemenClient } from "@/components/menu/MsemenClient";
import { cats } from "@/lib/menu";
import type { Dish } from "@/lib/menu";
import { promotionEligible } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import { abs, breadcrumbNode, graph, menuNode, pageMetadata } from "@/lib/seo";
import { rowToDish } from "@/lib/serialize";

/* Description, canonique et image de partage : `lib/seo.ts`. */
export const metadata: Metadata = pageMetadata({
  path: "/msemen",
  title: "Les Msemen",
  accroche: "Crêpes feuilletées marocaines, salées, sucrées ou à composer.",
});

/* Même cadence que la carte : les prix bougent au rythme du back-office. */
export const revalidate = 300;

async function loadMsemen(): Promise<Dish[]> {
  try {
    const rows = await prisma.dish.findMany({
      where: { cat: "msemen" },
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    return rows.map(rowToDish);
  } catch (error) {
    // Base indisponible : `DishesProvider` retentera côté navigateur.
    console.error("[msemen] lecture de la base échouée:", error);
    return [];
  }
}

/**
 * Remise automatique à emporter, en %, ou `null`.
 *
 * Lue en base et jamais écrite en dur : la page n'annonce que la remise que le
 * panier appliquera vraiment.
 */
async function loadRemiseEmporter(): Promise<number | null> {
  try {
    const promos = await prisma.promotion.findMany({
      where: { active: true, auto: true, kind: "percent", mode: "emporter" },
    });
    const valeurs = promos
      .filter((p) => promotionEligible(p, 0, new Date(), "emporter").ok)
      .map((p) => p.value);
    return valeurs.length > 0 ? Math.max(...valeurs) : null;
  } catch {
    return null;
  }
}

export default async function MsemenPage() {
  const [dishes, remise] = await Promise.all([loadMsemen(), loadRemiseEmporter()]);

  const jsonLd = graph([
    {
      ...menuNode(dishes, cats.filter((c) => c.id === "msemen")),
      // Identifiant propre : celui de `menuNode` désigne la carte entière.
      "@id": `${abs("/msemen")}#menu`,
      name: "Les Msemen — Ô 3 Saveurs",
      url: abs("/msemen"),
    },
    breadcrumbNode([
      { name: "Accueil", path: "/" },
      { name: "Les Msemen", path: "/msemen" },
    ]),
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />
      <header className="relative overflow-hidden bg-primary text-white">
        <div className="ots-band flip" />
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_120%_at_80%_10%,color-mix(in_oklab,var(--color-gold)_30%,transparent),transparent_60%)]"
          aria-hidden="true"
        />
        <div className="wrap relative py-12 text-center">
          <p className="font-script text-3xl text-gold">Salés, sucrés ou à composer</p>
          <h1 className="mt-1 text-4xl sm:text-5xl">Les Msemen</h1>
          <p className="mx-auto mt-3 max-w-xl text-white/90">
            Crêpes feuilletées marocaines, dorées et garnies. Choisissez, ajoutez au panier, on s&apos;occupe
            du reste.
          </p>
          {remise !== null && (
            <p className="mx-auto mt-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 font-bold">
              <Icon name="bag" size={17} className="text-gold" />−{remise} % à emporter, déduits
              automatiquement
            </p>
          )}
        </div>
      </header>

      <MsemenClient initial={dishes} />

      <p className="wrap flex flex-wrap items-center justify-center gap-2 pb-14 text-center text-sm text-ink-2">
        Envie d&apos;un tajine ou d&apos;un jus maison avec&nbsp;?
        <Link href="/carte" className="link-underline font-semibold text-brick">
          Voir toute la carte
        </Link>
      </p>
    </>
  );
}
