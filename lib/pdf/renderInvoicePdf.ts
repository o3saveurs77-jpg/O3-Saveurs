import { renderToBuffer } from "@react-pdf/renderer";
import type { Order } from "@/lib/types";
import type { InvoiceSeller } from "@/lib/invoice";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { InvoiceDocument, type CreditNote } from "./invoiceDocument";

/* L'emblème du restaurant, lu une fois puis gardé en mémoire. @react-pdf veut
   les octets de l'image, pas une URL. S'il manque, la facture garde le rond
   dessiné : une facture sans logo vaut mieux qu'une facture qui ne sort pas. */
let logo: Promise<Buffer | undefined> | undefined;
function loadLogo() {
  logo ??= readFile(path.join(process.cwd(), "public/brand/embleme-o3-saveurs.png")).catch(() => undefined);
  return logo;
}

/** Génère le PDF de la facture — utilisé par la route de téléchargement et par l'email. */
export async function renderInvoicePdf(order: Order, seller: InvoiceSeller): Promise<Buffer> {
  return renderToBuffer(InvoiceDocument({ order, seller, logo: await loadLogo() }));
}

/**
 * Génère le PDF d'un avoir. Même gabarit que la facture, à dessein : le client
 * doit reconnaître au premier coup d'œil la pièce qu'on lui rembourse.
 */
export async function renderCreditNotePdf(
  order: Order,
  seller: InvoiceSeller,
  creditNote: CreditNote,
): Promise<Buffer> {
  return renderToBuffer(InvoiceDocument({ order, seller, creditNote, logo: await loadLogo() }));
}
