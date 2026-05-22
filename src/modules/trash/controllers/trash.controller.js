import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import { getTrashReport, restoreTrashRecord } from '../services/trash.service.js';

export const getTrashReportHandler = asyncHandler(async (req, res) => {
  const result = await getTrashReport(req.query);

  return sendSuccess(
    res,
    result.items,
    'Trash report fetched successfully',
    200,
    result.meta
  );
});

export const restoreTrashRecordHandler = asyncHandler(async (req, res) => {
  const result = await restoreTrashRecord(req.params.trashRecordId, req.auth);

  return sendSuccess(
    res,
    result,
    'Record restored successfully'
  );
});
