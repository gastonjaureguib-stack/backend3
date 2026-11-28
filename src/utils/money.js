import { MAX_MONEY } from "../constants/index.js";
import AppError from "./AppError.js";

export const MAX_CENTS = BigInt(MAX_MONEY) * 100n;

export function toCents(value) {
  if (!Number.isFinite(value) || value < 0 || value > MAX_MONEY) {
    throw new AppError("MONEY_OUT_OF_RANGE");
  }

  const [coefficient, exponent = "0"] = value.toString().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const digits = BigInt(whole + fraction);
  const scale = Number(exponent) - fraction.length + 2;
  if (scale >= 0) return digits * (10n ** BigInt(scale));

  const divisor = 10n ** BigInt(-scale);
  return (digits + divisor / 2n) / divisor;
}

export const fromCents = (cents) => Number(cents) / 100;
