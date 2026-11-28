import { notFound } from "next/navigation";
import LegalLayout from "@/components/layout/LegalLayout";

export const dynamic = "force-dynamic";

function getApiOrigins() {
  const configured = [process.env.API_SERVER_URL, process.env.NEXT_PUBLIC_API_URL];
  const origins = configured.flatMap((value) => {
    if (!value) return [];
    try { return [new URL(value).origin]; } catch { return []; }
  });
  return [...new Set([...origins, "https://mtechbenin-backend-xp3i.onrender.com"])];
}

const CGR_CONTENT = `<h2>Article 1 – Dépôt et état de l’appareil</h2><ol><li>Tout appareil confié à MTECHBENIN fait l’objet d’un enregistrement lors de son dépôt.</li><li>Le client doit signaler tous les défauts connus, les pannes antérieures, les chutes, les contacts avec un liquide et les précédentes interventions.</li><li>Les dommages physiques visibles sont consignés dans la fiche de dépôt.</li><li>MTECHBENIN ne peut être tenue responsable des défauts préexistants non causés par son intervention.</li><li>Le client reconnaît que l’ouverture d’un appareil peut révéler des défauts internes invisibles lors du dépôt.</li></ol>
<h2>Article 2 – Diagnostic et frais</h2><ol><li>Le diagnostic permet d’identifier l’origine probable de la panne.</li><li>Les frais de diagnostic sont communiqués au client avant leur réalisation.</li><li>Le diagnostic ne constitue pas une garantie de réparation.</li><li>En cas de refus du devis après diagnostic, les frais préalablement annoncés et acceptés restent dus.</li><li>Une panne peut présenter plusieurs origines. Le premier diagnostic ne garantit donc pas la détection de tous les défauts.</li></ol>
<h2>Article 3 – Autorisation de réparation</h2><ol><li>Aucune réparation payante ne sera effectuée sans validation préalable du client.</li><li>Le devis accepté constitue une autorisation d’intervention pour les travaux qui y sont mentionnés.</li><li>Toute intervention supplémentaire nécessitant un coût additionnel doit être soumise à l’approbation du client.</li><li>Une fois la commande de pièces spécifiques validée, les frais engagés ne sont pas automatiquement remboursables en cas d’annulation, sous réserve des droits légaux du client.</li></ol>
<h2>Article 4 – Données et informations personnelles</h2><ol><li>Le client est entièrement responsable de la sauvegarde de ses données avant le dépôt.</li><li>MTECHBENIN recommande de sauvegarder les données importantes avant toute intervention.</li><li>MTECHBENIN ne garantit pas la conservation des données en cas de panne préexistante, de défaillance matérielle, de réinitialisation nécessaire ou d’incident technique non imputable à sa faute.</li><li>Le client doit retirer ses cartes SIM, cartes mémoire et objets personnels.</li><li>Les codes de déverrouillage ne doivent être communiqués que lorsqu’ils sont indispensables aux tests et avec l’accord du client.</li><li>MTECHBENIN s’engage à respecter la confidentialité des données auxquelles elle pourrait avoir accès.</li></ol>
<h2>Article 5 – Pièces et composants</h2><ol><li>Les pièces utilisées peuvent être d’origine, compatibles ou reconditionnées selon le devis accepté.</li><li>La nature de la pièce est communiquée au client avant intervention.</li><li>MTECHBENIN ne peut garantir la disponibilité permanente des pièces détachées.</li><li>Les pièces apportées par le client sont installées sous sa responsabilité quant à leur provenance et leur qualité, sans exonérer MTECHBENIN de sa responsabilité concernant la qualité de son intervention.</li><li>Les défauts provenant d’une pièce fournie par le client ne sont pas couverts par la garantie commerciale de MTECHBENIN.</li></ol>
<h2>Article 6 – Délais de réparation</h2><ol><li>Les délais annoncés sont indicatifs, sauf engagement écrit contraire.</li><li>Les retards liés à l’approvisionnement, aux fournisseurs, aux difficultés techniques ou à des circonstances indépendantes de MTECHBENIN ne constituent pas automatiquement une faute.</li><li>Le client sera informé des retards importants lorsque cela est possible.</li><li>MTECHBENIN ne peut être tenue responsable des conséquences indirectes d’un retard qui ne lui est pas imputable.</li></ol>
<h2>Article 7 – Paiement et restitution</h2><ol><li>Le paiement intégral de la prestation est exigible avant la restitution de l’appareil, sauf accord particulier.</li><li>Un acompte peut être demandé avant toute commande de pièces ou intervention spécifique.</li><li>Le client s’engage à régler les prestations qu’il a autorisées et effectivement réalisées.</li><li>En cas de non-paiement, MTECHBENIN se réserve le droit de suspendre la restitution de l’appareil dans les limites autorisées par la législation applicable.</li><li>Aucun appareil ne sera remis à une personne autre que le client ou son représentant dûment autorisé.</li></ol>
<h2>Article 8 – Garantie commerciale de 48 heures</h2><ol><li>MTECHBENIN accorde une garantie commerciale de 48 heures à compter de la date et de l’heure de restitution de l’appareil.</li><li>Cette garantie couvre exclusivement le défaut directement lié à l’intervention réalisée ou à la pièce remplacée, dans les limites de la prestation.</li><li>Le client doit présenter son reçu ou sa facture pour toute demande de prise en charge.</li><li>Toute réclamation fait l’objet d’un contrôle technique.</li><li>La garantie commerciale ne couvre pas les chutes et chocs après restitution, les infiltrations de liquide et l’oxydation, les mauvaises manipulations, les interventions effectuées par un autre réparateur, les nouvelles pannes sans rapport avec la réparation initiale, les défauts préexistants non concernés par l’intervention et les dommages résultant d’une utilisation non conforme de l’appareil.</li><li>Une intervention non autorisée par MTECHBENIN sur la zone réparée peut entraîner la perte de la garantie commerciale sur cette intervention, sous réserve des droits légaux du client.</li><li>La garantie commerciale de 48 heures ne supprime pas les garanties et protections obligatoires prévues par la législation applicable.</li></ol>
<h2>Article 9 – Appareils oxydés, endommagés ou déjà réparés</h2><p>Le client reconnaît que les appareils ayant subi une oxydation, une chute, une surchauffe, un court-circuit ou une réparation antérieure peuvent présenter des risques supplémentaires.</p><ol><li>La réparation peut ne pas aboutir.</li><li>D’autres composants peuvent être défectueux.</li><li>Certaines fonctions peuvent rester indisponibles en raison de dommages préexistants.</li><li>MTECHBENIN peut refuser une intervention lorsqu’elle présente un risque technique disproportionné.</li><li>Le client sera informé des risques identifiés avant de donner son accord.</li></ol>
<h2>Article 10 – Tests et validation</h2><ol><li>MTECHBENIN effectue les tests techniquement possibles après réparation.</li><li>Le client est invité à vérifier le fonctionnement de son appareil lors du retrait.</li><li>Les défauts constatés avant l’intervention ne peuvent être considérés comme des défauts nouvellement causés par la réparation sans examen technique.</li><li>La signature du bon de retrait confirme la réception de l’appareil et les observations faites lors de la restitution. Elle ne vaut pas renonciation aux droits légaux du client.</li></ol>
<h2>Article 11 – Appareils non récupérés</h2><ol><li>Le client est informé lorsque son appareil est prêt.</li><li>Il est invité à le récupérer dans un délai raisonnable.</li><li>En cas de non-récupération prolongée, MTECHBENIN effectue une relance par les coordonnées communiquées lors du dépôt.</li><li>D’éventuels frais de conservation ne peuvent être appliqués que s’ils ont été préalablement communiqués et acceptés.</li><li>MTECHBENIN ne peut vendre, détruire ou s’approprier un appareil abandonné sans respecter les procédures légales applicables.</li></ol>
<h2>Article 12 – Limites de responsabilité</h2><p>MTECHBENIN ne saurait être tenue responsable des pannes préexistantes non causées par son intervention, des défauts internes non détectables lors du diagnostic initial, des pertes de données résultant d’une défaillance non imputable à sa faute, des dommages causés par une utilisation inappropriée après restitution, ni des conséquences d’une intervention réalisée par un tiers après la réparation.</p><p>Toutefois, ces exclusions ne s’appliquent pas aux dommages résultant d’une faute de MTECHBENIN ou aux responsabilités qui ne peuvent légalement être exclues.</p>
<h2>Article 13 – Refus de réparation</h2><p>MTECHBENIN se réserve le droit de refuser une intervention notamment lorsque l’appareil présente un risque technique ou de sécurité, les pièces nécessaires sont indisponibles, le coût de la réparation est disproportionné par rapport à l’état de l’appareil, l’intervention demandée est techniquement impossible ou le client refuse les conditions techniques nécessaires à la réparation.</p><p>Le client sera informé du motif du refus et des éventuels frais préalablement acceptés.</p>
<h2>Article 14 – Réclamations et litiges</h2><p>Toute réclamation doit être adressée à MTECHBENIN avec le justificatif de dépôt ou de paiement.</p><p>MTECHBENIN privilégie une résolution amiable des différends.</p><p>À défaut de règlement amiable, le litige sera soumis aux juridictions compétentes de la République du Bénin.</p>
<h2>Article 15 – Acceptation</h2><p>Le client reconnaît avoir pris connaissance des présentes Conditions Générales de Réparation et les accepter avant validation de sa commande.</p><p>La validation du devis et l’autorisation de réparation constituent l’accord du client sur les prestations demandées.</p>
<p><strong>MTECHBENIN</strong><br>Votre technologie, notre expertise.<br>Site officiel : mtechbenin.com<br>Cotonou – République du Bénin.</p>`;

