import React from "react";
import StockAdjustmentPage from "./StockAdjustmentPage";

/** Dedicated stock adjustment creation route, reusing validated rack-aware logic. */
export default function StockAdjustmentFormPage() {
  return <StockAdjustmentPage mode="create" />;
}
