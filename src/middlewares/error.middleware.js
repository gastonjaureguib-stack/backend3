
import AppError from "../utils/AppError.js";
import errorDictionary from "../utils/errorDictionary.js";
import logger from "../config/logger.config.js";
import multer from "multer";

const parserErrors = new Map([
  ["entity.parse.failed", "INVALID_JSON"],
  ["entity.too.large", "PAYLOAD_TOO_LARGE"],
  ["charset.unsupported", "UNSUPPORTED_MEDIA_TYPE"],
  ["encoding.unsupported", "UNSUPPORTED_MEDIA_TYPE"],
  ["request.aborted", "INVALID_JSON"],
  ["request.size.invalid", "INVALID_JSON"],
]);

const errorHandler = (error, req, res, next) => {
  const parserCode = parserErrors.get(error.type);
  if (parserCode) error = new AppError(parserCode);

  if (error instanceof multer.MulterError) {
    const code = error.code === "LIMIT_FILE_SIZE"
      ? "FILE_TOO_LARGE"
      : ["LIMIT_UNEXPECTED_FILE", "LIMIT_FILE_COUNT"].includes(error.code)
        ? "UNEXPECTED_FILE"
        : "INVALID_UPLOAD";
    error = new AppError(code);
  }

  if (res.headersSent) {
    return next(error);
  }

  const isAppError = error instanceof AppError;

  const internalError = errorDictionary.INTERNAL_SERVER_ERROR;

  const statusCode = isAppError
    ? error.statusCode
    : internalError.statusCode;

  const code = isAppError
    ? error.code
    : internalError.code;

  const message = statusCode >= 500
    ? internalError.message
    : error.message;

  const errorContext = {
    method: req.method,
    route: req.route?.path,
    requestId: req.requestId,
    statusCode,
    code,
  };

  if (isAppError && statusCode < 500 && statusCode !== 429) {
    logger.warning(
      code,
      errorContext
    );
  } else if (statusCode >= 500) {
    logger.error(
      code,
      {
        ...errorContext,
        errorName: error.name,
        causeName: error.cause?.name,
      }
    );
  }

  return res.status(statusCode).json({
    status: "error",
    code,
    message,
  });
};

export default errorHandler;
