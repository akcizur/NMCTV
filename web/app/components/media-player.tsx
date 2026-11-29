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
  streamType?: "hls" | "file";
  error?: string;
};

export default function MediaPlayer({
  resource,
  onClose,
}: {
  resource: PlaybackSelection;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let hls: Hls | null = null;
    const video = videoRef.current;

    async function startPlayback() {
      if (!video) return;
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/playback/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: resource.kind, id: resource.id }),
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json() as PlaybackSessionResponse;
        if (!response.ok || !result.playbackUrl || !result.streamType) {
          throw new Error(result.error || "Playback session could not be created.");
        }
        if (disposed) return;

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
      disposed = true;
      controller.abort();
      hls?.destroy();
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    };
  }, [resource.kind, resource.id, t]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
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
        if (event.target === event.currentTarget) onClose();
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
            onClick={onClose}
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
              <button className="pill-button pill-button-light" type="button" onClick={onClose}>
                {t("player.close")}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
