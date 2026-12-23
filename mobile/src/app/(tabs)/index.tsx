// ============================================================================
// Home: greeting, search, top 5 paths, categories, latest courses
// ============================================================================
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Bell, Flame, Search } from 'lucide-react-native';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourseCard, PopularPathCard } from '@/components/cards';
import { Icon } from '@/components/icon';
import { SectionHeader } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { text } from '@/lib/content';
import { useUnreadCount } from '@/lib/notifications';
import { useCategories, useCourses, usePopularPaths } from '@/lib/queries';
import { useSession } from '@/lib/session';

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useSession();
  const popular = usePopularPaths();
  const categories = useCategories();
  const latest = useCourses({ limit: 8 });
  const unread = useUnreadCount(!!user);
  const cardWidth = Math.min(width * 0.8, 340);
  const tileWidth = (Math.min(width, 800) - Spacing.three * 2 - Spacing.three) / 2;

  const refreshing = popular.isRefetching || categories.isRefetching || latest.isRefetching;
  const refresh = () => {
    void popular.refetch();
    void categories.refetch();
    void latest.refetch();
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingBottom: Spacing.six }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.tint} />}>
      {/* Greeting */}
      <LinearGradient
        colors={[Brand.blue, Brand.night]}
        style={[styles.hero, { paddingTop: insets.top + Spacing.four }]}>
        <View style={styles.heroTop}>
          <Text style={[styles.heroHello, { flex: 1 }]}>{user ? `Bonjour ${user.firstName} 👋` : 'Bienvenue 👋'}</Text>
          {user ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={unread.data ? `Notifications, ${unread.data} non lues` : 'Notifications'}
              hitSlop={10}
              onPress={() => router.push('/notifications')}
              style={styles.bell}>
              <Bell size={22} color="#fff" />
              {unread.data ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{unread.data > 9 ? '9+' : unread.data}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.heroTitle}>Que voulez-vous apprendre aujourd’hui ?</Text>
        <Pressable accessibilityRole="search" onPress={() => router.push('/explore')} style={styles.search}>
          <Search size={18} color="#6c757d" />
          <Text style={styles.searchText}>Rechercher un cours, un parcours…</Text>
        </Pressable>
      </LinearGradient>

      {/* Top 5 paths */}
      {popular.data?.length ? (
        <View style={styles.section}>
          <View style={styles.topBadgeRow}>
            <LinearGradient
              colors={[Brand.orange, Brand.pink]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.topBadge}>
              <Flame size={13} color="#fff" />
              <Text style={styles.topBadgeText}>TOP 5 DU MOMENT</Text>
            </LinearGradient>
          </View>
          <SectionHeader title="Les parcours les plus populaires" />
          <FlatList
            horizontal
            data={popular.data}
            keyExtractor={(p) => p.id}
            renderItem={({ item }) => <PopularPathCard path={item} width={cardWidth} />}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + Spacing.three}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: Spacing.three, gap: Spacing.three }}
          />
        </View>
      ) : null}

      {/* Categories */}
      {categories.data?.length ? (
        <View style={styles.section}>
          <SectionHeader eyebrow="Explorer" title="Catégories" />
          <View style={styles.grid}>
            {categories.data
              .filter((c) => c.course_count > 0)
              .map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: c.slug } })}
                  style={({ pressed }) => [
                    styles.category,
                    {
                      width: tileWidth,
                      backgroundColor: theme.card,
                      borderColor: theme.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}>
                  <View style={[styles.categoryIcon, { backgroundColor: `${c.color || Brand.blue}1A` }]}>
                    <Icon name={c.icon} size={20} color={c.color || Brand.blue} />
                  </View>
                  <Text numberOfLines={2} style={[styles.categoryName, { color: theme.text }]}>
                    {text(c.name)}
                  </Text>
                  <Text style={[styles.categoryCount, { color: theme.textSecondary }]}>{c.course_count} cours</Text>
                </Pressable>
              ))}
          </View>
        </View>
      ) : null}

      {/* Latest courses */}
      {latest.data?.length ? (
        <View style={styles.section}>
          <SectionHeader eyebrow="Nouveautés" title="Derniers cours" />
          <FlatList
            horizontal
            data={latest.data}
            keyExtractor={(c) => c.id}
            renderItem={({ item }) => <CourseCard course={item} compact />}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: Spacing.three, gap: Spacing.three }}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  bell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  bellBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: Brand.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  heroHello: { color: 'rgba(255,255,255,0.8)', fontSize: 15, fontWeight: '600' },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '900', lineHeight: 30, marginTop: Spacing.one },
  search: {
    marginTop: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: '#fff',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    minHeight: 50,
  },
  searchText: { color: '#6c757d', fontSize: 15 },
  section: { marginTop: Spacing.five },
  topBadgeRow: { paddingHorizontal: Spacing.three, marginBottom: Spacing.two, flexDirection: 'row' },
  topBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  topBadgeText: { color: '#fff', fontWeight: '900', fontSize: 11, letterSpacing: 0.6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.three, gap: Spacing.three },
  category: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two },
  categoryIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  categoryName: { fontSize: 14, fontWeight: '800', lineHeight: 19 },
  categoryCount: { fontSize: 12, fontWeight: '600' },
});
