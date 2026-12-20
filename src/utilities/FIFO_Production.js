/**
 * Calculates the Weighted Average Unit Cost based on FIFO consumption.
 * @param {Array<{current_stock: number, avg_unit_cost: number}>} batches - Array of stock batches, already sorted by FIFO (oldest first).
 * @param {number} requiredQty - The quantity the user wants to produce/consume.
 * @returns {number} - The weighted average unit cost of the consumed quantity.
 */
const roundQty = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Number(n.toFixed(4));
};

export const qtyExceedsAvailable = (required, available) =>
    roundQty(required) > roundQty(available);

export const calculateDynamicFIFOCost = (batches, requiredQty) => {
    const qty = roundQty(requiredQty);

    if (isNaN(qty) || qty <= 0) {
        return 0;
    }

    let remainingQtyToConsume = qty;
    let totalCost = 0;
    let totalQtyActuallyConsumed = 0;

    // Batches should already be sorted (createdat ASC) from the GET API
    for (const batch of batches) {
        remainingQtyToConsume = roundQty(remainingQtyToConsume);
        if (remainingQtyToConsume <= 0) break; 

        const availableQty = roundQty(batch.current_stock);
        const avgCost = parseFloat(batch.avg_unit_cost);

        if (availableQty <= 0) continue;

        const consumptionQty = roundQty(Math.min(availableQty, remainingQtyToConsume));

        // Cost calculation
        totalCost += consumptionQty * avgCost;
        totalQtyActuallyConsumed = roundQty(totalQtyActuallyConsumed + consumptionQty);
        remainingQtyToConsume = roundQty(remainingQtyToConsume - consumptionQty);
    }


    // Final Weighted Average Cost
    if (totalQtyActuallyConsumed === 0) return 0;

    return totalCost / totalQtyActuallyConsumed;
};