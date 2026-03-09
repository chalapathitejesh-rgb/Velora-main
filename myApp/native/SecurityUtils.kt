package com.womensafety.services

import android.content.Context
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec

object SecurityUtils {
    private const val ALGORITHM = "AES"
    private const val TRANSFORMATION = "AES"
    private val KEY = "WomenSafetySecretKey12345" // Use Android Keystore in real implementation

    fun encryptFile(context: Context, inputFile: File): File? {
        val outputFile = File(context.cacheDir, "encrypted_${inputFile.name}")
        val keySpec = SecretKeySpec(KEY.take(16).toByteArray(), ALGORITHM)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, keySpec)

        return try {
            val inputBytes = FileInputStream(inputFile).use { it.readBytes() }
            val encryptedBytes = cipher.doFinal(inputBytes)
            FileOutputStream(outputFile).use { it.write(encryptedBytes) }
            outputFile
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }
}
