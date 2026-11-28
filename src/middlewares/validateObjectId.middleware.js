
import mongoose from "mongoose";
import AppError from "../utils/AppError.js";

const validateObjectId = (paramName = "id") => {
  return (req, res, next) => {
    const value = req.params[paramName];

    if (!mongoose.isObjectIdOrHexString(value)) {
      return next(
        new AppError("INVALID_OBJECT_ID")
      );
    }

    req.params[paramName] = value.toLowerCase();
    next();
  };
};

export default validateObjectId;
