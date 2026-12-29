import Link from "next/link";
import { fmtCents } from "@/lib/money";
import { Icon, type IconName } from "@/components/Icon";
import type { StatsResponse } from "@/lib/analytics";

/**
 * Alertes du tableau de bord.
 *
 * Les liens « Voir » ne filtraient rien : `OrdersAdmin` ignorait `?filtre=`,
 * son filtre étant un `useState("actives")` figé, et la valeur `abandonnes`
 * n'existait même pas dans ses onglets. Cliquer « Voir » sur « 3 paniers
 * abandonnés » ouvrait donc la liste « En cours », où ils ne figurent pas —
 * l'alerte paraissait fausse, et la cliente a cessé d'y croire.
 *
 * `OrdersAdmin` lit maintenant `?filtre=` et le valide contre ses onglets
 * (`parseOrdersFilter`). Toute valeur écrite ici doit donc exister dans sa
 * table `FILTERS` : ce composant est rendu côté serveur et ne peut pas importer
 * ce module client, le lien est donc tenu par un test
 * (`tests/ordersAdmin.test.ts`) qui relit ces `href`.
 */
export function Alerts({ alerts }: { alerts: StatsResponse["alerts"] }) {
  const items: {
    icon: IconName;
    tone: "critique" | "attention";
    text: string;
    href?: string;
  }[] = [];

  const { catering } = alerts;
  if (catering.count > 0) {
    /* Un traiteur se prépare des jours à l'avance : une demande dont
     * l'événement tombe dans la semaine passe en rouge. */
    const soon =
      catering.nextEventAt !== null && catering.nextEventAt - Date.now() < 7 * 24 * 3600_000;
    const next =
      catering.nextEventAt !== null
        ? ` — prochain événement le ${new Date(catering.nextEventAt).toLocaleDateString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: "Europe/Paris",
          })}`
        : "";
    items.push({
      icon: "sparkle",
      tone: soon ? "critique" : "attention",
      text: `${catering.count} demande(s) de devis traiteur à traiter${next}`,
      href: "/admin/traiteur",
    });
  }
  if (alerts.late.count > 0) {
    items.push({
      icon: "clock",
      tone: "critique",
      text: `${alerts.late.count} commande(s) en retard — la plus ancienne attend depuis ${
        alerts.late.orders[0]?.minutes ?? 0
      } min`,
      href: "/admin/cuisine",
    });
  }
  if (alerts.unpaid.count > 0) {
    items.push({
      icon: "euro",
      tone: "attention",
      text: `${alerts.unpaid.count} commande(s) acceptée(s) non encaissée(s) — ${fmtCents(
        alerts.unpaid.totalCents,
      )} à encaisser`,
      href: "/admin/commandes?filtre=impayees",
    });
  }
  if (alerts.lowStock.length > 0) {
    items.push({
      icon: "box",
      tone: "attention",
      text: `Stock bas : ${alerts.lowStock
        .slice(0, 4)
        .map((d) => `${d.name} (${d.stock})`)
        .join(", ")}${alerts.lowStock.length > 4 ? `, +${alerts.lowStock.length - 4}` : ""}`,
      href: "/admin/stocks",
    });
  }
  if (alerts.contact.count > 0) {
    items.push({
      icon: "mail",
      tone: "attention",
      text: `${alerts.contact.count} message(s) de contact à traiter`,
      href: "/admin/messages",
    });
  }
  if (alerts.tickets.count > 0) {
    items.push({
      icon: "chat",
      tone: "attention",
      text: `${alerts.tickets.count} réclamation(s) ouverte(s)`,
      href: "/admin/sav",
    });
  }
  if (alerts.preorders.count > 0) {
    items.push({
      icon: "clock",
      tone: "critique",
      text: `${alerts.preorders.count} commande(s) sur commande à valider`,
      href: "/admin/commandes?filtre=en_attente_validation",
    });
  }
  if (alerts.abandoned.count > 0) {
    items.push({
      icon: "cart",
      tone: "attention",
      text: `${alerts.abandoned.count} panier(s) abandonné(s) depuis plus de 30 min — ${fmtCents(
        alerts.abandoned.totalCents,
      )} perdus`,
      href: "/admin/commandes?filtre=abandonnes",
    });
  }

  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-[var(--radius-card)] border border-line bg-panel px-4 py-3 text-sm font-semibold text-ink">
        <Icon name="check" size={18} className="text-ink" />
        Rien à signaler : pas de retard, pas d&apos;impayé, pas de stock bas, pas de message,
        pas de réclamation, pas de devis traiteur en attente.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((a) => (
        <li key={a.text}>
          <div
            className={`flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] px-4 py-3 text-sm font-semibold ${
              a.tone === "critique"
                ? "bg-brick text-white"
                : "border border-line bg-panel-2 text-ink"
            }`}
          >
            <Icon name={a.icon} size={18} />
            <span>{a.text}</span>
            {a.href && (
              <Link
                href={a.href}
                className={`ml-auto inline-flex items-center gap-1 underline ${
                  a.tone === "critique" ? "text-white" : "text-ink"
                }`}
              >
                Voir <Icon name="arrow" size={14} />
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
