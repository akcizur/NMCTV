package com.nuvio.app
import com.nuvio.app.core.ui.NativeNavigationTab

enum class AppScreenTab {
    Home, Search, Movies, Series, Tv,
    Library, // Hidden compatibility destination for library and download state.
    Nmctv, Settings,
    ;
    companion object {
        val primaryNavigation: List<AppScreenTab> = listOf(Home, Search, Movies, Series, Tv, Nmctv, Settings)
        fun fromName(name: String): AppScreenTab =
            entries.firstOrNull { it.name.equals(name, ignoreCase = true) } ?: Home
    }
}
internal fun AppScreenTab.toNativeNavigationTab(): NativeNavigationTab = when (this) {
    AppScreenTab.Home -> NativeNavigationTab.Home
    AppScreenTab.Search -> NativeNavigationTab.Search
    AppScreenTab.Movies -> NativeNavigationTab.Movies
    AppScreenTab.Series -> NativeNavigationTab.Series
    AppScreenTab.Tv -> NativeNavigationTab.Tv
    AppScreenTab.Library -> NativeNavigationTab.Library
    AppScreenTab.Nmctv -> NativeNavigationTab.Nmctv
    AppScreenTab.Settings -> NativeNavigationTab.Settings
}
internal fun NativeNavigationTab.toAppScreenTab(): AppScreenTab = when (this) {
    NativeNavigationTab.Home -> AppScreenTab.Home
    NativeNavigationTab.Search -> AppScreenTab.Search
    NativeNavigationTab.Movies -> AppScreenTab.Movies
    NativeNavigationTab.Series -> AppScreenTab.Series
    NativeNavigationTab.Tv -> AppScreenTab.Tv
    NativeNavigationTab.Library -> AppScreenTab.Library
    NativeNavigationTab.Nmctv -> AppScreenTab.Nmctv
    NativeNavigationTab.Settings -> AppScreenTab.Settings
}
