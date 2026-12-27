package com.gymflow

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Dns
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.gymflow.sync.SyncState
import com.gymflow.synccore.ConflictGroup
import com.gymflow.synccore.ConflictReason
import com.gymflow.synccore.OAction
import com.gymflow.synccore.ServerUrl
import java.text.DateFormat
import java.util.Date

/** Perfil → estado de la sincronización con el servidor propio, incorporación inicial, conflictos y vinculación del panel web. */
@Composable
fun SyncSection(viewModel: GymFlowViewModel) {
    val sync: ImportSyncViewModel = viewModel()
    var editUrl by remember { mutableStateOf(false) }
    var pairingCode by remember { mutableStateOf<String?>(null) }
    var confirmResolve by remember { mutableStateOf<Pair<ConflictGroup, Boolean>?>(null) }
    val configured = viewModel.serverUrl.isNotBlank()
    val status = sync.status

    LaunchedEffect(viewModel.syncState, viewModel.serverUrl) { sync.refresh() }

    Text(tr("SINCRONIZACIÓN", "SYNC"), color = TextSecondary, fontWeight = FontWeight.Black, fontSize = 12.sp, letterSpacing = 1.sp)
    Spacer(Modifier.height(12.dp))
    Card(colors = CardDefaults.cardColors(containerColor = SurfaceDark), shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.CloudSync, null, tint = AccentCyan, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
                Column(Modifier.weight(1f)) {
                    Text(if (configured) viewModel.serverUrl.removePrefix("https://") else tr("Sin servidor configurado", "No server configured"), color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text(statusText(viewModel.syncState, viewModel.pendingChanges, configured, status.onboarded), color = TextSecondary, fontSize = 12.sp)
                }
                if (viewModel.syncState is SyncState.Running) CircularProgressIndicator(color = AccentCyan, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
            }
            if (configured) {
                Spacer(Modifier.height(6.dp))
                Text(
                    tr("Última sincronización correcta: ", "Last successful sync: ") + (status.lastSuccessAt?.let { DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(it)) } ?: tr("ninguna", "never")) +
                        tr(" · Conflictos: ${status.openConflicts}", " · Conflicts: ${status.openConflicts}") + (status.lastErrorKind?.let { tr(" · Último error: ${errorLabel(it)}", " · Last error: ${errorLabel(it)}") } ?: ""),
                    color = TextSecondary, fontSize = 12.sp
                )
                if (!status.onboarded) {
                    Spacer(Modifier.height(6.dp))
                    Text(tr("Este móvil aún no se ha unido al servidor. No se sube ni se baja nada hasta que revises y confirmes la incorporación.", "This phone hasn't joined the server yet. Nothing is uploaded or downloaded until you review and confirm onboarding."), color = AccentRed, fontSize = 12.sp)
                }
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                if (configured && !status.onboarded) {
                    Button(onClick = { sync.startOnboarding() }, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCyan, contentColor = BackgroundDark)) { Text(tr("Revisar incorporación", "Review onboarding"), fontWeight = FontWeight.Bold) }
                } else if (configured) {
                    val failed = viewModel.syncState is SyncState.Failed
                    Button(onClick = { viewModel.syncNow() }, enabled = viewModel.syncState !is SyncState.Running, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCyan, contentColor = BackgroundDark)) { Text(if (failed) tr("Reintentar", "Retry") else tr("Sincronizar", "Sync"), fontWeight = FontWeight.Bold) }
                }
                OutlinedButton(onClick = { editUrl = true }, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, AccentCyan.copy(alpha = 0.4f)), colors = ButtonDefaults.outlinedButtonColors(contentColor = AccentCyan)) {
                    Icon(Icons.Default.Dns, null, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp)); Text(tr("Servidor", "Server"))
                }
            }
            if (sync.conflicts.isNotEmpty()) {
                Spacer(Modifier.height(12.dp))
                Text(tr("Conflictos por resolver (ninguna versión se pierde):", "Conflicts to resolve (no version is lost):"), color = AccentRed, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                sync.conflicts.forEach { g ->
                    Spacer(Modifier.height(6.dp))
                    Text("${kindLabel(g.root.table)}: ${g.label}", color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(reasonLabel(g.reason) + if (!g.complete) tr(" · descargando versiones del servidor, sincroniza de nuevo", " · downloading server versions, sync again") else "", color = TextSecondary, fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { confirmResolve = g to true }, enabled = g.complete, shape = RoundedCornerShape(10.dp)) { Text(tr("Conservar este móvil", "Keep this phone"), fontSize = 12.sp) }
                        OutlinedButton(onClick = { confirmResolve = g to false }, enabled = g.complete, shape = RoundedCornerShape(10.dp)) { Text(tr("Usar el servidor", "Use the server"), fontSize = 12.sp) }
                    }
                }
            }
            sync.message?.let { Spacer(Modifier.height(8.dp)); Text(it, color = AccentCyan, fontSize = 12.sp) }
            if (configured && status.onboarded) {
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = { viewModel.createPairingCode { pairingCode = it } }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, AccentCyan.copy(alpha = 0.4f)), colors = ButtonDefaults.outlinedButtonColors(contentColor = AccentCyan)) {
                    Icon(Icons.Default.Computer, null, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp)); Text(tr("Vincular panel web", "Link web panel"))
                }
            }
        }
    }

    if (editUrl) ServerUrlDialog(
        current = viewModel.serverUrl,
        onSave = { url -> viewModel.updateServerUrl(url).also { if (it == null) editUrl = false } },
        onDismiss = { editUrl = false }
    )

    confirmResolve?.let { (g, keepLocal) ->
        AlertDialog(
            onDismissRequest = { confirmResolve = null }, containerColor = SurfaceDark,
            title = { Text(if (keepLocal) tr("Conservar este móvil", "Keep this phone") else tr("Usar el servidor", "Use the server"), color = AccentWhite, fontWeight = FontWeight.Bold) },
            text = {
                Text(if (keepLocal) tr("La versión de este móvil pasará al servidor y a tus otros dispositivos. La del servidor queda archivada.", "This phone's version will go to the server and your other devices. The server one is archived.")
                else tr("La versión del servidor sustituirá a la de este móvil. La tuya queda archivada y recuperable.", "The server version will replace this phone's. Yours is archived and recoverable."), color = TextSecondary)
            },
            confirmButton = { TextButton(onClick = { sync.resolve(g.root, keepLocal); confirmResolve = null }) { Text(tr("Confirmar", "Confirm"), color = AccentCyan) } },
            dismissButton = { TextButton(onClick = { confirmResolve = null }) { Text(tr("Cancelar", "Cancel"), color = TextSecondary) } }
        )
    }

    // H3: se editó este elemento DESPUÉS de detectarse el conflicto; usar el servidor exige una segunda confirmación expresa
    sync.pendingLocalEditsFor?.let { root ->
        AlertDialog(
            onDismissRequest = { sync.pendingLocalEditsFor = null }, containerColor = SurfaceDark,
            title = { Text(tr("Has editado esto después", "You edited this afterwards"), color = AccentWhite, fontWeight = FontWeight.Bold) },
            text = { Text(tr("Cambiaste este elemento después de que se detectara el conflicto. Si usas la versión del servidor, tu última versión queda archivada y recuperable.", "You changed this item after the conflict was detected. If you use the server version, your latest version is archived and recoverable."), color = TextSecondary) },
            confirmButton = { TextButton(onClick = { sync.resolve(root, keepLocal = false, acknowledgeLocalEdits = true) }) { Text(tr("Usar el servidor", "Use the server"), color = AccentCyan) } },
            dismissButton = { TextButton(onClick = { sync.pendingLocalEditsFor = null }) { Text(tr("Cancelar", "Cancel"), color = TextSecondary) } }
        )
    }

    OnboardingDialog(sync)

    pairingCode?.let { code ->
        AlertDialog(
            onDismissRequest = { pairingCode = null }, containerColor = SurfaceDark,
            title = { Text(tr("Vincular panel web", "Link web panel"), color = AccentWhite, fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    Text(tr("Abre ${viewModel.serverUrl} en el ordenador y escribe este código:", "Open ${viewModel.serverUrl} on your computer and type this code:"), color = TextSecondary)
                    Spacer(Modifier.height(16.dp))
                    Text(code, color = AccentCyan, fontSize = 32.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace, modifier = Modifier.align(Alignment.CenterHorizontally))
                    Spacer(Modifier.height(12.dp))
                    Text(tr("Caduca en 10 minutos y sirve una sola vez. El panel solo puede leer tus datos.", "It expires in 10 minutes and works only once. The panel can only read your data."), color = TextSecondary, fontSize = 12.sp)
                }
            },
            confirmButton = { TextButton(onClick = { pairingCode = null }) { Text(tr("Hecho", "Done"), color = AccentCyan) } },
            dismissButton = { TextButton(onClick = { viewModel.revokePanels { pairingCode = null } }) { Text(tr("Desvincular todos", "Unlink all"), color = AccentRed) } }
        )
    }
}

