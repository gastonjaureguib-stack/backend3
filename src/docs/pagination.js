import errorDictionary from "../utils/errorDictionary.js";

export const paginationParameters = [
  { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
  { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
];

export const paginatedResponse = (items) => ({
  content: {
    "application/json": {
      schema: {
        type: "object",
        required: ["status", "payload", "pagination"],
        properties: {
          status: { type: "string", enum: ["success"] },
          payload: { type: "array", items },
          pagination: {
            type: "object",
            required: ["page", "limit", "total", "totalPages"],
            properties: {
              page: { type: "integer", minimum: 1 },
              limit: { type: "integer", minimum: 1, maximum: 100 },
              total: { type: "integer", minimum: 0 },
              totalPages: { type: "integer", minimum: 0 },
            },
          },
        },
      },
    },
  },
});

export const invalidListQuery = {
  description: "Parámetros de consulta inválidos. El mensaje identifica los campos rechazados.",
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/Error" },
      example: {
        status: "error",
        code: errorDictionary.VALIDATION_ERROR.code,
        message: "Parámetros de consulta inválidos: limit",
      },
    },
  },
};
