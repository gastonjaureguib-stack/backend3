const healthResponse = (description, status) => ({
  description,
  content: {
    "application/json": {
      schema: {
        type: "object",
        required: ["status", "environment", "uptime", "timestamp"],
        properties: {
          status: { type: "string", enum: [status] },
          environment: { type: "string", enum: ["development", "test", "production"] },
          uptime: { type: "number", minimum: 0, description: "Segundos desde el inicio del proceso." },
          timestamp: { type: "string", format: "date-time" },
        },
      },
    },
  },
});

export default {
  "/health": {
    get: {
      summary: "Consultar disponibilidad de la API",
      operationId: "getHealth",
      responses: {
        200: healthResponse("MongoDB conectado.", "ok"),
        503: healthResponse("MongoDB no disponible.", "unavailable"),
      },
    },
  },
};
