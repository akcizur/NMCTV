package com.akcizur.nmctv.ui
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.nuvio.app.features.addons.AddonsScreen
import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.compose_nav_nmctv
import org.jetbrains.compose.resources.stringResource

/** NMCTV is the in-app addon catalogue and management space. */
@Composable
fun NmctvHomeScreen(modifier: Modifier = Modifier) {
    AddonsScreen(modifier = modifier, title = stringResource(Res.string.compose_nav_nmctv))
}
