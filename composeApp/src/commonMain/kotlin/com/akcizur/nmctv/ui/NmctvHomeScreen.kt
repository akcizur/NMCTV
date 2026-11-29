package com.akcizur.nmctv.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.akcizur.nmctv.config.NmctvConfig
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.nmctv_home_tagline
import nuvio.composeapp.generated.resources.nmctv_home_welcome
import nuvio.composeapp.generated.resources.nmctv_home_description
import nuvio.composeapp.generated.resources.nmctv_home_multiplatform
import nuvio.composeapp.generated.resources.nmctv_home_platforms
import nuvio.composeapp.generated.resources.nmctv_home_version
import org.jetbrains.compose.resources.stringResource

@Composable
fun NmctvHomeScreen(modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(colors.background)
            .verticalScroll(rememberScrollState())
            .padding(28.dp),
        verticalArrangement = Arrangement.spacedBy(26.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = NmctvConfig.APP_NAME,
                style = MaterialTheme.typography.displaySmall,
                color = colors.onBackground,
            )
            Text(
                text = stringResource(Res.string.nmctv_home_tagline),
                style = MaterialTheme.typography.titleMedium,
                color = colors.onSurfaceVariant,
            )
        }

        Surface(
            modifier = Modifier.fillMaxWidth(),
            color = colors.surfaceVariant,
            shape = MaterialTheme.shapes.extraLarge,
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = stringResource(Res.string.nmctv_home_welcome),
                    style = MaterialTheme.typography.headlineSmall,
                    color = colors.onSurface,
                )
                Text(
                    text = stringResource(Res.string.nmctv_home_description),
                    style = MaterialTheme.typography.bodyLarge,
                    color = colors.onSurfaceVariant,
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Text(
                text = stringResource(Res.string.nmctv_home_multiplatform),
                style = MaterialTheme.typography.titleMedium,
                color = colors.onSurface,
            )
            Text(
                text = stringResource(Res.string.nmctv_home_platforms),
                style = MaterialTheme.typography.bodyMedium,
                color = colors.onSurfaceVariant,
            )
        }

        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = stringResource(Res.string.nmctv_home_version, NmctvConfig.VERSION),
            style = MaterialTheme.typography.labelMedium,
            color = colors.onSurfaceVariant,
        )
        Text(
            text = NmctvConfig.REPO_URL,
            style = MaterialTheme.typography.labelMedium,
            color = colors.onSurfaceVariant,
        )
    }
}
