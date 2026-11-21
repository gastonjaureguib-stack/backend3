import mongoose from "mongoose";
import { USER_ROLES } from "../constants/index.js";
import fileMetadataSchema from "./fileMetadata.schema.js";

const userSchema = new mongoose.Schema(
  {
    documents: {
      type: [fileMetadataSchema],
      default: [],
      validate: (documents) => documents.every((file) => Boolean(file.documentType)),
    },
    firstName: {
      type: String,
      required: true,
      trim: true,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.USER,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ createdAt: -1, _id: -1 });
userSchema.index({ role: 1, createdAt: -1, _id: -1 });

const User = mongoose.model("User", userSchema);

export default User;
