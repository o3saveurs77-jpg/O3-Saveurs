import Image from "next/image";

/* Emblème & logo de marque. L'emblème est le rond du logo officiel du
 * restaurant (fourni le 19-12-2026) : `public/brand/embleme-o3-saveurs.png`,
 * détouré, fond transparent. Le logo complet (rond + « Ô3 Saveurs » + bandeau
 * des trois cuisines) est dans `public/brand/logo-o3-saveurs.png`. Les icônes
 * d'onglet et d'écran d'accueil (`app/icon.png`, `app/apple-icon.png`,
 * `app/favicon.ico`) sont tirées du même rond. */

export function Emblem({ size = 46 }: { size?: number }) {
  return (
    <Image
      src="/brand/embleme-o3-saveurs.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className="shrink-0 rounded-full"
    />
  );
}

export function Logo({ size = 1 }: { size?: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Emblem size={44 * size} />
      <span className="flex min-w-0 flex-col leading-none">
        <span
          className="font-display truncate text-ink"
          style={{ fontSize: 20 * size, letterSpacing: "-0.03em" }}
        >
          Ô 3 Saveurs
        </span>
        {/* Sous-titre masqué sur très petits écrans pour éviter tout
            débordement — et de nouveau entre 1024 et 1280 px : c'est là que la
            barre est la plus chargée (six liens de navigation + trois actions),
            et cette ligne, la plus large du logo, s'y faisait couper en plein
            mot (« …CUISINE DU MON… »). Mieux vaut l'omettre que la mutiler. */}
        <span
          className="hidden truncate font-bold uppercase text-primary min-[400px]:block lg:hidden xl:block"
          style={{ fontSize: 9.5 * size, letterSpacing: "0.18em" }}
        >
          Cuisine du monde
        </span>
      </span>
    </span>
  );
}