/** Incorporación inicial: vista previa SOLO de lectura, copia recuperable obligatoria y confirmación expresa. */
@Composable
private fun OnboardingDialog(sync: ImportSyncViewModel) {
    val saver = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri -> uri?.let { sync.saveExternalCopy(it) } }
    when (val ui = sync.onboardUi) {
        ImportSyncViewModel.OnboardUi.Idle -> {}
        is ImportSyncViewModel.OnboardUi.Working -> AlertDialog(
            onDismissRequest = {}, containerColor = SurfaceDark,
            title = { Text(tr("Incorporar este móvil", "Onboard this phone"), color = AccentWhite, fontWeight = FontWeight.Bold) },
            text = { Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(color = AccentCyan, modifier = Modifier.size(24.dp)); Spacer(Modifier.width(12.dp)); Text(ui.text, color = TextSecondary) } },
            confirmButton = {}
        )
        is ImportSyncViewModel.OnboardUi.Review -> {
            val plan = ui.plan
            AlertDialog(
                onDismissRequest = { sync.closeOnboarding() }, containerColor = SurfaceDark,
                title = { Text(tr("Incorporar este móvil", "Onboard this phone"), color = AccentWhite, fontWeight = FontWeight.Bold) },
                text = {
                    Column(Modifier.verticalScroll(rememberScrollState())) {
                        Text(tr("Se ha comparado este móvil con el servidor SIN cambiar nada:", "This phone was compared with the server WITHOUT changing anything:"), color = TextSecondary, fontSize = 13.sp)
                        Spacer(Modifier.height(6.dp))
                        Text(tr("Se subirán (solo están aquí): ${plan.count(OAction.UPLOAD)}", "To upload (only here): ${plan.count(OAction.UPLOAD)}"), color = TextPrimary)
                        Text(tr("Se descargarán (solo están en el servidor): ${plan.count(OAction.DOWNLOAD)}", "To download (only on the server): ${plan.count(OAction.DOWNLOAD)}"), color = TextPrimary)
                        Text(tr("Ya coinciden: ${plan.count(OAction.ADOPT)}", "Already matching: ${plan.count(OAction.ADOPT)}"), color = TextPrimary)
                        Text(tr("Se unifican (mismo contenido, ids distintos): ${plan.count(OAction.HARMONIZE)}", "To be unified (same content, different ids): ${plan.count(OAction.HARMONIZE)}"), color = TextPrimary)
                        Text(tr("En conflicto: ${plan.count(OAction.CONFLICT)} (no se tocan; los resuelves tú después)", "Conflicting: ${plan.count(OAction.CONFLICT)} (untouched; you resolve them later)"), color = if (plan.count(OAction.CONFLICT) > 0) AccentRed else TextPrimary, fontWeight = FontWeight.Bold)
                        plan.warnings.forEach { Spacer(Modifier.height(6.dp)); Text("• $it", color = TextSecondary, fontSize = 12.sp) }
                        Spacer(Modifier.height(10.dp))
                        Text(tr("Antes de unirse, la app crea y verifica una copia en su almacenamiento privado. Además, guarda una copia FUERA del móvil: si desinstalas la app, la privada se pierde.", "Before joining, the app creates and checks a copy in its private storage. Also save a copy OUTSIDE the phone: if you uninstall the app, the private one is lost."), color = TextSecondary, fontSize = 12.sp)
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(onClick = { saver.launch("gymflow-copia-${System.currentTimeMillis()}.json") }, shape = RoundedCornerShape(10.dp)) { Text(tr("Guardar copia fuera del móvil", "Save a copy outside the phone"), fontSize = 12.sp) }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = sync.copySavedOutside, onCheckedChange = { sync.copySavedOutside = it })
                            Text(tr("He guardado una copia fuera del móvil", "I saved a copy outside the phone"), color = TextPrimary, fontSize = 13.sp)
                        }
                    }
                },
                confirmButton = { TextButton(onClick = { sync.confirmOnboarding() }, enabled = sync.copySavedOutside) { Text(tr("Incorporar", "Join"), color = AccentCyan) } },
                dismissButton = { TextButton(onClick = { sync.closeOnboarding() }) { Text(tr("Cancelar", "Cancel"), color = TextSecondary) } }
            )
        }
        is ImportSyncViewModel.OnboardUi.Done -> AlertDialog(
            onDismissRequest = { sync.closeOnboarding() }, containerColor = SurfaceDark,
            title = { Text(tr("Móvil incorporado y verificado", "Phone onboarded and verified"), color = AccentWhite, fontWeight = FontWeight.Bold) },
            text = {
                val r = ui.result
                Column {
                    Text(tr("Pendientes de subir: ${r.uploaded} · Descargados: ${r.downloaded} · Coinciden: ${r.adopted} · Unificados: ${r.harmonizedRemoved} · Conflictos: ${r.conflicts}", "Pending upload: ${r.uploaded} · Downloaded: ${r.downloaded} · Matching: ${r.adopted} · Unified: ${r.harmonizedRemoved} · Conflicts: ${r.conflicts}"), color = TextPrimary)
                    Spacer(Modifier.height(6.dp))
                    Text(tr("Comprobado dentro de la misma operación. A partir de ahora la sincronización es automática.", "Checked within the same operation. From now on sync is automatic."), color = TextSecondary, fontSize = 12.sp)
                }
            },
            confirmButton = { TextButton(onClick = { sync.closeOnboarding() }) { Text(tr("Hecho", "Done"), color = AccentCyan) } }
        )
        is ImportSyncViewModel.OnboardUi.Error -> AlertDialog(
            onDismissRequest = { sync.closeOnboarding() }, containerColor = SurfaceDark,
            title = { Text(tr("No se incorporó este móvil", "This phone was not onboarded"), color = AccentRed, fontWeight = FontWeight.Bold) },
            text = { Text(ui.message + tr("\nNo se ha modificado ningún dato.", "\nNo data was modified."), color = TextPrimary) },
            confirmButton = { TextButton(onClick = { sync.closeOnboarding() }) { Text(tr("Cerrar", "Close"), color = AccentCyan) } }
        )
    }
}

