/* GET /api/stats — agrégation du tableau de bord, **côté serveur**.
 *
 * Les KPIs étaient calculés dans le navigateur à partir de la liste complète des
 * commandes (AUDIT §4.6) : le chiffre d'affaires affiché dépendait du fuseau
 * horaire de la machine consultée, et les tranches journalières se décalaient
 * aux changements d'heure. Tout est désormais calculé ici, en `Europe/Paris`,
 * et l'écran ne fait plus qu'afficher.
 *
 * Réservé aux ADMIN : la réponse agrège l'intégralité du chiffre d'affaires et
 * nomme des clients.
 */

import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/guard";
import { rowToOrder } from "@/lib/serialize";
import { lowStockDishes } from "@/lib/stock";
import type { Order, OrderStatus } from "@/lib/types";
import {
  ABANDONED_AFTER_MINUTES,
  LATE_AFTER_MINUTES,
  comparePeriod,
  elapsedMinutes,
  estimatedMargin,
  extraitDemande,
  inRange,
  modeSplit,
  ordersByStatus,
  parisPeriodBounds,
  parisShiftDays,
  peakHours,
  revenueByDay,
  stageDelays,
  topDishes,
  zoneSplit,
  type AlertOrder,
  type DashboardRequest,
  type StatsResponse,
} from "@/lib/analytics";
import { CATERING_EVENT_TYPE_LABEL, type CateringEventType } from "@/lib/types";

export const dynamic = "force-dynamic";

