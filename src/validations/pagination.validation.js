import { z } from "zod";
import AppError from "../utils/AppError.js";

const positiveInteger = z.string().regex(/^\d+$/).transform(Number)
  .pipe(z.number().int().positive());

export const paginationSchema = z.object({
  page: positiveInteger.default(1),
  limit: positiveInteger.pipe(z.number().max(100)).default(20),
}).strict();

export const parseListQuery = (schema, query = {}) => {
  const result = schema.safeParse(query);

  if (!result.success) {
    const fields = [...new Set(result.error.issues.map(({ path }) => path.join(".")))];
    throw new AppError("VALIDATION_ERROR", `Parámetros de consulta inválidos: ${fields.join(", ")}`);
  }

  const { page, limit, ...filters } = result.data;
  if (!Number.isSafeInteger((page - 1) * limit)) {
    throw new AppError("VALIDATION_ERROR", "El desplazamiento de la página excede el rango permitido");
  }

  return { page, limit, filters };
};
