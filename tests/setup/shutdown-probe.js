import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import mongoose from "mongoose";
import productRepository from "../../src/repositories/product.repository.js";
import "../../src/server.js";

const url = "http://127.0.0.1:" + process.env.PORT;
for (let attempt = 0; ; attempt++) {
  const ready = await fetch(url + "/health").catch(() => null);
  if (ready?.ok) break;
  if (attempt >= 30) throw new Error("Servidor de pruebas sin readiness");
  await delay(100);
}

let markProbe;
let markList;
let releaseList;
const probeStarted = new Promise((resolve) => { markProbe = resolve; });
const listStarted = new Promise((resolve) => { markList = resolve; });
const listRelease = new Promise((resolve) => { releaseList = resolve; });

mongoose.connection.db.command = (_query, { signal }) => {
  markProbe();
  return new Promise((resolve, reject) => signal.addEventListener("abort", () => {
    reject(signal.reason);
  }, { once: true }));
};

productRepository.getAll = async () => {
  markList();
  await listRelease;
  return { payload: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } };
};

const health = fetch(url + "/health");
const list = fetch(url + "/api/products");
await Promise.all([probeStarted, listStarted]);
const signal = process.argv[2];
if (process.platform === "win32") process.emit(signal);
else process.kill(process.pid, signal);

assert.equal((await health).status, 503);
assert.equal(mongoose.connection.readyState, 1);
releaseList();
assert.equal((await list).status, 200);
console.log("DRAIN_OK " + signal);
