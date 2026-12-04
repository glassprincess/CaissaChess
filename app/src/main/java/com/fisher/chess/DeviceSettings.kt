package com.fisher.chess

import android.app.ActivityManager
import android.content.Context

internal fun deviceSettings(context: Context, threads: Int = 0, hash: Int = 0): EngineSettings {
    val memory = ActivityManager.MemoryInfo()
    (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(memory)
    // Two engine processes share the memory budget; cap each hash using total RAM.
    var total = minOf(memory.totalMem, memory.availMem * 4)
    if (!android.os.Process.is64Bit()) total = minOf(total, 2L * 1024 * 1024 * 1024)
    if (memory.lowMemory) total = minOf(total, 512L * 1024 * 1024)
    return EngineSettings.resolve(Runtime.getRuntime().availableProcessors(), total, threads, hash)
}
