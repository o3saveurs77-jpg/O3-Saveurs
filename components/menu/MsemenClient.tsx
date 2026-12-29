"use client";

import { DishCard } from "@/components/DishCard";
import { Icon } from "@/components/Icon";
import { useDishes } from "@/components/providers/DishesContext";
import { MSEMEN_A_COMPOSER } from "@/lib/menu";
import type { Dish } from "@/lib/menu";

const SECTIONS: { id: string; titre: string; test: (d: Dish) => boolean }[] = [
  {
    id: "sales",
    titre: "Les salés",
    test: (d) => d.id !== MSEMEN_A_COMPOSER && !d.tags.includes("Sucré"),
  },
  {
    id: "sucres",
    titre: "Les sucrés",
    test: (d) => d.id !== MSEMEN_A_COMPOSER && d.tags.includes("Sucré"),
  },
  { id: "composer", titre: "À composer", test: (d) => d.id === MSEMEN_A_COMPOSER },
];

/** `initial` sert la première peinture, le contexte prend le relais (voir `MenuClient`). */
export function MsemenClient({ initial }: { initial: Dish[] }) {
  const { dishes, ready, error, reset } = useDishes();
  const source = ready && dishes.length > 0 ? dishes : initial;
  const msemen = source.filter((d) => d.cat === "msemen");
  const sections = SECTIONS.map((s) => ({ ...s, plats: msemen.filter(s.test) })).filter(
    (s) => s.plats.length > 0,
  );

  if (sections.length === 0) {
    return (
      <div className="wrap py-20 text-center text-ink-2" aria-live="polite">
        {!ready ? (
          <p>Chargement des msemen…</p>
        ) : error ? (
          <>
            <p>Les msemen n&apos;ont pas pu être chargés. Réessayez ou appelez-nous pour commander.</p>
            <button
              type="button"
              onClick={reset}
              className="mt-4 rounded-full bg-brick px-5 py-2.5 font-bold text-white transition hover:brightness-105"
            >
              Réessayer
            </button>
          </>
        ) : (
          <p>Les msemen arrivent très bientôt.</p>
        )}
      </div>
    );
  }

  return (
    <div className="wrap py-10">
      <nav aria-label="Sections des msemen" className="mb-8 flex flex-wrap justify-center gap-2">
        {sections.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="rounded-full border border-line bg-panel px-5 py-2 font-semibold transition hover:border-primary/40"
          >
            {s.titre}
          </a>
        ))}
      </nav>

      <p className="mb-8 flex items-start gap-2 rounded-xl border border-line bg-panel-2 p-3 text-sm text-ink-2">
        <Icon name="warning" size={18} className="mt-0.5 shrink-0 text-primary" />
        En cas d&apos;allergie ou d&apos;intolérance, appelez-nous avant de commander : la liste affichée sous
        chaque msemen peut être incomplète.
      </p>

      {sections.map((s) => (
        <section key={s.id} id={s.id} className="scroll-mt-24 pb-12">
          <div className="mb-5 flex items-center gap-3">
            <h2 className="font-script text-4xl text-brick">{s.titre}</h2>
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {s.plats.map((d) => (
              <DishCard key={d.id} dish={d} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
