package com.gymflow

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.FileUpload
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.gymflow.synccore.Identity
import com.gymflow.synccore.ItemStatus
import com.gymflow.synccore.Kind

/** Perfil → Importar datos: copia JSON de GymFlow → vista previa (nuevos, existentes, conflictos, inválidos) → confirmación → resultado verificado. */
@Composable
fun ImportDataSection() {
    val vm: ImportSyncViewModel = viewModel()
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> uri?.let { vm.pickImportFile(it) } }

    Text(tr("IMPORTAR DATOS", "IMPORT DATA"), color = TextSecondary, fontWeight = FontWeight.Black, fontSize = 12.sp, letterSpacing = 1.sp)
    Spacer(Modifier.height(12.dp))
    Card(colors = CardDefaults.cardColors(containerColor = SurfaceDark), shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text(tr("Recupera una copia JSON exportada por GymFlow (por ejemplo, de otro móvil). Nunca se sobrescribe nada: ", "Restore a JSON copy exported by GymFlow (for example, from another phone). Nothing is ever overwritten: ") +
                tr("primero verás qué es nuevo, qué ya existe y qué entra en conflicto.", "first you'll see what is new, what already exists and what conflicts."), color = TextSecondary, fontSize = 13.sp)
            Spacer(Modifier.height(12.dp))
            OutlinedButton(
                onClick = { picker.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) },
                modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, AccentCyan.copy(alpha = 0.4f)),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = AccentCyan)
            ) {
                Icon(Icons.Default.FileUpload, null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(tr("Importar copia JSON", "Import JSON copy"))
            }
        }
    }

    when (val ui = vm.importUi) {
        ImportSyncViewModel.ImportUi.Idle -> {}
        is ImportSyncViewModel.ImportUi.Working -> AlertDialog(
            onDismissRequest = {}, containerColor = SurfaceDark,
            title = { Text(tr("Importar datos", "Import data"), color = AccentWhite, fontWeight = FontWeight.Bold) },
            text = { Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(color = AccentCyan, modifier = Modifier.size(24.dp)); Spacer(Modifier.width(12.dp)); Text(ui.text, color = TextSecondary) } },
            confirmButton = {}
        )
        is ImportSyncViewModel.ImportUi.Preview -> {
            val plan = ui.plan
            val choices = vm.importChoices
            AlertDialog(
                onDismissRequest = { vm.closeImport() }, containerColor = SurfaceDark,
                title = { Text(tr("Vista previa de la importación", "Import preview"), color = AccentWhite, fontWeight = FontWeight.Bold) },
                text = {
                    Column(Modifier.verticalScroll(rememberScrollState())) {
                        Text(tr("Registros detectados: ${plan.items.size + plan.invalidCount}", "Records detected: ${plan.items.size + plan.invalidCount}"), color = TextPrimary)
                        Text(tr("Nuevos: ${plan.newCount}", "New: ${plan.newCount}"), color = AccentCyan, fontWeight = FontWeight.Bold)
                        Text(tr("Ya existentes (idénticos, se omiten): ${plan.identicalCount}", "Already there (identical, skipped): ${plan.identicalCount}"), color = TextPrimary)
                        Text(tr("En conflicto: ${plan.conflictCount}", "Conflicting: ${plan.conflictCount}"), color = if (plan.conflictCount > 0) AccentRed else TextPrimary, fontWeight = FontWeight.Bold)
                        Text(tr("Inválidos (no se importan): ${plan.invalidCount}", "Invalid (not imported): ${plan.invalidCount}"), color = if (plan.invalidCount > 0) AccentRed else TextPrimary)
                        if (plan.identity == Identity.MISMATCH) {
                            Spacer(Modifier.height(8.dp))
                            Text(tr("Este archivo pertenece a OTRA cuenta.", "This file belongs to ANOTHER account."), color = AccentRed, fontWeight = FontWeight.Bold)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(checked = choices.allowForeignAccount, onCheckedChange = { vm.setAllowForeign(it) })
                                Text(tr("Importarlo igualmente como mío", "Import it as mine anyway"), color = TextPrimary, fontSize = 13.sp)
                            }
                        }
                        plan.warnings.forEach { Spacer(Modifier.height(6.dp)); Text("• $it", color = TextSecondary, fontSize = 12.sp) }
                        val problems = plan.items.filter { it.status == ItemStatus.CONFLICT || it.status == ItemStatus.DELETED_LOCALLY }
                        if (problems.isNotEmpty()) {
                            Spacer(Modifier.height(10.dp))
                            Text(tr("Conflictos (por defecto se conserva lo tuyo y no se importa):", "Conflicts (by default yours is kept and nothing is imported):"), color = TextSecondary, fontSize = 12.sp)
                            problems.take(30).forEach { item ->
                                Spacer(Modifier.height(4.dp))
                                Text("${kindName(item.kind)}: ${item.label}", color = TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                                Text(if (item.status == ItemStatus.DELETED_LOCALLY) tr("Lo borraste en este móvil", "You deleted it on this phone") else tr("Difiere en: ${item.diffs.take(4).joinToString(", ")}", "Differs in: ${item.diffs.take(4).joinToString(", ")}"), color = TextSecondary, fontSize = 12.sp)
                                if (item.kind != Kind.ACHIEVEMENT) Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(checked = item.rootKey in choices.importAsCopy, onCheckedChange = { vm.toggleCopy(item.rootKey) })
                                    Text(tr("Importar también como copia", "Also import as a copy"), color = TextPrimary, fontSize = 12.sp)
                                }
                            }
                            if (problems.size > 30) Text(tr("… y ${problems.size - 30} más", "… and ${problems.size - 30} more"), color = TextSecondary, fontSize = 12.sp)
                        }
                    }
                },
                confirmButton = {
                    TextButton(onClick = { vm.confirmImport() }, enabled = plan.canApply(choices)) { Text(tr("Importar", "Import"), color = AccentCyan) }
                },
                dismissButton = { TextButton(onClick = { vm.closeImport() }) { Text(tr("Cancelar", "Cancel"), color = TextSecondary) } }
            )
        }
        is ImportSyncViewModel.ImportUi.Done -> AlertDialog(
            onDismissRequest = { vm.closeImport() }, containerColor = SurfaceDark,
            title = { Text(tr("Importación verificada", "Import verified"), color = AccentWhite, fontWeight = FontWeight.Bold) },
            text = {
                val r = ui.result
                Column {
                    Text(tr("Registros nuevos: ${r.insertedAggregates} (${r.insertedRows} filas)", "New records: ${r.insertedAggregates} (${r.insertedRows} rows)"), color = TextPrimary)
                    Text(tr("Copias de conflictos: ${r.copies}", "Conflict copies: ${r.copies}"), color = TextPrimary)
                    Text(tr("Omitidos por ser idénticos: ${r.skippedIdentical}", "Skipped as identical: ${r.skippedIdentical}"), color = TextPrimary)
                    Text(tr("Conflictos sin importar: ${r.skippedConflicts}", "Conflicts not imported: ${r.skippedConflicts}"), color = TextPrimary)
                    Spacer(Modifier.height(8.dp))
                    Text(tr("Comprobado dentro de la misma operación: todo lo escrito existe, coincide y tiene sus relaciones; nada de lo anterior cambió.", "Checked within the same operation: everything written exists, matches and keeps its relations; nothing previous changed."), color = TextSecondary, fontSize = 12.sp)
                }
            },
            confirmButton = { TextButton(onClick = { vm.closeImport() }) { Text(tr("Hecho", "Done"), color = AccentCyan) } }
        )
        is ImportSyncViewModel.ImportUi.Error -> AlertDialog(
            onDismissRequest = { vm.closeImport() }, containerColor = SurfaceDark,
            title = { Text(tr("No se importó nada", "Nothing was imported"), color = AccentRed, fontWeight = FontWeight.Bold) },
            text = { Text(ui.message, color = TextPrimary) },
            confirmButton = { TextButton(onClick = { vm.closeImport() }) { Text(tr("Cerrar", "Close"), color = AccentCyan) } }
        )
    }
}

