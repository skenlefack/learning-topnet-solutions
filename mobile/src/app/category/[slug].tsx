// Category: its courses, in the catalog's recommended order
import { Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { CourseCard } from '@/components/cards';
import { EmptyState, Loading } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { plain, text } from '@/lib/content';
import { useCategories, useCourses } from '@/lib/queries';

export default function CategoryScreen() {
  const theme = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const categories = useCategories();
  const category = categories.data?.find((c) => c.slug === slug);
  const courses = useCourses({ categoryId: category?.id });

  if (categories.isPending || (category && courses.isPending)) return <Loading />;
  if (!category) return <EmptyState title="Catégorie introuvable" />;

  return (
    <>
      <Stack.Screen options={{ title: text(category.name) }} />
      <FlatList
        style={{ backgroundColor: theme.background }}
        data={courses.data ?? []}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <CourseCard course={item} />}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.three }} />}
        ListHeaderComponent={
          text(category.description) ? (
            <Text style={[styles.desc, { color: theme.textSecondary }]}>{plain(text(category.description))}</Text>
          ) : undefined
        }
        ListEmptyComponent={<EmptyState title="Aucun cours publié pour le moment" />}
        contentContainerStyle={{ padding: Spacing.three, paddingBottom: Spacing.six }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  desc: { fontSize: 14, lineHeight: 21, marginBottom: Spacing.three },
});
