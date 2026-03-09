package com.womensafety.services

import android.content.Context
import android.media.MediaRecorder
import android.util.Log
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.asRequestBody
import java.io.File
import java.io.IOException

class AudioRecorder(private val context: Context) {

    private var mediaRecorder: MediaRecorder? = null
    private var audioFile: File? = null
    private val DB_THRESHOLD = -50.0 // Adjusted for MediaRecorder.getMaxAmplitude()
    
    // Check if environment is noisy enough to warrant recording
    fun isEnvironmentNoisy(): Boolean {
        var isNoisy = true
        val tempRecorder = MediaRecorder().apply {
            setAudioSource(MediaRecorder.AudioSource.MIC)
            setOutputFormat(MediaRecorder.OutputFormat.THREE_GPP)
            setAudioEncoder(MediaRecorder.AudioEncoder.AMR_NB)
            setOutputFile(File(context.cacheDir, "decibel_check.3gp").absolutePath)
            prepare()
            start()
        }
        
        try {
            Thread.sleep(500) // Sample for 0.5s
            val amplitude = tempRecorder.maxAmplitude
            // Convert amplitude to pseudo-dB
            val db = 20 * Math.log10(amplitude.toDouble() / 32767.0)
            Log.d("AudioRecorder", "Decibel Level: $db")
            isNoisy = db > DB_THRESHOLD
        } catch (e: Exception) {
            Log.e("AudioRecorder", "Error sampling decibel level", e)
        } finally {
            tempRecorder.stop()
            tempRecorder.release()
        }
        
        return isNoisy
    }

    fun startRecording() {
        audioFile = File(context.cacheDir, "panic_record_${System.currentTimeMillis()}.m4a")
        mediaRecorder = MediaRecorder().apply {
            setAudioSource(MediaRecorder.AudioSource.MIC)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            setOutputFile(audioFile?.absolutePath)
            prepare()
            start()
        }
    }

    fun stopAndUpload() {
        try {
            mediaRecorder?.stop()
            mediaRecorder?.release()
            mediaRecorder = null
            
            audioFile?.let { file ->
                // Encrypt before upload
                val encryptedFile = SecurityUtils.encryptFile(context, file)
                uploadAudio(encryptedFile ?: file)
            }
        } catch (e: Exception) {
            Log.e("AudioRecorder", "Error stopping/uploading", e)
        }
    }

    private fun uploadAudio(file: File) {
        val client = OkHttpClient()
        val requestBody = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("user_id", "test_user_001") // Dynamically fetched in real app
            .addFormDataPart("timestamp", System.currentTimeMillis().toString())
            .addFormDataPart("latitude", "12.9716") // Dynamically fetched
            .addFormDataPart("longitude", "77.5946") // Dynamically fetched
            .addFormDataPart("audio", file.name, file.asRequestBody("audio/mpeg4-generic".toMediaTypeOrNull()))
            .build()

        val request = Request.Builder()
            .url("http://172.22.234.231:8000/analyze-audio")
            .post(requestBody)
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                Log.e("AudioRecorder", "Upload failed", e)
            }

            override fun onResponse(call: Call, response: Response) {
                if (response.isSuccessful) {
                    val responseData = response.body?.string()
                    Log.d("SERVICE_DEBUG", "Analyzed Response: $responseData")
                    
                    if (responseData?.contains("\"panic_detected\":true") == true) {
                        Log.d("SERVICE_DEBUG", "Panic probability high! Triggering SOS.")
                        triggerNativeSOS()
                    }
                }
                file.delete() // Cleanup
            }
        })
    }

    private fun triggerNativeSOS() {
        Log.e("AudioRecorder", "PANIC DETECTED! Triggering SOS...")
        try {
            val prefs = context.getSharedPreferences("EmergencyPrefs", Context.MODE_PRIVATE)
            val contactsJson = prefs.getString("contacts", "[]") ?: "[]"
            val defaultMessage = "I am in danger! [AUTOMATIC VOICE PANIC ALERT]"
            val message = prefs.getString("message", defaultMessage) ?: defaultMessage
            
            val contactsArray = org.json.JSONArray(contactsJson)
            if (contactsArray.length() == 0) {
                Log.e("AudioRecorder", "No emergency contacts set up")
                return
            }

            val smsManager: android.telephony.SmsManager = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                context.getSystemService(android.telephony.SmsManager::class.java)
            } else {
                @Suppress("DEPRECATION")
                android.telephony.SmsManager.getDefault()
            }
            
            val parts = smsManager.divideMessage(message)

            for (i in 0 until contactsArray.length()) {
                val contactObj = contactsArray.getJSONObject(i)
                val phoneNumber = contactObj.optString("phone")
                if (phoneNumber.isNotEmpty()) {
                    smsManager.sendMultipartTextMessage(phoneNumber, null, parts, null, null)
                    Log.d("AudioRecorder", "Automatic Panic SOS sent to \$phoneNumber")
                }
            }
        } catch (e: Exception) {
            Log.e("AudioRecorder", "Failed to trigger native SMS on panic", e)
        }
        
        // Start continuous recording as requested
        startRecording() 
    }

    fun cleanup() {
        mediaRecorder?.release()
        audioFile?.delete()
    }
}
