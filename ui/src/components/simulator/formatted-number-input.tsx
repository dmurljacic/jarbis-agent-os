"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { formatNumberInput, parseFormattedNumber } from "@/lib/simulation";

function countDigits(value: string) {
  return value.replace(/\D/g, "").length;
}

function caretFromDigitCount(value: string, digitCount: number) {
  if (digitCount <= 0) {
    return 0;
  }

  let seenDigits = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index] ?? "")) {
      seenDigits += 1;
      if (seenDigits >= digitCount) {
        return index + 1;
      }
    }
  }

  return value.length;
}

export function FormattedNumberInput({
  value,
  onValueChange,
  min,
  allowNegative = false,
  allowDecimal = false,
  ...props
}: Omit<ComponentProps<typeof Input>, "value" | "type" | "onChange"> & {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  allowNegative?: boolean;
  allowDecimal?: boolean;
}) {
  const [displayValue, setDisplayValue] = useState(() => formatNumberInput(value));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDisplayValue(formatNumberInput(value));
  }, [value]);

  return (
    <Input
      {...props}
      ref={inputRef}
      inputMode="numeric"
      type="text"
      value={displayValue}
      onChange={(event) => {
        const nextRawValue = event.target.value;
        const nextParsedValue = parseFormattedNumber(nextRawValue, { allowNegative, allowDecimal });
        if (nextParsedValue === null && nextRawValue !== "") {
          return;
        }
        if (nextRawValue === "") {
          setDisplayValue("");
          return;
        }

        const digitsBeforeCaret = countDigits(nextRawValue.slice(0, event.target.selectionStart ?? nextRawValue.length));
        const normalizedValue = nextParsedValue ?? value;
        const clampedValue = min !== undefined ? Math.max(min, normalizedValue) : normalizedValue;
        const nextFormattedValue = nextRawValue === "" ? "" : formatNumberInput(clampedValue);

        setDisplayValue(nextFormattedValue);
        onValueChange(clampedValue);

        requestAnimationFrame(() => {
          const node = inputRef.current;
          if (!node) {
            return;
          }
          const nextCaret = nextFormattedValue === "" ? 0 : caretFromDigitCount(nextFormattedValue, digitsBeforeCaret);
          node.setSelectionRange(nextCaret, nextCaret);
        });
      }}
    />
  );
}
