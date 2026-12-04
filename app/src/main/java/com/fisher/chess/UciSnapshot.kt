package com.fisher.chess

class UciSnapshot(private val requested: Int) {
    private val depths = sortedMapOf<Int, MutableMap<Int, StockfishProcess.Line>>()
    private var complete = emptyList<StockfishProcess.Line>()
    fun add(line: StockfishProcess.Line) {
        val atDepth = depths.getOrPut(line.depth) { sortedMapOf() }
        atDepth[line.multipv] = line
        if ((1..requested).all { atDepth.containsKey(it) } &&
            (complete.isEmpty() || line.depth >= complete.first().depth)) {
            complete = atDepth.values.toList()
        }
        while (depths.size > 4) depths.remove(depths.firstKey())
    }
    fun lines(): List<StockfishProcess.Line> = complete.ifEmpty {
        // A terminal position can have fewer legal moves than requested MultiPV.
        depths.values.maxWithOrNull(compareBy<MutableMap<Int, StockfishProcess.Line>> { it.size }
            .thenBy { it.values.firstOrNull()?.depth ?: 0 })?.values?.toList() ?: emptyList()
    }
}
