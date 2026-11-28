import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import config from "../config/env.config.js";
import { USER_ROLES } from "../constants/index.js";
import User from "../models/user.model.js";

if (!process.argv.includes("--demo")) throw new Error("Confirmá el uso de una base de demostración con --demo");

const email = "shipnow-driver@example.invalid";
try {
  await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 });
  await User.init();
  let driver = await User.findOne({ email }).select("_id role").lean();
  if (!driver) {
    const password = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
    try {
      driver = await User.create({ email, password, firstName: "Repartidor", lastName: "Demo", role: USER_ROLES.DRIVER });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.email) throw error;
      driver = await User.findOne({ email }).select("_id role").lean();
    }
  }
  if (driver?.role !== USER_ROLES.DRIVER) {
    throw new Error("El correo de demostración ya existe con otro rol");
  }
  console.log(JSON.stringify({ driverId: driver._id }));
} finally {
  await mongoose.disconnect();
}
