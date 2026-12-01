package com.nuvio.app.features.player

import com.nuvio.app.core.time.parseEpisodeReleaseEpochMs
import com.nuvio.app.features.details.MetaVideo
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PlayerLiveEpgTest {
    @Test
    fun `resolves current and next programme with progress`() {
        val videos = listOf(
            MetaVideo(
                id = "programme-1",
                title = "Morning News",
                startTime = "2026-12-01T09:00:00Z",
                endTime = "2026-12-01T09:30:00Z",
            ),
            MetaVideo(
                id = "programme-2",
                title = "Weather",
                startTime = "2026-12-01T09:30:00Z",
                endTime = "2026-12-01T09:45:00Z",
            ),
        )
        val now = parseEpisodeReleaseEpochMs("2026-12-01T09:15:00Z")!!

        val result = resolvePlayerLiveEpg(videos, now)

        assertNotNull(result)
        assertEquals("Morning News", result.current?.title)
        assertEquals("Weather", result.next?.title)
        assertEquals(0.5f, result.currentProgress)
    }

    @Test
    fun `programme beginning at now is current and end boundary is next`() {
        val videos = listOf(
            MetaVideo(
                id = "programme-1",
                title = "News",
                startTime = "2026-12-01T10:00:00Z",
                endTime = "2026-12-01T10:30:00Z",
            ),
            MetaVideo(
                id = "programme-2",
                title = "Documentary",
                startTime = "2026-12-01T10:30:00Z",
                endTime = "2026-12-01T11:00:00Z",
            ),
        )

        val atStart = resolvePlayerLiveEpg(
            videos,
            parseEpisodeReleaseEpochMs("2026-12-01T10:00:00Z")!!,
        )
        val atEnd = resolvePlayerLiveEpg(
            videos,
            parseEpisodeReleaseEpochMs("2026-12-01T10:30:00Z")!!,
        )

        assertEquals("News", atStart?.current?.title)
        assertEquals("Documentary", atStart?.next?.title)
        assertEquals("Documentary", atEnd?.current?.title)
        assertNull(atEnd?.next)
    }

    @Test
    fun `series episodes are excluded from live programme data`() {
        val result = resolvePlayerLiveEpg(
            listOf(
                MetaVideo(
                    id = "series:1:1",
                    title = "Episode",
                    released = "2026-12-01T09:00:00Z",
                    runtime = 30,
                    season = 1,
                    episode = 1,
                ),
            ),
            parseEpisodeReleaseEpochMs("2026-12-01T09:15:00Z")!!,
        )

        assertNull(result)
    }

    @Test
    fun `programme without end time uses its runtime when available`() {
        val result = resolvePlayerLiveEpg(
            listOf(
                MetaVideo(
                    id = "programme-1",
                    title = "Live",
                    startTime = "2026-12-01T09:00:00Z",
                    runtime = 30,
                ),
            ),
            parseEpisodeReleaseEpochMs("2026-12-01T09:15:00Z")!!,
        )

        assertEquals("Live", result?.current?.title)
        assertTrue((result?.currentProgress ?: 0f) > 0.49f)
    }
}
