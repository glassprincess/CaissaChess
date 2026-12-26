package com.fisher.chess

import android.content.Context
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object ReviewStore {
    private lateinit var directory: File
    @Volatile var liveId: String? = null
        private set
    @Volatile var listener: (() -> Unit)? = null

    @Synchronized fun initialize(context: Context) {
        if (::directory.isInitialized) return
        directory = File(context.filesDir, "engine-review").apply { mkdirs() }
        val state = state()
        if (state.optString("status") == "running") finish(false, "Analysis interrupted by Android")
    }

    @Synchronized fun prepare(request: JSONObject) {
        check(liveId == null) { "Another analysis is running" }
        val queries = request.getJSONArray("queries")
        require(request.getString("id").isNotBlank()) { "Missing batch id" }
        require(queries.length() in 1..4096) { "Invalid query count" }
        for (i in 0 until queries.length()) {
            val fen = queries.getJSONObject(i).getString("fen")
            require(fen.length <= 256 && !fen.contains('\n') && !fen.contains('\r')) { "Invalid position" }
        }
        directory.listFiles()?.forEach { it.delete() }
        write("request.json", request)
        write("state.json", JSONObject().put("id", request.getString("id"))
            .put("status", "running").put("completed", 0).put("total", queries.length()))
        liveId = request.getString("id")
    }

    @Synchronized fun request(): JSONObject = read("request.json") ?: error("Missing batch request")
    @Synchronized fun state(): JSONObject {
        val state = read("state.json") ?: JSONObject().put("status", "idle")
        val completed = state.optInt("completed")
        if (completed > 0) {
            state.put("index", completed - 1)
            read("result-${completed - 1}.json")?.let { state.put("result", it) }
        }
        return state
    }
    @Synchronized fun result(): JSONObject? = read("final.json")

    @Synchronized fun append(id: String, index: Int, result: JSONObject) {
        val state = read("state.json") ?: error("Missing review state")
        check(liveId == id && state.optString("id") == id) { "Batch is no longer active" }
        check(index == state.optInt("completed")) { "Query completed out of order" }
        write("result-$index.json", result)
        state.put("completed", index + 1)
        write("state.json", state)
        listener?.invoke()
    }

    @Synchronized fun finish(ok: Boolean, error: String? = null, expectedId: String? = null) {
        val state = state()
        if (expectedId != null && state.optString("id") != expectedId) return
        if (state.optString("status") != "running") return
        val results = JSONArray()
        // A result can commit just before Android kills us, before its progress marker commits.
        for (i in 0 until state.optInt("total")) {
            val item = read("result-$i.json") ?: break
            results.put(item)
        }
        val success = ok && results.length() == state.optInt("total")
        val result = JSONObject().put("id", state.optString("id")).put("ok", success).put("results", results)
        if (error != null) result.put("error", error)
        else if (!success) result.put("error", "Missing saved analysis results")
        write("final.json", result)
        write("state.json", state.removeResult().put("completed", results.length())
            .put("status", if (success) "complete" else "failed"))
        liveId = null
        listener?.invoke()
    }

    @Synchronized fun acknowledge(id: String) {
        if (liveId == null && state().optString("id") == id) directory.listFiles()?.forEach { it.delete() }
    }

    private fun read(name: String): JSONObject? = try {
        JSONObject(AtomicFile(File(directory, name)).openRead().bufferedReader().use { it.readText() })
    } catch (_: Exception) { null }

    private fun JSONObject.removeResult(): JSONObject { remove("result"); remove("index"); return this }

    private fun write(name: String, data: JSONObject) {
        val file = AtomicFile(File(directory, name))
        val stream = file.startWrite()
        try {
            stream.write(data.toString().toByteArray(Charsets.UTF_8))
            file.finishWrite(stream)
        } catch (e: Exception) {
            file.failWrite(stream)
            throw e
        }
    }
}
