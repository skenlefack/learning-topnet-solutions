// ============================================================================
// Course page block: keep the course on the phone for offline study,
// update it, or free the space
// ============================================================================
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, CloudDownload, RefreshCw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CourseDetail } from '@/lib/content';
import { downloadCourse, isNetworkError, OFFLINE_SUPPORTED, offlineCourse, removeCourse } from '@/lib/offline';
import { queryClient } from '@/lib/queries';

export function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export function useOfflineCourse(courseId: string | undefined) {
  return useQuery({
    queryKey: ['offline', courseId],
    queryFn: async () => (await offlineCourse(courseId!)) ?? null,
    enabled: OFFLINE_SUPPORTED && !!courseId,
    staleTime: Infinity,
  });
}

export function OfflineCard({ course, enrollmentId }: { course: CourseDetail; enrollmentId: string }) {
  const theme = useTheme();
  const saved = useOfflineCourse(course.id);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['offline'] });
  };
  const download = useMutation({
    mutationFn: () => downloadCourse(course, enrollmentId, (done, total) => setProgress({ done, total })),
    onSettled: () => {
      setProgress(null);
      refresh();
    },
  });
  const remove = useMutation({ mutationFn: () => removeCourse(course.id), onSettled: refresh });

  if (!OFFLINE_SUPPORTED || saved.isPending) return null;

  if (download.isPending) {
    const pct = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;
    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.row}>
          <CloudDownload size={20} color={theme.tint} />
          <Text style={[styles.title, { color: theme.text }]}>Téléchargement en cours…</Text>
          <Text style={[styles.value, { color: theme.tint }]}>{pct} %</Text>
        </View>
        <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          {progress ? `${progress.done} / ${progress.total} leçons` : 'Préparation…'} · gardez l’application ouverte
        </Text>
      </View>
    );
  }

  const error = download.error
    ? isNetworkError(download.error)
      ? 'Connexion interrompue : relancez le téléchargement (les documents déjà reçus sont gardés).'
      : 'Téléchargement impossible pour le moment.'
    : '';

  if (saved.data) {
    const s = saved.data;
    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.row}>
          <CheckCircle2 size={20} color={Brand.green} />
          <Text style={[styles.title, { color: theme.text }]}>Disponible hors connexion</Text>
        </View>
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          {s.lessonCount} leçons · {formatSize(s.bytes)} · le{' '}
          {new Date(s.downloadedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
        </Text>
        {error ? <Text style={[styles.hint, { color: theme.danger }]}>{error}</Text> : null}
        <View style={styles.actions}>
          <Button
            label="Mettre à jour"
            variant="ghost"
            icon={<RefreshCw size={16} color={theme.tint} />}
            onPress={() => download.mutate()}
            style={{ flex: 1 }}
          />
          <Button
            label="Supprimer"
            variant="ghost"
            icon={<Trash2 size={16} color={theme.danger} />}
            loading={remove.isPending}
            onPress={() => remove.mutate()}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.row}>
        <CloudDownload size={20} color={theme.tint} />
        <Text style={[styles.title, { color: theme.text }]}>Étudier sans connexion</Text>
      </View>
      <Text style={[styles.hint, { color: theme.textSecondary }]}>
        Gardez les leçons et les documents sur votre téléphone, de préférence en Wi-Fi. Votre progression hors connexion
        est envoyée au retour du réseau.
      </Text>
      {error ? <Text style={[styles.hint, { color: theme.danger }]}>{error}</Text> : null}
      <Button
        label="Télécharger le cours"
        variant="ghost"
        icon={<CloudDownload size={18} color={theme.tint} />}
        onPress={() => download.mutate()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two + 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { flex: 1, fontSize: 15, fontWeight: '800' },
  value: { fontSize: 15, fontWeight: '900' },
  hint: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: Brand.blue },
  actions: { flexDirection: 'row', gap: Spacing.two },
});
