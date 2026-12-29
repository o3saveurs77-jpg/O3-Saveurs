// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Demandes } from "@/components/admin/overview/Demandes";
import { extraitDemande, type DashboardRequest } from "@/lib/analytics";

afterEach(() => cleanup());

const contact: DashboardRequest = {
  id: "m1",
  kind: "contact",
  who: "Amina",
  title: "Plat de fête",
  excerpt: "Bonjour, je voudrais un couscous pour samedi.",
  createdAt: Date.parse("2026-12-08T09:29:00Z"),
  href: "/admin/messages",
};

describe("extrait d'une demande", () => {
  it("laisse un texte court intact", () => {
    expect(extraitDemande("  Devis   mariage  ")).toBe("Devis mariage");
  });

  it("coupe un texte long sans coller les mots", () => {
    const long = "mot ".repeat(50);
    const coupe = extraitDemande(long, 40);
    expect(coupe.endsWith("…")).toBe(true);
    expect(coupe.length).toBeLessThanOrEqual(41);
    expect(coupe).not.toMatch(/ $/);
  });
});

describe("liste des demandes sur la vue d'ensemble", () => {
  it("montre le message et mène à l'écran qui le traite", () => {
    render(<Demandes requests={[contact]} />);
    expect(screen.getByText("Amina — Plat de fête")).toBeTruthy();
    expect(screen.getByText("Bonjour, je voudrais un couscous pour samedi.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Amina/ }).getAttribute("href")).toBe("/admin/messages");
  });

  it("dit clairement quand il n'y a rien à traiter", () => {
    render(<Demandes requests={[]} />);
    expect(screen.getByText("Aucune demande en attente.")).toBeTruthy();
  });
});
