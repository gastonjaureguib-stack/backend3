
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

export default swaggerConfig;
