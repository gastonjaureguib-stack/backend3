import { paginationSchema } from "./pagination.validation.js";
import { z } from "zod";
import { ORDER_PRIORITY, ORDER_STATUS, MAX_ORDER_LINES } from "../constants/index.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "El ID proporcionado no es válido")
  .transform((value) => value.toLowerCase());

const orderItemSchema = z
  .object({
    product: objectIdSchema,

    quantity: z
      .number()
      .int("La cantidad debe ser un número entero")
      .positive("La cantidad debe ser mayor a cero"),
  })
  .strict();

export const createOrderSchema = z
  .object({
    user: objectIdSchema,

    products: z
      .array(orderItemSchema)
      .min(1, "El pedido debe contener al menos un producto")
      .max(MAX_ORDER_LINES, "El pedido admite hasta 50 líneas")
      .superRefine((products, ctx) => {
        const productIds = new Set();

        products.forEach((item, index) => {
          if (productIds.has(item.product)) {
            ctx.addIssue({
              code: "custom",
              path: [index, "product"],
              message: "No se permiten productos duplicados en el pedido",
            });
          }

          productIds.add(item.product);
        });
      }),

    priority: z
      .enum(Object.values(ORDER_PRIORITY))
      .default(ORDER_PRIORITY.MEDIUM),
  })
  .strict();

export const updateOrderSchema = z
  .object({
    status: z.enum(Object.values(ORDER_STATUS)).optional(),

    priority: z.enum(Object.values(ORDER_PRIORITY)).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debes enviar al menos un campo para actualizar",
  });

export const orderListSchema = paginationSchema.extend({
  status: z.enum(Object.values(ORDER_STATUS)).optional(),
});
