// ============================================================================
// The learner's skills test results, newest first; each opens its result and
// the advisor's training plan
// ============================================================================
import { router } from 'expo-router';
import { Award, Briefcase, ChevronRight } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Button, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { text } from '@/lib/content';
import { useSession } from '@/lib/session';
import { pctOf, useSkillHistory } from '@/lib/skills';

export default function SkillHistoryScreen() {
  const theme = useTheme();
  const { user } = useSession();
  const history = useSkillHistory(!!user);
  const done = history.data?.filter((h) => h.submitted_at) ?? [];

  if (!user) {
    return (
      <EmptyState
        title="Connectez-vous"
        message="Vos résultats de tests apparaissent ici."
        action={<Button label="Se connecter" onPress={() => router.push('/login')} />}
      />
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six, flexGrow: 1 }}
      data={done}
      keyExtractor={(h) => h.id}
      refreshControl={
        <RefreshControl
          refreshing={history.isRefetching}
          onRefresh={() => void history.refetch()}
          tintColor={theme.tint}
        />
      }
      ListEmptyComponent={
        history.isPending ? (
          <Loading />
        ) : (
          <EmptyState
            title="Aucun test passé"
            message={history.error?.message ?? 'Passez un test de niveau pour obtenir votre plan de formation.'}
            action={<Button label="Voir les tests" onPress={() => router.replace('/tests')} />}
          />
        )
      }
      renderItem={({ item }) => {
        const pct = pctOf(item.score);
        const cert = item.track_kind === 'cert';
        const IconCmp = cert ? Award : Briefcase;
        return (
          <Pressable
            onPress={() => router.push({ pathname: '/skills/result/[id]', params: { id: item.id } })}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: pressed ? theme.backgroundElement : theme.card, borderColor: theme.border },
            ]}>
            <IconCmp size={20} color={cert ? Brand.gold : theme.tint} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>
                {text(item.track_name)}
              </Text>
              <Text style={[styles.meta, { color: theme.textSecondary }]}>
                {new Date(item.submitted_at!).toLocaleDateString('fr-FR')}
                {item.skill_level ? ` · ${item.skill_level}` : ''}
              </Text>
            </View>
            <Text style={[styles.pct, { color: theme.text }]}>{pct} %</Text>
            <ChevronRight size={18} color={theme.textMuted} />
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },
  name: { fontSize: 15, fontWeight: '800', lineHeight: 20 },
  meta: { fontSize: 13, fontWeight: '600' },
  pct: { fontSize: 17, fontWeight: '900' },
});
