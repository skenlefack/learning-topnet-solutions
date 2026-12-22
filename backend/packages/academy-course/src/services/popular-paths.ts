// ============================================================================
// Popular learning paths (home page "Top 5")
// Ranked by learners (path enrollments + learners of the path's courses). A
// path needs MIN_LEARNERS before its count ranks it, so one or two enrollments
// do not push a niche path ahead; below that, the featured order of the most
// in-demand, general-audience paths decides, then the newest.
// ============================================================================

export const MIN_LEARNERS = 5;

/** Most in-demand paths for a general audience, best first */
export const FEATURED_PATHS = [
  'ia-generative-productivite',
  'full-stack-javascript',
  'transformation-digitale-marketing-numerique',
  'cybersecurite-defensive-gouvernance',
  'donnees-bi-intelligence-artificielle',
  'developpement-applications-mobiles',
  'bureautique-outils-collaboratifs',
  'design-graphique-multimedia',
  'cloud-devops',
];

export interface PathRow {
  slug: string;
  learner_count: number;
  created_at: string | Date;
}

export function rankPopularPaths<T extends PathRow>(rows: T[], limit = 5): Array<T & { rank: number }> {
  const featured = (slug: string) => {
    const i = FEATURED_PATHS.indexOf(slug);
    return i === -1 ? FEATURED_PATHS.length : i;
  };
  const counted = (r: PathRow) => (r.learner_count >= MIN_LEARNERS ? r.learner_count : 0);
  return [...rows]
    .sort((a, b) =>
      counted(b) - counted(a)
      || featured(a.slug) - featured(b.slug)
      || new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
