
import errorDictionary from "../utils/errorDictionary.js";
import config from "./env.config.js";

import schemas from "../docs/schemas.js";

import userPaths from "../docs/paths/user.paths.js";
import productPaths from "../docs/paths/product.paths.js";
import orderPaths from "../docs/paths/order.paths.js";
import deliveryPaths from "../docs/paths/delivery.paths.js";
import mockPaths from "../docs/paths/mock.paths.js";
import loggerPaths from "../docs/paths/logger.paths.js";
import healthPaths from "../docs/paths/health.paths.js";

const internalEndpointsEnabled = config.nodeEnv !== "production";

const swaggerConfig = {
  openapi: "3.0.3",

  info: {
    title: "ShipNow API",
    version: "1.0.0",

    description: `
      API REST de ShipNow, una plataforma de gestión logística.

      Permite administrar usuarios, repartidores, productos,
      inventarios, pedidos y entregas.

      Incluye operaciones de gestión, control de stock,
      seguimiento de estados y consulta de disponibilidad.

      Tecnologías principales:
      - Node.js
      - Express 5
      - MongoDB
      - Mongoose
      - Zod
      - Winston
    `,

    contact: {
      name: "Gastón Jaureguiberry",
    },
  },

  servers: [
    {
      url: "/",
    },
  ],

  tags: [
    { name: "Health", description: "Disponibilidad de la API y MongoDB" },
    {
      name: "Users",
      description: "Gestión de usuarios y repartidores",
    },
    {
      name: "Products",
      description: "Gestión de productos e inventario",
    },
    {
      name: "Orders",
      description: "Creación y administración de pedidos",
    },
    {
      name: "Deliveries",
      description: "Gestión y seguimiento de entregas",
    },
    ...(internalEndpointsEnabled ? [
      {
        name: "Mocks",
        description: "Generación y persistencia de datos simulados",
      },
      {
        name: "Logger",
        description: "Herramientas de diagnóstico y logging",
      },
    ] : []),
  ],

  paths: {
    ...userPaths,
    ...productPaths,
    ...orderPaths,
    ...deliveryPaths,
    ...healthPaths,
    ...(internalEndpointsEnabled ? { ...mockPaths, ...loggerPaths } : {}),
  },

  components: {
    schemas,

    responses: {},

    parameters: {},
  },
};

for (const [path, item] of Object.entries(swaggerConfig.paths)) {
  for (const operation of Object.values(item)) {
    if (!operation.responses) continue;
    const codes = path.startsWith("/api/")
      ? ["RATE_LIMIT_EXCEEDED", "INVALID_JSON", "PAYLOAD_TOO_LARGE", "UNSUPPORTED_MEDIA_TYPE"]
      : [];
    if (path.startsWith("/api/mocks/") || path === "/api/logger/test") {
      codes.push("ROUTE_NOT_FOUND");
    }
    if (operation.operationId === "createOrder" ||
        ["/api/products", "/api/products/{id}"].includes(path) && operation.requestBody) {
      codes.push("MONEY_OUT_OF_RANGE");
    }
    if (["updateOrder", "adjustProductStock"].includes(operation.operationId)) {
      codes.push("STOCK_LIMIT_EXCEEDED");
    }
    for (const code of codes) {
      const { statusCode, message } = errorDictionary[code];
      const response = operation.responses[statusCode] ??= { description: message };
      if (code === "ROUTE_NOT_FOUND") {
        response.description = "Endpoint interno accesible solo desde loopback en desarrollo o test.";
      }
      if (statusCode === 429) {
        response.description = "Límite de peticiones alcanzado en desarrollo o producción.";
        response.headers = { "Retry-After": {
          description: "Segundos hasta la apertura de la próxima ventana.",
          schema: { type: "integer", minimum: 1, maximum: 60 },
        } };
      }
      response.content ??= {};
      const json = response.content["application/json"] ??= {
        schema: { $ref: "#/components/schemas/Error" },
      };
      if (json.example) {
        json.examples = { [json.example.code]: { value: json.example } };
        delete json.example;
      }
      json.examples ??= {};
      json.examples[code] = { value: { status: "error", code, message } };
    }
    for (const response of Object.values(operation.responses)) {
      const json = response.content?.["application/json"];
      const examples = [json?.example, ...Object.values(json?.examples ?? {}).map(({ value }) => value)];
      if (examples.some((example) => example?.code === "VALIDATION_ERROR")) {
        response.description += " El mensaje de validación puede variar según los datos enviados.";
      }
    }
  }
}

export default swaggerConfig;
