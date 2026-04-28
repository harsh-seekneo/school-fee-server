// feeStructureComponent.repository.js

import FeeStructureComponent from '../models/feeStructureComponent.model.js';

export async function createFeeStructureComponents(components) {
  return FeeStructureComponent.insertMany(components);
}

export async function getFeeStructureComponentsByStructureId(feeStructureId) {
  return FeeStructureComponent.find({ feeStructureId }).sort({ displayOrder: 1 });
}

export async function deleteFeeStructureComponentsByStructureId(feeStructureId) {
  return FeeStructureComponent.deleteMany({ feeStructureId });
}