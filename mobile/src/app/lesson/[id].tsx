// ============================================================================
// Lesson player: text (completed once read to the end), video, document,
// practical work and quiz; previous / next lesson in the course order.
// Same rules as the website's player (the server scores quizzes).
// ============================================================================
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  FileText,
  HelpCircle,
  Lock,
  Wrench,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LessonHtml from '@/components/lesson-html';
import { LessonVideo } from '@/components/lesson-video';
import { QuestionStepper, QuizReview, ScoreCard } from '@/components/quiz';
import { Button, EmptyState, Loading } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { lessonHtml, text } from '@/lib/content';
import { openDocument, openLocalDocument } from '@/lib/files';
import { isNetworkError } from '@/lib/offline';
import { answerPayload, useCompleteLesson, useLessonContext, useSubmitQuiz, type LessonContext } from '@/lib/learning';
import { scheduleStudyReminder } from '@/lib/notifications';

const READ_AT = 0.9;

type VideoLang = 'fr' | 'en';
const VIDEO_LANGS: { code: VideoLang; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];
// The learner's last choice, kept from one lesson to the next
let lastVideoLang: VideoLang = 'fr';
function rememberVideoLang(code: VideoLang) {
  lastVideoLang = code;
}

export default function LessonScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ctx = useLessonContext(id);
  const complete = useCompleteLesson(id, ctx.data?.enrollment?.id);
  const readRef = useRef(false);

  useEffect(() => {
    readRef.current = false;
  }, [id]);

  // Studying now: the reminder moves two days later
  const studied = ctx.data?.enrollment ? ctx.data.course : null;
  useEffect(() => {
    if (studied) void scheduleStudyReminder(studied);
  }, [studied]);

  if (ctx.isPending) return <Loading />;
  if (!ctx.data) {
    return (
      <EmptyState
        title="Leçon indisponible"
        message={ctx.error instanceof ApiError ? ctx.error.message : undefined}
        action={<Button label="Réessayer" onPress={() => void ctx.refetch()} />}
      />
    );
  }

  const { lesson, module, course, enrollment, progress, prev, next } = ctx.data;
  const done = !!progress?.is_completed;
  const canTrack = !!enrollment && !lesson.locked;
  const markDone = () => {
    if (canTrack && !done && !complete.isPending) complete.mutate();
  };
  const go = (lessonId: string) => router.replace({ pathname: '/lesson/[id]', params: { id: lessonId } });

  // A text lesson is read once scrolled to 90 % (as on the website)
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (lesson.type !== 'text' || readRef.current || done || !canTrack) return;
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    if ((contentOffset.y + layoutMeasurement.height) / contentSize.height >= READ_AT) {
      readRef.current = true;
      markDone();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: text(module.title) }} />
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={250}
        contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six }}>
        <Text style={[styles.course, { color: theme.textSecondary }]} numberOfLines={1}>
          {text(course.title)}
        </Text>
        <Text style={[styles.title, { color: theme.text }]}>{text(lesson.title)}</Text>

        {ctx.data.offline ? (
          <View style={[styles.notice, { backgroundColor: theme.backgroundElement }]}>
            <CloudOff size={18} color={theme.textSecondary} />
            <Text style={[styles.noticeText, { color: theme.textSecondary, flex: 1 }]}>
              Hors connexion : votre progression sera envoyée au retour du réseau.
            </Text>
          </View>
        ) : null}

        {done ? (
          <View style={[styles.notice, { backgroundColor: `${Brand.green}14` }]}>
            <CheckCircle2 size={18} color={Brand.green} />
            <Text style={[styles.noticeText, { color: Brand.green }]}>
              Leçon terminée
              {progress?.score != null && lesson.type === 'quiz'
                ? ` · meilleur score ${Math.round(Number(progress.score))} %`
                : ''}
            </Text>
          </View>
        ) : null}

        {lesson.locked ? (
          <EmptyState
            title="Leçon réservée"
            message="Ce cours premium n’est pas encore dans votre espace."
            action={
              <Button
                label="Voir le cours"
                icon={<Lock size={18} color="#fff" />}
                onPress={() => router.replace({ pathname: '/course/[id]', params: { id: course.slug || course.id } })}
              />
            }
          />
        ) : (
          <LessonBody ctx={ctx.data} canTrack={canTrack} done={done} markDone={markDone} />
        )}

        {!enrollment && !lesson.locked ? (
          <Text style={[styles.hint, { color: theme.textSecondary }]}>
            Inscrivez-vous au cours pour enregistrer votre progression.
          </Text>
        ) : null}
        {complete.error ? (
          <Text style={[styles.hint, { color: theme.danger }]}>
            {complete.error instanceof ApiError ? complete.error.message : 'Progression non enregistrée.'}
          </Text>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: theme.card, borderColor: theme.border, paddingBottom: insets.bottom + Spacing.two },
        ]}>
        <Button
          label=""
          variant="ghost"
          accessibilityLabel="Leçon précédente"
          icon={<ChevronLeft size={22} color={prev ? theme.tint : theme.textMuted} />}
          disabled={!prev}
          onPress={() => prev && go(prev)}
          style={styles.navButton}
        />
        <View style={{ flex: 1 }}>
          {canTrack && !done && lesson.type !== 'quiz' ? (
            <Button label="J’ai terminé" variant="success" loading={complete.isPending} onPress={markDone} />
          ) : next ? (
            <Button
              label="Leçon suivante"
              icon={<ChevronRight size={18} color="#fff" />}
              iconAfter
              onPress={() => go(next)}
            />
          ) : (
            <Button label="Retour au cours" variant="ghost" onPress={() => router.back()} />
          )}
        </View>
        <Button
          label=""
          variant="ghost"
          accessibilityLabel="Leçon suivante"
          icon={<ChevronRight size={22} color={next ? theme.tint : theme.textMuted} />}
          disabled={!next}
          onPress={() => next && go(next)}
          style={styles.navButton}
        />
      </View>
    </View>
  );
}

