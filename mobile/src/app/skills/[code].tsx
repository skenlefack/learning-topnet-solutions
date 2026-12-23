// ============================================================================
// A skills test: what it measures, the formats, then the start. Free formats
// start at once; a full format uses a credit or a pass the learner already
// holds (always with their consent). Nothing is sold here: without a credit,
// the format is simply not available in the app.
// ============================================================================
import { useMutation } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Award, Clock, HelpCircle, Lock, LogIn, PlayCircle, Ticket } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Body, Button, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { text } from '@/lib/content';
import { queryClient } from '@/lib/queries';
import { useSession } from '@/lib/session';
import {
  hasTestAccess,
  saveTest,
  startSkillTest,
  useSavedTest,
  useSkillTrack,
  useWallet,
  type SkillFormat,
} from '@/lib/skills';

function minutes(seconds: number) {
  if (!seconds) return null;
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`;
}

export default function SkillTrackScreen() {
  const theme = useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { user } = useSession();
  const detail = useSkillTrack(code);
  const wallet = useWallet(!!user);
  const saved = useSavedTest();
  const [chosen, setChosen] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const start = useMutation({
    mutationFn: (format: string) => startSkillTest(code, format),
    onSuccess: async (test) => {
      await saveTest({ ...test, trackCode: code, answers: {}, leaves: 0 });
      void queryClient.invalidateQueries({ queryKey: ['skill-test-saved'] });
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      router.replace('/skill-test');
    },
  });

  if (detail.isPending) return <Loading />;
  if (!detail.data) {
    return (
      <EmptyState
        title="Test introuvable"
        message={detail.error?.message}
        action={<Button label="Réessayer" onPress={() => void detail.refetch()} />}
      />
    );
  }

  const { track, formats } = detail.data;
  const cert = track.kind === 'cert';
  // The free format first: it gives the level and the plan to everyone
  const format: SkillFormat | undefined =
    formats.find((f) => f.code === chosen) ?? formats.find((f) => f.is_free) ?? formats[0];
  const domains = Object.entries(track.domains ?? {});
  const access = hasTestAccess(wallet.data);
  const unlimited = !!wallet.data?.unlimitedUntil && new Date(wallet.data.unlimitedUntil) > new Date();
  const busy = !!saved.data;

  const startError = start.error
    ? start.error instanceof ApiError && start.error.code === 'payment_required'
      ? 'Ce format n’est pas disponible dans votre espace.'
      : start.error.message || 'Impossible de démarrer le test.'
    : '';

  let action: React.ReactNode;
  if (!user) {
    action = (
      <Button
        label="Se connecter pour commencer"
        icon={<LogIn size={18} color="#fff" />}
        onPress={() => router.push('/login')}
      />
    );
  } else if (busy) {
    action = (
      <View style={{ gap: Spacing.two }}>
        <Body muted>Un test est déjà en cours : terminez-le avant d’en commencer un autre.</Body>
        <Button
          label="Reprendre le test en cours"
          icon={<PlayCircle size={18} color="#fff" />}
          onPress={() => router.push('/skill-test')}
        />
      </View>
    );
  } else if (format && !format.is_free && !access) {
    action = (
      <View style={[styles.notice, { backgroundColor: theme.backgroundElement }]}>
        <Lock size={20} color={theme.textSecondary} />
        <Text style={[styles.noticeText, { color: theme.textSecondary }]}>
          Le {text(format.label).toLowerCase()} n’est pas encore dans votre espace. Le format gratuit vous donne déjà
          votre niveau et votre plan de formation.
        </Text>
      </View>
    );
  } else if (format && !format.is_free && !confirming) {
    action = (
      <Button
        label="Commencer le test"
        icon={<PlayCircle size={18} color="#fff" />}
        onPress={() => setConfirming(true)}
      />
    );
  } else if (format) {
    action = (
      <View style={{ gap: Spacing.two }}>
        {confirming ? (
          <View style={[styles.notice, { backgroundColor: `${Brand.blue}10` }]}>
            <Ticket size={20} color={theme.tint} />
            <Text style={[styles.noticeText, { color: theme.text }]}>
              {unlimited
                ? `Votre pass illimité est actif jusqu’au ${new Date(wallet.data!.unlimitedUntil!).toLocaleDateString('fr-FR')}.`
                : `Ce test utilise 1 crédit. Il vous en reste ${wallet.data?.credits ?? 0}.`}
            </Text>
          </View>
        ) : null}
        <Button
          label={confirming && !unlimited ? 'Utiliser 1 crédit et commencer' : 'Commencer le test'}
          variant="success"
          icon={<PlayCircle size={18} color="#fff" />}
          loading={start.isPending}
          onPress={() => start.mutate(format.code)}
        />
        {confirming ? <Button label="Annuler" variant="ghost" onPress={() => setConfirming(false)} /> : null}
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six }}>
        <View style={{ gap: Spacing.two }}>
          <View style={styles.kind}>
            {cert ? <Award size={16} color={Brand.gold} /> : null}
            <Text style={[styles.eyebrow, { color: cert ? Brand.gold : theme.tint }]}>
              {cert ? `Examen blanc${track.exam_code ? ` · ${track.exam_code}` : ''}` : 'Test métier'}
            </Text>
          </View>
          <Text style={[styles.title, { color: theme.text }]}>{text(track.name)}</Text>
          {text(track.description) ? <Body muted>{text(track.description)}</Body> : null}
        </View>

        {domains.length ? (
          <View style={{ gap: Spacing.two }}>
            <Text style={[styles.section, { color: theme.text }]}>Domaines évalués ({domains.length})</Text>
            <View style={styles.domains}>
              {domains.map(([key, label]) => (
                <View key={key} style={[styles.domain, { backgroundColor: theme.backgroundElement }]}>
                  <Text style={[styles.domainText, { color: theme.text }]}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ gap: Spacing.two }}>
          <Text style={[styles.section, { color: theme.text }]}>Format</Text>
          {formats.map((f) => {
            const selected = f.code === format?.code;
            const count = f.question_count || (cert ? track.question_count : 0);
            return (
              <Pressable
                key={f.code}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  setChosen(f.code);
                  setConfirming(false);
                  start.reset();
                }}
                style={[
                  styles.format,
                  {
                    backgroundColor: selected ? `${Brand.blue}10` : theme.card,
                    borderColor: selected ? theme.tint : theme.border,
                  },
                ]}>
                <View style={styles.formatHead}>
                  <Text style={[styles.formatName, { color: theme.text }]}>{text(f.label)}</Text>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: f.is_free ? `${Brand.green}1F` : theme.backgroundElement },
                    ]}>
                    <Text style={[styles.badgeText, { color: f.is_free ? Brand.green : theme.textSecondary }]}>
                      {f.is_free ? 'Gratuit' : 'Complet'}
                    </Text>
                  </View>
                </View>
                <View style={styles.formatMeta}>
                  {count ? (
                    <View style={styles.metaItem}>
                      <HelpCircle size={14} color={theme.textSecondary} />
                      <Text style={[styles.meta, { color: theme.textSecondary }]}>{count} questions</Text>
                    </View>
                  ) : null}
                  {minutes(f.duration_sec) ? (
                    <View style={styles.metaItem}>
                      <Clock size={14} color={theme.textSecondary} />
                      <Text style={[styles.meta, { color: theme.textSecondary }]}>{minutes(f.duration_sec)}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  {f.is_free
                    ? 'Votre niveau, vos scores par domaine et votre plan de formation.'
                    : 'Le bilan complet, les corrections et une attestation vérifiable.'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.tip, { color: theme.textSecondary }]}>
          Prévoyez un moment au calme avec une bonne connexion. Le chronomètre tourne dès le début, même si vous quittez
          l’application, et chaque sortie de l’application est signalée dans le bilan.
        </Text>

        {action}
        {startError ? <Text style={[styles.tip, { color: theme.danger }]}>{startError}</Text> : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  kind: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { fontSize: 12, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '900', lineHeight: 30 },
  section: { fontSize: 17, fontWeight: '800' },
  domains: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  domain: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.sm },
  domainText: { fontSize: 13, fontWeight: '600' },
  format: { borderWidth: 1.5, borderRadius: Radius.md, padding: Spacing.three, gap: 6 },
  formatHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  formatName: { flex: 1, fontSize: 16, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.sm },
  badgeText: { fontSize: 12, fontWeight: '800' },
  formatMeta: { flexDirection: 'row', gap: Spacing.three },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  tip: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
  },
  noticeText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
});
