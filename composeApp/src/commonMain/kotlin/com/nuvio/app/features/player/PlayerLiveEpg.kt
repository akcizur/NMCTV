package com.nuvio.app.features.player

import com.nuvio.app.core.time.parseEpisodeReleaseEpochMs
import com.nuvio.app.features.details.MetaVideo

internal data class PlayerLiveEpgProgram(
    val id: String,
    val title: String,
    val startEpochMs: Long,
    val endEpochMs: Long,
)

internal data class PlayerLiveEpgSnapshot(
    val current: PlayerLiveEpgProgram?,
    val next: PlayerLiveEpgProgram?,
    val currentProgress: Float?,
)

/**
 * Resolves the current and upcoming XMLTV entries for a live channel.
 *
 * Series episodes are deliberately excluded: they can have a release date and runtime,
 * but are not scheduled broadcast windows. Live EPG entries use startTime/endTime.
 */
internal fun resolvePlayerLiveEpg(
    videos: List<MetaVideo>,
    nowEpochMs: Long,
): PlayerLiveEpgSnapshot? {
    val programmes = videos.mapNotNull { video ->
        if (video.season != null || video.episode != null) return@mapNotNull null

        val start = parseEpisodeReleaseEpochMs(video.startTime ?: video.released)
            ?: return@mapNotNull null
        val end = parseEpisodeReleaseEpochMs(video.endTime)
            ?: video.runtime?.takeIf { it > 0 }?.let { start + it * 60_000L }
            ?: return@mapNotNull null
        if (end <= start) return@mapNotNull null

        PlayerLiveEpgProgram(
            id = video.id,
            title = video.title,
            startEpochMs = start,
            endEpochMs = end,
        )
    }.distinctBy(PlayerLiveEpgProgram::id).sortedBy(PlayerLiveEpgProgram::startEpochMs)

    if (programmes.isEmpty()) return null

    val current = programmes
        .filter { nowEpochMs >= it.startEpochMs && nowEpochMs < it.endEpochMs }
        .maxByOrNull(PlayerLiveEpgProgram::startEpochMs)
    val next = if (current != null) {
        programmes.firstOrNull { it.startEpochMs >= current.endEpochMs }
    } else {
        programmes.firstOrNull { it.startEpochMs > nowEpochMs }
    }

    if (current == null && next == null) return null

    val progress = current?.let { programme ->
        ((nowEpochMs - programme.startEpochMs).toFloat() /
            (programme.endEpochMs - programme.startEpochMs).toFloat()).coerceIn(0f, 1f)
    }
    return PlayerLiveEpgSnapshot(
        current = current,
        next = next,
        currentProgress = progress,
    )
}
