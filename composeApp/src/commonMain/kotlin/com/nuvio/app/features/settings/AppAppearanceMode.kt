package com.nuvio.app.features.settings

import nuvio.composeapp.generated.resources.Res
import nuvio.composeapp.generated.resources.settings_appearance_mode_dark
import nuvio.composeapp.generated.resources.settings_appearance_mode_light
import nuvio.composeapp.generated.resources.settings_appearance_mode_system
import org.jetbrains.compose.resources.StringResource

enum class AppAppearanceMode(
    val key: String,
    val labelRes: StringResource,
) {
    SYSTEM("system", Res.string.settings_appearance_mode_system),
    LIGHT("light", Res.string.settings_appearance_mode_light),
    DARK("dark", Res.string.settings_appearance_mode_dark);

    fun resolveDarkTheme(systemDarkTheme: Boolean): Boolean = when (this) {
        SYSTEM -> systemDarkTheme
        LIGHT -> false
        DARK -> true
    }

    companion object {
        fun fromKey(key: String?): AppAppearanceMode =
            entries.firstOrNull { it.key.equals(key, ignoreCase = true) } ?: SYSTEM
    }
}
