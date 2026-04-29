import FeeComponent from '../models/feeComponent.model.js';

export async function createFeeComponent(payload) {
  return FeeComponent.create(payload);
}

export async function getFeeComponentById(feeComponentId) {
  return FeeComponent.findById(feeComponentId);
}

export async function getFeeComponentByCode(code) {
  return FeeComponent.findOne({ code });
}

export async function getFeeComponents({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    FeeComponent.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit),
    FeeComponent.countDocuments(filter)
  ]);
  

  return { items, total };
}

export async function updateFeeComponentById(feeComponentId, payload) {
  return FeeComponent.findByIdAndUpdate(feeComponentId, payload, {
    new: true,
    runValidators: true
  });
}

export async function deleteFeeComponentById(feeComponentId) {
  return FeeComponent.findByIdAndUpdate(
    feeComponentId,
    { isActive: false },
    { new: true, runValidators: true }
  );
}
