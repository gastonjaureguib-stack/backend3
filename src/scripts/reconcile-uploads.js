import { opendir, lstat } from "node:fs/promises";
import { join } from "node:path";
import mongoose from "mongoose";
import config from "../config/env.config.js";
import { uploadRoot } from "../config/multer.config.js";
import User from "../models/user.model.js";
import Delivery from "../models/delivery.model.js";
import { resolveUploadPath } from "../utils/file.utils.js";

const stores = [
  [User, "documents", "users/documents"],
  [Delivery, "receipts", "deliveries/receipts"],
];
const cutoff = Date.now() - 24 * 60 * 60 * 1000;

function report(status, path) {
  console.log(JSON.stringify({ status, path }));
}

async function check(model, field, directory) {
  const referenced = new Set();
  for await (const entity of model.find({ [field + ".0"]: { $exists: true } }).select(field).lean().cursor()) {
    for (const file of entity[field]) {
      try {
        referenced.add(file.path);
        if (!(await lstat(resolveUploadPath(file.path))).isFile()) {
          report("invalid_reference", file.path);
        }
      } catch (error) {
        if (error.code === "ENOENT") report("missing_file", file.path);
        else if (error.code === "FILE_STORAGE_ERROR") report("invalid_reference", file.path);
        else throw error;
      }
    }
  }

  let files;
  try {
    files = await opendir(join(uploadRoot, directory));
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }

  for await (const entry of files) {
    if (!entry.isFile()) continue;
    const path = directory + "/" + entry.name;
    if (referenced.has(path)) continue;
    const metadata = await lstat(resolveUploadPath(path)).catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (metadata?.mtimeMs < cutoff && !(await model.exists({ [field + ".path"]: path }))) {
      report("candidate_for_review", path);
    }
  }
}

try {
  await mongoose.connect(config.mongodbUri, {
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000,
  });
  for (const store of stores) await check(...store);
} catch (error) {
  console.error("No se pudo completar la reconciliación:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
