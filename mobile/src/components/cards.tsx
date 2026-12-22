// ============================================================================
// Topnet Academy mobile — course and path cards
// No prices in the app: purchases happen on the website only (store rules).
// ============================================================================
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Award, BookOpen, Clock, Crown, Lock, TrendingUp, Users } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Chip } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hours, LEVEL_LABELS, pathTheme, plain, text, type CourseSummary, type PopularPath } from '@/lib/content';

export function CourseCard({ course, compact }: { course: CourseSummary; compact?: boolean }) {
  const theme = useTheme();
  const h = hours(course.estimated_hours);
  return (
    <View style={compact ? styles.courseCompact : undefined}>
      <Pressable
        onPress={() => router.push({ pathname: '/course/[id]', params: { id: course.slug || course.id } })}
        style={({ pressed }) => [
          styles.course,
          { backgroundColor: theme.card, borderColor: theme.border, opacity: pressed ? 0.9 : 1 },
        ]}>
        <View style={styles.thumbWrap}>
          {course.thumbnail_url ? (
            <Image source={course.thumbnail_url} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          ) : (
            <LinearGradient colors={[Brand.blue, Brand.night]} style={StyleSheet.absoluteFill} />
          )}
          <View style={[styles.badge, { backgroundColor: course.is_paid ? 'rgba(13,6,112,0.85)' : Brand.green }]}>
            {course.is_paid ? <Lock size={11} color="#fff" /> : null}
            <Text style={styles.badgeText}>{course.is_paid ? 'Premium' : 'Gratuit'}</Text>
          </View>
        </View>
        <View style={styles.courseBody}>
          <Text numberOfLines={2} style={[styles.courseTitle, { color: theme.text }]}>
            {text(course.title)}
          </Text>
          <View style={styles.meta}>
            {course.level ? <Chip label={LEVEL_LABELS[course.level] ?? course.level} /> : null}
            {h > 0 ? (
              <View style={styles.metaItem}>
                <Clock size={13} color={theme.textSecondary} />
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{h} h</Text>
              </View>
            ) : null}
            {course.module_count ? (
              <View style={styles.metaItem}>
                <BookOpen size={13} color={theme.textSecondary} />
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{course.module_count} modules</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

export function PopularPathCard({ path, width }: { path: PopularPath; width: number }) {
  const theme = useTheme();
  const colors = pathTheme(path.slug);
  const title = text(path.title).replace(/^Parcours\s+/i, '');
  const h = hours(path.estimated_hours);
  return (
    <View style={{ width }}>
      <Pressable
        onPress={() => router.push({ pathname: '/path/[slug]', params: { slug: path.slug } })}
        style={({ pressed }) => [
          styles.path,
          { backgroundColor: theme.card, borderColor: theme.border, transform: [{ scale: pressed ? 0.98 : 1 }] },
        ]}>
        <LinearGradient
          colors={[colors.from, colors.to]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.pathCover}>
          <Text style={styles.rank} accessibilityElementsHidden importantForAccessibility="no">
            {path.rank}
          </Text>
          <View style={styles.rankChip}>
            {path.rank === 1 ? <Crown size={13} color="#F59E0B" /> : <TrendingUp size={13} color={colors.from} />}
            <Text style={styles.rankChipText}>N°{path.rank}</Text>
          </View>
          <View style={styles.certChip}>
            <Award size={11} color="#fff" />
            <Text style={styles.certText}>CERTIFIANT</Text>
          </View>
          <View style={styles.pathIcon}>
            <Icon name={colors.icon} size={28} color="#fff" />
          </View>
        </LinearGradient>
        <View style={styles.pathBody}>
          <Text numberOfLines={2} style={[styles.pathTitle, { color: theme.text }]}>
            {title}
          </Text>
          <Text numberOfLines={2} style={[styles.pathDesc, { color: theme.textSecondary }]}>
            {plain(text(path.description))}
          </Text>
          <View style={[styles.meta, { marginTop: Spacing.three }]}>
            <View style={styles.metaItem}>
              <BookOpen size={14} color={colors.from} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>{path.course_count} cours</Text>
            </View>
            {h > 0 ? (
              <View style={styles.metaItem}>
                <Clock size={14} color={colors.from} />
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{h} h</Text>
              </View>
            ) : null}
            {path.learner_count != null ? (
              <View style={styles.metaItem}>
                <Users size={14} color={colors.from} />
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{path.learner_count} apprenants</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  course: { borderRadius: Radius.md, borderWidth: 1, overflow: 'hidden' },
  courseCompact: { width: 240 },
  thumbWrap: { aspectRatio: 16 / 9, backgroundColor: Brand.night },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  courseBody: { padding: Spacing.three, gap: Spacing.two },
  courseTitle: { fontSize: 16, fontWeight: '800', lineHeight: 21 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.three },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, fontWeight: '600' },

  path: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  pathCover: { height: 150, overflow: 'hidden' },
  rank: {
    position: 'absolute',
    left: -4,
    bottom: -40,
    fontSize: 160,
    lineHeight: 180,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.22)',
  },
  rankChip: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  rankChipText: { color: Brand.night, fontWeight: '900', fontSize: 12 },
  certChip: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  certText: { color: '#fff', fontWeight: '800', fontSize: 10 },
  pathIcon: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pathBody: { padding: Spacing.three },
  pathTitle: { fontSize: 17, fontWeight: '900', lineHeight: 22 },
  pathDesc: { fontSize: 13, lineHeight: 19, marginTop: Spacing.one },
});
