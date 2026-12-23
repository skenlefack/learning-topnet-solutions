import type { Metadata } from 'next';
import Link from 'next/link';
import SiteHeader from '@/app/_components/SiteHeader';

// ============================================================================
// Privacy policy of the website and the mobile app (required by Google Play).
// Keep it true to the code: update it when a new service receives learner data.
// ============================================================================
export const metadata: Metadata = {
  title: 'Politique de confidentialité',
  description:
    'Quelles données Topnet Academy collecte sur le site et dans l’application mobile, pourquoi, combien de temps elles sont gardées et comment exercer vos droits.',
  alternates: { canonical: '/confidentialite' },
};

const UPDATED = '23 décembre 2026';
const CONTACT = 'privacy@topnet-solutions.com';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  const mail = (
    <a href={`mailto:${CONTACT}`} className="text-[#1B0CB3] dark:text-blue-400 font-semibold underline">
      {CONTACT}
    </a>
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SiteHeader />
      <main className="max-w-3xl mx-auto px-4 py-10 space-y-10 text-gray-700 dark:text-gray-300 leading-relaxed">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Politique de confidentialité</h1>
          <p className="text-sm text-gray-500">Dernière mise à jour : {UPDATED}</p>
          <p>
            Cette politique s’applique à la plateforme Topnet Academy : le site learning.topnet-solutions.com et
            l’application mobile Topnet Academy (Android et iOS). Elle explique quelles données nous collectons,
            pourquoi, combien de temps nous les gardons et comment exercer vos droits.
          </p>
        </header>

        <Section title="Qui est responsable de vos données">
          <p>
            <strong>Topnet Solutions</strong>, Yaoundé, Cameroun — RCCM RC/YAO/2012/A/1366, numéro de contribuable
            P108100367629F.
          </p>
          <p>Pour toute question sur vos données personnelles : {mail}.</p>
        </Section>

        <Section title="Notre principe : vos données restent chez nous">
          <p>
            Vos données d’apprentissage sont hébergées sur nos propres serveurs, loués chez Infomaniak en Suisse,
            et ne sont ni vendues, ni louées, ni utilisées à des fins publicitaires. Le site et l’application
            n’utilisent aucun outil de mesure d’audience, de publicité ou de suivi, et l’application n’utilise aucun
            service de notifications externe : elle interroge directement nos serveurs.
          </p>
        </Section>

        <Section title="Les données que nous collectons">
          <ul className="list-disc pl-6 space-y-2">
            <li>
              <strong>Votre compte</strong> : prénom, nom, adresse e-mail, mot de passe (enregistré uniquement sous
              forme chiffrée irréversible), photo de profil si vous en ajoutez une, langue préférée, rôle, date de
              création et de dernière connexion.
            </li>
            <li>
              <strong>Votre apprentissage</strong> : inscriptions aux cours et parcours, leçons terminées, temps
              passé, résultats des quiz et examens, certificats obtenus.
            </li>
            <li>
              <strong>Les tests de niveau</strong> : vos réponses, votre score par domaine, la durée du test et le
              nombre de fois où vous avez quitté la page ou l’application pendant le test (pour garantir
              l’équité des résultats).
            </li>
            <li>
              <strong>Vos commandes</strong> : formations achetées, montants, statut du paiement et, pour un paiement
              par Mobile Money, le numéro de téléphone payeur. Nous ne recevons jamais vos codes Mobile Money ni
              vos numéros de carte bancaire.
            </li>
            <li>
              <strong>La communauté</strong>, si vous l’utilisez : vos messages sur le forum et vos groupes
              d’étude.
            </li>
            <li>
              <strong>Les notifications</strong> que nous vous adressons (inscription, certificat, cours terminé) et
              leur état lu ou non lu.
            </li>
            <li>
              <strong>Données techniques</strong> : journaux de nos serveurs (adresse IP, date, page demandée),
              utilisés uniquement pour la sécurité et le bon fonctionnement du service.
            </li>
          </ul>
          <p>
            Nous ne collectons ni votre position, ni vos contacts, ni vos photos, ni aucune donnée de votre
            téléphone en dehors de ce que vous saisissez dans l’application.
          </p>
        </Section>

        <Section title="Pourquoi nous les utilisons">
          <ul className="list-disc pl-6 space-y-2">
            <li>créer et sécuriser votre compte, vous connecter sur le site et dans l’application ;</li>
            <li>vous donner accès à vos cours, enregistrer votre progression et la synchroniser entre vos appareils ;</li>
            <li>délivrer vos certificats et permettre à un tiers de vérifier leur authenticité ;</li>
            <li>calculer vos résultats aux tests de niveau et vous proposer un plan de formation ;</li>
            <li>traiter vos commandes et paiements et respecter nos obligations comptables ;</li>
            <li>
              vous envoyer les e-mails liés à votre compte (bienvenue, mot de passe oublié, changement de mot de
              passe) et les notifications de la plateforme.
            </li>
          </ul>
          <p>
            Ces traitements reposent sur l’exécution du service que vous avez demandé en créant votre compte, et,
            pour les données de commande, sur nos obligations légales.
          </p>
        </Section>

        <Section title="Qui peut y accéder">
          <ul className="list-disc pl-6 space-y-2">
            <li>
              <strong>Topnet Solutions</strong> : l’équipe qui administre la plateforme et, pour leurs cours, les
              formateurs (progression et résultats de leurs apprenants).
            </li>
            <li>
              <strong>Notre prestataire de paiement</strong> (NOKASH), uniquement lorsque vous payez une commande
              sur le site : il reçoit le montant, la référence de la commande et le numéro de téléphone payeur, ou
              pour une carte bancaire le nom et l’e-mail du payeur. Il transmet ensuite le paiement à votre
              opérateur (MTN Mobile Money, Orange Money) ou à la banque.
            </li>
            <li>
              <strong>Les autres apprenants</strong>, dans l’espace communauté : vos prénom et nom avec vos
              messages du forum, vos groupes d’étude et votre position au classement.
            </li>
            <li>
              <strong>Toute personne disposant du numéro d’un certificat</strong> peut vérifier son authenticité sur
              la page de vérification, qui affiche le nom du titulaire, la formation et la date d’obtention.
            </li>
          </ul>
          <p>
            Certaines leçons contiennent une vidéo hébergée sur YouTube ou Vimeo. Lorsque vous la lancez, elle est
            lue depuis ce service, qui reçoit alors votre adresse IP comme pour toute vidéo en ligne ; les vidéos
            YouTube utilisent le mode « confidentialité renforcée ». Nous ne transmettons aucune autre donnée à ces
            services.
          </p>
        </Section>

        <Section title="Combien de temps nous les gardons">
          <ul className="list-disc pl-6 space-y-2">
            <li>compte, apprentissage, tests et notifications : tant que votre compte existe ;</li>
            <li>
              commandes et paiements : 10 ans, durée de conservation des pièces comptables ; après la suppression
              de votre compte, ils sont conservés sans votre nom ni votre e-mail ;
            </li>
            <li>liens de réinitialisation du mot de passe : 1 heure ;</li>
            <li>
              sauvegardes de la base de données : 30 jours pour les sauvegardes quotidiennes, jusqu’à 6 mois pour les
              sauvegardes mensuelles ; elles sont ensuite effacées automatiquement.
            </li>
          </ul>
        </Section>

        <Section title="Supprimer votre compte">
          <p>
            Vous pouvez demander la suppression de votre compte à tout moment depuis votre profil, sur le site ou
            dans l’application, ou en écrivant à {mail} depuis l’adresse e-mail de votre compte.
          </p>
          <p>La suppression est définitive. Nous effaçons :</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>votre nom, votre adresse e-mail et votre mot de passe ;</li>
            <li>vos inscriptions, votre progression, vos résultats de quiz, d’examens et de tests de niveau ;</li>
            <li>vos messages du forum, vos groupes d’étude et votre photo de profil ;</li>
            <li>vos notifications et vos sessions de connexion sur tous vos appareils.</li>
          </ul>
          <p>
            Vos commandes et paiements sont conservés sans votre nom ni votre e-mail pour nos obligations
            comptables. Vos certificats déjà délivrés restent vérifiables par leur numéro, mais n’affichent plus
            votre nom. Les copies figurant dans nos sauvegardes disparaissent au plus tard 6 mois après la
            suppression.
          </p>
        </Section>

        <Section title="Vos droits">
          <p>
            Vous pouvez à tout moment accéder à vos données, les faire corriger, en obtenir une copie, vous opposer
            à un traitement ou demander leur effacement. Votre nom et votre photo se modifient aussi directement depuis
            votre profil. Écrivez-nous à {mail} : nous répondons dans un délai d’un mois.
          </p>
          <p>
            Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir l’autorité de protection des
            données personnelles compétente dans votre pays.
          </p>
        </Section>

        <Section title="Sécurité">
          <p>
            Toutes les communications avec le site et l’application sont chiffrées (HTTPS). Les mots de passe et les
            jetons de connexion sont enregistrés sous forme chiffrée irréversible. Dans l’application, votre session
            est conservée dans le stockage sécurisé de votre téléphone ; les cours que vous téléchargez pour les
            étudier hors connexion restent dans l’espace privé de l’application et sont effacés si vous la
            désinstallez.
          </p>
        </Section>

        <Section title="Cookies et stockage local">
          <p>
            Le site utilise deux cookies, nécessaires à son fonctionnement : l’un garde votre connexion, l’autre
            votre langue. Votre navigateur garde aussi localement votre session, vos préférences et votre panier. Aucun cookie publicitaire ni de mesure d’audience
            n’est utilisé, c’est pourquoi le site ne vous demande pas de consentement aux cookies.
          </p>
        </Section>

        <Section title="Modifications">
          <p>
            Nous mettrons cette page à jour si nos pratiques évoluent, en indiquant la date de la dernière
            modification en haut de la page. En cas de changement important, nous vous en informerons par e-mail
            ou par une notification.
          </p>
        </Section>

        <p className="pt-4 border-t border-gray-200 dark:border-gray-700 text-sm">
          <Link href="/" className="text-[#1B0CB3] dark:text-blue-400 font-semibold">
            ← Retour à l’accueil
          </Link>
        </p>
      </main>
    </div>
  );
}
