// ============================================================================
// Video lesson: native player for a video file (resume where the learner
// stopped, position sent every 30 s, completed at 90 %); YouTube / Vimeo links
// open in the browser; a lesson whose video is not filmed yet says so.
// ============================================================================
import * as WebBrowser from 'expo-web-browser';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { PlayCircle, Video } from 'lucide-react-native';
import { useEffect, useEffectEvent } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Brand, Radius, Spacing } from '@/constants/theme';
import { sendVideoHeartbeat } from '@/lib/learning';

const HEARTBEAT_SECONDS = 30;
const COMPLETE_AT = 0.9;

export function isExternalVideo(url: string) {
  return /youtube\.com|youtu\.be|vimeo\.com/.test(url);
}

export function LessonVideo({
  url,
  lessonId,
  enrollmentId,
  resumeAt,
  completed,
  onComplete,
}: {
  url: string;
  lessonId: string;
  enrollmentId?: string;
  resumeAt: number;
  completed: boolean;
  onComplete: () => void;
}) {
  if (!url) {
    return (
      <LinearGradient colors={[Brand.blue, Brand.night]} style={[styles.frame, styles.center]}>
        <Video size={36} color="rgba(255,255,255,0.8)" />
        <Text style={styles.soonTitle}>Vidéo bientôt disponible</Text>
        <Text style={styles.soonText}>
          Le tournage de cette leçon est en cours. Suivez la suite du cours en attendant.
        </Text>
      </LinearGradient>
    );
  }
  if (isExternalVideo(url)) {
    return (
      <Pressable onPress={() => void WebBrowser.openBrowserAsync(url)}>
        <LinearGradient colors={[Brand.blue, Brand.night]} style={[styles.frame, styles.center]}>
          <PlayCircle size={52} color="#fff" />
          <Text style={styles.soonTitle}>Regarder la vidéo</Text>
        </LinearGradient>
      </Pressable>
    );
  }
  return (
    <FilePlayer
      url={url}
      lessonId={lessonId}
      enrollmentId={enrollmentId}
      resumeAt={resumeAt}
      completed={completed}
      onComplete={onComplete}
    />
  );
}

function FilePlayer({
  url,
  lessonId,
  enrollmentId,
  resumeAt,
  completed,
  onComplete,
}: {
  url: string;
  lessonId: string;
  enrollmentId?: string;
  resumeAt: number;
  completed: boolean;
  onComplete: () => void;
}) {
  const player = useVideoPlayer(url, (p) => {
    p.timeUpdateEventInterval = 1;
    if (resumeAt > 0) p.currentTime = resumeAt;
  });
  const reached = useEffectEvent(() => {
    if (!completed) onComplete();
  });

  useEffect(() => {
    let sent = false;
    const sub = player.addListener('timeUpdate', ({ currentTime }) => {
      if (sent || !player.duration) return;
      if (currentTime / player.duration >= COMPLETE_AT) {
        sent = true;
        reached();
      }
    });
    return () => sub.remove();
  }, [player]);

  useEffect(() => {
    if (!enrollmentId) return;
    const timer = setInterval(() => {
      if (!player.playing) return;
      void sendVideoHeartbeat({
        lessonId,
        enrollmentId,
        position: Math.floor(player.currentTime),
        seconds: HEARTBEAT_SECONDS,
      });
    }, HEARTBEAT_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [player, lessonId, enrollmentId]);

  return (
    <VideoView
      player={player}
      style={styles.frame}
      contentFit="contain"
      fullscreenOptions={{ enable: true }}
      allowsPictureInPicture
    />
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  soonTitle: { color: '#fff', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  soonText: { color: 'rgba(255,255,255,0.75)', fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