const DEFAULT_DAYS = 14;
const MAX_DAYS = 92;
/** Nombre de commandes détaillées par alerte : au-delà, seul le total compte. */
const ALERT_SAMPLE = 12;
/** Demandes montrées sur la vue d'ensemble : le reste se lit dans chaque écran. */
const REQUEST_SAMPLE = 8;

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const now = new Date();
  const nowMs = now.getTime();
  const days = readDays(req);

  const bounds = parisPeriodBounds(now);
  const seriesStart = parisShiftDays(now, -(days - 1)).getTime();
  // Fenêtre de lecture : la plus ancienne borne utile (le mois précédent sert de
  // référence de comparaison, la série peut aller plus loin en arrière).
  const windowStart = Math.min(seriesStart, bounds.month.prevStart);

  const lateCut = new Date(nowMs - LATE_AFTER_MINUTES * 60_000);
  const abandonedCut = new Date(nowMs - ABANDONED_AFTER_MINUTES * 60_000);

  const lateWhere: Prisma.OrderWhereInput = {
    status: { in: ["confirmee", "cuisine", "route"] },
    // Une commande confirmée sans horodatage (import, seed) est datée par sa
    // création : sans ce repli elle n'apparaîtrait jamais en retard.
    OR: [{ confirmedAt: { lte: lateCut } }, { confirmedAt: null, createdAt: { lte: lateCut } }],
  };
  const unpaidWhere: Prisma.OrderWhereInput = {
    paid: false,
    // Ni les annulées, ni les paniers jamais payés : ce sont des commandes
    // acceptées dont l'argent n'est pas rentré (espèces, virement en attente).
    status: { notIn: ["annulee", "en_attente_paiement"] },
  };
  const abandonedWhere: Prisma.OrderWhereInput = {
    status: "en_attente_paiement",
    createdAt: { lte: abandonedCut },
  };

  /* Les demandes traiteur n'arrivaient que par e-mail : l'accueil du back-office
   * n'en disait rien, et une demande pour un mariage le lendemain pouvait
   * dormir dans la page Traiteur. */
  const cateringWhere: Prisma.CateringInquiryWhereInput = { status: "nouveau" };
  const cateringOpenWhere: Prisma.CateringInquiryWhereInput = {
    status: { notIn: ["confirme", "decline"] },
  };
  const contactWhere: Prisma.ContactMessageWhereInput = { handled: false };
  const ticketWhere: Prisma.SupportTicketWhereInput = { status: { in: ["ouvert", "en_cours"] } };
  const preorderWhere: Prisma.OrderWhereInput = { status: "en_attente_validation" };
  const startOfToday = new Date(bounds.day.start);

  const [
    rows,
    dishes,
    lowStock,
    unpaid,
    late,
    abandoned,
    cateringCount,
    nextCatering,
    contactCount,
    ticketCount,
    preorderCount,
    contactRows,
    cateringRows,
    ticketRows,
    preorderRows,
  ] = await Promise.all([
    prisma.order.findMany({
      where: { createdAt: { gte: new Date(windowStart) } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.dish.findMany({ select: { id: true, costCents: true } }),
    lowStockDishes(),
    alertBucket(unpaidWhere, nowMs),
    alertBucket(lateWhere, nowMs),
    alertBucket(abandonedWhere, nowMs),
    prisma.cateringInquiry.count({ where: cateringWhere }),
    prisma.cateringInquiry.findFirst({
      where: { ...cateringWhere, eventDate: { gte: startOfToday } },
      orderBy: { eventDate: "asc" },
      select: { eventDate: true },
    }),
    prisma.contactMessage.count({ where: contactWhere }),
    prisma.supportTicket.count({ where: ticketWhere }),
    prisma.order.count({ where: preorderWhere }),
    prisma.contactMessage.findMany({
      where: contactWhere,
      orderBy: { createdAt: "desc" },
      take: REQUEST_SAMPLE,
      select: { id: true, name: true, subject: true, message: true, createdAt: true },
    }),
    prisma.cateringInquiry.findMany({
      where: cateringOpenWhere,
      orderBy: { createdAt: "desc" },
      take: REQUEST_SAMPLE,
      select: {
        id: true,
        customerName: true,
        eventType: true,
        message: true,
        createdAt: true,
      },
    }),
    prisma.supportTicket.findMany({
      where: ticketWhere,
      orderBy: { createdAt: "desc" },
      take: REQUEST_SAMPLE,
      select: { id: true, customerName: true, subject: true, createdAt: true },
    }),
    prisma.order.findMany({
      where: preorderWhere,
      orderBy: { createdAt: "desc" },
      take: REQUEST_SAMPLE,
      select: { id: true, ref: true, customerName: true, createdAt: true },
    }),
  ]);

  const orders: Order[] = rows.map((r) => rowToOrder(r));
  // Répartitions et délais portent sur la fenêtre affichée, pas sur tout
  // l'historique : « heures de pointe depuis l'ouverture » n'aide personne.
  const windowOrders = inRange(orders, seriesStart, nowMs + 1);
  const costByDish = new Map(dishes.map((d) => [d.id, d.costCents]));

  const payload: StatsResponse = {
    generatedAt: nowMs,
    days,
    periods: {
      day: comparePeriod(orders, "Aujourd'hui", "hier", bounds.day),
      week: comparePeriod(orders, "Cette semaine", "semaine précédente", bounds.week),
      month: comparePeriod(orders, "Ce mois-ci", "mois précédent", bounds.month),
    },
    series: revenueByDay(orders, now, days),
    byStatus: ordersByStatus(windowOrders),
    modes: modeSplit(windowOrders),
    zones: zoneSplit(windowOrders),
    hours: peakHours(windowOrders),
    topDishes: topDishes(windowOrders, 8),
    margin: estimatedMargin(windowOrders, costByDish),
    delays: stageDelays(windowOrders),
    alerts: {
      lowStock,
      unpaid,
      late,
      abandoned,
      catering: {
        count: cateringCount,
        nextEventAt: nextCatering?.eventDate?.getTime() ?? null,
      },
      contact: { count: contactCount },
      tickets: { count: ticketCount },
      preorders: { count: preorderCount },
    },
    requests: demandesEnAttente(contactRows, cateringRows, ticketRows, preorderRows),
  };

  return NextResponse.json(payload);
}

function demandesEnAttente(
  contacts: { id: string; name: string; subject: string; message: string; createdAt: Date }[],
  caterings: { id: string; customerName: string; eventType: string; message: string; createdAt: Date }[],
  tickets: { id: string; customerName: string; subject: string; createdAt: Date }[],
  preorders: { id: string; ref: string; customerName: string; createdAt: Date }[],
): DashboardRequest[] {
  const rows: DashboardRequest[] = [
    ...contacts.map((m) => ({
      id: m.id,
      kind: "contact" as const,
      who: m.name,
      title: m.subject.trim() || "Message de contact",
      excerpt: extraitDemande(m.message),
      createdAt: m.createdAt.getTime(),
      href: "/admin/messages",
    })),
    ...caterings.map((c) => ({
      id: c.id,
      kind: "traiteur" as const,
      who: c.customerName,
      title: CATERING_EVENT_TYPE_LABEL[c.eventType as CateringEventType] ?? "Demande traiteur",
      excerpt: extraitDemande(c.message) || "Demande de devis",
      createdAt: c.createdAt.getTime(),
      href: "/admin/traiteur",
    })),
    ...tickets.map((t) => ({
      id: t.id,
      kind: "reclamation" as const,
      who: t.customerName,
      title: t.subject.trim() || "Réclamation",
      excerpt: "",
      createdAt: t.createdAt.getTime(),
      href: "/admin/sav",
    })),
    ...preorders.map((o) => ({
      id: o.id,
      kind: "commande" as const,
      who: o.customerName,
      title: `Commande ${o.ref}`,
      excerpt: "Plat sur commande : votre accord est attendu.",
      createdAt: o.createdAt.getTime(),
      href: "/admin/commandes?filtre=en_attente_validation",
    })),
  ];
  return rows.sort((a, b) => b.createdAt - a.createdAt).slice(0, REQUEST_SAMPLE);
}

function readDays(req: Request): number {
  const raw = Number(new URL(req.url).searchParams.get("days"));
  if (!Number.isFinite(raw)) return DEFAULT_DAYS;
  return Math.min(MAX_DAYS, Math.max(1, Math.round(raw)));
}

/**
 * Compte, montant total et échantillon d'une alerte.
 * Le compte et la somme viennent de la base (`aggregate`) : ils restent justes
 * même quand l'échantillon est tronqué.
 */
async function alertBucket(
  where: Prisma.OrderWhereInput,
  nowMs: number,
): Promise<{ count: number; totalCents: number; orders: AlertOrder[] }> {
  const [agg, rows] = await Promise.all([
    prisma.order.aggregate({ where, _count: { _all: true }, _sum: { totalCents: true } }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: ALERT_SAMPLE,
      select: {
        id: true,
        ref: true,
        customerName: true,
        totalCents: true,
        status: true,
        createdAt: true,
        confirmedAt: true,
      },
    }),
  ]);

  return {
    count: agg._count._all,
    totalCents: agg._sum.totalCents ?? 0,
    orders: rows.map((r) => ({
      id: r.id,
      ref: r.ref,
      customerName: r.customerName,
      totalCents: r.totalCents,
      status: r.status as OrderStatus,
      createdAt: r.createdAt.getTime(),
      minutes: elapsedMinutes(
        {
          createdAt: r.createdAt.getTime(),
          timeline: { confirmedAt: r.confirmedAt ? r.confirmedAt.getTime() : null },
        },
        nowMs,
      ),
    })),
  };
}
