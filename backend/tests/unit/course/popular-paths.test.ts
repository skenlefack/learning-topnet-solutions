// ============================================================================
// Topnet Solutions Academy — Unit Tests: popular paths ranking
// ============================================================================
import { describe, it, expect } from 'vitest';
import { FEATURED_PATHS, MIN_LEARNERS, rankPopularPaths } from '../../../packages/academy-course/src/services/popular-paths';

const row = (slug: string, learner_count = 0, created_at = '2026-12-01') => ({ slug, learner_count, created_at });

describe('rankPopularPaths', () => {
  it('follows the featured order while no path has enough learners', () => {
    const rows = [row('objets-connectes-iot-systemes-embarques', 1), ...FEATURED_PATHS.slice(0, 6).reverse().map((s) => row(s, 1))];
    expect(rankPopularPaths(rows).map((r) => r.slug)).toEqual(FEATURED_PATHS.slice(0, 5));
  });

  it('puts paths with enough learners first, most learners first', () => {
    const rows = [row(FEATURED_PATHS[0], 3), row('reseaux-telecommunications', MIN_LEARNERS), row('cloud-devops', 40)];
    expect(rankPopularPaths(rows).map((r) => r.slug)).toEqual(['cloud-devops', 'reseaux-telecommunications', FEATURED_PATHS[0]]);
  });

  it('ranks unfeatured paths newest first and numbers the result', () => {
    const rows = [row('a-old', 0, '2026-01-01'), row('b-new', 0, '2026-06-01')];
    const ranked = rankPopularPaths(rows);
    expect(ranked.map((r) => [r.slug, r.rank])).toEqual([['b-new', 1], ['a-old', 2]]);
  });

  it('keeps at most the limit', () => {
    expect(rankPopularPaths(FEATURED_PATHS.map((s) => row(s)), 5)).toHaveLength(5);
  });
});
