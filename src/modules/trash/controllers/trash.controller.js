import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';
import { getTrashReport } from '../services/trash.service.js';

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
