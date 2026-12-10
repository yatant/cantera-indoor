package com.blacklabs.cantera.admin

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.blacklabs.cantera.admin.ui.CanteraRoot
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import com.blacklabs.cantera.admin.ui.theme.PreferenciaTema

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        PreferenciaTema.cargar(this)
        setContent {
            CanteraTheme {
                CanteraRoot()
            }
        }
    }
}