function LessonBody({
  ctx,
  canTrack,
  done,
  markDone,
}: {
  ctx: LessonContext;
  canTrack: boolean;
  done: boolean;
  markDone: () => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { lesson, enrollment, progress } = ctx;
  const content = lesson.content ?? {};
  const [videoLang, setVideoLang] = useState<VideoLang>(lastVideoLang);
  const chooseVideoLang = (code: VideoLang) => {
    rememberVideoLang(code);
    setVideoLang(code);
  };
  const htmlColors = {
    text: theme.text,
    muted: theme.textSecondary,
    link: theme.tint,
    border: theme.border,
    codeBg: scheme === 'dark' ? '#1E1B4B' : '#F1F3F9',
  };
  const html = (value: string) => (
    <LessonHtml
      html={lessonHtml(value)}
      colors={htmlColors}
      openLink={async (url) => {
        await WebBrowser.openBrowserAsync(url);
      }}
      dom={{ matchContents: true, scrollEnabled: false }}
    />
  );

  switch (lesson.type) {
    case 'video':
    case 'replay':
      return (
        <View style={{ gap: Spacing.three }}>
          {content.videoUrls?.fr && content.videoUrls?.en ? (
            <View style={styles.langRow}>
              {VIDEO_LANGS.map(({ code, label }) => {
                const active = videoLang === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => chooseVideoLang(code)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.langChip,
                      { borderColor: active ? Brand.blue : theme.border, backgroundColor: active ? Brand.blue : 'transparent' },
                    ]}>
                    <Text style={[styles.langText, { color: active ? '#fff' : theme.textSecondary }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <LessonVideo
            key={videoLang}
            url={content.videoUrls?.[videoLang] || lesson.video_url || content.videoUrl || ''}
            lessonId={lesson.id}
            enrollmentId={enrollment?.id}
            resumeAt={progress?.last_position_seconds ?? 0}
            completed={done || !canTrack}
            onComplete={markDone}
          />
          {text(content.description) ? html(text(content.description)) : null}
        </View>
      );
    case 'quiz':
      return <LessonQuiz ctx={ctx} />;
    case 'practical':
      return (
        <View style={{ gap: Spacing.three }}>
          <View style={[styles.kind, { backgroundColor: `${Brand.orange}18` }]}>
            <Wrench size={16} color={Brand.orange} />
            <Text style={[styles.kindText, { color: Brand.orange }]}>Travail pratique</Text>
          </View>
          {html(text(content.description ?? content.body))}
        </View>
      );
    default:
      if (content.documentUrl) return <LessonDocument ctx={ctx} onOpened={markDone} />;
      return html(text(content.body ?? content.html));
  }
}

function LessonDocument({ ctx, onOpened }: { ctx: LessonContext; onOpened: () => void }) {
  const theme = useTheme();
  const content = ctx.lesson.content ?? {};
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const name = content.documentName || 'document.pdf';

  const open = async () => {
    setOpening(true);
    setError('');
    try {
      if (content.localDocumentUri) {
        await openLocalDocument(content.localDocumentUri, { name, mimeType: content.documentType });
      } else {
        await openDocument(content.documentUrl!, { name, mimeType: content.documentType });
      }
      onOpened();
    } catch {
      setError('Ouverture impossible. Vérifiez votre connexion puis réessayez.');
    } finally {
      setOpening(false);
    }
  };

  return (
    <View style={[styles.doc, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.docIcon}>
        <FileText size={28} color="#fff" />
      </View>
      <Text style={[styles.docName, { color: theme.text }]} numberOfLines={2}>
        {name}
      </Text>
      <Text style={[styles.hint, { color: theme.textSecondary, textAlign: 'center' }]}>
        Support de cours à lire ou à garder sur votre téléphone.
      </Text>
      <Button
        label="Ouvrir le document"
        loading={opening}
        onPress={() => void open()}
        style={{ alignSelf: 'stretch' }}
      />
      {error ? <Text style={[styles.hint, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
}

function LessonQuiz({ ctx }: { ctx: LessonContext }) {
  const theme = useTheme();
  const { lesson, enrollment } = ctx;
  const questions = lesson.content?.questions ?? [];
  const submit = useSubmitQuiz(lesson.id, enrollment?.id);
  const [round, setRound] = useState(0);

  if (questions.length === 0) {
    return <EmptyState title="Quiz en préparation" message="Les questions de ce quiz arrivent bientôt." />;
  }

  if (submit.data) {
    const r = submit.data;
    return (
      <View style={{ gap: Spacing.three }}>
        <ScoreCard
          score={r.score}
          passed={r.passed}
          passingScore={r.passingScore}
          detail={`${r.correctCount} bonne${r.correctCount > 1 ? 's' : ''} réponse${r.correctCount > 1 ? 's' : ''} sur ${r.total}`}
          onRetry={() => {
            submit.reset();
            setRound((n) => n + 1);
          }}
        />
        <QuizReview questions={questions} results={r.results} />
      </View>
    );
  }

  const error = submit.error
    ? submit.error instanceof ApiError && submit.error.code === 'NOT_ENROLLED'
      ? 'Inscrivez-vous au cours pour passer ce quiz.'
      : isNetworkError(submit.error)
        ? 'Le quiz est corrigé en ligne : vos réponses sont gardées, validez dès le retour du réseau.'
        : submit.error.message || 'Envoi impossible, réessayez.'
    : undefined;

  return (
    <View style={{ gap: Spacing.three }}>
      <View style={[styles.kind, { backgroundColor: `${Brand.blue}14` }]}>
        <HelpCircle size={16} color={theme.tint} />
        <Text style={[styles.kindText, { color: theme.tint }]}>
          Quiz · {questions.length} question{questions.length > 1 ? 's' : ''}
          {lesson.content?.passingScore ? ` · ${lesson.content.passingScore} % pour réussir` : ''}
        </Text>
      </View>
      <QuestionStepper
        key={round}
        questions={questions}
        timeLimitSeconds={lesson.content?.totalTime ?? null}
        submitting={submit.isPending}
        error={error}
        onSubmit={(answers) => submit.mutate(answerPayload(questions, answers))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  course: { fontSize: 13, fontWeight: '700' },
  title: { fontSize: 24, fontWeight: '900', lineHeight: 30, marginTop: -Spacing.two },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.sm + 4,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  noticeText: { fontSize: 14, fontWeight: '700' },
  hint: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  navButton: { width: 52, paddingHorizontal: 0 },
  langRow: { flexDirection: 'row', gap: Spacing.two },
  langChip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  langText: { fontSize: 13, fontWeight: '800' },
  kind: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  kindText: { fontSize: 13, fontWeight: '800' },
  doc: { alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.four },
  docIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: Brand.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docName: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
});