@Composable
private fun ServerUrlDialog(current: String, onSave: (String) -> String?, onDismiss: () -> Unit) {
    var url by remember { mutableStateOf(current.ifBlank { "https://" }) }
    var saveError by remember { mutableStateOf<String?>(null) }
    val check = ServerUrl.validate(if (url == "https://") "" else url, allowInsecureLocal = BuildConfig.DEBUG)
    AlertDialog(
        onDismissRequest = onDismiss, containerColor = SurfaceDark,
        title = { Text(tr("Servidor", "Server"), color = AccentWhite, fontWeight = FontWeight.Bold) },
        text = {
            Column {
                Text(tr("Dirección de tu servidor GymFlow (por ejemplo https://gym.tudominio.com). Déjalo vacío para no sincronizar. Al cambiar de servidor, este móvil deberá incorporarse de nuevo.", "Address of your GymFlow server (for example https://gym.yourdomain.com). Leave it empty to not sync. If you change server, this phone must be onboarded again."), color = TextSecondary, fontSize = 13.sp)
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = url, onValueChange = { url = it.trim(); saveError = null }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    isError = !check.ok || saveError != null,
                    supportingText = { (saveError ?: check.error)?.let { Text(it) } },
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = AccentCyan, focusedTextColor = TextPrimary, unfocusedTextColor = TextPrimary)
                )
            }
        },
        confirmButton = { TextButton(onClick = { saveError = onSave(if (url == "https://") "" else url) }, enabled = check.ok) { Text(tr("Guardar", "Save"), color = AccentCyan) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(tr("Cancelar", "Cancel"), color = TextSecondary) } }
    )
}

