
import AppError from "../utils/AppError.js";

const validate = (schema) => {
  return (req, res, next) => {
    if ((req.headers["transfer-encoding"] || Number(req.headers["content-length"]) > 0) &&
        !req.is("application/json")) {
      return next(new AppError("UNSUPPORTED_MEDIA_TYPE"));
    }

    const result = schema.safeParse(req.body);

    if (!result.success) {
      const message = result.error.issues
        .map((issue) => issue.message)
        .join(", ");

      return next(
        new AppError("VALIDATION_ERROR", message)
      );
    }

    req.body = result.data;

    next();
  };
};

export default validate;
