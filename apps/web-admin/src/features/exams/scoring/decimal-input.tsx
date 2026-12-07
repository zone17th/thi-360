"use client";

import { Input, type InputProps } from "@thi360/ui";
import { useState } from "react";

const DECIMAL = /^\d+([.,]\d{1,4})?$/;
const SIGNED_DECIMAL = /^-?\d+([.,]\d{1,4})?$/;

/** Đọc chữ điểm: ô trống là `null` (chưa khai báo); sai định dạng là `undefined`. */
export function parseDecimal(text: string, allowNegative = false): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!(allowNegative ? SIGNED_DECIMAL : DECIMAL).test(trimmed)) return undefined;
  return Number(trimmed.replace(",", "."));
}

export function formatDecimal(value: number | null): string {
  return value === null ? "" : String(value).replace(".", ",");
}

type DecimalInputProps = Omit<InputProps, "value" | "onChange" | "type" | "inputMode"> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  /** Điểm khi sai/bỏ trống có thể âm (trừ điểm). */
  allowNegative?: boolean;
};

/**
 * Ô điểm của biểu điểm: số không âm (hoặc âm khi cho phép trừ điểm), tối đa 4 chữ số lẻ như máy chủ, dấu phẩy hoặc chấm. Ô trống là "chưa khai báo",
 * khác với 0. Chữ gõ sai giữ nguyên trong ô và đánh dấu lỗi, không ghi vào biểu điểm.
 */
export function DecimalInput({ value, onValueChange, allowNegative = false, ...props }: DecimalInputProps) {
  const [text, setText] = useState(() => formatDecimal(value));
  const [lastValue, setLastValue] = useState(value);
  const parsed = parseDecimal(text, allowNegative);
  if (value !== lastValue) {
    setLastValue(value);
    if (parsed !== value) setText(formatDecimal(value));
  }
  return (
    <Input
      {...props}
      type="text"
      inputMode={allowNegative ? "text" : "decimal"}
      value={text}
      aria-invalid={parsed === undefined || props["aria-invalid"] === true}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        const nextValue = parseDecimal(next, allowNegative);
        if (nextValue !== undefined) {
          setLastValue(nextValue);
          onValueChange(nextValue);
        }
      }}
    />
  );
}
