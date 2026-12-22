// ============================================================================
// Explore: search (courses + paths) or browse every course by category
// ============================================================================
import { router } from 'expo-router';
import { Route, Search, X } from 'lucide-react-native';
import { useDeferredValue, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CourseCard } from '@/components/cards';
import { EmptyState, Loading, Title } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hours, text } from '@/lib/content';
import { useCategories, useCourses, useSearch } from '@/lib/queries';

export default function ExploreScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const q = useDeferredValue(query.trim());
  const searching = q.length >= 2;

  const categories = useCategories();
  const all = useCourses({ categoryId });
  const search = useSearch(q);

  const courses = searching ? search.data?.courses : all.data;
  const paths = searching ? (search.data?.paths ?? []) : [];
  const loading = searching ? search.isPending : all.isPending;

  const header = (
    <View style={{ paddingTop: insets.top + Spacing.three }}>
      <View style={{ paddingHorizontal: Spacing.three }}>
        <Title>Explorer</Title>
        <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Search size={18} color={theme.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Excel, réseaux, React, cybersécurité…"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text }]}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Effacer">
              <X size={18} color={theme.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {!searching && categories.data ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {[
            { id: undefined, label: 'Tous' },
            ...categories.data.filter((c) => c.course_count > 0).map((c) => ({ id: c.id, label: text(c.name) })),
          ].map((f) => {
            const active = f.id === categoryId;
            return (
              <Pressable
                key={f.id ?? 'all'}
                onPress={() => setCategoryId(f.id)}
                style={[
                  styles.filter,
                  {
                    backgroundColor: active ? Brand.blue : theme.card,
                    borderColor: active ? Brand.blue : theme.border,
                  },
                ]}>
                <Text style={[styles.filterText, { color: active ? '#fff' : theme.text }]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {paths.length > 0 ? (
        <View style={{ paddingHorizontal: Spacing.three, marginBottom: Spacing.three, gap: Spacing.two }}>
          <Text style={[styles.groupTitle, { color: theme.textSecondary }]}>PARCOURS</Text>
          {paths.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => router.push({ pathname: '/path/[slug]', params: { slug: p.slug } })}
              style={[styles.pathRow, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.pathIcon}>
                <Route size={18} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[styles.pathTitle, { color: theme.text }]}>
                  {text(p.title)}
                </Text>
                <Text style={[styles.pathMeta, { color: theme.textSecondary }]}>
                  {p.courseCount} cours{hours(p.estimatedHours) ? ` · ${hours(p.estimatedHours)} h` : ''}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {courses?.length ? (
        <Text
          style={[
            styles.groupTitle,
            { color: theme.textSecondary, paddingHorizontal: Spacing.three, marginBottom: Spacing.two },
          ]}>
          {courses.length} COURS
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: theme.background }}
      data={courses ?? []}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: Spacing.three }}>
          <CourseCard course={item} />
        </View>
      )}
      ItemSeparatorComponent={() => <View style={{ height: Spacing.three }} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        loading ? (
          <Loading />
        ) : (
          <EmptyState
            title={searching ? 'Aucun résultat' : 'Aucun cours'}
            message={searching ? 'Essayez un autre mot, par exemple « Excel » ou « réseau ».' : undefined}
          />
        )
      }
      contentContainerStyle={{ paddingBottom: Spacing.six }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    />
  );
}

const styles = StyleSheet.create({
  searchBox: {
    marginTop: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    minHeight: 50,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: Spacing.two },
  filters: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.three, gap: Spacing.two },
  filter: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  filterText: { fontSize: 13, fontWeight: '700' },
  groupTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  pathRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  pathIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Brand.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pathTitle: { fontSize: 15, fontWeight: '800' },
  pathMeta: { fontSize: 12, fontWeight: '600', marginTop: 2 },
});