private fun statusText(state: SyncState, pending: Int, configured: Boolean, onboarded: Boolean): String {
    if (!configured) return tr("Tus datos solo están en este móvil", "Your data is only on this phone")
    val pendingText = if (pending > 0) tr(" · $pending cambios pendientes", " · $pending pending changes") else ""
    val time = { at: Long -> DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(at)) }
    if (!onboarded) return tr("Pendiente de incorporar$pendingText", "Onboarding pending$pendingText")
    return when (state) {
        SyncState.Idle -> tr("Pendiente de sincronizar$pendingText", "Sync pending$pendingText")
        SyncState.Running -> tr("Sincronizando…", "Syncing…")
        SyncState.NeedsOnboarding -> tr("Pendiente de incorporar$pendingText", "Onboarding pending$pendingText")
        is SyncState.Done -> tr("Sincronizado a las ${time(state.at)}$pendingText", "Synced at ${time(state.at)}$pendingText") + (if (state.oversized > 0) tr(" · ${state.oversized} elemento(s) demasiado grandes no se sincronizaron", " · ${state.oversized} item(s) too large were not synced") else "")
        is SyncState.Failed -> tr("Error a las ${time(state.at)}: ${state.message}", "Error at ${time(state.at)}: ${state.message}")
    }
}

private fun errorLabel(kind: String) = when (kind) {
    "NETWORK" -> tr("sin conexión", "offline"); "SERVER" -> tr("servidor", "server"); "AUTH" -> tr("sesión", "session"); "IDENTITY" -> tr("cuenta", "account"); "REJECTED" -> tr("datos rechazados", "data rejected"); else -> kind
}

private fun kindLabel(table: String) = when (table) {
    "workouts" -> tr("Entrenamiento", "Workout"); "routines" -> tr("Rutina", "Routine"); "exercises" -> tr("Ejercicio", "Exercise"); "body_measurements" -> tr("Medida", "Measurement"); "schedules" -> tr("Programación", "Schedule"); "achievements" -> tr("Logro", "Achievement"); else -> table
}

private fun reasonLabel(r: ConflictReason) = when (r) {
    ConflictReason.BOTH_CHANGED -> tr("Cambiado en este móvil y en otro", "Changed on this phone and on another")
    ConflictReason.DELETED_REMOTELY -> tr("Borrado en otro dispositivo, pero lo editaste aquí", "Deleted on another device, but you edited it here")
    ConflictReason.DELETED_LOCALLY -> tr("Borrado aquí, pero existe en el servidor", "Deleted here, but it exists on the server")
    ConflictReason.FIRST_SYNC -> tr("Distinto en este móvil y en el servidor", "Different on this phone and on the server")
}
