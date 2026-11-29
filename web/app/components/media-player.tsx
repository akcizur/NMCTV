"use client";

import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { useI18n } from "@/src/lib/i18n";

export type PlaybackSelection = {
  kind: "media" | "channel";
  id: string;
  title: string;
};

type PlaybackSessionResponse = {
  playbackUrl?: string;
  streamType?: "hls" | "mpegts" | "file";
  error?: string;
};

type WatchProgressResponse = {
  progress?: {
    positionSeconds: number;
    durationSeconds: number | null;
    completedAt: string | null;
  } | null;
};

const PROGRESS_SAVE_INTERVAL_SECONDS = 15;
const RESUME_MIN_SECONDS = 15;

export default function MediaPlayer({
  resource,
  onClose,
}: {
  resource: PlaybackSelection;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const saveProgressRef = useRef<() => Promise<void>>(async () => undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let hls: Hls | null = null;
    type MpegTsPlayer = {
      attachMediaElement: (element: HTMLMediaElement) => void;
      load: () => void;
      play: () => Promise<void> | void;
      pause: () => void;
      unload: () => void;
      detachMediaElement: () => void;
      destroy: () => void;
      on: (event: string, listener: (...args: unknown[]) => void) => void;
    };
    let mpegtsPlayer: MpegTsPlayer | null = null;
    const video = videoRef.current;
    let resumePositionSeconds = 0;
    let restorePending = false;
    let lastSavedPositionSeconds = 0;
    let saveQueueRunning = false;
    let pendingSaveJob: {
      positionSeconds: number;
      durationSeconds: number;
      keepalive: boolean;
      resolvers: Array<() => void>;
    } | null = null;
    let saveProgress: (force?: boolean) => Promise<void> = async () => undefined;

    const markReady = () => {
      if (!disposed) setLoading(false);
    };
    const markVideoError = () => {
      if (!disposed) {
        setError(t("player.error"));
        setLoading(false);
      }
    };
    const restorePosition = () => {
      if (!video || !restorePending || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const target = resumePositionSeconds;
      restorePending = false;
      resumePositionSeconds = 0;
      if (target >= RESUME_MIN_SECONDS && target < Math.max(0, video.duration - 10)) {
        try {
          video.currentTime = target;
          lastSavedPositionSeconds = target;
        } catch {
          // Some streaming engines only allow seeking after their first buffered range.
        }
      }
    };

    const timeUpdate = () => {
      if (
        resource.kind === "media" &&
        video &&
        Math.abs(video.currentTime - lastSavedPositionSeconds) >= PROGRESS_SAVE_INTERVAL_SECONDS
      ) {
        void saveProgress(false);
      }
    };
    const pauseUpdate = () => {
      if (resource.kind === "media") void saveProgress(true);
    };
    const endedUpdate = () => {
      if (resource.kind === "media") void saveProgress(true);
    };

    video?.addEventListener("canplay", markReady);
    video?.addEventListener("playing", markReady);
    video?.addEventListener("error", markVideoError);
    video?.addEventListener("loadedmetadata", restorePosition);
    video?.addEventListener("durationchange", restorePosition);
    video?.addEventListener("timeupdate", timeUpdate);
    video?.addEventListener("pause", pauseUpdate);
    video?.addEventListener("ended", endedUpdate);

    const runSaveQueue = async () => {
      if (saveQueueRunning) return;
      saveQueueRunning = true;
      try {
        while (pendingSaveJob) {
          const job = pendingSaveJob;
          pendingSaveJob = null;
          try {
            await fetch("/api/watch-progress/" + encodeURIComponent(resource.id), {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                positionSeconds: job.positionSeconds,
                durationSeconds: job.durationSeconds,
              }),
              cache: "no-store",
              keepalive: job.keepalive,
            });
          } catch {
            // The current session keeps the latest local position and retries on a later update.
          } finally {
            job.resolvers.forEach((resolve) => resolve());
          }
        }
      } finally {
        saveQueueRunning = false;
        if (pendingSaveJob) void runSaveQueue();
      }
    };

    saveProgress = (force = false) => {
      if (resource.kind !== "media" || !video || disposed) return Promise.resolve();
      const positionSeconds = video.currentTime;
      const durationSeconds = video.duration;
      if (
        !Number.isFinite(positionSeconds) ||
        positionSeconds < 0 ||
        !Number.isFinite(durationSeconds) ||
        durationSeconds <= 0 ||
        durationSeconds > 86_400
      ) return Promise.resolve();
      if (
        force &&
        !saveQueueRunning &&
        !pendingSaveJob &&
        Math.abs(positionSeconds - lastSavedPositionSeconds) < 1
      ) return Promise.resolve();
      if (
        !force &&
        Math.abs(positionSeconds - lastSavedPositionSeconds) < PROGRESS_SAVE_INTERVAL_SECONDS
      ) return Promise.resolve();

      lastSavedPositionSeconds = positionSeconds;
      return new Promise<void>((resolve) => {
        if (pendingSaveJob) {
          pendingSaveJob.positionSeconds = positionSeconds;
          pendingSaveJob.durationSeconds = durationSeconds;
          pendingSaveJob.keepalive = pendingSaveJob.keepalive || force;
          pendingSaveJob.resolvers.push(resolve);
        } else {
          pendingSaveJob = {
            positionSeconds,
            durationSeconds,
            keepalive: force,
            resolvers: [resolve],
          };
        }
        void runSaveQueue();
      });
    };
    saveProgressRef.current = () => saveProgress(true);

    async function startPlayback() {
      if (!video) return;
      setLoading(true);
      setError("");

      const progressRequest = resource.kind === "media"
        ? fetch("/api/watch-progress/" + encodeURIComponent(resource.id), {
            cache: "no-store",
            signal: controller.signal,
          }).catch(() => null)
        : Promise.resolve(null);

      try {
        const [response, progressResponse] = await Promise.all([
          fetch("/api/playback/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind: resource.kind, id: resource.id }),
            cache: "no-store",
            signal: controller.signal,
          }),
          progressRequest,
        ]);
        if (resource.kind === "media" && progressResponse?.ok) {
          const saved = await progressResponse.json() as WatchProgressResponse;
          const progress = saved.progress;
          if (progress && !progress.completedAt && Number.isFinite(progress.positionSeconds)) {
            resumePositionSeconds = Math.max(0, progress.positionSeconds);
            restorePending = resumePositionSeconds >= RESUME_MIN_SECONDS;
          }
        }
        const result = await response.json() as PlaybackSessionResponse;
        if (!response.ok || !result.playbackUrl || !result.streamType) {
          throw new Error(result.error || "Playback session could not be created.");
        }
        if (disposed) return;

        if (result.streamType === "mpegts") {
          const module = await import("mpegts.js");
          if (disposed) return;
          const mpegts = module.default as unknown as {
            getFeatureList: () => { msePlayback: boolean; mseLivePlayback: boolean };
            createPlayer: (
              source: { type: "mse"; isLive: boolean; url: string },
              config?: { enableWorker?: boolean; enableStashBuffer?: boolean; stashInitialSize?: number; xhrSetup?: (xhr: XMLHttpRequest) => void },
            ) => MpegTsPlayer;
            Events: { ERROR: string };
          };
          const features = mpegts.getFeatureList();
          const playbackSupported = resource.kind === "channel"
            ? features.mseLivePlayback
            : features.msePlayback;
          if (!playbackSupported) {
            throw new Error("MPEG-TS playback is not supported by this browser.");
          }
          mpegtsPlayer = mpegts.createPlayer(
            { type: "mse", isLive: resource.kind === "channel", url: result.playbackUrl },
            {
              enableWorker: true,
              enableStashBuffer: true,
              stashInitialSize: 256,
              xhrSetup: (xhr) => { xhr.withCredentials = true; },
            },
          );
          mpegtsPlayer.on(mpegts.Events.ERROR, () => {
            if (!disposed) {
              setError(t("player.error"));
              setLoading(false);
            }
          });
          mpegtsPlayer.attachMediaElement(video);
          mpegtsPlayer.load();
          void Promise.resolve(mpegtsPlayer.play()).catch(() => undefined);
          return;
        }

        if (result.streamType === "hls") {
          const module = await import("hls.js");
          if (disposed) return;
          const HlsPlayer = module.default;

          if (HlsPlayer.isSupported()) {
            hls = new HlsPlayer({
              enableWorker: true,
              lowLatencyMode: true,
              backBufferLength: 45,
              maxBufferLength: 45,
              xhrSetup: (xhr) => {
                xhr.withCredentials = true;
              },
            });
            hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
              if (data.fatal && !disposed) {
                setError(t("player.error"));
                setLoading(false);
                hls?.destroy();
                hls = null;
              }
            });
            hls.on(HlsPlayer.Events.MEDIA_ATTACHED, () => {
              hls?.loadSource(result.playbackUrl!);
            });
            hls.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
              if (!disposed) {
                setLoading(false);
                void video.play().catch(() => undefined);
              }
            });
            hls.attachMedia(video);
            return;
          }

          if (video.canPlayType("application/vnd.apple.mpegurl")) {
            video.src = result.playbackUrl;
            void video.play().catch(() => undefined);
            setLoading(false);
            return;
          }

          throw new Error("HLS playback is not supported by this browser.");
        }

        video.src = result.playbackUrl;
        void video.play().catch(() => undefined);
        setLoading(false);
      } catch {
        if (!disposed && !controller.signal.aborted) {
          setError(t("player.error"));
          setLoading(false);
        }
      }
    }

    void startPlayback();

    return () => {
      if (resource.kind === "media") void saveProgress(true);
      disposed = true;
      controller.abort();
      hls?.destroy();
      video?.removeEventListener("canplay", markReady);
      video?.removeEventListener("playing", markReady);
      video?.removeEventListener("error", markVideoError);
      video?.removeEventListener("loadedmetadata", restorePosition);
      video?.removeEventListener("durationchange", restorePosition);
      video?.removeEventListener("timeupdate", timeUpdate);
      video?.removeEventListener("pause", pauseUpdate);
      video?.removeEventListener("ended", endedUpdate);
      if (mpegtsPlayer) {
        mpegtsPlayer.pause();
        mpegtsPlayer.unload();
        mpegtsPlayer.detachMediaElement();
        mpegtsPlayer.destroy();
      }
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      saveProgressRef.current = async () => undefined;
    };
  }, [resource.kind, resource.id, t]);

  const requestClose = () => {
    void (async () => {
      await saveProgressRef.current();
      onClose();
    })();
  };

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="player-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={resource.title}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section className="player-shell">
        <header className="player-heading">
          <div>
            <p className="eyebrow">NMCTV · {t("player.nowPlaying")}</p>
            <h2>{resource.title}</h2>
          </div>
          <button
            className="player-close"
            type="button"
            onClick={requestClose}
            aria-label={t("player.close")}
            title={t("player.close")}
          >
            ×
          </button>
        </header>
        <div className="player-video-wrap">
          <video
            ref={videoRef}
            className="player-video"
            controls
            autoPlay
            playsInline
            preload="metadata"
            controlsList="nodownload"
          />
          {loading && (
            <div className="player-status" role="status">
              <span className="player-spinner" aria-hidden="true" />
              <span>{t("player.loading")}</span>
            </div>
          )}
          {error && (
            <div className="player-status player-status-error" role="alert">
              <span>{error}</span>
              <button className="pill-button pill-button-light" type="button" onClick={requestClose}>
                {t("player.close")}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
