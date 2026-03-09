package com.womensafety.services

import android.app.*
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import java.util.*

class ShadowAudioService : Service() {

    private val handler = Handler(Looper.getMainLooper())
    private val RECORD_DURATION = 5000L // 5 seconds
    private val INTERVAL = 15000L // 15 seconds
    private lateinit var audioRecorder: AudioRecorder
    
    companion object {
        private const val CHANNEL_ID = "shadow_channel"
        private const val NOTIFICATION_ID = 1
    }

    override fun onCreate() {
        super.onCreate()
        Log.d("SERVICE_DEBUG", "Service Created")
        audioRecorder = AudioRecorder(this)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        Log.d("SERVICE_DEBUG", "Service Started")

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Shadow Mode Active")
            .setContentText("Monitoring for safety")
            .setSmallIcon(android.R.drawable.ic_lock_idle_lock) // Placeholder, should be R.drawable.ic_launcher_foreground
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()

        startForeground(NOTIFICATION_ID, notification)
        
        startMonitoring()
        
        return START_STICKY // Restart if killed
    }

    private fun startMonitoring() {
        handler.post(object : Runnable {
            override fun run() {
                Log.d("SERVICE_DEBUG", "Starting 5s recording cycle...")
                
                if (audioRecorder.isEnvironmentNoisy()) {
                    audioRecorder.startRecording()
                    
                    handler.postDelayed({
                        audioRecorder.stopAndUpload()
                    }, RECORD_DURATION)
                } else {
                    Log.d("SERVICE_DEBUG", "Environment silent, skipping recording.")
                }

                handler.postDelayed(this, INTERVAL)
            }
        })
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Shadow Mode Service",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        Log.d("SERVICE_DEBUG", "Service Destroyed")
        handler.removeCallbacksAndMessages(null)
        audioRecorder.cleanup()
        super.onDestroy()
    }
}
