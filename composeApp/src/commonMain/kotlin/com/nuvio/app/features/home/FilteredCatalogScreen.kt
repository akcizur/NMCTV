package com.nuvio.app.features.home

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.nuvio.app.core.ui.NuvioScreen
import com.nuvio.app.features.addons.AddonRepository
import com.nuvio.app.features.addons.enabledAddons
import com.nuvio.app.features.home.components.HomeCatalogRowSection
import com.nuvio.app.features.home.components.HomeEmptyStateCard
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.content_catalog_empty_message
import nuvio.composeapp.generated.resources.content_catalog_empty_title
import org.jetbrains.compose.resources.stringResource

/** Renders only real addon-provided catalog rows for one media family. */
@Composable
fun FilteredCatalogScreen(
    group: String,
    title: String,
    modifier: Modifier = Modifier,
    onCatalogClick: ((HomeCatalogSection) -> Unit)? = null,
    onPosterClick: ((MetaPreview) -> Unit)? = null,
    onPosterLongClick: ((MetaPreview) -> Unit)? = null,
) {
    LaunchedEffect(Unit) {
        AddonRepository.initialize()
        HomeRepository.refresh(AddonRepository.uiState.value.addons.enabledAddons())
    }
    val homeState by HomeRepository.uiState.collectAsStateWithLifecycle()
    val addonState by AddonRepository.uiState.collectAsStateWithLifecycle()
    val sections = remember(homeState.sections, group) {
        homeState.sections.filter { section ->
            val type = section.target.contentType.trim().lowercase()
            when (group.lowercase()) {
                "movies" -> type in setOf("movie", "movies", "film", "films")
                "series" -> type in setOf("series", "show", "shows")
                "tv" -> type in setOf("tv", "channel", "channels", "live", "live-tv", "live_tv", "iptv", "tv-channel", "tv_channel")
                else -> false
            }
        }
    }
    NuvioScreen(modifier = modifier, horizontalPadding = 0.dp) {
        stickyHeader {
            Text(
                text = title,
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 18.dp),
            )
        }
        when {
            sections.isNotEmpty() -> sections.forEach { section ->
                item(key = "filtered_catalog_${group}_${section.key}", contentType = "catalog") {
                    HomeCatalogRowSection(
                        section = section,
                        entries = section.items,
                        sectionPadding = 16.dp,
                        onViewAllClick = { onCatalogClick?.invoke(section) },
                        onPosterClick = onPosterClick,
                        onPosterLongClick = onPosterLongClick,
                    )
                }
            }
            homeState.isLoading || addonState.isLoading -> item(key = "filtered_catalog_loading") {
                Text(title, modifier = Modifier.padding(24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            else -> item(key = "filtered_catalog_empty_${group}") {
                HomeEmptyStateCard(
                    title = stringResource(Res.string.content_catalog_empty_title),
                    message = stringResource(Res.string.content_catalog_empty_message),
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 20.dp),
                )
            }
        }
    }
}
