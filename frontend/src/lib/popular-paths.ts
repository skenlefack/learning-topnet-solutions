// ============================================================================
// Topnet Solutions Academy — Home page "Top 5" paths
// Joins the ranked paths (GET /courses/paths/popular) with the public offers
// to show a starting price, keeping only the fields the section shows.
// ============================================================================

export interface PopularPath {
  id: string;
  slug: string;
  rank: number;
  title: Record<string, string> | string;
  description: Record<string, string> | string | null;
  tags: string[];
  course_count: number;
  estimated_hours: number;
  /** Shown only once the backend finds enough learners, null otherwise */
  learner_count: number | null;
  /** Cheapest offer that sells every paid required course of the path */
  price: number | null;
  currency: string | null;
}

export function toPopularPaths(paths: any[] | null, offers: any[] | null): PopularPath[] {
  return (paths ?? []).map((p) => {
    const paidIds: string[] = p.paid_course_ids || [];
    const offer = paidIds.length
      ? (offers ?? [])
          .filter((o) => paidIds.every((id) => (o.course_ids || []).includes(id)))
          .sort((a, b) => a.price - b.price)[0]
      : null;
    return {
      id: p.id,
      slug: p.slug,
      rank: p.rank,
      title: p.title,
      description: p.description ?? null,
      tags: p.tags || [],
      course_count: p.course_count || 0,
      estimated_hours: Math.round(parseFloat(p.estimated_hours) || 0),
      learner_count: p.learner_count ?? null,
      price: offer ? Number(offer.price) : null,
      currency: offer?.currency ?? null,
    };
  });
}
