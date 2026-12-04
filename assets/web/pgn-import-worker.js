"use strict";
importScripts("chess.js", "pgn.js", "pgn-import.js");
const importer = PgnImport.create({Worker:null});
self.onmessage = function (event) {
  const message = event.data;
  const task = message.type === "inspect" ? importer.inspect(message.value) : message.type === "parse" ? importer.parse(message.value) : Promise.reject(new Error("Unknown PGN import request"));
  task.then(function (result) { self.postMessage({id:message.id,result:result}); }, function (error) { self.postMessage({id:message.id,error:error.message || String(error)}); });
};
