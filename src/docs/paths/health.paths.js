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
      tags: ["Health"],
      summary: "Consultar disponibilidad de la API",
      operationId: "getHealth",
      responses: {
        200: healthResponse("MongoDB tiene un primario escribible.", "ok"),
        503: healthResponse("MongoDB no disponible.", "unavailable"),
      },
    },
  },
};