internal fun kindName(k: Kind) = when (k) {
    Kind.WORKOUT -> tr("Entrenamiento", "Workout")
    Kind.ROUTINE -> tr("Rutina", "Routine")
    Kind.MEASUREMENT -> tr("Medida", "Measurement")
    Kind.CUSTOM_EXERCISE -> tr("Ejercicio", "Exercise")
    Kind.ACHIEVEMENT -> tr("Logro", "Achievement")
}

/** Datos antiguos de Firestore (H6): nunca se leen solos; solo si el usuario lo pide y confirma. */
@Composable
fun LegacyFirestoreImportCard(viewModel: GymFlowViewModel) {
    var confirm by remember { mutableStateOf(false) }
    val message = viewModel.legacyImportState
    if (!viewModel.legacyImportOffered() && message == null) return
    Spacer(Modifier.height(16.dp))
    Card(colors = CardDefaults.cardColors(containerColor = SurfaceDark), shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text(tr("Datos de la versión anterior (nube antigua)", "Data from the previous version (old cloud)"), color = AccentWhite, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Text(tr("Si usabas GymFlow con la nube antigua, puedes traer esos datos a este móvil. Solo ocurre si lo pides aquí. ", "If you used GymFlow with the old cloud, you can bring that data to this phone. It only happens if you ask here. ") +
                tr("No se sobrescribe nada de lo que ya tengas.", "Nothing you already have is overwritten."), color = TextSecondary, fontSize = 13.sp)
            if (message != null) { Spacer(Modifier.height(8.dp)); Text(message, color = AccentCyan, fontSize = 13.sp) }
            Spacer(Modifier.height(12.dp))
            OutlinedButton(onClick = { confirm = true }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = AccentCyan)) { Text(tr("Importar datos antiguos", "Import old data")) }
        }
    }
    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false }, containerColor = SurfaceDark,
        title = { Text(tr("¿Importar datos antiguos?", "Import old data?"), color = AccentWhite, fontWeight = FontWeight.Bold) },
        text = { Text(tr("Se leerán tus datos antiguos de la nube de tu cuenta actual y se añadirán a este móvil sin sobrescribir nada.", "Your old cloud data from your current account will be read and added to this phone without overwriting anything."), color = TextSecondary) },
        confirmButton = { TextButton(onClick = { confirm = false; viewModel.importLegacyFirestore() }) { Text(tr("Importar", "Import"), color = AccentCyan) } },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text(tr("Cancelar", "Cancel"), color = TextSecondary) } }
    )
}
