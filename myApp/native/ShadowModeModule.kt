package com.womensafety.modules

import android.content.Intent
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.womensafety.services.ShadowAudioService
import androidx.core.content.ContextCompat

class ShadowModeModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String {
        return "ShadowModeModule"
    }

    @ReactMethod
    fun startService() {
        val intent = Intent(reactApplicationContext, ShadowAudioService::class.java)
        ContextCompat.startForegroundService(reactApplicationContext, intent)
    }

    @ReactMethod
    fun stopService() {
        val intent = Intent(reactApplicationContext, ShadowAudioService::class.java)
        reactApplicationContext.stopService(intent)
    }
}
