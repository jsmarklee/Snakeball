package studio.hodgepodge.snakeball

import android.content.Context
import android.util.Base64
import java.security.SecureRandom

/** Opaque recovery secret backed up by Android Auto Backup; it contains no Android ID. */
class RecoveryCredentialStore(context: Context) {
    private val preferences = context.getSharedPreferences(PREFERENCES_FILE, Context.MODE_PRIVATE)

    @Synchronized
    fun getOrCreate(): String? {
        val existing = preferences.getString(CREDENTIAL_KEY, null)
        if (isValid(existing)) return existing
        if (existing != null) return null // Corrupt data is not silently replaced.

        val bytes = ByteArray(32)
        SecureRandom().nextBytes(bytes)
        val candidate = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        if (!preferences.edit().putString(CREDENTIAL_KEY, candidate).commit()) return null
        return preferences.getString(CREDENTIAL_KEY, null)?.takeIf(::isValid)
    }

    private fun isValid(value: String?): Boolean =
        value?.length == 43 && value.all { it.isLetterOrDigit() || it == '-' || it == '_' }

    companion object {
        const val PREFERENCES_FILE = "sb_recovery_credential"
        private const val CREDENTIAL_KEY = "credential_v2"
    }
}