const CGV_SMARTPHONES_CONTENT = `<h2>Article 1 – Objet</h2><p>Les présentes Conditions Générales de Vente (CGV) régissent toutes les ventes de smartphones effectuées par MTECHBENIN, en boutique, en ligne ou par tout autre canal commercial.</p><p>Toute commande ou tout achat implique la prise de connaissance des présentes conditions.</p>
<h2>Article 2 – Description des produits</h2><p>MTECHBENIN commercialise différents modèles de smartphones, notamment Apple iPhone, Samsung, Tecno, Infinix, Xiaomi et autres marques.</p><p>Les produits proposés peuvent être neufs, reconditionnés, d’occasion ou importés.</p><p>L’état du produit, sa capacité de stockage, sa couleur, ses caractéristiques et les éventuelles particularités sont communiqués au client avant l’achat.</p><p>Le client est invité à vérifier la description du produit et à poser toutes les questions nécessaires avant de confirmer sa commande.</p>
<h2>Article 3 – Prix et modalités de paiement</h2><ol><li>Les prix sont indiqués en francs CFA (FCFA), sauf indication contraire.</li><li>Le prix applicable est celui communiqué au moment de la validation de la commande.</li><li>Le paiement peut être effectué selon les moyens proposés par MTECHBENIN.</li><li>MTECHBENIN se réserve le droit de demander un acompte pour toute commande spéciale ou réservation.</li><li>Une commande ne sera considérée comme définitivement payée qu’après confirmation effective de la réception des fonds.</li><li>Les frais de livraison, lorsqu’ils existent, sont communiqués séparément au client.</li></ol>
<h2>Article 4 – Acompte et annulation</h2><ol><li>Toute réservation accompagnée d’un acompte engage les parties conformément aux conditions convenues.</li><li>Les commandes spéciales et les produits importés peuvent nécessiter un acompte préalable.</li><li>En cas d’annulation par le client, les sommes versées seront traitées conformément à leur qualification juridique et aux engagements convenus.</li><li>Aucun acompte ne peut être automatiquement déclaré non remboursable dans tous les cas.</li><li>En cas d’impossibilité de livraison imputable à MTECHBENIN, les sommes dues au client seront remboursées conformément à la législation applicable.</li></ol>
<h2>Article 5 – Vérification du smartphone à l’achat</h2><p>Avant de quitter le point de vente ou de confirmer la réception d’une livraison, le client est invité à vérifier :</p><ul><li>L’état physique de l’appareil.</li><li>L’écran et le tactile.</li><li>Les boutons et les connecteurs.</li><li>Les caméras et le flash.</li><li>Le haut-parleur et le microphone.</li><li>La connectivité Wi-Fi, Bluetooth et réseau.</li><li>Le numéro IMEI et le modèle.</li><li>Les accessoires éventuellement fournis.</li></ul><p>Pour les iPhone, le client est également invité à vérifier l’état de la batterie, le verrouillage d’activation iCloud et les éventuelles pièces remplacées lorsque ces informations sont disponibles.</p><p>La signature du bon de livraison ou de réception confirme la réception de l’appareil et les éventuelles réserves formulées. Elle ne supprime pas les garanties légales applicables.</p>
<h2>Article 6 – Garantie commerciale</h2><p>Sauf mention particulière sur la facture, MTECHBENIN accorde une garantie commerciale de 48 heures (2 jours) sur les smartphones éligibles.</p><p>Cette garantie commerciale couvre les dysfonctionnements techniques constatés dans les conditions prévues lors de la vente.</p><p>Elle ne couvre pas :</p><ul><li>Les chutes et les chocs.</li><li>Les écrans cassés ou fissurés après livraison.</li><li>Les infiltrations de liquide et l’oxydation.</li><li>Les mauvaises manipulations.</li><li>Les dommages causés par une intervention non autorisée.</li><li>Les modifications logicielles ou matérielles non autorisées.</li><li>Les défauts résultant d’une utilisation non conforme.</li></ul><p>Toute demande de prise en charge est soumise à un contrôle technique.</p><p><strong>Important :</strong> la garantie commerciale de 48 heures ne constitue pas une suppression des garanties légales éventuellement applicables au produit. Les droits obligatoires du consommateur restent préservés.</p>
<h2>Article 7 – Retour, échange et remboursement</h2><ol><li>Tout retour doit être signalé à MTECHBENIN et accompagné de la facture ou du justificatif d’achat.</li><li>Un changement d’avis ne donne pas automatiquement droit à un remboursement, sauf disposition légale ou engagement commercial contraire.</li><li>Un échange commercial peut être proposé après examen du produit et accord de MTECHBENIN.</li><li>Le téléphone retourné doit être présenté avec ses accessoires et emballages lorsqu’ils ont été fournis.</li><li>Toute tentative de fraude, de substitution d’appareil ou de manipulation du produit peut entraîner le refus d’une demande commerciale non obligatoire, sans préjudice des droits légaux du client.</li><li>Les défauts couverts par une garantie légale seront traités conformément à la législation applicable.</li></ol>
<h2>Article 8 – Livraison</h2><ol><li>Les délais de livraison sont communiqués au client lors de la commande.</li><li>Le client doit fournir une adresse et des coordonnées exactes.</li><li>Il doit être disponible pour réceptionner sa commande ou désigner un représentant.</li><li>Tout problème constaté à la réception doit être signalé rapidement à MTECHBENIN.</li><li>Les risques liés au transport restent soumis aux règles légales applicables et ne sont pas automatiquement transférés au client avant la livraison effective.</li></ol>
<h2>Article 9 – Responsabilité du client</h2><p>Le client est tenu de fournir des informations exactes lors de la commande, de vérifier le modèle et les caractéristiques demandés, d’utiliser correctement son smartphone, de conserver sa facture comme preuve d’achat et de respecter les recommandations d’utilisation et de sécurité du fabricant.</p>
<h2>Article 10 – Données et configuration</h2><p>Le client est responsable de ses comptes personnels, notamment Apple ID, compte Google et autres services.</p><p>MTECHBENIN ne demande pas au client de communiquer ses mots de passe personnels de manière permanente.</p><p>Le client doit s’assurer que le smartphone acheté est correctement configuré et que ses comptes personnels sont sécurisés.</p>
<h2>Article 11 – Produits d’occasion et reconditionnés</h2><ol><li>Le client est informé de l’état général du produit.</li><li>Les éventuelles rayures, traces d’utilisation ou particularités sont signalées dans la mesure du possible.</li><li>L’état de la batterie, lorsqu’il est communiqué, correspond aux informations disponibles au moment de la vente.</li><li>Le client est invité à vérifier les fonctions essentielles avant réception.</li><li>Les défauts expressément signalés ne peuvent être présentés comme des défauts nouvellement découverts, sans préjudice des protections légales applicables.</li></ol>
<h2>Article 12 – Force majeure</h2><p>MTECHBENIN ne pourra être tenue responsable des retards ou inexécutions résultant d’événements de force majeure reconnus par la législation applicable.</p>
<h2>Article 13 – Réclamations et litiges</h2><p>Toute réclamation doit être adressée au service client de MTECHBENIN avec le justificatif d’achat.</p><p>Les parties privilégient une résolution amiable.</p><p>À défaut d’accord, les juridictions compétentes de la République du Bénin pourront être saisies.</p>
<h2>Article 14 – Acceptation des conditions</h2><p>Toute commande ou vente implique la reconnaissance des présentes conditions générales de vente.</p><p>Le client confirme avoir reçu les informations essentielles relatives au smartphone acheté, notamment son modèle, son état, son prix et les éventuelles particularités signalées.</p>
<p><strong>MTECHBENIN – Votre technologie, notre expertise.</strong><br>Site officiel : mtechbenin.com<br>Cotonou – République du Bénin.</p>`;

