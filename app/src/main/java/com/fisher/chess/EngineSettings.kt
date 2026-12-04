package com.fisher.chess

data class EngineSettings(val threads: Int, val hash: Int, val maxThreads: Int, val maxHash: Int) {
    companion object {
        @JvmStatic fun resolve(cpu: Int, memoryBytes: Long, threads: Int, hash: Int): EngineSettings {
            val maxThreads = cpu.coerceIn(1, 8)
            val maxHash = (memoryBytes / (16L * 1024 * 1024)).coerceIn(16, 512).toInt()
            val defaultHash = if (memoryBytes >= 6L * 1024 * 1024 * 1024) 128 else 64
            return EngineSettings(
                (if (threads > 0) threads else 4).coerceIn(1, maxThreads),
                (if (hash > 0) hash else defaultHash).coerceIn(16, maxHash), maxThreads, maxHash
            )
        }
    }
}
