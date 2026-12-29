import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import type { DashboardRequest } from "@/lib/analytics";

const KIND: Record<DashboardRequest["kind"], { label: string; icon: IconName }> = {
  contact: { label: "Contact", icon: "mail" },
  traiteur: { label: "Traiteur", icon: "sparkle" },
  reclamation: { label: "Réclamation", icon: "chat" },
  commande: { label: "Sur commande", icon: "clock" },
};

function quand(ms: number): string {
  return new Date(ms).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
}

/** Demandes clients encore ouvertes, lues sur la vue d'ensemble. */
export function Demandes({ requests }: { requests: DashboardRequest[] }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-panel p-4 shadow-[var(--shadow-soft)] sm:p-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg">Demandes clients</h2>
          <p className="text-xs text-ink-2">
            Messages, devis traiteur, réclamations et commandes sur commande encore à traiter.
          </p>
        </div>
      </div>

      {requests.length === 0 ? (
        <p className="text-sm text-ink-2">Aucune demande en attente.</p>
      ) : (
        <ul className="divide-y divide-line">
          {requests.map((d) => {
            const kind = KIND[d.kind];
            return (
              <li key={`${d.kind}-${d.id}`}>
                <Link
                  href={d.href}
                  className="flex flex-col gap-1 py-3 transition hover:bg-panel-2 sm:flex-row sm:items-start sm:gap-4"
                >
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-2 sm:w-36">
                    <Icon name={kind.icon} size={14} /> {kind.label}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">
                      {d.who} — {d.title}
                    </span>
                    {d.excerpt && <span className="mt-0.5 block text-sm text-ink-2">{d.excerpt}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-ink-2">{quand(d.createdAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
