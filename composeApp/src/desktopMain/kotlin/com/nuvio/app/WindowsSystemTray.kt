package com.nuvio.app

import java.awt.Color
import java.awt.Font
import java.awt.Frame
import java.awt.MenuItem
import java.awt.PopupMenu
import java.awt.RenderingHints
import java.awt.SystemTray
import java.awt.TrayIcon
import java.awt.Window
import java.awt.event.WindowStateListener
import java.awt.image.BufferedImage
import javax.swing.SwingUtilities

/**
 * Windows notification-area integration for the desktop application.
 *
 * The application remains alive when its window is closed or minimized. The
 * tray icon restores the existing window; the explicit Exit menu item performs
 * the real application shutdown.
 */
internal class WindowsSystemTray(
    private val window: Window,
    private val hideWindow: () -> Unit,
    private val restoreWindow: () -> Unit,
    private val onExit: () -> Unit,
) {
    private var trayIcon: TrayIcon? = null

    private val windowStateListener = WindowStateListener { event ->
        if ((event.newState and Frame.ICONIFIED) != 0 && trayIcon != null) {
            runOnEventDispatchThread(hideWindow)
        }
    }

    fun install(): Boolean {
        if (!System.getProperty("os.name", "").contains("windows", ignoreCase = true)) return false
        if (!SystemTray.isSupported()) return false

        return runCatching {
            val menu = PopupMenu().apply {
                add(MenuItem("Open Czumio").apply {
                    addActionListener { runOnEventDispatchThread(restoreWindow) }
                })
                addSeparator()
                add(MenuItem("Exit Czumio").apply {
                    addActionListener { runOnEventDispatchThread(onExit) }
                })
            }

            val image = (window as? Frame)?.iconImages?.firstOrNull() ?: createFallbackIcon()
            val icon = TrayIcon(image, "Czumio", menu).apply {
                isImageAutoSize = true
                addActionListener { runOnEventDispatchThread(restoreWindow) }
            }

            SystemTray.getSystemTray().add(icon)
            trayIcon = icon
            window.addWindowStateListener(windowStateListener)
            true
        }.onFailure { error ->
            System.err.println("Czumio: Windows tray initialization failed: ${error.message}")
        }.getOrDefault(false)
    }

    /** Returns false when no tray icon is installed, allowing the caller to exit normally. */
    fun hideToTray(): Boolean {
        if (trayIcon == null) return false
        runOnEventDispatchThread(hideWindow)
        return true
    }

    fun dispose() {
        window.removeWindowStateListener(windowStateListener)
        val icon = trayIcon ?: return
        trayIcon = null
        runCatching { SystemTray.getSystemTray().remove(icon) }
    }

    private fun runOnEventDispatchThread(action: () -> Unit) {
        if (SwingUtilities.isEventDispatchThread()) {
            action()
        } else {
            SwingUtilities.invokeLater { action() }
        }
    }

    private fun createFallbackIcon(): BufferedImage =
        BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB).also { image ->
            val graphics = image.createGraphics()
            try {
                graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
                graphics.color = Color(18, 18, 18)
                graphics.fillRoundRect(1, 1, 30, 30, 8, 8)
                graphics.color = Color.WHITE
                graphics.font = Font(Font.SANS_SERIF, Font.BOLD, 22)
                graphics.drawString("C", 7, 24)
            } finally {
                graphics.dispose()
            }
        }
}
