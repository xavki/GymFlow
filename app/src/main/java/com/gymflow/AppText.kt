package com.gymflow

import android.app.Application
import android.content.Context
import android.content.res.Resources
import java.util.Locale

/** Idioma de la app (español por defecto, inglés si se elige o si el móvil está en inglés). */
object AppLang {
    private const val PREFS = "GymFlowPrefs"
    private const val KEY = "app_language"

    @Volatile var english: Boolean = false
        private set

    val locale: Locale get() = if (english) Locale.US else Locale("es", "ES")
    val code: String get() = if (english) "en" else "es"

    fun init(context: Context) {
        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        english = (saved ?: Resources.getSystem().configuration.locales[0].language) == "en"
    }

    fun select(context: Context, languageCode: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, languageCode).apply()
        english = languageCode == "en"
    }
}

/** Texto en el idioma de la app. */
fun tr(es: String, en: String): String = if (AppLang.english) en else es

private val englishGroups = mapOf(
    "Pecho" to "Chest", "Espalda" to "Back", "Hombros" to "Shoulders", "Bíceps" to "Biceps",
    "Tríceps" to "Triceps", "Antebrazo" to "Forearm", "Antebrazos" to "Forearms", "Dorsales" to "Lats",
    "Trapecios" to "Traps", "Espalda Baja" to "Lower back", "Espalda Media" to "Middle back",
    "Espalda Alta" to "Upper back", "Cuádriceps" to "Quads", "Isquiotibiales" to "Hamstrings",
    "Glúteos" to "Glutes", "Gemelos" to "Calves", "Abductores" to "Abductors", "Aductores" to "Adductors",
    "Abdominales" to "Abs", "Cuello" to "Neck", "Cardio" to "Cardio", "Fuerza" to "Strength",
    "Cuerpo Completo" to "Full body", "Estiramientos" to "Stretching", "Sin grupo" to "No group",
)

/** Nombre visible de un grupo muscular. El dato guardado (en español o en inglés) no cambia. */
fun groupLabel(group: String): String =
    if (AppLang.english) englishGroups[group] ?: group.replaceFirstChar { it.uppercase() } else group

/** Lista de músculos separada por comas, con cada nombre en el idioma de la app. */
fun groupList(groups: String): String =
    if (AppLang.english) groups.split(",").joinToString(", ") { groupLabel(it.trim()) } else groups

class GymFlowApp : Application() {
    override fun onCreate() {
        super.onCreate()
        AppLang.init(this)
    }
}