async function fetchLegalPage(slug) {
  const fallbackContent = slug === "conditions-reparation"
    ? {
        slug,
        title: "Conditions générales de réparation",
        content: CGR_CONTENT,
        updatedAt: "2026-11-28T00:00:00.000Z",
        publishedAt: Date.parse("2026-11-28T12:16:33.043Z"),
      }
    : slug === "cgv-smartphones"
      ? {
          slug,
          title: "Conditions générales de vente – Smartphones",
          content: CGV_SMARTPHONES_CONTENT,
          updatedAt: "2026-11-28T00:00:00.000Z",
          publishedAt: Date.parse("2026-11-28T12:50:10.797Z"),
        }
      : null;

  for (const origin of getApiOrigins()) {
    try {
      const response = await fetch(
        `${origin}/api/legal/${encodeURIComponent(slug)}`,
        { cache: "no-store" },
      );
      if (!response.ok) continue;
      const data = await response.json();
      const page = data.page;
      if (!page?.content) continue;

      // Les textes fournis servent de base; les futures modifications du panel prennent le dessus.
      if (!fallbackContent) return page;
      const editedAt = Date.parse(page.updatedAt || "");
      if (Number.isFinite(editedAt) && editedAt > fallbackContent.publishedAt) return page;
    } catch {}
  }

  if (!fallbackContent) return null;
  return {
    slug: fallbackContent.slug,
    title: fallbackContent.title,
    content: fallbackContent.content,
    updatedAt: fallbackContent.updatedAt,
  };
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const page = await fetchLegalPage(slug);
  return { title: page?.title ? `${page.title} | MTECHBENIN` : "Page légale | MTECHBENIN" };
}

export default async function PublicLegalPage({ params }) {
  const { slug } = await params;
  const page = await fetchLegalPage(slug);
  if (!page) notFound();
  return <LegalLayout title={page.title} lastUpdated={page.updatedAt} htmlContent={page.content} />;
}
