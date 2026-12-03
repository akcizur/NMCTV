package com.nuvio.app.features.settings

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AppAppearanceModeTest {
    @Test
    fun systemModeFollowsDevicePreference() {
        assertTrue(AppAppearanceMode.SYSTEM.resolveDarkTheme(systemDarkTheme = true))
        assertFalse(AppAppearanceMode.SYSTEM.resolveDarkTheme(systemDarkTheme = false))
    }

    @Test
    fun explicitLightAndDarkModesOverrideDevicePreference() {
        assertFalse(AppAppearanceMode.LIGHT.resolveDarkTheme(systemDarkTheme = true))
        assertFalse(AppAppearanceMode.LIGHT.resolveDarkTheme(systemDarkTheme = false))
        assertTrue(AppAppearanceMode.DARK.resolveDarkTheme(systemDarkTheme = true))
        assertTrue(AppAppearanceMode.DARK.resolveDarkTheme(systemDarkTheme = false))
    }

    @Test
    fun unknownStoredValueFallsBackToSystem() {
        assertEquals(AppAppearanceMode.SYSTEM, AppAppearanceMode.fromKey(null))
        assertEquals(AppAppearanceMode.SYSTEM, AppAppearanceMode.fromKey("invalid"))
        assertEquals(AppAppearanceMode.DARK, AppAppearanceMode.fromKey("DARK"))
    }
}
